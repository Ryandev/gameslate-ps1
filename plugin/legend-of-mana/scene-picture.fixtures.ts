/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { SKMAP_LOAD_BASE } from './skmap-base.js';

/*
 * A map file with one room, made by hand: a texture of flat 16 x 16 tiles, tile `n` all of colour `n`,
 * and objects of parts laid the way the game's are.
 */

export interface PartSpec {
    readonly tiles: ReadonlyArray<number | null>;
    readonly cols: number;
    readonly x?: number;
    readonly y?: number;
    readonly z?: number;
    readonly depth?: number;
    /** its corners' depths where they differ: bottom left, top left, bottom right, top right */
    readonly depths?: readonly [number, number, number, number];
    readonly hidden?: boolean;
    /** the blend mode of tiles that mix with what's under them */
    readonly mixes?: number;
    /** the colour of its object's table it is painted in */
    readonly tint?: number;
    /** the flag word's other bits */
    readonly flags?: number;
}

export interface ObjectSpec {
    readonly parts: readonly PartSpec[];
    readonly hidden?: boolean;
    readonly flags?: number;
    readonly scrollX?: number;
    readonly scrollY?: number;
    readonly z?: number;
    /** its red, green and blue, in hundredths */
    readonly percent?: readonly [number, number, number];
    /** its table of colours, 0x80 leaving a texel as it is */
    readonly tints?: ReadonlyArray<readonly [number, number, number]>;
}

export interface AnimSpec {
    /** the object and its part it moves */
    readonly target: readonly [number, number];
    readonly kind: number;
    readonly start: number;
    readonly last: number;
    /** keyframes of a move: whether each shows its target */
    readonly shows?: readonly boolean[];
    /** the cells of a frame laid over the part: their place and tiles */
    readonly frame?: { readonly rect: readonly [number, number, number, number]; readonly tiles: readonly number[] };
}

export interface MapSpec {
    readonly width: number;
    readonly depth: number;
    readonly objects: readonly ObjectSpec[];
    readonly anims?: readonly AnimSpec[];
    /** the 15-bit colours, by index; 0 is clear */
    readonly colours: readonly number[];
    readonly behind?: number;
}

const COLUMNS = 64;
const ROWS = 256;
const CLUT_WORDS = 256;

export function handMadeMap({ width, depth, objects, anims = [], colours, behind = 0 }: MapSpec): Uint8Array {
    const bytes = new Uint8Array(1 << 17);
    const view = new DataView(bytes.buffer);
    let end = 0x40;
    const alloc = (size: number): number => {
        const at = end;
        end += (size + 3) & ~3;
        return at;
    };
    const u16 = (at: number, n: number): void => view.setUint16(at, n & 0xffff, true);
    const u32 = (at: number, n: number): void => view.setUint32(at, n >>> 0, true);
    const point = (at: number, to: number): void => u32(at, to + SKMAP_LOAD_BASE);
    const cell = (n: number | null, mixes: number | undefined, tint: number): number =>
        n === null ? 0 : ((tint << 24) | ((n & 15) << 16) | (mixes === undefined ? 0 : (0x40 | (mixes << 4)) << 8) | 0x80) >>> 0;
    const grid = (tiles: ReadonlyArray<number | null>, mixes: number | undefined, tint: number): number => {
        const at = alloc(tiles.length * 4);
        tiles.forEach((n, i) => u32(at + i * 4, cell(n, mixes, tint)));
        return at;
    };

    /* the texture: one page of 4-bit texels, sixteen tiles across its top row; stored in strips 16 words wide */
    const texture = alloc(COLUMNS * ROWS * 2);
    for (let y = 0; y < 16; y++) for (let word = 0; word < COLUMNS; word++) {
        const strip = Math.floor(word / 16);
        u16(texture + (strip * 16 * ROWS + y * 16 + (word % 16)) * 2, Math.floor(word / 4) * 0x1111);
    }
    const clut = alloc(CLUT_WORDS * 2);
    colours.forEach((c, i) => u16(clut + i * 2, c));

    const parts: number[][] = [];
    const objectAt = objects.map(object => {
        const tints = object.tints ?? [[0x80, 0x80, 0x80]];
        const table = alloc(4 + tints.length * 4);
        u16(table, tints.length);
        tints.forEach((rgb, i) => bytes.set(rgb, table + 4 + i * 4));
        const partAt = object.parts.map(part => {
            const at = alloc(0x20);
            point(at, grid(part.tiles, part.mixes, part.tint ?? 0));
            u32(at + 0x08, (part.hidden ? 0 : 1) | (part.flags ?? 0));
            bytes.set([part.cols, part.tiles.length / part.cols], at + 0x0a);
            [part.x, part.y, part.z].forEach((n, i) => u16(at + 0x0c + i * 2, n ?? 0));
            for (let corner = 0; corner < 4; corner++) u16(at + 0x18 + corner * 2, part.depths?.[corner] ?? part.depth ?? 0);
            return at;
        });
        parts.push(partAt);
        const list = alloc(partAt.length * 4 + 4);
        partAt.forEach((p, i) => point(list + i * 4, p));
        const at = alloc(0x20);
        point(at, list);
        point(at + 4, table);
        u32(at + 0x0c, (object.hidden ? 0 : 1) | (object.flags ?? 0));
        for (let c = 0; c < 3; c++) u16(at + 0x10 + c * 2, object.percent?.[c] ?? 100);
        u16(at + 0x1a, object.z ?? 0);
        bytes.set([object.scrollX ?? 0x10, object.scrollY ?? 0x10], at + 0x1c);
        return at;
    });
    const objectList = alloc(objectAt.length * 4 + 4);
    objectAt.forEach((o, i) => point(objectList + i * 4, o));

    const animAt = anims.map(anim => {
        const at = alloc(0x18);
        bytes.set([1, anim.start], at);
        bytes.set([0x80 | anim.kind, anim.last], at + 4);
        const target = parts[anim.target[0]]?.[anim.target[1]];
        if (target === undefined) throw new Error('no such part');
        point(at + 0x10, target);
        if (anim.frame) {
            bytes.set(anim.frame.rect, at + 0x0c);
            point(at + 0x14, grid(anim.frame.tiles, undefined, 0));
        }
        if (anim.shows) {
            const keys = alloc(anim.shows.length * 8);
            anim.shows.forEach((shown, i) => u16(keys + i * 8 + 6, shown ? 0x8000 : 0));
            point(at + 0x14, keys);
        }
        return at;
    });
    animAt.forEach((at, i) => {
        const next = animAt[i + 1];
        if (next !== undefined) point(at + 8, next);
    });

    const room = alloc(0x34);
    point(room, objectList);
    point(room + 4, clut);
    if (animAt[0] !== undefined) point(room + 0x14, animAt[0]);
    u16(room + 0x28, 1 << 8);
    u32(room + 0x2c, behind);
    u16(room + 0x30, width);
    u16(room + 0x32, depth);
    const rooms = alloc(4);
    point(rooms, room);
    u32(0x0c, COLUMNS * ROWS * 2);
    point(0x14, texture);
    point(0x20, rooms);
    return bytes.slice(0, end);
}
