/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard, guardNotNull } from '@mabelguide/sdk';
import { Overlay, unpackSuikoden } from '../suikoden/overlay.js';

/*
 * The second game's files are the first's: loaded whole at a fixed place, with addresses for pointers. A place has one of
 * two spots to go to, which its first word tells, and a packed block says which of two packings it is in.
 */
export const SUIKODEN2_AREA_BASES = [0x8010dc50, 0x8015dc50] as const;
const HISTORY_BYTES = 0x1000;
/** The first game's packing, and the one that is new here. */
const PACKED = { asBefore: 0, long: 1 } as const;

export class Suikoden2Overlay extends Overlay {
    /** A packed block: its length, how it is packed, then the bytes. It unpacks to exactly `size`. */
    override unpack(at: number, size: number): Uint8Array {
        const [packed, how] = [this.take(at + 5, this.u32(at)), this.u8(at + 4)];
        guard(how === PACKED.asBefore || how === PACKED.long, () => `${this.name}: packed in a way not known, ${how}`);
        return how === PACKED.asBefore ? unpackSuikoden(packed, size, this.name) : unpackLong(packed, size, this.name);
    }
}

export function openSuikoden2Overlay(name: string, bytes: Uint8Array): Suikoden2Overlay {
    const [first, second] = SUIKODEN2_AREA_BASES;
    const root = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
    return new Suikoden2Overlay(name, bytes, root >= second ? second : first);
}

/** Marks of eight, highest first: a byte as it is, or 2 to 17 bytes from a place in the last 4096. Place 0 ends it. */
export function unpackLong(packed: Uint8Array, size: number, name: string): Uint8Array {
    const [out, history] = [new Uint8Array(size), new Uint8Array(HISTORY_BYTES)];
    let [from, to, into] = [0, 0, 1];
    const next = (): number => {
        const byte = packed[from++];
        guardNotNull(byte, () => `${name}: a packed picture ends early`);
        return byte;
    };
    const put = (byte: number): void => {
        guard(to < size, () => `${name}: a packed picture is longer than ${size} bytes`);
        out[to++] = byte;
        history[into] = byte;
        into = (into + 1) % HISTORY_BYTES;
    };
    for (;;) {
        const marks = next();
        for (let mark = 0x80; mark > 0; mark >>= 1) {
            if ((marks & mark) !== 0) {
                put(next());
                continue;
            }
            const word = (next() << 8) | next();
            const start = word >> 4;
            if (start === 0) {
                guard(to === size, () => `${name}: a packed picture is ${to} bytes, not ${size}`);
                return out;
            }
            for (let i = 0; i < (word & 0xf) + 2; i++) put(history[(start + i) % HISTORY_BYTES] ?? 0);
        }
    }
}
