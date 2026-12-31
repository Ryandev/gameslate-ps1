import { guard } from '@mabelguide/sdk';
import { BOF4_HEADERS } from './addresses.js';

/*
 * A piece of the game's program as it lies in memory: a map's own part says where its ways out lead, who and what is
 * there, and what happens. A map's number says which kind it is by one bit, and its file by the rest.
 */
export class Bof4Program {
    private readonly view: DataView;

    constructor(readonly name: string, private readonly bytes: Uint8Array, readonly base: number) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    has(address: number): boolean {
        return address >= this.base && address < this.base + this.bytes.length;
    }
    private at(address: number): number {
        guard(this.has(address), () => `${this.name}: ${address.toString(16)} is outside it`);
        return address - this.base;
    }
    u8(address: number): number {
        return this.view.getUint8(this.at(address));
    }
    u16(address: number): number {
        return this.view.getUint16(this.at(address), true);
    }
    s16(address: number): number {
        return this.view.getInt16(this.at(address), true);
    }
    u32(address: number): number {
        return this.view.getUint32(this.at(address), true);
    }
}

export type Bof4MapKind = keyof typeof BOF4_HEADERS;
const KIND_BITS = { M: 0x1000, E: 0x800, D: 0x400, S: 0x200 } as const;
const KINDS = ['M', 'E', 'D', 'S'] as const satisfies readonly Bof4MapKind[];
const NUMBER = 0x1ff;

/** A map's kind and number from the game's own number for it; null for the few that are no map. */
export function bof4MapOf(id: number): { kind: Bof4MapKind; number: number } | null {
    const kind = KINDS.find(k => (id & ~NUMBER) === KIND_BITS[k]);
    return kind === undefined ? null : { kind, number: id & NUMBER };
}
export const bof4MapId = (kind: Bof4MapKind, number: number): number => KIND_BITS[kind] | number;
/** As the disc has it: `M000`. */
export const bof4MapName = (id: number): string | null => {
    const map = bof4MapOf(id);
    return map && `${map.kind}${String(map.number).padStart(3, '0')}`;
};

/** Where a map's program has its lists: a table of addresses. */
export function bof4Header(game: Bof4Program, id: number): number | null {
    const map = bof4MapOf(id);
    return map && game.u32(BOF4_HEADERS[map.kind] + map.number * 4);
}

/** A place in a map, in cells: a whole number is the middle of one. */
export interface Bof4Spot {
    readonly x: number;
    readonly z: number;
}

/** What a map's lists begin with: where its ways out are, who and what is there, and what can be looked at. */
export const BOF4_LISTS = { ways: 0, choices: 4, there: 16, spots: 20 } as const;

/** The list a table in a map's program has for one of its sections; null when it has none. */
export function bof4ListOf(program: Bof4Program, table: number, section: number): number | null {
    if (!program.has(table + section * 4 + 3)) return null;
    const list = program.u32(table + section * 4);
    return program.has(list) ? list : null;
}

/** Cells side by side, to the right or down the map. */
export const bof4Cells = ({ x, z }: Bof4Spot, count: number, isDown: boolean): Bof4Spot[] =>
    Array.from({ length: count }, (_, i) => (isDown ? { x, z: z + i } : { x: x + i, z }));
