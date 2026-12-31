import type { Condition } from '@mabelguide/sdk';
import type { Bof4Program, Bof4Spot } from './program.js';
import { bof4Either, bof4GoneWhen, bof4StandsAt, BOF4_THERE, type Bof4There, type Bof4When } from './there.js';
import type { Bof4Names } from './treasure.js';

/*
 * Who sells, who swaps for fish and who keeps an inn, by a map's own list, and what they have, by the game's two lists of
 * stock. All of it is read on the player's PC.
 */
export type Bof4Trade = 'shop' | 'inn' | 'fish';
export interface Bof4Given {
    readonly list: number;
    readonly item: number;
}
export interface Bof4Keeper {
    readonly trade: Bof4Trade;
    readonly at: Bof4Spot;
    /** What they have, in the disc's own names; an innkeeper has nothing to list. */
    readonly has: readonly string[];
    /** The same, by their lists and their numbers there. */
    readonly gives: readonly Bof4Given[];
    readonly goneWhen: Condition | undefined;
}
/** Where the two lists of stock lie, each in a part of the program that is there only while one trades. */
export const BOF4_STOCK = {
    shops: { path: 'BIN/SYSTEM/SHOP.EMI', at: 0x801af9a8, count: 41, bytes: 32 },
    fish: { path: 'BIN/SYSTEM/MSHOP.EMI', at: 0x801aeed8, count: 7, bytes: 64 },
} as const;
export interface Bof4Stock {
    readonly shops: Bof4Program;
    readonly fish: Bof4Program;
}
const TRADES: ReadonlyMap<number, Bof4Trade> = new Map([[BOF4_THERE.seller, 'shop'], [BOF4_THERE.innkeeper, 'inn'], [BOF4_THERE.fishTrader, 'fish']]);
/** Which list of stock is theirs. */
const STOCK_AT = 12;

const nameOf = (names: Bof4Names, list: number, item: number): string => names.find(list, item)?.trim() ?? 'something';

/** How many, a byte that is always 0, then what each is. */
function soldIn(shops: Bof4Program, shop: number): Bof4Given[] {
    const from = BOF4_STOCK.shops.at + shop * BOF4_STOCK.shops.bytes;
    return Array.from({ length: shops.u8(from) }, (_, i) => ({ list: shops.u8(from + 3 + i * 2), item: shops.u8(from + 2 + i * 2) }));
}

const [SWAPS, SWAP_BYTES, FISH_KINDS, NO_FISH, FIRST_FISH, ITEMS] = [8, 8, 3, 0xff, 45, 0];
/** "A, B and C". */
const inWords = (all: readonly string[]): string => [all.slice(0, -1).join(', '), ...all.slice(-1)].filter(Boolean).join(' and ');
const swapAt = (trader: number, nth: number): number => BOF4_STOCK.fish.at + trader * BOF4_STOCK.fish.bytes + nth * SWAP_BYTES;
const swapsOf = (fish: Bof4Program, trader: number): Bof4Given[] => Array.from({ length: SWAPS }, (_, i) => ({ list: fish.u8(swapAt(trader, i) + 1), item: fish.u8(swapAt(trader, i)) }));
function swappedBy(fish: Bof4Program, trader: number, names: Bof4Names): string[] {
    return Array.from({ length: SWAPS }, (_, i) => {
        const at = swapAt(trader, i);
        const asks = Array.from({ length: FISH_KINDS }, (__, k) => ({ kind: fish.u8(at + 2 + k), count: fish.u8(at + 5 + k) })).filter(({ kind }) => kind !== NO_FISH);
        return `${nameOf(names, fish.u8(at + 1), fish.u8(at))} for ${inWords(asks.map(({ kind, count }) => `${count} ${nameOf(names, ITEMS, kind + FIRST_FISH)}`))}`;
    });
}

/** One who is in the list for several answers is one keeper, where they stand on the same spot with the same stock. */
export function bof4KeepersOf(program: Bof4Program, there: readonly Bof4There[], stock: Bof4Stock, names: Bof4Names): Bof4Keeper[] {
    const keepers = new Map<string, Omit<Bof4Keeper, 'goneWhen'> & { readonly when: Bof4When }>();
    for (const one of there) {
        const trade = TRADES.get(one.kind);
        const [at] = bof4StandsAt(program, one);
        if (trade === undefined || at === undefined) continue;
        const which = trade === 'inn' ? 0 : program.u8(one.at + STOCK_AT);
        const key = `${trade} ${at.x} ${at.z} ${which}`;
        const known = keepers.get(key);
        const gives = trade === 'shop' ? soldIn(stock.shops, which) : trade === 'fish' ? swapsOf(stock.fish, which) : [];
        const has = trade === 'shop' ? gives.map(({ list, item }) => nameOf(names, list, item)) : trade === 'fish' ? swappedBy(stock.fish, which, names) : [];
        keepers.set(key, { trade, at, has, gives, when: bof4Either(known?.when ?? false, one.when) });
    }
    return [...keepers.values()].map(({ when, ...keeper }) => ({ ...keeper, goneWhen: bof4GoneWhen(when) }));
}
