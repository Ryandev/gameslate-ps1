import type { Condition, MapLandmark } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
import type { SotnCastleFlagName } from './addresses.js';
import { cellOnGameMap } from './castle-map.js';
import type { SotnPersonId } from './manual-text.js';
import { readSotnLayoutEntities, readSotnRoomHeaders } from './layout.js';
import { SOTN_CELL_PX, type SotnParsedRoom, type SotnParsedZone } from './stage.js';

/*
 * The castle's people, pinned where the player's own disc places them: the entity each stage's
 * layout puts in the room (its update function named by sotn-decomp's `st/<stage>/e_init.c`), or,
 * for a scene a boss overlay plays, that overlay's one room. Nothing of where they stand is
 * committed; the extractor reads it on the player's PC.
 *
 * Maria's clock-room scene in the Marble Gallery sets no castle flag: its end
 * (`boss/mar/cutscene.c`, step 7) records the time-attack event `TIMEATTACK_EVENT_FIRST_MARIA_MEET`
 * in `g_Settings`, which the pack reads as the milestone `ta_26` (`items.ts`), so that names her.
 */

/** Where a person is read from: a stage's layout entity, or the one room of a boss overlay. */
type SotnNpcSource =
    | { readonly stageDir: string; readonly entityId: number; readonly params?: number }
    | { readonly bossDir: string };

export interface SotnNpcSpec {
    readonly id: string;
    readonly label: string;
    readonly zoneId: string;
    readonly source: SotnNpcSource;
    /** how many places the disc gives them: more or fewer is a misread */
    readonly places: number;
    /** the person whose dialogue portrait is theirs, when they have one: their pin's token (SOTN-48) */
    readonly face?: SotnPersonId;
    /** the flag the game sets when the player meets them: a castle flag, or a time-attack
     * record's milestone flag (`ta_<event>`, `SOTN_MILESTONES`) */
    readonly met: SotnCastleFlagName | `ta_${number}`;
    /** someone who's always there is named once met or their room is on the map; someone a scene
     * brings is there until it has played, and then gone (SOTN-95) */
    readonly reveal: 'scene' | 'met-or-seen';
    /** our own words for their card */
    readonly context: string;
}

