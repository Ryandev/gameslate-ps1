import { guard, guardNotNull } from '@mabelguide/sdk';
import type { Bof4Figure } from './there.js';

/*
 * A map's ground, as the game keeps it: layers of tiles two cells a side, each with ground of its own or faces (a wall,
 * a roof), things that are put down on it, and for each cell what may be done there. A map has several sections (the
 * rooms), and a section several floors, one over another.
 */
const AT = { layers: 4, models: 0x24, cells: 0xa4, floors: 0xc4, pages: 0xe4, palettes: 0x104, moving: 0x124, modelColours: 0x128 } as const;
const [TILE_BYTES, FACE_BYTES, MODEL_FACE_BYTES, THING_BYTES] = [16, 32, 24, 12];
/** A picture that moves: where it is shown, how large it is, and where each of its eight steps lies. */
const MOVING = { bytes: 0x2c, to: 4, size: 8, fromX: 0xc, fromY: 0x1c } as const;
const NO_FACES = 0x3ff;
/** Every colour as its picture has it. */
const PLAIN_LIGHT = 0x4210;
type Point = readonly [x: number, y: number, z: number];
/** How many of a map's own textures there are: the ones after are the game's. */
export const BOF4_TEXTURES = 29;
/** A tile's side in the game's units, and a cell's. */
export const [BOF4_TILE, BOF4_CELL] = [256, 128];
/** Every number of a corner is sixteen of the game's units. */
const STEP = 16;
const BOTH_HALVES = 3;
/** A face can be only for the eye, whole or by a half. */
const standsOf = (flags: number): number => ((flags & 4) !== 0 ? 0 : BOTH_HALVES & ~flags);

export interface Bof4Corner {
    readonly x: number;
    /** Up. */
    readonly y: number;
    readonly z: number;
    readonly u: number;
    readonly v: number;
    /** The light on it, as the console has it: five bits each, red the highest. */
    readonly light: number;
}
export interface Bof4Face {
    readonly corners: readonly [Bof4Corner, Bof4Corner, Bof4Corner, Bof4Corner];
    readonly texture: number;
    readonly isGlassy: boolean;
    /** Which of its halves one can stand on: a bit each for the first and the second. */
    readonly stands: number;
    /** The tile it belongs to, and is stood on in; null for a thing, which is stood on wherever it is. */
    readonly tile: { readonly x: number; readonly z: number } | null;
}

/** What may be done in a cell, by the byte the game keeps of it. */
const [WALL, EXIT, STAIR, CLOSED] = [0x10, 0xa0, 0xc0, 0x40];
const IN_THE_WAY: ReadonlySet<number> = new Set([WALL, 0x11, 0x12, 0x13, 0x30, 0x50, 0xa3, 0xf0, 0xf1, 0xf2, 0xff]);
export const isBof4Wall = (cell: number): boolean => IN_THE_WAY.has(cell) || (cell & 0xf0) === CLOSED;
export const isBof4Exit = (cell: number): boolean => (cell & 0xf0) === EXIT && !isBof4Wall(cell);
export const isBof4Stair = (cell: number): boolean => (cell & 0xf0) === STAIR;

/** A part of the picture memory that is copied to another, in the console's words. */
export interface Bof4Moving {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly fromX: number;
    readonly fromY: number;
}

interface Tiles {
    readonly width: number;
    readonly height: number;
    readonly tiles: number;
    readonly faces: number;
    readonly pool: number;
    /** For each row, the first tile it has, how many, and where they are. */
    readonly rows: readonly { readonly from: number; readonly count: number; readonly first: number }[];
}

export interface Bof4Floor {
    /** Its number in the map, which is the section's number for the section's first. */
    readonly number: number;
    readonly layer: number;
    readonly cells: number;
    /** In cells. */
    readonly width: number;
    readonly height: number;
}

/** How wide and high a tile's picture is, less one, by its two bits. */
const PICTURE_SIZES = [[31, 31], [15, 15], [47, 31], [63, 31]] as const;
type Spot = readonly [u: number, v: number];
const pictureSize = (bits: number): Spot => PICTURE_SIZES[bits & 3] ?? PICTURE_SIZES[0];

/** The four corners of a tile's picture: it can be turned by quarters, and turned over. */
export function cornersOfPicture(turn: number, isFlipped: boolean, [u, v]: Spot, [width, height]: Spot): readonly [Spot, Spot, Spot, Spot] {
    const [near, far]: [Spot, Spot] = [[u, v], [u + width, v + height]];
    /* turned a quarter either way, the picture's own corners are the second and the third */
    const isAcross = turn === 0 || turn === 3;
    const [p, q] = turn === 0 || turn === 1 ? [near, far] : [far, near];
    const [one, other]: [Spot, Spot] = isFlipped ? [[p[0], q[1]], [q[0], p[1]]] : [[q[0], p[1]], [p[0], q[1]]];
    return isAcross ? [p, one, other, q] : [one, p, q, other];
}

