import { guardNotNull, type CollectibleEntry, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { SOTN_PICKUP_FLAG_BYTES } from './addresses.js';
import { cellOnGameMap } from './castle-map.js';
import { readSotnLayoutEntities } from './layout.js';
import { MAX_UP_PLACES } from './max-up-places.js';
import type { SotnDiscFile } from './npcs.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SOTN_ZONES, type SotnZoneSpec } from './places.js';
import { SOTN_CELL_PX } from './stage.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';

/*
 * The castle's fixed pickups (Life Max-Ups, Heart Max-Ups and the items lying in rooms), each
 * with the bit the game keeps for it (sotn-decomp `st/e_collect.h`, `EntityPersistentItemDrop`):
 * pickup `i` of a stage is bit `HEART_DROP_CASTLE_FLAG + i` of `g_CastleFlags[0x100 ..]`
 * (`CASTLE_COLLECTIBLES_100`), low bit first, tested when its room loads (taken: not spawned) and
 * set when it's picked up. What pickup `i` is comes from the stage's `PrizeDrops[i]` (a vessel
 * below 0x80, equipment at 0x80 and up), read from the player's disc; where it lies comes from
 * the entity the stage's layout puts in the room: the drop itself, or the urn, tank, coffin or
 * table that drops it. No coordinate is committed: the extractor reads each place on the player's PC
 * (data-licensing.md). Committed here are the numbers that say how to read them; which bit is which
 * piece, as sotn-decomp's `PrizeDrops` tables name them, is in `piece-sources.ts`.
 */

/** The flag set the pickups' bits stream in: `g_CastleFlags[0x100 .. 0x15F]`. */
export const SOTN_PICKUP_SET = 'pickups';
export const PICKUPS_ASSET_ID = 'pickups';
export const SOTN_PICKUPS_FILE = `notes/${PICKUPS_ASSET_ID}.json`;
/** the key the room items sit under in the file, the set's `localSource.key` */
export const SOTN_PICKUP_ITEMS_KEY = 'items';
export const SOTN_MAX_UP_SETS = { life: 'life_max_ups', heart: 'heart_max_ups' } as const;
export const SOTN_ROOM_ITEMS_SET = 'room_items';

/** `EntityPersistentItemDrop`'s place in every stage's `EntityUpdates[]`, plus one (`st/*\/e_init.c`). */
const PERSISTENT_DROP_ENTITY = 0x0c;
/** `EntityBreakable`'s: an urn, jug or bust is a breakable whose type is `params >> 12` */
const BREAKABLE_ENTITY = 0x01;
const BREAKABLE_TYPE_SHIFT = 12;
const URN = 7;
const JUG = 8;
const BUST = 9;
const LIFE_VESSEL = 0x17;
const HEART_VESSEL = 0x0c;
/** a prize id from here up is equipment, id - 0x80 (`items.h`, `EntityEquipItemDrop`) */
export const EQUIP_PRIZE_BASE = 0x80;

/** How a spawner's layout `params` give the pickup it drops. */
type PickupIndexRule =
    | 'params'
    /** `params & 0x1FF`, the breakables' (`e_breakable_with_debris.h`) */
    | 'low9'
    /** `params & 0xFF`, the coffin's, whose high byte is its facing (`cat/e_coffin.c`) */
    | 'low8'
    /** always this pickup, whatever its params */
    | number
    /** `table[params]`, a u16 table at this file offset of the stage, of `length` entries when known */
    | { readonly table: number; readonly length?: number }
    /** one pickup for params 0, another for any other: a secret wall's two places */
    | { readonly ifZero: number; readonly otherwise: number };

export interface SotnPickupSpawner {
    readonly entityId: number;
    /** for `EntityBreakable`: the type (`params >> 12`) that drops a pickup */
    readonly breakableType?: number;
    readonly index: PickupIndexRule;
    /** params above this drop something else (a relic orb, `nz0/e_blue_flame_table.c`) */
    readonly maxParams?: number;
    /** an index of 0 drops something else (a skeleton, `cat/e_coffin.c`) */
    readonly nonZero?: boolean;
}

export interface SotnPickupStage {
    readonly stageDir: string;
    /** `HEART_DROP_CASTLE_FLAG` (`st/<stage>/e_collect.c`) */
    readonly base: number;
    /** `PrizeDrops` in the stage's file (`config/splat.us.st<stage>.yaml`, NO4 by `symbols.us.stno4.txt`) */
    readonly prizeOff: number;
    /** `PrizeDrops`' length */
    readonly prizeCount: number;
    /** the pickups the game keeps a bit for (`include/castle_flags.h` names each), by what they are */
    readonly life: readonly number[];
    readonly heart: readonly number[];
    readonly items: readonly number[];
    /** what else drops them, besides `EntityPersistentItemDrop` placed in a room */
    readonly spawners: readonly SotnPickupSpawner[];
    /** another version of the same place, whose bits (and lists) it shares */
    readonly sameBitsAs?: string;
}

const breakable = (breakableType: number, index: PickupIndexRule): SotnPickupSpawner => ({
    entityId: BREAKABLE_ENTITY,
    breakableType,
    index,
});
/* `e_breakable_with_debris.h`: an urn or a jug drops `params & 0x1FF` */
const URN_AND_JUG = [breakable(URN, 'low9'), breakable(JUG, 'low9')];
/* `cat/e_breakable.h`, `lib/e_breakable.c`, `rlib/e_breakable.c`: a bust and an urn by params, a jug pickup 3 */
const BUST_URN_JUG3 = [breakable(BUST, 'low9'), breakable(URN, 'low9'), breakable(JUG, 3)];
/* `e_breakable_no4.h`: an urn by params, a jug pickup 0x29 (RNO4's breakable isn't decompiled;
 * its urns' params give exactly the vases `castle_flags.h` names, as NO4's code reads them) */
const URN_JUG29 = [breakable(URN, 'low9'), breakable(JUG, 0x29)];
/* `are/e_breakable.h`, `nz1/e_breakable.c`: an urn pickup 0x28, a jug 0x29 */
const URN28_JUG29 = [breakable(URN, 0x28), breakable(JUG, 0x29)];
/*
 * A breakable wall that turns into the pickup once broken (`self->pfnUpdate =
 * EntityPersistentItemDrop`), one pickup for its params 0 and another for the rest
 */
const secretWall = (entityId: number, ifZero: number, otherwise: number): SotnPickupSpawner => ({
    entityId,
    index: { ifZero, otherwise },
});

/*
 * Every stage with pickups. NO3 is the first visit's Castle Entrance and shares NP3's bits
 * (both `HEART_DROP_CASTLE_FLAG` 0x30), so its pickups are NP3's, placed where NO3 puts them.
 */
export const SOTN_PICKUP_STAGES: readonly SotnPickupStage[] = [
    { stageDir: 'NO0', base: 0x000, prizeOff: 0x1100, prizeCount: 14, life: [0, 8], heart: [2, 9], items: [1, 3, 4, 5, 6, 7, 10, 11, 12, 13], spawners: [] },
    { stageDir: 'NO1', base: 0x010, prizeOff: 0x1a2c, prizeCount: 7, life: [5], heart: [2], items: [0, 1, 3, 4, 6],
        /* `e_breakable_with_debris.h`: NO1's jug drops pickup 3 */
        spawners: [breakable(URN, 'low9'), breakable(JUG, 3)] },
    { stageDir: 'NO2', base: 0x020, prizeOff: 0x0fec, prizeCount: 13, life: [], heart: [1], items: [4, 5, 6, 7, 8, 9, 10, 11, 12], spawners: URN_AND_JUG },
    { stageDir: 'NP3', base: 0x030, prizeOff: 0x1618, prizeCount: 10, life: [1, 6, 8], heart: [0, 7], items: [2, 4, 5, 9], spawners: [] },
    { stageDir: 'NO3', base: 0x030, prizeOff: 0x1c8c, prizeCount: 10, life: [], heart: [], items: [], spawners: [], sameBitsAs: 'NP3' },
    { stageDir: 'NO4', base: 0x040, prizeOff: 0x1928, prizeCount: 37, life: [1, 5, 6, 24, 28], heart: [0, 29],
        items: [2, 4, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26, 27, 30, 31, 32, 33, 35, 36],
        /* `no4/48248.c`: the Gold Ring, pickup 10, once Succubus is beaten */
        spawners: [...URN_JUG29, { entityId: 0x5f, index: 10 }] },
    { stageDir: 'LIB', base: 0x070, prizeOff: 0x1a90, prizeCount: 11, life: [], heart: [], items: [1, 2, 4, 5, 6, 7, 8, 9, 10],
        /* `lib/e_candle_table.c`: pickup 1 */
        spawners: [...BUST_URN_JUG3, { entityId: 0x3d, index: 1 }] },
    { stageDir: 'CAT', base: 0x080, prizeOff: 0x174c, prizeCount: 21, life: [9], heart: [6, 10],
        items: [0, 1, 2, 3, 4, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
        /* `cat/e_coffin.c`: a coffin drops `params & 0xFF`, or a skeleton for 0 */
        spawners: [
            ...BUST_URN_JUG3,
            { entityId: 0x2c, index: 'low8', nonZero: true },
            /* `cat/e_secrets.c` `EntitySecretWall`: the Cat-Eye Circlet's wall, pickup 0; the wall behind the Spike Breaker, 4 */
            secretWall(0x25, 0, 4),
        ] },
    { stageDir: 'DAI', base: 0x098, prizeOff: 0x0ec0, prizeCount: 16, life: [12], heart: [], items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15], spawners: URN_AND_JUG },
    { stageDir: 'CHI', base: 0x0b0, prizeOff: 0x09e4, prizeCount: 13, life: [], heart: [], items: [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        /* `chi/en_breakable_wall.c`: pickup 3 behind the wall */
        spawners: [{ entityId: 0x18, index: 3 }] },
    { stageDir: 'ARE', base: 0x0d0, prizeOff: 0x0fe8, prizeCount: 8, life: [], heart: [0], items: [1, 3, 4, 5, 6, 7], spawners: URN28_JUG29 },
    { stageDir: 'TOP', base: 0x0e0, prizeOff: 0x0d10, prizeCount: 19, life: [13, 14], heart: [15, 16, 18],
        items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        /* `e_breakable_with_debris.h`: TOP's busts drop by params too */
        /* `top/e_breakable_wall.c` (the walls behind the Leap Stone and the Power of Mist): pickup 2 for params 0, else 1 */
        spawners: [...URN_AND_JUG, breakable(BUST, 'low9'), secretWall(0x1b, 2, 1)] },
    { stageDir: 'NZ0', base: 0x0f8, prizeOff: 0x13b0, prizeCount: 11, life: [3], heart: [1], items: [0, 2, 6, 7, 8, 9, 10],
        spawners: [
            /* `nz0/e_blue_flame_table.c`: containers 0 and 1 drop `D_80180F9C[params]`; above, a relic */
            { entityId: 0x37, index: { table: 0xf9c }, maxParams: 1 },
            /* the same file's `EntityBlueFlameTable`: `D_80180F9C[params]` too */
            { entityId: 0x36, index: { table: 0xf9c, length: 4 } },
            /* `nz0/e_life_max_tank.c`, `nz0/e_nz0_room2.c` */
            { entityId: 0x35, index: { table: 0xf4c } },
            { entityId: 0x34, index: { table: 0xf10 } },
        ] },
    { stageDir: 'NZ1', base: 0x108, prizeOff: 0x111c, prizeCount: 12, life: [10], heart: [11], items: [0, 1, 3, 4, 5, 6, 7, 8, 9], spawners: URN28_JUG29 },
    { stageDir: 'RNO0', base: 0x138, prizeOff: 0x0f8c, prizeCount: 16, life: [3], heart: [4], items: [0, 1, 2, 5, 6, 7, 8, 9, 10, 11], spawners: [] },
    { stageDir: 'RNO1', base: 0x158, prizeOff: 0x0ae4, prizeCount: 16, life: [3], heart: [0], items: [1, 2, 4, 5, 6, 7], spawners: URN_AND_JUG },
    { stageDir: 'RNO2', base: 0x178, prizeOff: 0x0d40, prizeCount: 12, life: [8], heart: [11], items: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10],
        /* `rno2/e_breakable.c`: busts, urns and jugs by params */
        spawners: [...URN_AND_JUG, breakable(BUST, 'low9')] },
    { stageDir: 'RNO3', base: 0x198, prizeOff: 0x0f10, prizeCount: 19, life: [8], heart: [3], items: [0, 1, 2, 4, 5, 6, 7, 9],
        /* `e_stairway.h`: in the second castle the stair's piece drops its params */
        spawners: [{ entityId: 0x45, index: 'params' }] },
    { stageDir: 'RNO4', base: 0x1b8, prizeOff: 0x1620, prizeCount: 32, life: [6, 12], heart: [7, 15],
        items: [0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26], spawners: URN_JUG29 },
    { stageDir: 'RLIB', base: 0x1d8, prizeOff: 0x0bc8, prizeCount: 18, life: [], heart: [], items: [0, 1, 2, 3, 4, 5, 6, 7, 8],
        /* `rlib/e_candle_table.c`: pickup 6 */
        spawners: [...BUST_URN_JUG3, { entityId: 0x29, index: 6 }] },
    { stageDir: 'RCAT', base: 0x1f8, prizeOff: 0x13c8, prizeCount: 32, life: [9, 16], heart: [10, 15],
        items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 17],
        /* `rcat/e_secrets.c` `EntitySecretWall`: the wall behind Firebrand, pickup 1; behind the Elixir, 8 */
        spawners: [...BUST_URN_JUG3, secretWall(0x2e, 1, 8)] },
    { stageDir: 'RDAI', base: 0x218, prizeOff: 0x0d2c, prizeCount: 21, life: [12], heart: [5, 17],
        items: [2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16], spawners: URN_AND_JUG },
    { stageDir: 'RCHI', base: 0x238, prizeOff: 0x07cc, prizeCount: 15, life: [], heart: [], items: [0, 1, 2, 3, 4, 6, 7],
        /* `rchi/e_breakable_wall.c`: pickup 3 behind the wall */
        spawners: [{ entityId: 0x20, index: 3 }] },
    { stageDir: 'RARE', base: 0x278, prizeOff: 0x0a3c, prizeCount: 16, life: [6], heart: [5, 7], items: [0, 1, 2, 3, 4], spawners: URN28_JUG29 },
    { stageDir: 'RTOP', base: 0x298, prizeOff: 0x07c8, prizeCount: 32, life: [5, 7, 9], heart: [6, 8, 10],
        items: [0, 1, 2, 4, 11, 17, 18, 19, 20, 21, 22, 23, 24],
        /* `rtop/e_breakable_wall.c`: pickup 1 for params 0, else 0 */
        spawners: [...URN_AND_JUG, breakable(BUST, 'low9'), secretWall(0x1b, 1, 0)] },
    { stageDir: 'RNZ0', base: 0x2b8, prizeOff: 0x0cc8, prizeCount: 16, life: [2], heart: [1], items: [3, 4, 5, 6, 7, 8, 9],
        /* `rnz0/e_blue_flame_table.c` (the container and the table), `e_life_max_tank.c`, `e_globe_table.c`: each drops its params */
        spawners: [
            { entityId: 0x2a, index: 'params' },
            { entityId: 0x29, index: 'params' },
            { entityId: 0x28, index: 'params' },
            { entityId: 0x27, index: 'params' },
        ] },
    { stageDir: 'RNZ1', base: 0x2d8, prizeOff: 0x0ec8, prizeCount: 12, life: [9], heart: [10], items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 11],
        /* `rnz1/e_breakable.c`: an urn or a jug drops pickup 0 */
        spawners: [breakable(URN, 0), breakable(JUG, 0)] },
];

