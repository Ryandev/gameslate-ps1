import type { Bytes } from '@mabelguide/sdk';
import { BOF4_RECORD, BOF4_SAVE } from './addresses.js';

/*
 * What the masters look at, how many times each has given something, and which shapes a dragon can take: all of it counted by the
 * game itself, in what a save keeps.
 */
export const BOF4_FEATS = ['hits', 'hours', 'kinds', 'faeries', 'fishing', 'bag', 'combo', 'blow', 'level', 'fights'] as const;
export type Bof4Feat = (typeof BOF4_FEATS)[number];
export interface Bof4Deeds {
    readonly feats: Readonly<Record<Bof4Feat, number>>;
    /** How many of their gifts each master has given, in the game's order; after the last it is GAVE_ALL. */
    readonly gave: readonly number[];
    /** For each of the six shapes whether it can be taken. */
    readonly shapes: readonly boolean[];
}
const GAVE_ALL = 0xff;
export const bof4Gave = (gave: number, gifts: number): number => (gave === GAVE_ALL ? gifts : gave);

const bitsIn = (byte: number): number => Array.from({ length: 8 }, (_, bit) => (byte >> bit) & 1).reduce((a, b) => a + b, 0);
const each = (count: number, value: (i: number) => number): number => Array.from({ length: count }, (_, i) => value(i)).reduce((a, b) => a + b, 0);
/** What the story gives doesn't count. */
const BAG_LISTS = 4;

export function bof4DeedsIn(save: Bytes, hours: number, heldLists: readonly { readonly list: number }[]): Bof4Deeds {
    const { hits, kinds, kindBytes, faeries, fishing, combo, blow, fights, gave, masters, shapes } = BOF4_SAVE;
    return {
        feats: {
            hits: save.readUInt8(hits), hours, kinds: each(kindBytes, i => bitsIn(save.readUInt8(kinds + i))),
            faeries: each(faeries.count, i => (save.readUInt8(faeries.at + i * faeries.bytes) === 0 ? 0 : 1)),
            fishing: each(fishing.count, i => save.readUInt16LE(fishing.at + i * 2)),
            bag: heldLists.filter(({ list }) => list < BAG_LISTS).length,
            combo: save.readUInt32LE(combo), blow: save.readUInt32LE(blow), level: save.readUInt16LE(BOF4_SAVE.records + BOF4_RECORD.level), fights: save.readUInt32LE(fights),
        },
        gave: Array.from({ length: masters }, (_, i) => save.readUInt8(gave + i)),
        shapes: Array.from({ length: shapes.count }, (_, i) => (save.readUInt8(shapes.at + i * shapes.bytes) & 1) !== 0),
    };
}
