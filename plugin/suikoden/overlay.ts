/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard, guardNotNull } from '@mabelguide/sdk';

/*
 * A file the game loads whole at a fixed place in memory, so that the pointers in it are addresses there, and the
 * packing the game keeps its pictures in.
 */
const HISTORY_BYTES = 0x400;
const HISTORY_START = 0x3de;

export class Overlay {
    private readonly view: DataView;

    constructor(readonly name: string, readonly bytes: Uint8Array, readonly base: number) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    private within(at: number, size: number): number {
        guard(at >= 0 && at + size <= this.bytes.length, () => `${this.name}: byte ${at} is outside the file`);
        return at;
    }

    u8(at: number): number {
        return this.view.getUint8(this.within(at, 1));
    }

    u16(at: number): number {
        return this.view.getUint16(this.within(at, 2), true);
    }

    u32(at: number): number {
        return this.view.getUint32(this.within(at, 4), true);
    }

    take(at: number, size: number): Uint8Array {
        this.within(at, size);
        return this.bytes.subarray(at, at + size);
    }

    /** Where in the file the pointer at `at` leads; null for one that is empty or leads out of the file. */
    findPointer(at: number): number | null {
        const offset = this.u32(at) - this.base;
        return offset >= 0 && offset < this.bytes.length ? offset : null;
    }

    pointer(at: number): number {
        const offset = this.findPointer(at);
        guardNotNull(offset, () => `${this.name}: the pointer at ${at} leads out of the file`);
        return offset;
    }

    /** A packed block: its length, then the bytes. It unpacks to exactly `size`. */
    unpack(at: number, size: number): Uint8Array {
        return unpackSuikoden(this.take(at + 4, this.u32(at)), size, this.name);
    }
}

/**
 * The game's own packing: marks of eight, lowest first, each for a byte as it is or a copy. A copy is of up to 34
 * bytes from a place in the last 1024, of 2 to 5 bytes from just before, or a run of new bytes.
 */
export function unpackSuikoden(packed: Uint8Array, size: number, name: string): Uint8Array {
    const [out, history] = [new Uint8Array(size), new Uint8Array(HISTORY_BYTES)];
    let [from, to, into] = [0, 0, HISTORY_START];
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
    const copy = (start: number, count: number): void => {
        for (let i = 0; i < count; i++) put(history[(start + i) % HISTORY_BYTES] ?? 0);
    };
    for (let marks = 1; from < packed.length; marks >>= 1) {
        if (marks === 1) marks = next() | 0x100;
        if (from >= packed.length) break;
        const kind = next();
        if ((marks & 1) === 0) put(kind);
        else if (kind < 0x80) copy(((kind & 3) << 8) | next(), (kind >> 2) + 3);
        else if (kind < 0xc0) copy((into - (kind & 0xf) + HISTORY_BYTES) % HISTORY_BYTES, ((kind & 0x30) >> 4) + 2);
        else for (let i = (kind & 0x3f) + 8; i > 0; i--) put(next());
    }
    guard(to === size, () => `${name}: a packed picture is ${to} bytes, not ${size}`);
    return out;
}