export type SotnPickupKind = 'life' | 'heart' | 'item';

/** The stage a pickup is listed under. */
function getPickupStage(p: { readonly stageDir: string }): SotnPickupStage {
    const stage = SOTN_PICKUP_STAGES.find(s => s.stageDir === p.stageDir);
    if (!stage) throw new Error(`no pickup stage ${p.stageDir}`);
    return stage;
}

/** A pickup's bit: its byte in the flag set and the bit in it. */
export function pickupBit(stage: Pick<SotnPickupStage, 'base'>, index: number): { byte: number; mask: number } {
    const bit = stage.base + index;
    const byte = bit >> 3;
    if (index < 0 || byte >= SOTN_PICKUP_FLAG_BYTES)
        throw new RangeError(`pickup ${index} at bit 0x${bit.toString(16)} outside g_CastleFlags[0x100..0x15F]`);
    return { byte, mask: 1 << (bit & 7) };
}

/** The player has taken the pickup: the game's bit for it is set. */
export function pickupTaken(stage: Pick<SotnPickupStage, 'base'>, index: number): Condition {
    const { byte, mask } = pickupBit(stage, index);
    return { bit: { set: SOTN_PICKUP_SET, index: byte, mask } };
}

/** A pickup's id in the lists, on its pin and in a checklist: its bit, which no two share. */
export const pickupId = (stage: Pick<SotnPickupStage, 'base'>, index: number): string =>
    `pickup_${(stage.base + index).toString(16)}`;

