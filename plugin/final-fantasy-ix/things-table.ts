import { guard } from '@mabelguide/sdk';

/* The boot program's own table of things: who can wear each, what it teaches, and its sign in the menu. */
/** What stands right before it. */
const BEFORE_TABLE = [0xfd, 0xe3, 0x00, 0x60, 0xff, 0xff, 0xc0, 0x60];
const ROW = { bytes: 18, wearers: 6, icon: 8, colours: 9, teaches: 12, abilities: 3 } as const;

function tableAt(boot: Uint8Array): number {
    for (let at = 0; at + BEFORE_TABLE.length <= boot.length; at += 4) if (BEFORE_TABLE.every((byte, i) => boot[at + i] === byte)) return at + BEFORE_TABLE.length;
    throw new Error('the boot program has no table of things');
}

export interface Ff9ThingRow {
    /** A bit for each person who can wear it. */
    readonly wearers: number;
    readonly icon: number;
    /** Which row of colours its sign is drawn in. */
    readonly colours: number;
    /** The abilities it teaches, by number from 1. */
    readonly teaches: readonly number[];
}
let last: { readonly boot: Uint8Array; readonly at: number } | null = null;
export function ff9ThingRow(boot: Uint8Array, thing: number): Ff9ThingRow {
    if (last?.boot !== boot) last = { boot, at: tableAt(boot) };
    const row = boot.subarray(last.at + ROW.bytes * thing, last.at + ROW.bytes * (thing + 1));
    guard(row.length === ROW.bytes, () => `the table of things ends before number ${thing}`);
    return {
        wearers: (row[ROW.wearers] ?? 0) | ((row[ROW.wearers + 1] ?? 0) << 8),
        icon: row[ROW.icon] ?? 0,
        colours: row[ROW.colours] ?? 0,
        teaches: [...row.subarray(ROW.teaches, ROW.teaches + ROW.abilities)].filter(n => n !== 0),
    };
}