export class Bof4Block {
    private readonly view: DataView;
    private readonly layers = new Map<number, Tiles>();
    readonly floorCount: number;

    constructor(readonly name: string, private readonly bytes: Uint8Array) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        this.floorCount = this.u8(3);
    }

    private u8(at: number): number {
        const value = this.bytes[at];
        guardNotNull(value, () => `${this.name}: nothing at ${at}`);
        return value;
    }
    private s8(at: number): number {
        return (this.u8(at) << 24) >> 24;
    }
    private u16(at: number): number {
        return this.view.getUint16(at, true);
    }
    private u32(at: number): number {
        return this.view.getUint32(at, true);
    }

    /** A texture's page and its colours, as the console's two words for them. */
    texture(number: number): { page: number; clut: number } {
        const [page, colours] = [this.u8(AT.pages + number), this.u8(AT.palettes + number)];
        return { page, clut: ((0xf0 | (colours & 15)) << 6) | (colours >> 4) };
    }

    /**
     * The first step of each picture that moves (water, lava). The game copies one after another to where the ground
     * takes its picture from; until then only a mark of its makers' lies there.
     */
    moving(): Bof4Moving[] {
        const table = this.u32(AT.moving);
        if (table === 0) return [];
        return Array.from({ length: this.u16(table) }, (_, i): Bof4Moving => {
            const at = table + 4 + i * MOVING.bytes;
            const [x, y] = [this.u16(at + MOVING.to), this.u16(at + MOVING.to + 2)];
            return { x, y, width: this.u16(at + MOVING.size), height: this.u16(at + MOVING.size + 2), fromX: this.u16(at + MOVING.fromX), fromY: this.u16(at + MOVING.fromY) };
        });
    }

    private tilesOf(number: number): Tiles {
        const known = this.layers.get(number);
        if (known) return known;
        const at = this.u32(AT.layers + number * 4);
        const [width, height, rowsAt] = [this.u16(at), this.u16(at + 2), at + this.u32(at + 4)];
        const rows = Array.from({ length: height }, (_, row) => {
            const word = this.u32(rowsAt + row * 4);
            return { from: word & 0xff, count: (word >>> 8) & 0xff, first: word >>> 16 };
        });
        const layer = { width, height, rows, tiles: at + this.u32(at + 8), faces: at + this.u32(at + 12), pool: at + this.u32(at + 16) };
        this.layers.set(number, layer);
        return layer;
    }

    private floorAt(number: number): number {
        guard(number < this.floorCount, () => `${this.name} has no floor ${number}`);
        return this.u32(AT.floors + number * 4);
    }

    floor(number: number): Bof4Floor {
        const at = this.floorAt(number);
        const layer = this.u8(at);
        const { width, height } = this.tilesOf(layer);
        return { number, layer, cells: this.u8(at + 1), width: width * 2, height: height * 2 };
    }

    /** Each section by its number, with its floors from the lowest. */
    sections(): Bof4Floor[][] {
        const out: Bof4Floor[][] = [];
        for (let first = 0; first < this.floorCount;) {
            const count = ((this.u8(this.floorAt(first) + 3) & 0xe) >> 1) + 1;
            const numbers = Array.from({ length: count }, (_, i) => first + i).filter(number => number < this.floorCount);
            out.push(numbers.map(number => this.floor(number)));
            first += count;
        }
        return out;
    }

    /** What may be done in each of a floor's cells, row by row. */
    cellsOf({ cells, width, height }: Bof4Floor): Uint8Array {
        const at = this.u32(AT.cells + cells * 4);
        return this.bytes.subarray(at, at + width * height);
    }

    /** What a layer is made of: its ground first, then the faces that stand on it. */
    facesOf(floor: Bof4Floor): { ground: Bof4Face[]; faces: Bof4Face[] } {
        const layer = this.tilesOf(floor.layer);
        const [ground, faces]: [Bof4Face[], Bof4Face[]] = [[], []];
        layer.rows.forEach(({ from, count, first }, row) => {
            for (let i = 0; i < count; i++) {
                const [at, x, z] = [layer.tiles + (first + i) * TILE_BYTES, (from + i) * BOF4_TILE, row * BOF4_TILE];
                const isGround = (this.u8(at) & 1) !== 0;
                if (isGround) ground.push(this.groundFace(at, x, z));
                for (const face of this.facesAt(layer, at, isGround)) faces.push(this.standingFace(face, x, z));
            }
        });
        return { ground, faces };
    }

    private facesAt({ faces, pool }: Tiles, at: number, isGround: boolean): number[] {
        let [count, first] = [this.u16(at) >> 1, this.u16(at + 2)];
        if (isGround) {
            const group = this.u8(at + 1) | ((this.u8(at + 2) & 0xc0) << 2);
            if (group === NO_FACES) return [];
            [count, first] = [this.u16(faces + group * 4), this.u16(faces + group * 4 + 2)];
        }
        return Array.from({ length: count }, (_, i) => pool + (first + i) * FACE_BYTES);
    }

    private groundFace(at: number, x: number, z: number): Bof4Face {
        const [flags, look, cell] = [this.u8(at), this.u8(at + 2), this.u8(at + 3)];
        const spots = cornersOfPicture((flags >> 2) & 3, (flags & 2) !== 0, [(cell << 4) & 0xff, cell & 0xf0], pictureSize(look >> 4));
        const corner = (i: 0 | 1 | 2 | 3): Bof4Corner => ({
            x: x + (i & 1) * BOF4_TILE, y: this.s8(at + 4 + i) * STEP, z: z + (i >> 1) * BOF4_TILE,
            u: spots[i][0] & 0xff, v: spots[i][1] & 0xff, light: this.u16(at + 8 + i * 2),
        });
        return { corners: [corner(0), corner(1), corner(2), corner(3)], texture: look & 15, isGlassy: (flags & 0x10) !== 0, stands: BOTH_HALVES, tile: { x, z } };
    }

    private standingFace(at: number, x: number, z: number): Bof4Face {
        const corner = (i: number): Bof4Corner => ({
            x: x + this.s8(at + i * 4) * STEP, y: this.s8(at + i * 4 + 1) * STEP, z: z + this.s8(at + i * 4 + 2) * STEP,
            u: this.u8(at + 0x10 + i * 2), v: this.u8(at + 0x11 + i * 2), light: this.u16(at + 0x18 + i * 2),
        });
        const flags = this.u8(at + 7);
        return { corners: [corner(0), corner(1), corner(2), corner(3)], texture: this.u8(at + 3), isGlassy: (flags & 0x10) !== 0, stands: standsOf(flags), tile: { x, z } };
    }

    /** What is put down on a floor: stalls, trees, furniture. */
    thingsOf({ number }: Bof4Floor): Bof4Face[] {
        const floor = this.floorAt(number);
        return Array.from({ length: this.u8(floor + 2) }, (_, i) => floor + 4 + i * THING_BYTES)
            .filter(at => (this.u8(at + 2) & 0x20) !== 0)
            .flatMap(at => this.thing(at));
    }

    private thing(at: number): Bof4Face[] {
        const [shape, colours, flags] = [this.u8(at), this.u8(at + 1), this.u8(at + 2)];
        const table = this.u32(AT.modelColours);
        const lights = table + this.u16(table + 4 + colours * 2);
        const [x, y, z] = [this.u16(at + 4) * STEP, ((this.u16(at + 6) << 16) >> 16) * STEP, this.u16(at + 8) * STEP];
        const quarter = flags & 3;
        const placed = ([across, up, down]: Point): Point => {
            const [right, along] = quarter === 0 ? [across, down] : quarter === 1 ? [down, 0 - across] : quarter === 2 ? [0 - across, 0 - down] : [0 - down, across];
            return [x + right, y + up, z + along];
        };
        return this.shape(shape, placed, { isGround: (flags & 8) !== 0, light: (face, i) => this.u16(lights + face * 8 + i * 2) });
    }

    /** A thing the map's program stands there, in a light of its own. */
    figure({ shape, x, y, z, lean }: Bof4Figure): Bof4Face[] {
        const [along, over] = [Math.cos(lean * 2 * Math.PI), Math.sin(lean * 2 * Math.PI)];
        const placed = ([across, up, down]: Point): Point => [x + across * along - up * over, y + across * over + up * along, z + down];
        return this.shape(shape, placed, { isGround: false, light: () => PLAIN_LIGHT });
    }

    private shape(number: number, placed: (corner: Point) => Point, { isGround, light }: { isGround: boolean; light: (face: number, corner: number) => number }): Bof4Face[] {
        /* as the game has it, a number past the last shape is nothing to draw */
        if (number >= this.u8(1)) return [];
        const model = this.u32(AT.models + number * 4);
        return Array.from({ length: this.u16(model) }, (_, face): Bof4Face => {
            const from = model + 8 + face * MODEL_FACE_BYTES;
            const corner = (i: number): Bof4Corner => {
                const [x, y, z] = placed([this.s8(from + i * 4) * STEP, this.s8(from + i * 4 + 1) * STEP, this.s8(from + i * 4 + 2) * STEP]);
                return { x, y, z, u: this.u8(from + 0x10 + i * 2), v: this.u8(from + 0x11 + i * 2), light: light(face, i) };
            };
            const kept = this.u8(from + 7);
            return { corners: [corner(0), corner(1), corner(2), corner(3)], texture: this.u8(from + 3), isGlassy: (kept & 0x10) !== 0, stands: isGround ? standsOf(kept) : 0, tile: null };
        });
    }
}
