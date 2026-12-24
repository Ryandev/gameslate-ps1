import type { Condition, MapLandmark } from '@gameslate/sdk';
import type { Vec3 } from '../topdown.js';
import { SOTN_SWITCH_FLAGS_BYTES } from './addresses.js';
import { cellOnGameMap } from './castle-map.js';
import { readSotnLayoutEntities } from './layout.js';
import { insideZone, type SotnDiscFile } from './npcs.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { getSotnZone } from './places.js';
import { SOTN_CELL_PX, type SotnParsedZone } from './stage.js';

/*
 * What the player works to open the castle up: levers, lifts, walls that break. Each stands where
 * the player's own disc places it (its stage's layout, by the place of its code in sotn-decomp's
 * `st/<stage>/e_init.c`) and is done by the byte of `g_CastleFlags` that code sets. No position is
 * committed; the extractor reads them on the player's PC (SOTN-55 to SOTN-57).
 */

/** The flag set the switches' bytes stream in: `g_CastleFlags[0x00 .. 0xFF]`. */
export const SOTN_SWITCH_SET = 'castleSwitches';

export interface SotnSwitchSpec {
    readonly id: string;
    readonly label: string;
    /** our own words for its card */
    readonly context: string;
    readonly pin: { readonly category: (typeof PIN_CATEGORIES)['switches' | 'elevators' | 'hiddenWays'] };
    readonly zoneId: string;
    readonly stageDir: string;
    /** the place of its code in the stage's `EntityUpdates[]`, plus one, and that code's name */
    readonly entityId: number;
    readonly code: string;
    readonly params?: number;
    /** how many places the disc gives it: more or fewer is a misread */
    readonly places: number;
    /** the byte of `g_CastleFlags` its code sets when it's done, by the decomp's name for it */
    readonly doneBy?: SotnSwitchFlag;
    /**
     * When the pin is named: 'seen' once the game's map shows its cell, or a cell of what
     * `seenWith` names; a hidden thing only once a flag says it was found.
     */
    readonly reveal: 'seen' | { readonly found: SotnSwitchFlag };
    /** ids whose places name this one too: the lift that won't run names the lever that starts it */
    readonly seenWith?: readonly string[];
}

/** `CastleFlagOffsets`' names (`include/castle_flags.h`), held to it by `addresses.test.ts`. */
export const SOTN_SWITCH_FLAG = {
    NO1_ELEVATOR_ACTIVATED: 0x10,
    NO1_SECRET_WALL_BROKEN: 0x12,
} as const;
export type SotnSwitchFlag = keyof typeof SOTN_SWITCH_FLAG;

export const SOTN_SWITCHES: readonly SotnSwitchSpec[] = [
    {
        id: 'outer-wall-lever',
        label: 'Lever: starts the elevator',
        context:
            'Above the elevator’s highest stop and to its left, among the gears at the very top of the tall room. Hit it until it clicks over.',
        pin: { category: PIN_CATEGORIES.switches },
        zoneId: 'outer-wall',
        stageDir: 'NO1',
        /* `unk_39184.c`: each hit turns it, and past upright it sets the flag */
        entityId: 0x33,
        code: 'func_us_801B9BE4',
        places: 1,
        doneBy: 'NO1_ELEVATOR_ACTIVATED',
        reveal: 'seen',
        seenWith: ['outer-wall-elevator'],
    },
    {
        id: 'outer-wall-elevator',
        label: 'Elevator',
        context:
            'Stands still until the lever at the top of this tall room is hit. Then wait at its door for it, step in and press Up or Down.',
        pin: { category: PIN_CATEGORIES.elevators },
        zoneId: 'outer-wall',
        stageDir: 'NO1',
        /* `unk_3B5E0.c`: the door at each stop, which calls the lift once the lever's flag is set */
        entityId: 0x2b,
        code: 'func_us_801BB984',
        places: 3,
        reveal: 'seen',
    },
    {
        id: 'outer-wall-breakable-wall',
        label: 'Breakable wall',
        context: 'Hit it until it gives way: there’s food inside, and the floor behind it is a lift.',
        pin: { category: PIN_CATEGORIES.hiddenWays },
        zoneId: 'outer-wall',
        stageDir: 'NO1',
        /* `e_secrets.c` */
        entityId: 0x24,
        code: 'func_us_801BE880',
        places: 1,
        doneBy: 'NO1_SECRET_WALL_BROKEN',
        reveal: { found: 'NO1_SECRET_WALL_BROKEN' },
    },
    {
        id: 'outer-wall-hidden-lift',
        label: 'Hidden lift',
        context: 'Stand still on the floor inside the broken wall, in your own form, for about twenty seconds: it goes down.',
        pin: { category: PIN_CATEGORIES.hiddenWays },
        zoneId: 'outer-wall',
        stageDir: 'NO1',
        /* `e_secrets.c`: params 0 is its upper end, which waits 0x400 frames; 1 the room below's */
        entityId: 0x35,
        code: 'func_us_801BF3F4',
        params: 0,
        places: 1,
        reveal: { found: 'NO1_SECRET_WALL_BROKEN' },
    },
];

