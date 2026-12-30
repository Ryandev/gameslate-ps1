/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { append } from '@mabelguide/sdk';

/*
 * A field's file made by hand, for tests: what stands in it, its models and its scripts, laid out as
 * `things.ts` and `mesh.ts` read them.
 */

/** The game's LZSS with nothing repeated: a clear control byte before every eight bytes. */
export function packXg(bytes: Uint8Array): Uint8Array {
    const out = new Uint8Array(4 + bytes.length + Math.ceil(bytes.length / 8));
    new DataView(out.buffer).setUint32(0, bytes.length, true);
    for (let i = 0; i < bytes.length; i += 8) out.set(bytes.subarray(i, i + 8), 4 + i + i / 8 + 1);
    return out;
}

export interface FakeThing {
    readonly flags: number;
    readonly turn?: readonly [number, number, number];
    readonly place?: readonly [number, number, number];
    readonly model?: number;
}
/** One face: its corners' numbers, and how it's drawn, byte by byte. */
export interface FakeFace {
    readonly corners: readonly number[];
    readonly drawn: readonly number[];
}
export interface FakeModel {
    readonly points: ReadonlyArray<readonly [number, number, number]>;
    readonly faces: readonly FakeFace[];
}

const words = (n: readonly number[]): number[] => n.flatMap(v => [v & 255, (v >> 8) & 255]);
const longs = (n: readonly number[]): number[] => n.flatMap(v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);

function modelBytes({ points, faces }: FakeModel): number[] {
    const head = 0x40;
    const vertices = points.flatMap(p => words([...p, 0]));
    const listed = [...words([0, faces.length]), ...faces.flatMap(f => words([...f.corners, 0]).slice(0, 8))];
    const drawn = faces.flatMap(f => f.drawn);
    const part = [
        ...words([0, points.length, faces.length, 1]),
        ...longs([head, 0, head + vertices.length, head + vertices.length + listed.length]),
    ];
    const bytes = [...Array.from({ length: 0x10 }, () => 0), ...part];
    return [...bytes, ...Array.from({ length: head - bytes.length }, () => 0), ...vertices, ...listed, ...drawn];
}

/** `scripts`: each actor's opening scripts (what it runs once, then over and over) and the one for when it's talked to. */
export function fakeField(things: readonly FakeThing[], models: readonly FakeModel[], scripts: ReadonlyArray<ReadonlyArray<readonly number[]>>): Uint8Array {
    const header = new Uint8Array(0x190 + things.length * 16);
    const view = new DataView(header.buffer);
    view.setUint16(0x18c, things.length, true);
    things.forEach(({ flags, turn = [0, 0, 0], place = [0, 0, 0], model = 0 }, i) =>
        [flags, ...turn, ...place, model].forEach((n, k) => view.setUint16(0x190 + i * 16 + k * 2, n & 0xffff, true)),
    );
    const bodies = models.map(modelBytes);
    const packed: number[] = [];
    const offsets = bodies.map(body => {
        const at = 4 + bodies.length * 4 + packed.length;
        append(packed, body);
        return at;
    });
    /* a byte first, as a slot at 0 is one an actor hasn't */
    const code = [0];
    const slots = Array.from({ length: scripts.length * 32 }, () => 0);
    scripts.forEach((actor, a) =>
        actor.forEach((script, s) => {
            if (script.length === 0) return;
            slots[a * 32 + s] = code.length;
            append(code, script);
        }),
    );
    const script = [...Array.from({ length: 0x80 }, () => 0), ...longs([scripts.length]), ...words(slots), ...code];
    const modelsAt = header.length;
    const packedModels = packXg(Uint8Array.from([...longs([bodies.length, ...offsets]), ...packed]));
    view.setUint32(0x138, modelsAt, true);
    view.setUint32(0x144, modelsAt + packedModels.length, true);
    return Uint8Array.from([...header, ...packedModels, ...packXg(Uint8Array.from(script))]);
}
