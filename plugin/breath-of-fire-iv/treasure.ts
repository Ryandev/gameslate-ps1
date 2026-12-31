import type { Condition } from '@mabelguide/sdk';
import { BOF4_LISTS, bof4Cells, bof4ListOf, type Bof4Program, type Bof4Spot } from './program.js';
import { BOF4_THERE, bof4Either, bof4GoneWhen, type Bof4There, type Bof4When } from './there.js';

/*
 * What can be picked up in a room: chests and bags, and things hidden at a spot one looks at. Each has a number, and the
 * game keeps a mark for it once it is taken.
 */
export const BOF4_CHESTS_SET = 'chests';
export const BOF4_FINDS_SET = 'finds';

/** One of the lists of what can be held (things, weapons, armor, the rest) with its number there, or zenny. */
export type Bof4Loot = { readonly list: number; readonly item: number; readonly count: number } | { readonly zenny: number };
export interface Bof4Treasure {
    readonly set: typeof BOF4_CHESTS_SET | typeof BOF4_FINDS_SET;
    readonly mark: number;
    readonly look: 'chest' | 'bag' | 'hidden';
    readonly at: Bof4Spot;
    /** Which of the section's floors. */
    readonly floor: number;
    readonly loot: Bof4Loot;
    readonly goneWhen: Condition | undefined;
}

const [ZENNY, NO_MARK, BAG, CELL] = [0xff, 0xff, 2, 256];

interface Chest extends Omit<Bof4Treasure, 'goneWhen'> {
    readonly when: Bof4When;
}
/** When a shape of the map's own stands for the chest: a scene then hands over what is in it. The first shape there is the shut one. */
function standsShut(program: Bof4Program, there: readonly Bof4There[], { x, z }: Bof4Spot): Bof4When {
    const cellAt = (at: number): number => Math.floor(program.u16(at) / CELL);
    return there.find(({ kind, at }) => kind === BOF4_THERE.figure && cellAt(at + 3) === x && cellAt(at + 7) === z)?.when ?? false;
}
/** The chests and bags. One that the list has for two answers is one chest. */
export function bof4ChestsOf(program: Bof4Program, there: readonly Bof4There[]): Bof4Treasure[] {
    const chests = new Map<number, Chest>();
    for (const { kind, at, when } of there) {
        if (kind !== BOF4_THERE.treasure) continue;
        const [mark, floor, x, z, list] = [program.u8(at + 1), program.u8(at + 2), program.u8(at + 3), program.u8(at + 4), program.u8(at + 6)];
        /* what lies about a clearing on the road has no mark, for the game makes it up each time */
        if (mark === NO_MARK) continue;
        chests.set(mark, {
            set: BOF4_CHESTS_SET, mark, floor, at: { x, z }, look: program.u8(at + 9) === BAG ? 'bag' : 'chest',
            loot: list === ZENNY ? { zenny: program.u16(at + 7) } : { list, item: program.u8(at + 7), count: program.u8(at + 8) },
            when: bof4Either(chests.get(mark)?.when ?? standsShut(program, there, { x, z }), when),
        });
    }
    return [...chests.values()].map(({ when, ...chest }) => ({ ...chest, goneWhen: bof4GoneWhen(when) }));
}

const [SPOT_BYTES, HOW, ZENNY_THERE] = [8, 0xf0, 0x10];
/** The spots of a floor that hold something. The others only say a line, or start something. */
export function bof4FindsOf(program: Bof4Program, header: number, section: number, floor: number): Bof4Treasure[] {
    const list = bof4ListOf(program, program.u32(header + BOF4_LISTS.spots), section + floor);
    const finds: Bof4Treasure[] = [];
    if (list === null) return finds;
    for (let at = list; program.has(at + SPOT_BYTES - 1) && program.u8(at + 1) !== NO_MARK; at += SPOT_BYTES) {
        const how = program.u8(at + 7);
        if ((how & HOW) !== 0 && (how & HOW) !== ZENNY_THERE) continue;
        const cells = bof4Cells({ x: program.u8(at), z: program.u8(at + 1) }, program.u8(at + 3), (program.u8(at + 2) & 0x80) !== 0);
        const middle = cells[cells.length >> 1];
        if (!middle) continue;
        finds.push({
            set: BOF4_FINDS_SET, mark: program.u8(at + 6), floor, at: middle, look: 'hidden', goneWhen: undefined,
            loot: (how & HOW) === ZENNY_THERE ? { zenny: program.u16(at + 4) } : { list: program.u8(at + 4), item: program.u8(at + 5), count: how & 0xf },
        });
    }
    return finds;
}

/** The game's own names of what can be held, from its list of them. */
export class Bof4Names {
    constructor(private readonly bytes: Uint8Array) {}

    private u16(at: number): number {
        return (this.bytes[at] ?? 0) | ((this.bytes[at + 1] ?? 0) << 8);
    }
    find(list: number, item: number): string | null {
        const table = this.u16(list * 4);
        const from = table + this.u16(table + item * 2);
        const end = this.bytes.indexOf(0, from);
        if (item * 2 >= this.u16(table) || end <= from) return null;
        return Array.from(this.bytes.subarray(from, end), letter => String.fromCharCode(letter)).join('');
    }
}
export function bof4LootName(names: Bof4Names, loot: Bof4Loot): string {
    if ('zenny' in loot) return `${loot.zenny} zenny`;
    const name = names.find(loot.list, loot.item) ?? 'something';
    return loot.count > 1 ? `${name} (${loot.count})` : name;
}
