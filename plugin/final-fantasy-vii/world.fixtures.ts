import { join, packLzs, u16, u32 } from './field.fixtures.js';

/* A made-up world in the documented layout: flat squares of one texture each. */

export interface MadeGround {
    readonly texture: number;
    readonly walk: number;
    readonly height?: number;
}
const SIDE = 8192;
/** The normals' y: up is where the made-up heights are more negative, as the player's are. */
const UP = -4096;

/** `across` by `across` squares of ground; `also` lies over its north-west quarter. */
export function meshBytes({ texture, walk, height = 0 }: MadeGround, across = 1, also?: MadeGround, up = UP): Uint8Array {
    const points: number[][] = [];
    const triangles: Uint8Array[] = [];
    const square = (x: number, z: number, side: number, ground: MadeGround): void => {
        const first = points.length;
        for (const [dx, dz] of [[0, 0], [side, 0], [side, side], [0, side]] as const) points.push([x + dx, ground.height ?? 0, z + dz, 0]);
        for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]] as const) {
            const uv = [[0, 0], [15, 0], [15, 15], [0, 15]] as const;
            /* the script's 3 bits and the region's are filled, to be left alone */
            triangles.push(join([first + i, first + j, first + k, ground.walk | 0xe0], uv[i], uv[j], uv[k], u16(ground.texture | 0xfe00)));
        }
    };
    const side = SIDE / across;
    for (let z = 0; z < across; z++) for (let x = 0; x < across; x++) square(x * side, z * side, side, { texture, walk, height });
    if (also) square(0, 0, SIDE / 2, also);
    return join(u16(triangles.length, points.length), ...triangles, ...points.map(p => u16(...p)), ...points.map(() => u16(0, up, 0, 0)));
}

/** Blocks as long as the game's, their 16 meshes one after the other; the pointers' last bits are set. */
export function worldMapBytes(meshOf: (block: number, mesh: number) => Uint8Array, blocks = 63): Uint8Array {
    const out = new Uint8Array(blocks * 0xb800);
    for (let block = 0; block < blocks; block++) {
        const packed = Array.from({ length: 16 }, (_, mesh) => packLzs(meshOf(block, mesh)));
        let at = 64;
        for (const [mesh, bytes] of packed.entries()) {
            out.set(u32(at | 3), block * 0xb800 + 4 * mesh);
            out.set(bytes, block * 0xb800 + at);
            at += Math.ceil(bytes.length / 4) * 4;
        }
        if (at > 0xb800) throw new Error('the made-up block is too long');
    }
    return out;
}

/** What each made-up texture is: one colour, by the console's 5 bits of red, green and blue. */
export const MADE_COLOURS = { sea: 20 << 10, land: 20 << 5, peak: 20 } as const;
export const MADE_TEXTURES = { sea: 0, land: 1, peak: 511 } as const;

const vramBlock = (x: number, y: number, width: number, words: readonly number[]): Uint8Array =>
    join(u32(12 + 2 * words.length), u16(x, y, width, words.length / width), u16(...words));

/** The sea in 4 bits a pixel, the land in 8, the peak in colours themselves. */
export function worldPicturesBytes(): Uint8Array {
    const entry = (tableX: number, tableY: number, pageX: number, pageY: number, depth: number): number =>
        ((depth << 23) | ((pageY / 256) << 20) | ((pageX / 64) << 16) | (tableY << 6) | (tableX / 16)) >>> 0;
    const table = Array.from({ length: 512 }, () => entry(0, 0, 0, 0, 0));
    table[MADE_TEXTURES.sea] = entry(16, 500, 320, 0, 0);
    table[MADE_TEXTURES.land] = entry(0, 501, 384, 256, 1);
    table[MADE_TEXTURES.peak] = entry(0, 0, 448, 0, 2);
    const colours = (at: number, colour: number, n: number): number[] => Array.from({ length: n }, (_, i) => (i === at ? colour : 31));
    const section2 = join(
        u32(...table),
        vramBlock(16, 500, 16, colours(2, MADE_COLOURS.sea, 16)),
        vramBlock(0, 501, 256, colours(3, MADE_COLOURS.land, 256)),
        vramBlock(320, 0, 4, Array.from({ length: 4 * 16 }, () => 0x2222)),
        vramBlock(384, 256, 8, Array.from({ length: 8 * 16 }, () => 0x0303)),
        vramBlock(448, 0, 16, Array.from({ length: 16 * 16 }, () => MADE_COLOURS.peak)),
        u32(0),
    );
    const sections = [new Uint8Array(6), u32(9, 9, 9), section2, u32(7, 7), new Uint8Array(4)];
    const starts = sections.map((_, i) => 4 * sections.length + sections.slice(0, i).reduce((n, s) => n + s.length, 0));
    return packLzs(join(u32(sections.length, ...starts), ...sections));
}
