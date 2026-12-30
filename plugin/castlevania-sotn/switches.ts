import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { SOTN_SWITCH_FLAGS_BYTES } from './addresses.js';
import { cellOnGameMap } from './castle-map.js';
import { readSotnLayoutEntities, readSotnRoomHeaders, type SotnLayoutEntity } from './layout.js';
import { insideZone, type SotnDiscFile } from './npcs.js';
import { sotnFirstFramePlace, type SotnProgram } from './objects.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { getSotnZone } from './places.js';
import { SOTN_CELL_PX, type SotnParsedZone } from './stage.js';
import { SOTN_SWITCH_FLAG, type SotnSwitchBit, type SotnSwitchKind, type SotnSwitchSpec } from './switch-spec.js';
import { SOTN_CASTLE_SWITCHES } from './switches-castle.js';
import { SOTN_INVERTED_SWITCHES } from './switches-inverted.js';

/*
 * What the player works to open the castle up: levers, lifts, gates, walls that break. Each stands where
 * the player's own disc places it (its stage's layout, by the place of its code in sotn-decomp's
 * `st/<stage>/e_init.c`) and is done by the byte of `g_CastleFlags` that code sets. No position is
 * committed; the extractor reads them on the player's PC (SOTN-55 to SOTN-57, SOTN-59, SOTN-60, SOTN-62).
 */

/** The flag set the switches' bytes stream in: `g_CastleFlags[0x00 .. 0xFF]`. */
export const SOTN_SWITCH_SET = 'castleSwitches';

export const SOTN_SWITCHES: readonly SotnSwitchSpec[] = [...SOTN_CASTLE_SWITCHES, ...SOTN_INVERTED_SWITCHES];

/** One place the disc puts a switch, in castle pixels. */
export interface SotnSwitchPlacement {
    readonly switchId: string;
    readonly castleX: number;
    readonly castleY: number;
}

/** Where an entity stands once its own code has run a frame, in castle pixels. */
export type SotnFirstFrame = (stageDir: string, placed: SotnLayoutEntity) => { readonly castleX: number; readonly castleY: number };

/** `SotnFirstFrame` by the disc's own code: `programOf` gives each stage's. */
export const sotnFirstFrameOn =
    (programOf: (stageDir: string) => SotnProgram): SotnFirstFrame =>
    (stageDir, placed) => {
        const program = programOf(stageDir);
        const room = readSotnRoomHeaders(program.overlay, stageDir).find(r => r.roomIndex === placed.roomIndex);
        guardNotNull(room, `${stageDir} has no room ${placed.roomIndex}`);
        const [left, top] = [room.left * SOTN_CELL_PX, room.top * SOTN_CELL_PX];
        const { entityId, castleX, castleY } = placed;
        const at = sotnFirstFramePlace(program, { layoutId: room.objLayoutId, entityId, x: castleX - left, y: castleY - top });
        return { castleX: left + at.x, castleY: top + at.y };
    };

/**
 * Where each stands, from the disc: where its stage's layout puts it, or, for one its own code moves, where that code does. One found in more or fewer places than its stage puts it, or
 * outside its zone's rooms, is a misread and throws.
 */
export function findSotnSwitches(
    read: SotnDiscFile,
    zones: ReadonlyMap<string, SotnParsedZone>,
    firstFrame: SotnFirstFrame,
): SotnSwitchPlacement[] {
    const layouts = new Map<string, readonly SotnLayoutEntity[]>();
    const layoutOf = (stageDir: string): readonly SotnLayoutEntity[] => {
        const found = layouts.get(stageDir) ?? readSotnLayoutEntities(read(`ST/${stageDir}/${stageDir}.BIN`), stageDir);
        layouts.set(stageDir, found);
        return found;
    };
    return SOTN_SWITCHES.flatMap(spec => {
        const zone = zones.get(spec.zoneId);
        if (!zone) throw new Error(`${spec.id}: no zone ${spec.zoneId}`);
        const places = layoutOf(spec.stageDir)
            .filter(e => e.entityId === spec.entityId && (spec.params === undefined || e.params === spec.params))
            .map(e => (spec.placedByCode ? firstFrame(spec.stageDir, e) : e));
        const wanted = spec.places ?? 1;
        if (places.length !== wanted)
            throw new Error(`${spec.id}: the disc places it ${places.length} times, not ${wanted}`);
        for (const p of places)
            if (!insideZone(zone, p.castleX, p.castleY))
                throw new RangeError(`${spec.id}: ${p.castleX},${p.castleY} is outside ${spec.zoneId}'s rooms`);
        return places.map(p => ({
            switchId: spec.id,
            castleX: p.castleX,
            castleY: p.castleY,
        }));
    });
}