const ZONE_OF_STAGE = new Map<string, SotnZoneSpec>(
    SOTN_ZONES.flatMap(z => [z.stageDir, ...(z.extraStageDirs ?? [])].map(dir => [dir, z] as const)),
);

export function getPickupZone(stageDir: string): SotnZoneSpec {
    const zone = ZONE_OF_STAGE.get(stageDir);
    if (!zone) throw new Error(`no Castlevania: SotN zone holds stage ${stageDir}`);
    return zone;
}

/** The stage whose lists a stage's pickups are in: its own, or the version it shares bits with. */
function listsOf(stage: SotnPickupStage): SotnPickupStage {
    if (stage.sameBitsAs === undefined) return stage;
    return getPickupStage({ stageDir: stage.sameBitsAs });
}

export function kindOfPickup(stage: SotnPickupStage, index: number): SotnPickupKind | undefined {
    const lists = listsOf(stage);
    if (lists.life.includes(index)) return 'life';
    if (lists.heart.includes(index)) return 'heart';
    return lists.items.includes(index) ? 'item' : undefined;
}

/** The Max-Up counts a castle holds: what the live counters total against (SOTN-25). */
export function maxUpsIn(inverted: boolean): { life: number; heart: number; items: number } {
    const stages = SOTN_PICKUP_STAGES.filter(s => getPickupZone(s.stageDir).inverted === inverted);
    return {
        life: stages.reduce((n, s) => n + s.life.length, 0),
        heart: stages.reduce((n, s) => n + s.heart.length, 0),
        items: stages.reduce((n, s) => n + s.items.length, 0),
    };
}

