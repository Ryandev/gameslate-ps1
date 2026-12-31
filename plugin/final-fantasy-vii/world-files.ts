import { guard } from '@mabelguide/sdk';
import { unpackLzs } from '../lzs.js';
import { emptyVram, hasVramBlock, loadVramBlock, VRAM } from '../psx-vram.js';

/*
 * The World Map's two files, as the Final Fantasy Inside wiki lays them out ("Worldmap module",
 * "Txz"). WM0.MAP is the ground in blocks of 16 meshes; the first 63 are the world, 9 across and 7
 * down, and the rest take the place of some of them as the story goes. They are left out here: the
 * map is the world as the story begins. WM0.TXZ holds the pictures the ground is covered with.
 */
export const FF7_WORLD = { across: 9, down: 7, blockUnits: 32768, meshesAcross: 4 } as const;
const BLOCK_BYTES = 0xb800;
const MESHES = 16;
const { meshesAcross: MESHES_ACROSS } = FF7_WORLD;
const MESH_UNITS = FF7_WORLD.blockUnits / MESHES_ACROSS;
const TRIANGLE = 12;
const VERTEX = 8;
const TEXTURES = 512;
/** The section of WM0.TXZ that holds the table of textures, then their pixels. */
const TEXTURE_SECTION = 2;