/** One place the disc puts a switch, in castle pixels. */
export interface SotnSwitchPlacement {
    readonly switchId: string;
    readonly castleX: number;
    readonly castleY: number;
}

/**
 * Where each stands, from the disc. One found in more or fewer places than its stage puts it, or
 * outside its zone's rooms, is a misread and throws.
 */
export function findSotnSwitches(
    read: SotnDiscFile,
    zones: ReadonlyMap<string, SotnParsedZone>,
): SotnSwitchPlacement[] {
    return SOTN_SWITCHES.flatMap(spec => {
        const zone = zones.get(spec.zoneId);
        if (!zone) throw new Error(`${spec.id}: no zone ${spec.zoneId}`);
        const places = readSotnLayoutEntities(read(`ST/${spec.stageDir}/${spec.stageDir}.BIN`), spec.stageDir).filter(
            e => e.entityId === spec.entityId && (spec.params === undefined || e.params === spec.params),
        );
        if (places.length !== spec.places)
            throw new Error(`${spec.id}: the disc places it ${places.length} times, not ${spec.places}`);
        for (const p of places)
            if (!insideZone(zone, p.castleX, p.castleY))
                throw new RangeError(`${spec.id}: ${p.castleX},${p.castleY} is outside ${spec.zoneId}'s rooms`);
        return places.map(p => ({ switchId: spec.id, castleX: p.castleX, castleY: p.castleY }));
    });
}

function getSwitch(id: string): SotnSwitchSpec {
    const spec = SOTN_SWITCHES.find(s => s.id === id);
    if (!spec) throw new Error(`unknown Castlevania: SotN switch "${id}"`);
    return spec;
}

/** The game has set the flag: any bit of its byte. */
export function switchFlagSet(flag: SotnSwitchFlag): Condition {
    const index = SOTN_SWITCH_FLAG[flag];
    if (index >= SOTN_SWITCH_FLAGS_BYTES) throw new RangeError(`${flag} is past the switches' flags`);
    return { bit: { set: SOTN_SWITCH_SET, index, mask: 0xff } };
}

function revealOf(spec: SotnSwitchSpec, at: SotnSwitchPlacement, all: readonly SotnSwitchPlacement[]): Condition {
    if (spec.reveal !== 'seen') return switchFlagSet(spec.reveal.found);
    const { inverted } = getSotnZone(spec.zoneId);
    const seen = [at, ...all.filter(p => spec.seenWith?.includes(p.switchId))].map(p =>
        cellOnGameMap({
            tileX: Math.floor(p.castleX / SOTN_CELL_PX),
            tileY: Math.floor(p.castleY / SOTN_CELL_PX),
            inverted,
        }),
    );
    return { any: seen };
}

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
                id: `switch_${spec.id}${spec.places > 1 ? `_${n}` : ''}`,
                label: spec.label,
                world: toWorld(at.castleX, at.castleY),
                kind: 'poi',
                ...spec.pin,
                ...(spec.doneBy === undefined ? {} : { collectedBy: switchFlagSet(spec.doneBy) }),
                area: spec.zoneId,
                revealWhen: revealOf(spec, at, placements),
                context: spec.context,
            },
        ];
    });
}