/** How many of a kind the bits say are taken, in the castle's stages. */
export function countPickupsTaken(flags: Uint8Array, kind: SotnPickupKind): number {
    if (flags.length !== SOTN_PICKUP_FLAG_BYTES)
        throw new RangeError(`the pickups' flags are ${flags.length} bytes, not ${SOTN_PICKUP_FLAG_BYTES}`);
    let taken = 0;
    for (const stage of SOTN_PICKUP_STAGES)
        for (const index of stage[kind === 'item' ? 'items' : kind]) {
            const { byte, mask } = pickupBit(stage, index);
            if (((flags[byte] ?? 0) & mask) !== 0) taken++;
        }
    return taken;
}

const MAX_UP_NAMES: Record<Exclude<SotnPickupKind, 'item'>, string> = {
    life: 'Life Max Up',
    heart: 'Heart Max Up',
};

/*
 * A Max-Ups list (SOTN-25, SOTN-107): every Life or every Heart Max-Up the game keeps a bit for, in its
 * zone, named by the room it's in, ticked by that bit. The pin it opens is the one the zone's map
 * places from the disc (`pickup_<bit>`, `sotnPickupPins`).
 */
export function sotnMaxUpEntries(kind: keyof typeof SOTN_MAX_UP_SETS): CollectibleEntry[] {
    return SOTN_PICKUP_STAGES.flatMap(stage =>
        stage[kind].map(index => {
            const id = pickupId(stage, index);
            const place = MAX_UP_PLACES[id];
            guardNotNull(place, `no place in words for ${id}`);
            return { ...pickupEntry(stage, index, place.room, true), where: place.where };
        }),
    );
}

