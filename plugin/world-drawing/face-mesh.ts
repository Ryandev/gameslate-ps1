import { ATLAS_MARGIN, ATLAS_WHITE, type Atlas, type AtlasTile } from './face-atlas.js';

/*
 * A floor's faces as the Map's own mesh (GS3D version 3, `gs3d.js` of the sdk), each triangle with the square it is in.
 * Written straight out: the sdk's makers of one go by way of a text for every corner, minutes for a street in the sandbox.
 */
const HEADER_BYTES = 32;
const VERTEX_BYTES = 36;
const VERSION_WITH_CELLS = 3;
/** Past this many corners a number of 16 bits is too small for them. */
const MAX_SHORT = 65_535;
const HELD = 2;
const WHITE = 0xffffffff;
/** The app never draws the outer hundredth of a tile, so each is counted from a little outside itself. */
const OUTSIDE = ATLAS_MARGIN - 1;
/** Into the dot, clear of the line between it and the one before. */
const INTO_DOT = 0.25;

export interface MeshFaces {
    readonly count: number;
    /** x, y and z of four corners, drawn as 0 1 2 and 2 1 3. */
    readonly at: Float32Array;
    /** u and v of the four, in dots of the picture. */
    readonly uv: ArrayLike<number>;
    /** The colour each corner lays over the picture, as the bytes red, green, blue, alpha of a number; without it, none. */
    readonly colour?: Uint32Array;
    readonly tile: Uint16Array;
    /** Which of the floor's squares, or cells, it is in. */
    readonly square: Uint16Array;
    readonly tiles: readonly AtlasTile[];
}

/** A level rectangle of one colour, in a square. */
export interface FacePlate {
    readonly square: number;
    readonly left: number;
    readonly near: number;
    readonly right: number;
    readonly far: number;
    readonly y: number;
}
export interface FacePlates {
    readonly colour: readonly [red: number, green: number, blue: number];
    readonly list: readonly FacePlate[];
}

