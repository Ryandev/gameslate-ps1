import type { CatalogueCounter, Condition } from '@mabelguide/sdk';
import { SOTN_CASTLE_FLAG, SOTN_NAME_CARD_FLAG } from './addresses.js';
import { inSecondCastle } from './items.js';

/*
 * How far into the story the save is, from the castle's own flags (`g_CastleFlags`), and the
 * totals that depend on it: until the second castle opens, relics and rooms count against the
 * first castle alone, so no total tells of a second one.
 */

/** Cells the first castle's map counts (the game's own divisor: sotn-decomp `save_mgr.h`, `select.c`). */
export const SOTN_FIRST_CASTLE_ROOMS = 942;
/**
 * Both castles' cells, the game's highest figure (200.6% of the first's). The second castle has six
 * more than the first: the squares the game paints onto its map (`second-castle-map.ts`).
 */
export const SOTN_BOTH_CASTLES_ROOMS = 1890;

/**
 * The cells the first castle's map draws past the 942 its game counts, and the second's past its own:
 * the rooms under the entrance's trap door, which nobody can enter (`sealed-rooms.ts`, SOTN-77).
 */
const SOTN_TRAP_DOOR_CELLS = 3;

/** How many cells of a zone its castle's map draws and nobody can enter. */
export const sealedCellsOf = (zoneId: string): number =>
    zoneId === 'castle-entrance' || zoneId === 'reverse-entrance' ? SOTN_TRAP_DOOR_CELLS : 0;

/** The state flag a zone's name card sets, shown the first time the player walks in. */
export const zoneSeenFlag = (zoneId: string): string => `seen_${zoneId}`;

export const SECOND_CASTLE_OPEN: Condition = { flag: 'invertedCastleUnlocked' };

/*
 * A place's quests, steps and rooms are safe to name once it's reached (SPOILERS-06): a
 * first-castle zone by the name card it shows on the first visit, the Castle Entrance by the first
 * room counted (his way in, where no room places the card; the prologue counts none,
 * `func_800F2014`), Castle Center by its floor opening, the Warp Rooms by the first one entered, and the second castle's by that castle
 * opening (SOTN-03). The prologue is always named.
 */
export function placeReachedWhen(locationId: string): Condition | undefined {
    if (inSecondCastle(locationId)) return SECOND_CASTLE_OPEN;
    if (locationId === 'castle-entrance') return { counter: 'roomsExplored', gte: 1 };
    if (locationId === 'center-cube') return { flag: 'cenOpen' };
    if (locationId === 'castle-warp') return { flag: 'warpRoomsEntered' };
    return SOTN_NAME_CARD_FLAG[locationId] !== undefined
        ? { flag: zoneSeenFlag(locationId) }
        : undefined;
}

/** Each story byte as a flag named for it, and each name card as `seen_<zone>`. */
export function castleFlagsToState(bytes: Uint8Array): Record<string, boolean> {
    const flags: Record<string, boolean> = {};
    for (const [name, index] of Object.entries(SOTN_CASTLE_FLAG))
        flags[name] = readByte(bytes, index) !== 0;
    for (const [zone, index] of Object.entries(SOTN_NAME_CARD_FLAG))
        flags[zoneSeenFlag(zone)] = readByte(bytes, index) !== 0;
    return flags;
}

function readByte(bytes: Uint8Array, index: number): number {
    const value = bytes[index];
    if (value === undefined) throw new RangeError(`g_CastleFlags[0x${index.toString(16)}] outside the read`);
    return value;
}

/** Tenths of a percent in a whole castle: the game's map figure counts in tenths. */
const TENTHS_IN_WHOLE = 1000;

/**
 * The game's own percentage as a count of tenths, truncated as its file screen does
 * (sotn-decomp `st/sel/select.c`: `rooms * 1000 / 942`, then the tenths digit apart): 30 rooms
 * are 31 tenths, 3.1%, where rounding would show 3.2%.
 */
export function roomsToTenthsOfPercent(rooms: number): number {
    return Math.floor((rooms * TENTHS_IN_WHOLE) / SOTN_FIRST_CASTLE_ROOMS);
}

/** The flag set holding the Enemy List's bits, `g_CastleFlags[0x190..0x1A2]` (SOTN-23). */
export const SOTN_ENEMY_LIST_SET = 'enemyList';

/** The flag set holding each Enemy List entry's rare-drop bit, `g_CastleFlags[0x1B0..0x1C2]` (SOTN-37). */
export const SOTN_RARE_DROP_SET = 'rareDrops';

/** The rooms checklist Rooms Explored, Rooms Explored Here and the map figure open (SOTN-22). */
export const SOTN_ROOMS_SET = 'castle_rooms';

/** The map figure: tenths of a percent, shown to one decimal as the game shows it (SOTN-06). */
export const SOTN_MAP_COVERAGE_COUNTER = {
    id: 'mapCoverage',
    label: 'Castle Coverage',
    format: 'percent',
    max: TENTHS_IN_WHOLE,
    decimals: 1,
    opens: { checklist: SOTN_ROOMS_SET },
} as const satisfies CatalogueCounter;