export const SOTN_NPCS: readonly SotnNpcSpec[] = [
    {
        id: 'death-entrance',
        label: 'Death',
        zoneId: 'castle-entrance',
        /* `st/no3/e_init.c`: EntityCutscene, where he stops Alucard; its end records the meeting (`cutscene.c`) */
        source: { stageDir: 'NO3', entityId: 0x57 },
        places: 1,
        met: 'ta_23',
        reveal: 'scene',
        context: 'Death stops Alucard here in a scene, and takes his equipment.',
    },
    {
        id: 'librarian',
        label: 'Librarian',
        face: 'librarian',
        zoneId: 'long-library',
        /* `st/lib/e_init.c`: EntityLibrarianChair, the shop he runs from his chair (`e_shop.c`) */
        source: { stageDir: 'LIB', entityId: 0x24 },
        places: 1,
        met: 'metLibrarian',
        reveal: 'met-or-seen',
        context: 'Runs a shop from his chair: items, and the castle map.',
    },
    {
        id: 'ferryman-left',
        label: 'Ferryman',
        zoneId: 'underground-caverns',
        /* `st/no4/e_init.c`: EntityFerrymanController, at each landing; params 1 is the left lake */
        source: { stageDir: 'NO4', entityId: 0x2d, params: 1 },
        places: 2,
        met: 'metFerrymanLeft',
        reveal: 'met-or-seen',
        context: 'Rows you across the water from this landing.',
    },
    {
        id: 'ferryman-right',
        label: 'Ferryman',
        zoneId: 'underground-caverns',
        /* params 0: `e_ferryman.c` removes him until the player holds the Merman Statue */
        source: { stageDir: 'NO4', entityId: 0x2d, params: 0 },
        places: 2,
        met: 'metFerrymanRight',
        reveal: 'met-or-seen',
        context: 'Rows you across the water from this landing, once you hold the Merman Statue.',
    },
    {
        id: 'maria-laboratory',
        label: 'Maria',
        face: 'maria',
        zoneId: 'alchemy-laboratory',
        /* `st/nz0/e_init.c`: EntityCutscene, Maria's scene (`cutscene.c`) */
        source: { stageDir: 'NZ0', entityId: 0x4b },
        places: 1,
        met: 'metMariaInNz0',
        reveal: 'scene',
        context: 'Maria appears here in a scene.',
    },
    {
        id: 'maria-clock-room',
        label: 'Maria',
        face: 'maria',
        zoneId: 'marble-gallery',
        /* `boss/mar/cutscene.c`: her first scene, in the clock room the MAR overlay loads */
        source: { bossDir: 'MAR' },
        places: 1,
        met: 'ta_26',
        reveal: 'scene',
        context: 'Maria appears here in a scene.',
    },
    {
        id: 'maria-chapel',
        label: 'Maria',
        face: 'maria',
        zoneId: 'royal-chapel',
        /* `st/dai/e_init.c`: EntityCutsceneDialogue, Maria's scene (`e_cutscene_dialogue.c`) */
        source: { stageDir: 'DAI', entityId: 0x45 },
        places: 1,
        met: 'metMariaInDai',
        reveal: 'scene',
        context: 'Maria appears here in a scene.',
    },
    {
        id: 'maria-hippogryph',
        label: 'Maria',
        face: 'maria',
        zoneId: 'royal-chapel',
        /* `boss/bo5/e_cutscene_dialogue.c`: her scene once the Hippogryph is beaten, in its room */
        source: { bossDir: 'BO5' },
        places: 1,
        met: 'metMariaAfterHippogryph',
        reveal: 'scene',
        context: 'Maria appears here in a scene after the fight.',
    },
    {
        id: 'maria-center',
        label: 'Maria',
        face: 'maria',
        zoneId: 'center-cube',
        /* `st/cen/e_init.c`: EntityCutscene, the Holy Glasses scene (`cutscene.c`) */
        source: { stageDir: 'CEN', entityId: 0x16 },
        places: 1,
        met: 'metMariaInCen',
        reveal: 'scene',
        context: 'Maria gives Alucard the Holy Glasses here.',
    },
];

/** One place a person stands, in castle pixels. */
export interface SotnNpcPlacement {
    readonly npcId: string;
    readonly castleX: number;
    readonly castleY: number;
}

/** Reads a file the disc must have. */
export type SotnDiscFile = (path: string) => Uint8Array;

export function discFileReader(disc: PsxDisc): SotnDiscFile {
    return path => {
        const entry = disc.findFile(path);
        if (!entry || entry.size <= 0) throw new Error(`${path} missing on Castlevania: Symphony of the Night disc`);
        return disc.readRange(entry.lba, entry.size);
    };
}

function placesOf(spec: SotnNpcSpec, read: SotnDiscFile): Array<{ castleX: number; castleY: number }> {
    const { source } = spec;
    if ('bossDir' in source) {
        const rooms = readSotnRoomHeaders(read(`BOSS/${source.bossDir}/${source.bossDir}.BIN`), source.bossDir).filter(
            r => r.tilesetId !== 0xff,
        );
        return rooms.map(r => ({
            castleX: ((r.left + r.right + 1) * SOTN_CELL_PX) / 2,
            castleY: ((r.top + r.bottom + 1) * SOTN_CELL_PX) / 2,
        }));
    }
    return readSotnLayoutEntities(read(`ST/${source.stageDir}/${source.stageDir}.BIN`), source.stageDir).filter(
        e => e.entityId === source.entityId && (source.params === undefined || e.params === source.params),
    );
}