function pickupEntry(stage: SotnPickupStage, index: number, name: string, pinned: boolean): CollectibleEntry {
    const zone = getPickupZone(stage.stageDir);
    const reveal = placeReachedWhen(zone.id);
    const id = pickupId(stage, index);
    return {
        id,
        name,
        locationId: zone.id,
        locationName: zone.name,
        where: zone.name,
        collectedBy: pickupTaken(stage, index),
        ...(reveal ? { revealWhen: reveal } : {}),
        /* the second castle's pickups join the list when it opens, as its rooms do (SOTN-04) */
        ...(zone.inverted ? { when: SECOND_CASTLE_OPEN } : {}),
        ...(pinned ? { pinId: id } : {}),
    };
}

/** A pickup the disc gives: what it is, and where the stage's rooms put it. */
export interface SotnPickup {
    readonly stageDir: string;
    readonly index: number;
    readonly kind: SotnPickupKind;
    /** as the game names it: a Max-Up, or the equipment's own name */
    readonly name: string;
    readonly zoneId: string;
    readonly inverted: boolean;
    /** in castle pixels; none when it drops from something the extractor doesn't read */
    readonly places: ReadonlyArray<{ readonly castleX: number; readonly castleY: number }>;
}

function indexOf(rule: PickupIndexRule, params: number, table: (at: number, i: number) => number): number {
    if (rule === 'params') return params;
    if (rule === 'low9') return params & 0x1ff;
    if (rule === 'low8') return params & 0xff;
    if (typeof rule === 'number') return rule;
    if ('ifZero' in rule) return params === 0 ? rule.ifZero : rule.otherwise;
    /* a params past the table's end would read the next words as a pickup: a layout gone wrong */
    if (rule.length !== undefined && params >= rule.length)
        throw new RangeError(`params ${params} past the ${rule.length}-entry pickup table at 0x${rule.table.toString(16)}`);
    return table(rule.table, params);
}

