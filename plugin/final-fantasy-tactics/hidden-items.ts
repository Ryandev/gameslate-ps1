import type { Condition, MapLandmark } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import {
    FFT_BATTLE_MOVE_FIND_OFF,
    FFT_ITEM_TABLE_COUNT,
    FFT_MOVE_FIND_ENTRY_COUNT,
    FFT_MOVE_FIND_ENTRY_STRIDE,
} from './addresses.js';
import { FFT_LEGENDARY_ARMS } from './items.js';
import { fftGridTileToWorld } from './map.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { readFftTextSection } from './terrain.js';

/*
 * The items buried on the battlefields, which only a unit with Move-Find Item turns up. Where they
 * are and what they hold is read from the player's disc (`g_move_find_map_data` in `BATTLE.BIN`);
 * the save's own bits (`g_item_location_flags`) tick them.
 */

/** The save's found bits: a byte for two battlefields, the even one's four tiles from the top bit. */
export const FFT_HIDDEN_ITEMS_SET = 'hiddenItems';

export const FFT_BATTLE_MAP_COUNT = 119;
const ITEM_NAMES_SECTION = 7;

/* move_find_entry_t.flags */
const TRAPS: ReadonlyArray<readonly [number, string]> = [
    [0x01, 'Degenerator'],
    [0x02, 'Deathtrap'],
    [0x04, 'Sleeping Gas'],
    [0x08, 'Steel Needle'],
];
const FLAG_NO_TRAP = 0x10;
const FLAG_NO_ITEM = 0x20;
const FLAG_UPPER_LEVEL = 0x80;

export interface FftHiddenItem {
    /** Its place among the battlefield's four, which is its found bit. */
    readonly index: number;
    readonly x: number;
    readonly y: number;
    readonly rareItemId: number;
    readonly commonItemId: number;
    readonly trap: string | null;
}

function trapOf(flags: number): string | null {
    if ((flags & FLAG_NO_TRAP) !== 0) return null;
    return TRAPS.find(([bit]) => (flags & bit) !== 0)?.[1] ?? null;
}

function isPadding(record: Uint8Array): boolean {
    return record.every((byte, i) => byte === record[i % FFT_MOVE_FIND_ENTRY_STRIDE]);
}

/** One battlefield's four entries (`move_find_map_data_t`); on a shared tile the game takes the first. */
export function parseFftHiddenItems(record: Uint8Array): FftHiddenItem[] {
    const entries = Array.from({ length: FFT_MOVE_FIND_ENTRY_COUNT }, (_, index) => {
        const off = index * FFT_MOVE_FIND_ENTRY_STRIDE;
        const [tile, flags, rareItemId, commonItemId] = record.subarray(off, off + 4);
        if (
            tile === undefined ||
            flags === undefined ||
            rareItemId === undefined ||
            commonItemId === undefined
        ) {
            throw new RangeError(`Move-Find record truncated at entry ${index}`);
        }
        const tileKey = (tile << 8) | (flags & FLAG_UPPER_LEVEL);
        return { index, tileKey, x: tile >> 4, y: tile & 0x0f, flags, rareItemId, commonItemId };
    });
    /* One entry four times over is padding: it also fills the numbers that have no battlefield */
    if (isPadding(record)) return [];
    return entries
        .filter(e => entries.findIndex(other => other.tileKey === e.tileKey) === e.index)
        .filter(e => (e.flags & FLAG_NO_ITEM) === 0 && e.rareItemId + e.commonItemId > 0)
        .map(({ flags, tileKey: _tile, ...item }) => ({ ...item, trap: trapOf(flags) }));
}

/** Every battlefield's hidden items, by `MAP###`. */
export function readFftHiddenItems(disc: PsxDisc): ReadonlyMap<number, readonly FftHiddenItem[]> {
    const stride = FFT_MOVE_FIND_ENTRY_COUNT * FFT_MOVE_FIND_ENTRY_STRIDE;
    const length = (FFT_BATTLE_MAP_COUNT + 1) * stride;
    const entry = disc.findFile('BATTLE.BIN');
    if (!entry || entry.size < FFT_BATTLE_MOVE_FIND_OFF + length) {
        throw new Error('BATTLE.BIN missing or truncated on Final Fantasy Tactics disc');
    }
    const table = disc.readRange(entry.lba, length, FFT_BATTLE_MOVE_FIND_OFF);
    return new Map(
        Array.from({ length: FFT_BATTLE_MAP_COUNT }, (_, i) => i + 1).map(mapId => [
            mapId,
            parseFftHiddenItems(table.subarray(mapId * stride, (mapId + 1) * stride)),
        ]),
    );
}

export function readFftItemNames(disc: PsxDisc): string[] {
    return readFftTextSection(disc, ITEM_NAMES_SECTION, FFT_ITEM_TABLE_COUNT);
}

export function fftHiddenItemFound(mapId: number, index: number): Condition {
    const tile = (mapId & 1) * FFT_MOVE_FIND_ENTRY_COUNT + index;
    return { bit: { set: FFT_HIDDEN_ITEMS_SET, index: mapId >> 1, mask: 0x80 >> tile } };
}

function holds(item: FftHiddenItem, itemNames: readonly string[]): string {
    const nameOf = (id: number): string => {
        /* The disc calls the strong Javelin and Escutcheon by the plain ones' names */
        const name = FFT_LEGENDARY_ARMS.find(a => a.itemId === id)?.label ?? itemNames[id];
        if (!name) throw new RangeError(`the disc names no item ${id}`);
        return name;
    };
    const rare = nameOf(item.rareItemId);
    const common = nameOf(item.commonItemId);
    const what =
        rare === common ? rare : `${rare} (likelier the lower the unit's Brave) or ${common}`;
    const trap =
        item.trap === null
            ? ''
            : ` The ${item.trap} trap goes off for any other unit, and for every unit once the item is found.`;
    return `Holds ${what}, once, for a unit with Move-Find Item that ends its move here.${trap}`;
}

/** The pins of one battlefield: where something is buried, with what it is kept back until found. */
export function fftHiddenItemPins(
    mapId: number,
    items: readonly FftHiddenItem[],
    itemNames: readonly string[],
): MapLandmark[] {
    return items.map(item => {
        const found = fftHiddenItemFound(mapId, item.index);
        return {
            id: `m${mapId}_hidden_${item.index}`,
            label: 'Hidden item',
            world: fftGridTileToWorld(item.x, item.y),
            kind: 'poi',
            category: PIN_CATEGORIES.hiddenItems,
            collectedBy: found,
            context: holds(item, itemNames),
            contextRevealWhen: found,
        };
    });
}