export interface Ff7WorldCorner {
    readonly x: number;
    readonly z: number;
    /** Up is up, whichever way the file counts. */
    readonly height: number;
    readonly u: number;
    readonly v: number;
}
export interface Ff7WorldTriangle {
    readonly corners: readonly [Ff7WorldCorner, Ff7WorldCorner, Ff7WorldCorner];
    readonly texture: number;
    /** What kind of ground: 3 is the sea. */
    readonly walk: number;
    /** Which of its block's 16 meshes it is in. */
    readonly mesh: number;
    /** The number that says which of the mesh's scripts it runs (`world-entrances.ts`). */
    readonly script: number;
}
export interface Ff7WorldTexture {
    readonly tableX: number;
    readonly tableY: number;
    readonly pageX: number;
    readonly pageY: number;
    /** 0: 4 bits a pixel, 1: 8, 2: 16. */
    readonly depth: number;
}
export interface Ff7WorldPictures {
    readonly words: Uint16Array;
    readonly textures: readonly Ff7WorldTexture[];
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** One mesh, its corners from the block's own north-west one. Its normals say which way is up. */
function readMesh(mesh: Uint8Array, index: number): Ff7WorldTriangle[] {
    const view = viewOf(mesh);
    guard(mesh.length >= 4, `mesh ${index} of a block is empty`);
    const [triangles, vertices] = [view.getUint16(0, true), view.getUint16(2, true)];
    const points = 4 + TRIANGLE * triangles;
    const normals = points + VERTEX * vertices;
    guard(normals + VERTEX * vertices <= mesh.length, () => `mesh ${index} of ${triangles} triangles and ${vertices} corners doesn't fit ${mesh.length} bytes`);
    const upright = Array.from({ length: vertices }, (_, i) => view.getInt16(normals + VERTEX * i + 2, true)).reduce((sum, y) => sum + y, 0);
    guard(triangles === 0 || upright !== 0, `mesh ${index} has no side that is up`);
    const [west, north] = [(index % MESHES_ACROSS) * MESH_UNITS, Math.floor(index / MESHES_ACROSS) * MESH_UNITS];
    return Array.from({ length: triangles }, (_, t) => {
        const at = 4 + TRIANGLE * t;
        const corner = (i: 0 | 1 | 2): Ff7WorldCorner => {
            const vertex = view.getUint8(at + i);
            guard(vertex < vertices, () => `mesh ${index} has no corner ${vertex}`);
            const point = points + VERTEX * vertex;
            return {
                x: west + view.getInt16(point, true),
                z: north + view.getInt16(point + 4, true),
                height: Math.sign(upright) * view.getInt16(point + 2, true),
                u: view.getUint8(at + 4 + 2 * i),
                v: view.getUint8(at + 5 + 2 * i),
            };
        };
        const kind = view.getUint8(at + 3);
        return { corners: [corner(0), corner(1), corner(2)], texture: view.getUint16(at + 10, true) & (TEXTURES - 1), walk: kind & 31, mesh: index, script: kind >> 5 };
    });
}

/** The ground of block `block`, counted along each row from the north-west. */
export function readFf7WorldBlock(map: Uint8Array, block: number): Ff7WorldTriangle[] {
    const start = block * BLOCK_BYTES;
    guard(start + BLOCK_BYTES <= map.length, () => `the World Map ends at ${map.length}, before block ${block}`);
    const bytes = map.subarray(start, start + BLOCK_BYTES);
    const view = viewOf(bytes);
    return Array.from({ length: MESHES }, (_, i) => {
        /* the game ignores the last two bits of where a mesh is */
        const at = view.getUint32(4 * i, true) & ~3;
        guard(at >= 4 * MESHES && at + 4 <= BLOCK_BYTES, () => `mesh ${i} of block ${block} is at ${at}`);
        const packed = view.getUint32(at, true);
        guard(at + 4 + packed <= BLOCK_BYTES, () => `mesh ${i} of block ${block} runs past it`);
        return readMesh(unpackLzs(bytes.subarray(at, at + 4 + packed)), i);
    }).flat();
}

function sectionsOf(file: Uint8Array): Uint8Array[] {
    const view = viewOf(file);
    guard(file.length >= 4, 'the World Map’s pictures are empty');
    const count = view.getUint32(0, true);
    guard(count > TEXTURE_SECTION && 4 + 4 * count <= file.length, `the World Map's pictures say they are ${count} parts`);
    const starts = Array.from({ length: count }, (_, i) => 4 + view.getUint32(4 + 4 * i, true));
    return starts.map((start, i) => {
        const end = starts[i + 1] ?? file.length;
        guard(start <= end && end <= file.length, () => `part ${i} of the World Map's pictures lies from ${start} to ${end}`);
        return file.subarray(start, end);
    });
}

/** The pictures, unpacked into video memory, and where each texture is there. */
export function readFf7WorldPictures(txz: Uint8Array): Ff7WorldPictures {
    const sections = sectionsOf(unpackLzs(txz));
    const words = emptyVram();
    const ground = sections[TEXTURE_SECTION] ?? new Uint8Array();
    guard(ground.length > 4 * TEXTURES, 'the World Map’s pictures have no table of textures');
    let at = 4 * TEXTURES;
    do at = loadVramBlock(words, ground, at).end;
    while (hasVramBlock(ground, at));
    const view = viewOf(ground);
    const textures = Array.from({ length: TEXTURES }, (_, i): Ff7WorldTexture => {
        const word = view.getUint32(4 * i, true);
        return {
            tableX: (word & 63) * 16,
            tableY: (word >>> 6) & 1023,
            pageX: ((word >>> 16) & 15) * 64,
            pageY: ((word >>> 20) & 1) * 256,
            depth: (word >>> 23) & 3,
        };
    });
    return { words, textures };
}

/** The colour a texture has at (u, v), as the console reads it; 0 is clear. */
export function worldColourAt(words: Uint16Array, texture: Ff7WorldTexture, u: number, v: number): number {
    const row = (texture.pageY + v) * VRAM.width + texture.pageX;
    if (texture.depth === 2) return words[row + u] ?? 0;
    const bits = texture.depth === 0 ? 4 : 8;
    const perWord = 16 / bits;
    const word = words[row + Math.floor(u / perWord)] ?? 0;
    const index = (word >> (bits * (u % perWord))) & ((1 << bits) - 1);
    return words[texture.tableY * VRAM.width + texture.tableX + index] ?? 0;
}