function spawnerFits(s: SotnPickupSpawner, entityId: number, params: number): boolean {
    if (entityId !== s.entityId) return false;
    if (s.breakableType !== undefined && params >> BREAKABLE_TYPE_SHIFT !== s.breakableType) return false;
    if (s.maxParams !== undefined && params > s.maxParams) return false;
    return !(s.nonZero === true && (params & 0xff) === 0);
}

/** Each listed pickup of one stage and the places its rooms give it, from the stage's file. */
function stagePlaces(stage: SotnPickupStage, bin: Uint8Array): Map<number, Array<{ castleX: number; castleY: number; room: number }>> {
    const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const u16 = (at: number, what: string): number => {
        if (at < 0 || at + 2 > bin.length) throw new RangeError(`${stage.stageDir} ${what} at 0x${at.toString(16)} outside its file`);
        return view.getUint16(at, true);
    };
    const spawners: SotnPickupSpawner[] = [{ entityId: PERSISTENT_DROP_ENTITY, index: 'params' }, ...stage.spawners];
    const places = new Map<number, Array<{ castleX: number; castleY: number; room: number }>>();
    for (const e of readSotnLayoutEntities(bin, stage.stageDir)) {
        const spawner = spawners.find(s => spawnerFits(s, e.entityId, e.params));
        if (!spawner) continue;
        const index = indexOf(spawner.index, e.params, (at, i) => u16(at + i * 2, 'pickup table'));
        /* a placed pickup the game keeps no bit for is a rule or a read gone wrong */
        if (kindOfPickup(stage, index) === undefined)
            throw new RangeError(`${stage.stageDir} room ${e.roomIndex} drops pickup ${index}, which the game keeps no bit for`);
        const at = places.get(index) ?? [];
        /* one place a room: a table's three parts, or the same room in a stage's two versions */
        if (!at.some(p => p.room === e.roomIndex || (p.castleX === e.castleX && p.castleY === e.castleY)))
            at.push({ castleX: e.castleX, castleY: e.castleY, room: e.roomIndex });
        places.set(index, at);
    }
    return places;
}

/** What a prize id names, or throws on one the listed kind doesn't match. */
function nameOfPrize(stage: SotnPickupStage, index: number, kind: SotnPickupKind, prize: number, equipName: (id: number) => string): string {
    const what = `${stage.stageDir} pickup ${index} is prize 0x${prize.toString(16)}`;
    switch (kind) {
        case 'life':
            if (prize !== LIFE_VESSEL) throw new RangeError(`${what}, not a ${MAX_UP_NAMES.life}`);
            return MAX_UP_NAMES.life;
        case 'heart':
            if (prize !== HEART_VESSEL) throw new RangeError(`${what}, not a ${MAX_UP_NAMES.heart}`);
            return MAX_UP_NAMES.heart;
        case 'item':
            if (prize < EQUIP_PRIZE_BASE) throw new RangeError(`${what}, not equipment`);
            return equipName(prize - EQUIP_PRIZE_BASE);
    }
}