/** Whether a castle pixel lies in the room. */
export const insideRoom = (r: Pick<SotnParsedRoom, 'left' | 'top' | 'right' | 'bottom'>, x: number, y: number): boolean =>
    x >= r.left * SOTN_CELL_PX &&
    x < (r.right + 1) * SOTN_CELL_PX &&
    y >= r.top * SOTN_CELL_PX &&
    y < (r.bottom + 1) * SOTN_CELL_PX;

/** Whether a castle pixel lies in one of the zone's rooms. */
export const insideZone = (zone: SotnParsedZone, x: number, y: number): boolean => zone.rooms.some(r => insideRoom(r, x, y));

/**
 * Where each person stands, from the disc. A person found in more or fewer places than the game
 * puts them, or outside their zone's rooms, is a misread and throws.
 */
export function findSotnNpcs(
    read: SotnDiscFile,
    zones: ReadonlyMap<string, SotnParsedZone>,
): SotnNpcPlacement[] {
    return SOTN_NPCS.flatMap(spec => {
        const zone = zones.get(spec.zoneId);
        if (!zone) throw new Error(`${spec.id}: no zone ${spec.zoneId}`);
        if (zone.spec.inverted) throw new Error(`${spec.id}: ${spec.zoneId} is in the second castle`);
        const places = placesOf(spec, read);
        if (places.length !== spec.places)
            throw new Error(`${spec.id}: the disc places them ${places.length} times, not ${spec.places}`);
        for (const p of places)
            if (!insideZone(zone, p.castleX, p.castleY))
                throw new RangeError(`${spec.id}: ${p.castleX},${p.castleY} is outside ${spec.zoneId}'s rooms`);
        return places.map(p => ({ npcId: spec.id, castleX: p.castleX, castleY: p.castleY }));
    });
}

function getNpcSpec(id: string): SotnNpcSpec {
    const spec = SOTN_NPCS.find(s => s.id === id);
    if (!spec) throw new Error(`unknown Castlevania: SotN person "${id}"`);
    return spec;
}

/*
 * A person is named once met, or, for one who's always there, once their room is on the game's
 * map; until then the map keeps them back as it does an unvisited area's pins (SPOILERS-12). One a
 * scene brings has left by then, so their pin goes when it would be named (SOTN-95).
 */
function revealOf(spec: SotnNpcSpec, at: SotnNpcPlacement): Condition {
    const met: Condition = { flag: spec.met };
    if (spec.reveal === 'scene') return met;
    const cell = {
        tileX: Math.floor(at.castleX / SOTN_CELL_PX),
        tileY: Math.floor(at.castleY / SOTN_CELL_PX),
        /* every person is in the first castle (`findSotnNpcs` holds it) */
        inverted: false,
    };
    return { any: [met, cellOnGameMap(cell)] };
}

/** The pins for the people placed in `zoneIds`, at `world` positions the caller projects. */
export function sotnNpcPins(
    placements: readonly SotnNpcPlacement[],
    zoneIds: ReadonlySet<string>,
    toWorld: (castleX: number, castleY: number) => Vec3,
    prefix: string,
): MapLandmark[] {
    const seen = new Map<string, number>();
    return placements.flatMap(at => {
        const spec = getNpcSpec(at.npcId);
        if (!zoneIds.has(spec.zoneId)) return [];
        const n = seen.get(spec.id) ?? 0;
        seen.set(spec.id, n + 1);
        return [
            {
                id: `${prefix}npc_${spec.id}${spec.places > 1 ? `_${n}` : ''}`,
                label: spec.label,
                world: toWorld(at.castleX, at.castleY),
                kind: 'npc',
                area: spec.zoneId,
                revealWhen: revealOf(spec, at),
                ...(spec.reveal === 'scene' ? { hiddenWhen: { flag: spec.met } } : {}),
                context: spec.context,
            },
        ];
    });
}
