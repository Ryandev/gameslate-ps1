import { append, guard } from '@mabelguide/sdk';

/*
 * Unpacks a gzip member (RFC 1952, RFC 1951): the game's own programs lie packed on the disc, and
 * the sandbox the maps are built in has nothing that reads them.
 */
const LONGEST_CODE = 15;
/** Most codes are no longer than this. */
const FAST_BITS = 9;
const END_OF_BLOCK = 256;
const FIXED_LENGTHS = [...Array<number>(144).fill(8), ...Array<number>(112).fill(9), ...Array<number>(24).fill(7), ...Array<number>(8).fill(8)];
const FIXED_DISTANCES = Array<number>(30).fill(5);
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const MOST = 2 * 1024 * 1024;

/** RFC 1951, 3.2.5: 8 lengths a bit apart, then four to each count of extra bits; the last stands alone. */
const lengthOf = (code: number): { base: number; extra: number } => {
    const n = code - END_OF_BLOCK - 1;
    if (n === 28) return { base: 258, extra: 0 };
    const extra = n < 8 ? 0 : (n >> 2) - 1;
    return { base: n < 8 ? 3 + n : 3 + ((4 + (n & 3)) << extra), extra };
};
const distanceOf = (code: number): { base: number; extra: number } => {
    const extra = code < 4 ? 0 : (code >> 1) - 1;
    return { base: code < 4 ? 1 + code : 1 + ((2 + (code & 1)) << extra), extra };
};

/** The packed bits, lowest first: up to 24 are held ready, so a code is looked up rather than read bit by bit. */
class Bits {
    private held = 0;
    private count = 0;

    constructor(
        private readonly bytes: Uint8Array,
        private at: number,
    ) {}

    /** The next `count` bits, left where they are; past the end they read 0, and taking them fails. */
    peek(count: number): number {
        while (this.count < count) {
            this.held |= (this.bytes[this.at] ?? 0) << this.count;
            this.at++;
            this.count += 8;
        }
        return this.held & ((1 << count) - 1);
    }

    skip(count: number): void {
        this.held >>>= count;
        this.count -= count;
        /* whole bytes held but not taken don't count as read */
        guard(this.at - (this.count >> 3) <= this.bytes.length, 'a packed program ends early');
    }

    take(count: number): number {
        const value = this.peek(count);
        this.skip(count);
        return value;
    }

    skipToByte(): void {
        this.skip(this.count & 7);
    }
}

type Code = (this: void, bits: Bits) => number;

const reversed = (code: number, length: number): number => {
    let out = 0;
    for (let i = 0; i < length; i++) out |= ((code >> i) & 1) << (length - 1 - i);
    return out;
};

/**
 * A canonical Huffman code, looked up by its next `FAST_BITS` bits; the few longer codes are tried
 * one length at a time. An entry is the symbol times 16, plus its code's length.
 */
function codeFrom(lengths: readonly number[]): Code {
    const fast = new Uint16Array(1 << FAST_BITS);
    const long = new Map<number, number>();
    const count = Array.from({ length: LONGEST_CODE + 1 }, (_, n) => (n === 0 ? 0 : lengths.filter(l => l === n).length));
    let code = 0;
    const next = count.map((_, n) => (code = n === 0 ? 0 : (code + (count[n - 1] ?? 0)) << 1));
    for (const [symbol, length] of lengths.entries()) {
        if (length === 0) continue;
        const bits = reversed(next[length] ?? 0, length);
        next[length] = (next[length] ?? 0) + 1;
        if (length > FAST_BITS) long.set((bits << 4) | length, symbol);
        else for (let i = bits; i < fast.length; i += 1 << length) fast[i] = (symbol << 4) | length;
    }
    return bits => {
        const entry = fast[bits.peek(FAST_BITS)] ?? 0;
        if (entry !== 0) {
            bits.skip(entry & 15);
            return entry >> 4;
        }
        for (let length = FAST_BITS + 1; length <= LONGEST_CODE; length++) {
            const symbol = long.get((bits.peek(length) << 4) | length);
            if (symbol === undefined) continue;
            bits.skip(length);
            return symbol;
        }
        throw new RangeError('a packed program holds a code that stands for nothing');
    };
}

function readCodes(bits: Bits): { literal: Code; distance: Code } {
    const [literals, distances, counts] = [bits.take(5) + 257, bits.take(5) + 1, bits.take(4) + 4];
    const own = Array<number>(ORDER.length).fill(0);
    for (const place of ORDER.slice(0, counts)) own[place] = bits.take(3);
    const next = codeFrom(own);
    const lengths: number[] = [];
    while (lengths.length < literals + distances) {
        const symbol = next(bits);
        if (symbol < 16) {
            lengths.push(symbol);
            continue;
        }
        const again = symbol === 16 ? 3 + bits.take(2) : symbol === 17 ? 3 + bits.take(3) : 11 + bits.take(7);
        append(lengths, Array<number>(again).fill(symbol === 16 ? (lengths.at(-1) ?? 0) : 0));
    }
    return { literal: codeFrom(lengths.slice(0, literals)), distance: codeFrom(lengths.slice(literals)) };
}

function copyBlock(bits: Bits, out: number[]): void {
    bits.skipToByte();
    const [length, check] = [bits.take(16), bits.take(16)];
    guard((length ^ check) === 0xffff, 'a packed program holds a plain part of no certain length');
    for (let i = 0; i < length; i++) out.push(bits.take(8));
}

function unpackBlock(bits: Bits, { literal, distance }: { literal: Code; distance: Code }, out: number[]): void {
    for (let symbol = literal(bits); symbol !== END_OF_BLOCK; symbol = literal(bits)) {
        guard(out.length < MOST, 'a packed program unpacks past what the console holds');
        if (symbol < END_OF_BLOCK) {
            out.push(symbol);
            continue;
        }
        const { base, extra } = lengthOf(symbol);
        const length = base + bits.take(extra);
        const far = distanceOf(distance(bits));
        const from = out.length - far.base - bits.take(far.extra);
        guard(from >= 0, 'a packed program copies from before its start');
        for (let i = 0; i < length; i++) out.push(out[from + i] ?? 0);
    }
}

/** The bytes of the gzip member at `start`; its header must be the plain one, with no name in it. */
export function gunzip(bytes: Uint8Array, start = 0): Uint8Array {
    const [one, two, method, flags] = bytes.subarray(start, start + 4);
    guard(one === 0x1f && two === 0x8b && method === 8 && flags === 0, 'a packed program has no plain gzip header');
    const bits = new Bits(bytes, start + 10);
    const out: number[] = [];
    for (let last = 0; last === 0; ) {
        last = bits.take(1);
        const kind = bits.take(2);
        guard(kind < 3, 'a packed program holds a part of no known kind');
        if (kind === 0) copyBlock(bits, out);
        else unpackBlock(bits, kind === 1 ? { literal: codeFrom(FIXED_LENGTHS), distance: codeFrom(FIXED_DISTANCES) } : readCodes(bits), out);
    }
    return Uint8Array.from(out);
}
