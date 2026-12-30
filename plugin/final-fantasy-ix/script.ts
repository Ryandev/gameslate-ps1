import { guard, guardNotNull } from '@mabelguide/sdk';
import { readFf9Name } from './text.js';

/*
 * What a place's own script says: its name, and each of its things with the orders they give. An order is a byte,
 * then what it is given; how many bytes that is goes by the order (`GIVEN`), and each may be a number or a sum to
 * work out. Only numbers are told here: a sum depends on the game as it is played.
 */
const [NAME_AT, NAME_BYTES, THINGS_AT, THING_BYTES] = [0x2c, 84, 0x80, 8];
const MORE_ORDERS = 0xff;
const GIVEN_LIST = `
- -2 -2 -2 - s w -1,1 -1,1 -1,1 - r - - - - 1,1,1 - 1,1,1 - 1,1,1 - 1,1 - 1,1 - 1,1 1 1 2,2 1,2,2,2,2 1,1,2
1,1,2 1 1 2,2 1 - 1 1 1,1,1,1 p 1,2 2 - - - 2,1 - - 1,1 2 2 2 1 1,1 1 1,1 1,1 1 1,2,2,2,2 1,1 1 1,1
2 - - 1 - - - 1 2,1 2,1 1,2 1,1,1 1,1,1 1 - 1 - 1,1 2 - 1 1 1,1 1 2,2,2 1,1,1,1 1,2,2,2 1,1 1,1,2,2 1,1,2,2 1,2,2 1,1
1,1 1,2 1,1 1,1,1 1,1 1,1,1 1,2 1,1 1 2 - 1,1,1 - - - 2,2,1,1 1,1 1,1,1 2 - - 1,1 2,2 2,2 - - 2 2 2,1 1 1 -
- 1,1 2,2 1 - 1 1,1,1,1 1,1 1,2,2,2 2,2,2,1 1,1 1,1 1,1,2 1 - 1,1,1,1 - 1 1,2,1,1,1,1,1 1 2,1,1 1,1,1,2 1,1,1,2 1 1 1 2,1 2,2 - - - 1,1,1,1
- 2,2,2 2,2,2 1,1,1,1 - 2,2 1 1 1 1 - - 2 1,2,2,2 2 - 2 - 1,2 1,1,2,2,2 2 1 2 - - 1,2 1,2 1,1,1 1 1,2 1 1,2,2
1,1 1,1 1,1 1,1 1,2 2,2 2,2,3 2,2,3,1 2,2,3,1,1 1,2,2,2,2 1,1 1,1 2 2 3 3 2 - - - 2,2,2 - - 1 1,1 1,1 1,1,1,2,2 1,1 - 1 1,2 1
- - 2,2,2,1 1 1,1,2,2,1 1 1,1 1,1 2,2,2 - - - 1,1,1,1,1,1 1,2,2 - 1 - 1,2 1,2 1,1 1,1 - 1 1 1,1,1 1,1,1 2 1 1,1 1,2 1,1,1,1,1 -
1,1 1,1 1,1 1,1 1,1 1,2 1,1 1,2,2 1,1 1,1 1,1 1,1 1,1 1,2 1,1 1,1,1
1,1,1 1,1`;
/** For each order: `-` before sizes that are always numbers, else each may be a sum; `s` `w` `r` `p` have shapes of their own. */
const GIVEN: readonly string[] = GIVEN_LIST.trim().split(/\s+/);

export const FF9_ORDER = {
    sum: 0x05, place: 0x1d, region: 0x29, goToField: 0x2b, fight: 0x2a, playAs: 0x2c, randomFights: 0x3c, giveItem: 0x48, sheet: 0x5b, camera: 0x7e, groupFight: 0x8c, placeAt: 0xa1, goToWorld: 0xb6, giveGil: 0xce,
} as const;
/** The orders that go elsewhere: always, when the sum before is 0, when it isn't, and by a list of its values. */
export const FF9_GO = { always: 0x01, ifNot: 0x02, ifSo: 0x03, byValue: 0x06, byRange: 0x0b } as const;
/** The tokens of a sum that matter here. */
const SUM = { end: 0x7f, number: 0x7d, long: 0x7e, assign: 0x2c, savedBit: 0xe4 } as const;
const SUM_BYTES: ReadonlyMap<number, number> = new Map([[0x29, 1], [0x5f, 1], [0x78, 2], [0x79, 1], [0x7a, 1], [0x7d, 2], [0x7e, 4]]);

export interface Ff9Order {
    readonly order: number;
    /** What it is given, null for a sum. For a region: x, z of each corner in turn. */
    readonly given: ReadonlyArray<number | null>;
    /** For a sum on its own: the mark it sets in the save, if that is what it does. */
    readonly marks?: number;
    /** For a sum on its own: its bytes, for whoever knows what to look for. */
    readonly sum?: Uint8Array;
    /** Where in its part it starts, and where it may go on: for a list, by each value, the last for all others. */
    readonly at: number;
    readonly goes?: ReadonlyArray<{ readonly value: number | null; readonly to: number }>;
}
export interface Ff9Thing {
    readonly entry: number;
    /** 0 is orders alone, 1 a stretch of ground that something happens on, 2 something with a body. */
    readonly kind: number;
    readonly parts: ReadonlyArray<{ readonly tag: number; readonly orders: readonly Ff9Order[] }>;
}
export interface Ff9Script {
    /** As the disc has it; null when it has none we can read. */
    readonly name: string | null;
    readonly things: readonly Ff9Thing[];
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** What the makers called the few places that only play a film: no name for a player. */
const MAKERS_OWN = /^[a-z]|FMV/;

export function readFf9PlaceName(script: Uint8Array): string | null {
    const name = readFf9Name(script.subarray(NAME_AT, NAME_AT + NAME_BYTES));
    return name === null || MAKERS_OWN.test(name) ? null : name;
}

/** One part's orders, read from its first byte to its last. */
class Reader {
    private at = 0;
    private readonly view: DataView;