const cellOf = (castlePx: number): number => Math.floor(castlePx / SOTN_CELL_PX);

function getSwitch(id: string): SotnSwitchSpec {
    const spec = SOTN_SWITCHES.find(s => s.id === id);
    if (!spec) throw new Error(`unknown Castlevania: SotN switch "${id}"`);
    return spec;
}

/** The game has set the flag: any bit of its byte, or the one bit that is this switch's. */
export function switchFlagSet({ flag, bit }: SotnSwitchBit): Condition {
    const index = SOTN_SWITCH_FLAG[flag];
    if (index >= SOTN_SWITCH_FLAGS_BYTES) throw new RangeError(`${flag} is past the switches' flags`);
    return { bit: { set: SOTN_SWITCH_SET, index, mask: bit === undefined ? 0xff : 1 << bit } };
}

function revealOf(spec: SotnSwitchSpec, at: SotnSwitchPlacement, all: readonly SotnSwitchPlacement[]): Condition {
    const { inverted } = getSotnZone(spec.zoneId);
    const cellSeen = (p: SotnSwitchPlacement, across = 0): Condition =>
        cellOnGameMap({ tileX: cellOf(p.castleX) + across, tileY: cellOf(p.castleY), inverted });
    if (spec.reveal === 'seen')
        return { any: [at, ...all.filter(p => spec.seenWith?.includes(p.switchId))].map(p => cellSeen(p)) };
    if ('found' in spec.reveal) {
        const found = switchFlagSet(spec.reveal.found);
        return spec.reveal.andSeen ? { all: [found, cellSeen(at)] } : found;
    }
    return cellSeen(at, spec.reveal.beyond === 'left' ? -1 : 1);
}

const PIN_OF_KIND = {
    switch: { category: PIN_CATEGORIES.switches },
    elevator: { category: PIN_CATEGORIES.elevators },
    gate: { category: PIN_CATEGORIES.gates },
    hiddenWay: { category: PIN_CATEGORIES.hiddenWays },
} as const satisfies Record<SotnSwitchKind, { category: string }>;

/** A zone's switch pins, ticked off by the game's own flag where it keeps one. */
export function sotnSwitchPins(
    placements: readonly SotnSwitchPlacement[],
    zoneId: string,
    toWorld: (castleX: number, castleY: number) => Vec3,
): MapLandmark[] {
    const seen = new Map<string, number>();
    return placements.flatMap((at): MapLandmark[] => {
        const spec = getSwitch(at.switchId);
        if (spec.zoneId !== zoneId) return [];
        const n = seen.get(spec.id) ?? 0;
        seen.set(spec.id, n + 1);
        return [
            {
                id: `switch_${spec.id}${(spec.places ?? 1) > 1 ? `_${n}` : ''}`,
                label: spec.label,
                world: toWorld(at.castleX, at.castleY),
                kind: 'poi',
                ...PIN_OF_KIND[spec.kind],
                ...(spec.doneBy === undefined ? {} : { collectedBy: switchFlagSet(spec.doneBy) }),
                area: spec.zoneId,
                revealWhen: revealOf(spec, at, placements),
                context: spec.context,
            },
        ];
    });
}
