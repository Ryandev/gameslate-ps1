import { guard } from '@mabelguide/sdk';
import { BOF4_HEADERS } from './addresses.js';
import { bof4MapOf } from './map-number.js';

/*
 * A piece of the game's program as it lies in memory: a map's own part says where its ways out lead, who and what is
 * there, and what happens.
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

/** What a map's lists begin with: where its ways out are, who and what is there, what can be looked at, and who is met by chance. */
export const BOF4_LISTS = { ways: 0, choices: 4, scripts: 12, there: 16, spots: 20, grounds: 0x2c, fights: 0x3c } as const;

/** The list a table in a map's program has for one of its sections; null when it has none. */
export function bof4ListOf(program: Bof4Program, table: number, section: number): number | null {
    if (!program.has(table + section * 4 + 3)) return null;
    const list = program.u32(table + section * 4);
    return program.has(list) ? list : null;
}

/** Cells side by side, to the right or down the map. */
export const bof4Cells = ({ x, z }: Bof4Spot, count: number, isDown: boolean): Bof4Spot[] =>
    Array.from({ length: count }, (_, i) => (isDown ? { x, z: z + i } : { x: x + i, z }));