    constructor(private readonly code: Uint8Array) {
        this.view = viewOf(code);
    }

    private byte(): number {
        guard(this.at < this.code.length, 'an order runs past its part');
        return this.view.getUint8(this.at++);
    }

    private number(bytes: number): number {
        const [low, rest] = [this.byte(), bytes > 1 ? this.byte() : 0];
        const word = low | (rest << 8);
        if (bytes === 3) return word | (this.byte() << 16);
        return bytes === 2 ? (word << 16) >> 16 : word;
    }

    /** A sum, passed over; told only when it does nothing but set one mark of the save. */
    private sum(): number | undefined {
        const start = this.at;
        for (let token = this.byte(); token !== SUM.end; token = this.byte()) {
            this.at += token >= 0xe0 ? 2 : token >= 0xc0 ? 1 : (SUM_BYTES.get(token) ?? 0);
        }
        const [first, low, high, second, one, zero, third] = this.code.subarray(start, this.at);
        const isMark = this.at - start === 8 && first === SUM.savedBit && second === SUM.number && one === 1 && zero === 0 && third === SUM.assign;
        return isMark ? (low ?? 0) | ((high ?? 0) << 8) : undefined;
    }

    private given(sizes: readonly number[]): (number | null)[] {
        const sums = this.byte();
        return sizes.map((size, i) => {
            if (((sums >> i) & 1) === 0) return this.number(size);
            this.sum();
            return null;
        });
    }

    /** The ways on of a list of values, each counted from a byte the order has its own rule for. */
    private ways(order: number): Ff9Order['goes'] {
        const start = this.at;
        const ways = this.byte();
        if (order === FF9_GO.byValue) {
            const from = start + 3;
            const other = from + this.number(2);
            return [...Array.from({ length: ways }, () => ({ value: this.number(2), to: from + this.number(2) })), { value: null, to: other }];
        }
        const [first, other] = [this.number(2), start + this.number(2)];
        return [...Array.from({ length: ways }, (_, i) => ({ value: first + i, to: start + this.number(2) })), { value: null, to: other }];
    }

    private next(): Ff9Order {
        const at = this.at;
        return { at, ...this.order() };
    }

    private order(): Omit<Ff9Order, 'at'> {
        let order = this.byte();
        if (order === MORE_ORDERS) order = 0x100 + this.byte();
        const shape = GIVEN[order];
        guardNotNull(shape, `order ${order} isn’t one of the game’s`);
        if (shape === 's') {
            const from = this.at;
            const marks = this.sum();
            return { order, given: [], sum: this.code.subarray(from, this.at), ...(marks === undefined ? {} : { marks }) };
        }
        if (shape === 'w' || shape === 'r') return { order, given: [], goes: this.ways(order) };
        if (order === FF9_GO.always || order === FF9_GO.ifNot || order === FF9_GO.ifSo) {
            const far = this.number(2);
            return { order, given: [far], goes: [{ value: null, to: this.at + far }] };
        }
        if (shape === 'p') {
            const sums = this.byte();
            const corners = this.byte();
            guard(sums === 0, 'a stretch of ground whose corners are sums');
            return { order, given: Array.from({ length: 2 * corners }, () => this.number(2)) };
        }
        if (shape === '-') return { order, given: [] };
        if (shape.startsWith('-')) return { order, given: shape.slice(1).split(',').map(size => this.number(Number(size))) };
        return { order, given: this.given(shape.split(',').map(Number)) };
    }

    orders(): Ff9Order[] {
        const orders: Ff9Order[] = [];
        while (this.at < this.code.length) orders.push(this.next());
        return orders;
    }
}

function thingAt(bytes: Uint8Array, entry: number): Ff9Thing {
    const [kind = 0, count = 0] = bytes;
    const view = viewOf(bytes);
    const starts = Array.from({ length: count }, (_, i) => ({ tag: view.getUint16(2 + 4 * i, true), from: 2 + view.getUint16(4 + 4 * i, true) }));
    return {
        entry,
        kind,
        parts: starts.map(({ tag, from }, i) => {
            const to = starts[i + 1]?.from ?? bytes.length;
            guard(from <= to && to <= bytes.length, () => `part ${i} of thing ${entry} lies at ${from} to ${to} of ${bytes.length}`);
            return { tag, orders: new Reader(bytes.subarray(from, to)).orders() };
        }),
    };
}

export function readFf9Script(bytes: Uint8Array): Ff9Script {
    guard(bytes.length >= THINGS_AT && bytes[0] === 0x45 && bytes[1] === 0x56, 'a place’s script doesn’t begin as one');
    const view = viewOf(bytes);
    const things = Array.from({ length: view.getUint8(3) }, (_, entry) => {
        const at = THINGS_AT + THING_BYTES * entry;
        const [from, size] = [THINGS_AT + view.getUint16(at, true), view.getUint16(at + 2, true)];
        guard(from + size <= bytes.length, () => `thing ${entry} runs past its script`);
        return size === 0 ? [] : [thingAt(bytes.subarray(from, from + size), entry)];
    });
    return { name: readFf9PlaceName(bytes), things: things.flat() };
}
