import { Bytes } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';

/* Levels made up for the tests, laid out as the game lays its own: no corner, face or name of the game's is here. */
/** What a face wears: the dots of its three corners, a page and a colour list. */
export interface MadePicture {
    readonly dots: readonly [readonly [number, number], readonly [number, number], readonly [number, number]];
    readonly page: number;
    readonly palette: number;
}
export interface MadeLevel {
    readonly name: string;
    readonly id: number;
    readonly gates?: readonly { readonly to: string; readonly gate: number; readonly corner: Vec3; readonly size?: Vec3 }[];
    readonly corners: readonly Vec3[];
    /** Corner numbers, the byte that says what kind it is, and the tree it is in. */
    readonly faces: readonly { readonly of: readonly [number, number, number]; readonly kind?: number; readonly tree?: number; readonly worn?: MadePicture }[];
    /** The light on each corner, on either side; as the picture is without. */
    readonly light?: readonly Vec3[];
    readonly spectralLight?: readonly Vec3[];
    /** Where some corners are on the other side of the world. */
    readonly spectral?: Readonly<Record<number, Vec3>>;
    readonly trees?: readonly { readonly id: number; readonly flags: number }[];
    readonly things?: readonly { readonly name: string; readonly number: number; readonly at: Vec3 }[];
}
const [TERRAIN, NAME, GATES, CORNERS, FACES, MOVED, TREES, LEAVES, PICTURES, LIGHTS, THINGS, SIZE] = [0x200, 0x280, 0x300, 0x800, 0x1000, 0x1800, 0x1c00, 0x2000, 0x2400, 0x2800, 0x2c00, 0x3000];
/** Page 8 is the first of a level's own, and its colours are in the last line. */
export const PLAIN_PICTURE: MadePicture = { dots: [[0, 0], [31, 0], [31, 31]], page: 8, palette: 255 * 64 + 32 };
const PLAIN: Vec3 = [128, 128, 128];

export function makeSrLevel({ name, id, gates = [], corners, faces, light, spectralLight, spectral = {}, trees = [{ id: 0, flags: 0 }], things = [] }: MadeLevel): Bytes {
    const bytes = new Uint8Array(SIZE);
    const view = new DataView(bytes.buffer);
    const [word, short] = [(at: number, v: number) => view.setInt32(at, v, true), (at: number, v: number) => view.setInt16(at, v, true)];
    const text = (at: number, value: string): void => bytes.set(Array.from(value, c => c.charCodeAt(0)), at);
    const vec = (at: number, v: Vec3): void => v.forEach((n, i) => short(at + 2 * i, n));
    word(0, TERRAIN); word(0x98, NAME); word(0xf8, id); text(NAME, name);
    for (const [at, value] of [[0x10, corners.length], [0x14, faces.length], [0x1c, CORNERS], [0x20, FACES], [0x30, GATES], [0x3c, MOVED], [0x34, PICTURES], [0x40, spectralLight ? LIGHTS : 0], [0x44, trees.length], [0x48, TREES]] as const) word(TERRAIN + at, value);
    word(0x78, things.length); word(0x7c, THINGS);
    things.forEach((thing, i) => { const at = THINGS + i * 0x4c; text(at, thing.name); word(at + 0x14, thing.number); vec(at + 0x20, thing.at); });
    word(GATES, gates.length);
    gates.forEach(({ to, gate, corner, size = [0, 200, 300] }, i) => { const at = GATES + 4 + i * 0x5c; text(at, to); word(at + 0x10, gate); vec(at + 0x18, corner); vec(at + 0x20, [corner[0] + size[0], corner[1] + size[1], corner[2] + size[2]]); });
    corners.forEach((v, i) => { vec(CORNERS + i * 12, v); bytes.set(light?.[i] ?? PLAIN, CORNERS + i * 12 + 8); });
    spectralLight?.forEach(([red, green, blue], i) => short(LIGHTS + 2 * i, (red >> 3) | ((green >> 3) << 5) | ((blue >> 3) << 10)));
    /* a level's faces lie in the order of its trees */
    const sorted = [...faces].sort((a, b) => (a.tree ?? 0) - (b.tree ?? 0));
    sorted.forEach(({ of, kind = 0, worn = PLAIN_PICTURE }, i) => {
        const [at, picture] = [FACES + i * 12, PICTURES + i * 12];
        vec(at, [...of]); bytes[at + 6] = kind; short(at + 10, i * 12);
        worn.dots.forEach(([across, down], k) => bytes.set([across, down], picture + 4 * k));
        short(picture + 2, worn.palette); short(picture + 6, worn.page);
    });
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

/** A level's pictures: on its first page every dot is colour 1, and the colour lists as given, by their number. */
export function makeSrPictures(lists: Readonly<Record<number, readonly number[]>> = { [PLAIN_PICTURE.palette]: [0, 0xffff] }): Bytes {
    const bytes = new Uint8Array(1024 * 256);
    const view = new DataView(bytes.buffer);
    for (let line = 0; line < 200; line++) bytes.fill(0x11, line * 1024, line * 1024 + 128);
    for (const [list, colours] of Object.entries(lists)) colours.forEach((colour, i) => { view.setUint16((Number(list) >> 6) * 1024 + 2 * ((Number(list) & 63) * 16 - 512) + 2 * i, colour, true); });
    return new Bytes(bytes);
}
