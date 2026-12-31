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

const [EXIT_BYTES, NO_MORE] = [12, 0xffff];
/** A place in a map, in cells: a whole number is the middle of one. */
export interface Bof4Spot {
    readonly x: number;
    readonly z: number;
}
export interface Bof4Exit {
    readonly map: number;
    readonly section: number;
    /** The cells one leaves by. */
    readonly cells: readonly Bof4Spot[];
    /** Where one arrives; null when the place's own program puts the party down. */
    readonly arrives: Bof4Spot | null;
}

/** The ways out of a section, as the map's own list has them. */
export function exitsOf(program: Bof4Program, header: number, section: number): Bof4Exit[] {
    const lists = program.u32(header);
    if (!program.has(lists)) return [];
    const list = program.u32(lists + section * 4);
    const exits: Bof4Exit[] = [];
    if (!program.has(list)) return exits;
    for (let at = list; program.u16(at) !== NO_MORE; at += EXIT_BYTES) {
        const isDown = (program.u8(at + 3) & 1) !== 0;
        const [x, z] = [program.u8(at + 4), program.u8(at + 5)];
        const [toX, toZ] = [program.s16(at + 6) / 256, program.s16(at + 8) / 256];
        exits.push({
            map: program.u16(at), section: program.u8(at + 2),
            cells: Array.from({ length: program.u8(at + 10) }, (_, i) => (isDown ? { x, z: z + i } : { x: x + i, z })),
            arrives: toX === 0 && toZ === 0 ? null : { x: toX, z: toZ },
        });
    }
    return exits;
}
