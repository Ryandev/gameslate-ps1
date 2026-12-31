import { Bytes } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';

/* Levels made up for the tests, laid out as the game lays its own: no corner, face or name of the game's is here. */
export interface MadeLevel {
    readonly name: string;
    readonly id: number;
    readonly gates?: readonly { readonly to: string; readonly gate: number; readonly corner: Vec3; readonly size?: Vec3 }[];
    readonly corners: readonly Vec3[];
    /** Corner numbers, the byte that says what kind it is, and the tree it is in. */
    readonly faces: readonly { readonly of: readonly [number, number, number]; readonly kind?: number; readonly tree?: number }[];
    /** Where some corners are on the other side of the world. */
    readonly spectral?: Readonly<Record<number, Vec3>>;
    readonly trees?: readonly { readonly id: number; readonly flags: number }[];
}
const [TERRAIN, NAME, GATES, CORNERS, FACES, MOVED, TREES, LEAVES, SIZE] = [0x200, 0x280, 0x300, 0x800, 0x1000, 0x1800, 0x1c00, 0x2000, 0x2400];

export function makeSrLevel({ name, id, gates = [], corners, faces, spectral = {}, trees = [{ id: 0, flags: 0 }] }: MadeLevel): Bytes {
    const bytes = new Uint8Array(SIZE);
    const view = new DataView(bytes.buffer);
    const [word, short] = [(at: number, v: number) => view.setInt32(at, v, true), (at: number, v: number) => view.setInt16(at, v, true)];
    const text = (at: number, value: string): void => bytes.set(Array.from(value, c => c.charCodeAt(0)), at);
    const vec = (at: number, v: Vec3): void => v.forEach((n, i) => short(at + 2 * i, n));
    word(0, TERRAIN); word(0x98, NAME); word(0xf8, id); text(NAME, name);
    for (const [at, value] of [[0x10, corners.length], [0x14, faces.length], [0x1c, CORNERS], [0x20, FACES], [0x30, GATES], [0x3c, MOVED], [0x44, trees.length], [0x48, TREES]] as const) word(TERRAIN + at, value);
    word(GATES, gates.length);
    gates.forEach(({ to, gate, corner, size = [0, 200, 300] }, i) => { const at = GATES + 4 + i * 0x5c; text(at, to); word(at + 0x10, gate); vec(at + 0x18, corner); vec(at + 0x20, [corner[0] + size[0], corner[1] + size[1], corner[2] + size[2]]); });
    corners.forEach((v, i) => vec(CORNERS + i * 12, v));
    /* a level's faces lie in the order of its trees */
    const sorted = [...faces].sort((a, b) => (a.tree ?? 0) - (b.tree ?? 0));
    sorted.forEach(({ of, kind = 0 }, i) => { vec(FACES + i * 12, [...of]); bytes[FACES + i * 12 + 6] = kind; });
    Object.entries(spectral).forEach(([corner, there], i) => {
        const from = corners[Number(corner)] ?? [0, 0, 0];
        const at = MOVED + i * 14;
        vec(at, [there[0] - from[0], there[1] - from[1], there[2] - from[2]]); short(at + 6, Number(corner)); vec(at + 8, from);
    });
    short(MOVED + Object.keys(spectral).length * 14 + 6, -1);
    trees.forEach((tree, t) => {
        const [at, leaf, mine] = [TREES + t * 0x24, LEAVES + t * 0x30, sorted.filter(f => (f.tree ?? 0) === t).length];
        word(at + 4, leaf); word(at + 8, leaf + 0x30); short(at + 0x12, tree.flags); short(at + 0x1a, tree.id);
        word(leaf + 8, FACES + sorted.findIndex(f => (f.tree ?? 0) === t) * 12); short(leaf + 0xc, mine);
    });
    return new Bytes(bytes);
}

/** A floor 1000 long from its gate at the left to its gate at the right, 200 across. */
export const HALL: Pick<MadeLevel, 'corners' | 'faces'> = { corners: [[0, 0, 0], [1000, 0, 0], [1000, 200, 0], [0, 200, 0]], faces: [{ of: [0, 1, 2] }, { of: [0, 2, 3] }] };