interface Out {
    readonly floats: Float32Array;
    readonly shorts: Uint16Array;
    readonly words: Uint32Array;
}
interface Tile {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

const WORDS = VERTEX_BYTES / 4;

/** One corner; `at` counts words from the start of the file. */
function put({ floats, shorts, words }: Out, at: number, place: readonly number[], { left, top, width, height }: Tile): void {
    for (let i = 0; i < 5; i++) floats[at + i] = place[i] ?? 0;
    shorts[2 * at + 10] = left;
    shorts[2 * at + 11] = top;
    shorts[2 * at + 12] = width;
    shorts[2 * at + 13] = height;
    words[at + 7] = place[5] ?? WHITE;
    words[at + 8] = HELD | (HELD << 8);
}

/** Two triangles with no size at all are left out: many of the game's faces are three corners, one said twice. */
function trianglesOf(at: Float32Array, face: number): readonly (readonly [number, number, number])[] {
    const isSame = (a: number, b: number): boolean => [0, 1, 2].every(i => at[12 * face + 3 * a + i] === at[12 * face + 3 * b + i]);
    const all = [[0, 1, 2], [2, 1, 3]] as const;
    return all.filter(([a, b, c]) => !isSame(a, b) && !isSame(b, c) && !isSame(a, c));
}

function writeCells(bytes: Uint8Array, start: number, cells: readonly number[], names: readonly string[]): void {
    const view = new DataView(bytes.buffer);
    cells.forEach((cell, i) => { view.setUint16(start + 2 * i, cell + 1, true); });
    let to = start + 2 * cells.length;
    for (const name of names) {
        bytes[to++] = name.length;
        for (let i = 0; i < name.length; i++) bytes[to++] = name.charCodeAt(i);
    }
}

export function faceMesh(faces: MeshFaces, atlas: Pick<Atlas, 'spots'>, plates: FacePlates, names: readonly string[]): Uint8Array {
    const opaque: number[] = [];
    const seeThrough: number[] = [];
    const cells: { readonly opaque: number[]; readonly seeThrough: number[] } = { opaque: [], seeThrough: [] };
    for (let face = 0; face < faces.count; face++) {
        const isSeeThrough = faces.tiles[faces.tile[face] ?? 0]?.isSeeThrough === true;
        for (const corners of trianglesOf(faces.at, face)) {
            for (const corner of corners) (isSeeThrough ? seeThrough : opaque).push(4 * face + corner);
            (isSeeThrough ? cells.seeThrough : cells.opaque).push(faces.square[face] ?? 0);
        }
    }
    plates.list.forEach(({ square }, i) => {
        for (const corner of [0, 1, 2, 2, 1, 3]) opaque.push(4 * (faces.count + i) + corner);
        cells.opaque.push(square, square);
    });
    const corners = 4 * (faces.count + plates.list.length);
    const width = corners > MAX_SHORT ? 4 : 2;
    const [verticesEnd, indices] = [HEADER_BYTES + corners * VERTEX_BYTES, opaque.length + seeThrough.length];
    const cellsAt = verticesEnd + indices * width;
    const length = cellsAt + (2 * indices) / 3 + names.reduce((all, name) => all + 1 + name.length, 0);
    /* a whole number of words, for the lists over it */
    const buffer = new ArrayBuffer(Math.ceil(length / 4) * 4);
    const out: Out = { floats: new Float32Array(buffer), shorts: new Uint16Array(buffer), words: new Uint32Array(buffer) };
    const bytes = new Uint8Array(buffer);
    bytes.set([...'GS3D'].map(c => c.charCodeAt(0)));
    out.words.set([VERSION_WITH_CELLS, opaque.length, seeThrough.length, corners, 0, width, names.length], 1);
    writeFaces(out, faces, atlas);
    writePlates(out, HEADER_BYTES / 4 + 4 * faces.count * WORDS, plates);
    const list = width === 4 ? out.words : out.shorts;
    let to = verticesEnd / width;
    for (const corner of opaque) list[to++] = corner;
    for (const corner of seeThrough) list[to++] = corner;
    writeCells(bytes, cellsAt, [...cells.opaque, ...cells.seeThrough], names);
    return bytes.subarray(0, length);
}

function writeFaces(out: Out, faces: MeshFaces, atlas: Pick<Atlas, 'spots'>): void {
    const tiles = faces.tiles.map((tile, i): Tile & { u: number; v: number } => {
        const spot = atlas.spots[i] ?? { x: 0, y: 0 };
        return { left: spot.x - OUTSIDE, top: spot.y - OUTSIDE, width: tile.right - tile.left + 1 + 2 * OUTSIDE, height: tile.bottom - tile.top + 1 + 2 * OUTSIDE, u: tile.left - OUTSIDE, v: tile.top - OUTSIDE };
    });
    for (let corner = 0; corner < 4 * faces.count; corner++) {
        const tile = tiles[faces.tile[corner >> 2] ?? 0];
        if (!tile) continue;
        const u = ((faces.uv[2 * corner] ?? 0) - tile.u + INTO_DOT) / tile.width;
        const v = ((faces.uv[2 * corner + 1] ?? 0) - tile.v + INTO_DOT) / tile.height;
        put(out, HEADER_BYTES / 4 + corner * WORDS, [faces.at[3 * corner] ?? 0, faces.at[3 * corner + 1] ?? 0, faces.at[3 * corner + 2] ?? 0, u, v, faces.colour?.[corner] ?? WHITE], tile);
    }
}

function writePlates(out: Out, start: number, { colour, list }: FacePlates): void {
    const [red, green, blue] = colour;
    const paint = ((0xff << 24) | (blue << 16) | (green << 8) | red) >>> 0;
    const tile: Tile = { left: ATLAS_WHITE.x, top: ATLAS_WHITE.y, width: ATLAS_WHITE.side, height: ATLAS_WHITE.side };
    list.forEach(({ left, near, right, far, y }, i) => {
        [[left, near], [right, near], [left, far], [right, far]].forEach(([x = 0, z = 0], k) => {
            put(out, start + (4 * i + k) * WORDS, [x, y, z, 0.5, 0.5, paint], tile);
        });
    });
}