/**
 * Every listed pickup, read from the player's disc: what each is (`PrizeDrops`) and where its
 * stage's rooms put it. A stage's two versions (NO3 and NP3) share bits, so their places merge.
 */
export function findSotnPickups(read: SotnDiscFile, equipName: (id: number) => string): SotnPickup[] {
    const byId = new Map<string, SotnPickup & { places: Array<{ castleX: number; castleY: number }> }>();
    for (const stage of SOTN_PICKUP_STAGES) {
        const bin = read(`ST/${stage.stageDir}/${stage.stageDir}.BIN`);
        const end = stage.prizeOff + stage.prizeCount * 2;
        if (bin.length < end) throw new RangeError(`${stage.stageDir}.BIN truncated (${bin.length} < ${end})`);
        const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
        const zone = getPickupZone(stage.stageDir);
        const places = stagePlaces(stage, bin);
        const listed: Array<[SotnPickupKind, number]> = [
            ...stage.life.map((i): [SotnPickupKind, number] => ['life', i]),
            ...stage.heart.map((i): [SotnPickupKind, number] => ['heart', i]),
            ...stage.items.map((i): [SotnPickupKind, number] => ['item', i]),
        ];
        for (const [kind, index] of listed) {
            if (index >= stage.prizeCount) throw new RangeError(`${stage.stageDir} pickup ${index} past its ${stage.prizeCount} prizes`);
            const id = pickupId(stage, index);
            const found = (places.get(index) ?? []).map(p => ({ castleX: p.castleX, castleY: p.castleY }));
            const known = byId.get(id);
            if (known) {
                for (const p of found)
                    if (!known.places.some(q => q.castleX === p.castleX && q.castleY === p.castleY)) known.places.push(p);
                continue;
            }
            byId.set(id, {
                stageDir: stage.stageDir,
                index,
                kind,
                name: nameOfPrize(stage, index, kind, view.getUint16(stage.prizeOff + index * 2, true), equipName),
                zoneId: zone.id,
                inverted: zone.inverted,
                places: found,
            });
        }
        /* a stage sharing another's bits (NO3) lists nothing of its own: its places join that one's */
        if (stage.sameBitsAs === undefined) continue;
        for (const [index, at] of places) {
            const known = byId.get(pickupId(stage, index));
            if (!known) throw new RangeError(`${stage.stageDir} places pickup ${index} no stage lists`);
            for (const p of at)
                if (!known.places.some(q => q.castleX === p.castleX && q.castleY === p.castleY))
                    known.places.push({ castleX: p.castleX, castleY: p.castleY });
        }
    }
    return [...byId.values()];
}

/**
 * A zone's pickup pins: one at each place, ticked off by the game's bit (the map's collected
 * rule), kept back like a relic's until the game's own map shows its cell (SOTN-12, SPOILERS-12).
 */
export function sotnPickupPins(
    pickups: readonly SotnPickup[],
    zoneId: string,
    toWorld: (castleX: number, castleY: number) => Vec3,
): MapLandmark[] {
    return pickups
        .filter(p => p.zoneId === zoneId)
        .flatMap(p => {
            const stage = getPickupStage(p);
            const id = pickupId(stage, p.index);
            return p.places.map((at, n): MapLandmark => ({
                id: n === 0 ? id : `${id}_${n}`,
                label: p.name,
                world: toWorld(at.castleX, at.castleY),
                kind: 'poi',
                ...(p.kind === 'item' ? { category: PIN_CATEGORIES.items } : { category: PIN_CATEGORIES.maxUps }),
                collectedBy: pickupTaken(stage, p.index),
                area: p.zoneId,
                revealWhen: cellOnGameMap({
                    tileX: Math.floor(at.castleX / SOTN_CELL_PX),
                    tileY: Math.floor(at.castleY / SOTN_CELL_PX),
                    inverted: p.inverted,
                }),
            }));
        });
}

/** The room items file (SOTN-25): every fixed item that isn't a Max-Up, named from the disc. */
export function sotnPickupsFile(pickups: readonly SotnPickup[]): { [SOTN_PICKUP_ITEMS_KEY]: CollectibleEntry[] } {
    return {
        [SOTN_PICKUP_ITEMS_KEY]: pickups
            .filter(p => p.kind === 'item')
            .map(p => pickupEntry(getPickupStage(p), p.index, p.name, p.places.length > 0)),
    };
}
