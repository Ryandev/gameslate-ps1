import { Bytes, guard } from '@mabelguide/sdk';

/*
 * The game's world, as its files have it: squares of 40 m, each a file of its own (kind 6), and the pieces the
 * squares of one set share (kind 5). Written from the disc's own bytes, checked there on every square (`world.disc.test.ts`).
 * Lengths inside a square are metres from its corner, y up as on the Map: the files count 256 to a metre, down the page.
 */
export const SH_BLOCK_M = 40;
const UNITS = 256;
const TURN_ONE = 4096;

const BLOCK_MAGIC = 0x14;
const PIECES_MAGIC = [0x30, 6] as const;
const MATERIAL_BYTES = 24;
const MODEL_BYTES = 16;
const PART_BYTES = 24;
const FACE_BYTES = 20;
const PIECE_NAME_BYTES = 16;
const GROUP_BYTES = 24;
const PLACED_BYTES = 36;
const COLLISION = 0x54;
const POINT_BYTES = 6;
const FLOOR_BYTES = 12;
const EDGE_BYTES = 10;
const NAME_BYTES = 8;
const UNTEXTURED = 0x7f;
const SEE_THROUGH = 0x80;

/** On an edge's side: nothing to stand on. */
export const SH_NO_FLOOR = 255;

/** One part of a model: its corners as x, y, z in turn, and its faces, each four corners drawn as 0 1 2 and 2 1 3. */
export interface ShPart {
    readonly corners: Float32Array;
    /** Four for each face: which corners. */
    readonly at: Uint8Array;
    /** Eight for each face: the picture's u and v for each corner. */
    readonly uv: Uint8Array;
    /** Two for each face: its material, -1 for none; and the row of the picture's palettes. */
    readonly paint: Int16Array;
    /** One for each face: 1 where the console may blend it with what is behind. */
    readonly seeThrough: Uint8Array;
}
export interface ShPieces {
    /** The names of the pictures the faces wear. */
    readonly materials: readonly string[];
    readonly models: ReadonlyMap<string, readonly ShPart[]>;
}

/** A piece where a square has it. */
export interface ShPlacedPiece {
    readonly name: string;
    readonly isShared: boolean;
    /** Three rows of three. */
    readonly turn: readonly number[];
    readonly move: readonly [x: number, y: number, z: number];
}

/** Something to stand on: its height at a point of it, and how that changes for a metre along x and z. */
export interface ShFloor {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly slopeX: number;
    readonly slopeZ: number;
}
export interface ShEdge {
    readonly from: readonly [x: number, z: number];
    readonly to: readonly [x: number, z: number];
    /** The floor on its right as it goes, x to the right and z up, and the one on its left; by their places in the square's list, or `SH_NO_FLOOR`. */
    readonly sides: readonly [number, number];
}
export interface ShBlock {
    readonly placed: readonly ShPlacedPiece[];
    readonly pieces: ShPieces;
    readonly floors: readonly ShFloor[];
    readonly edges: readonly ShEdge[];
}

const nameAt = (file: Bytes, at: number): string => {
    const end = Array.from({ length: NAME_BYTES }, (_, i) => i).find(i => file.readUInt8(at + i) === 0) ?? NAME_BYTES;
    return file.toString('latin1', at, at + end);
};
const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

function readPart(file: Bytes, at: number): ShPart {
    const [faces, corners] = [file.readUInt8(at), file.readUInt8(at + 1)];
    const [faceList, xyList, zList] = [file.readUInt32LE(at + 4), file.readUInt32LE(at + 8), file.readUInt32LE(at + 12)];
    const part = {
        corners: new Float32Array(3 * corners),
        at: new Uint8Array(4 * faces),
        uv: new Uint8Array(8 * faces),
        paint: new Int16Array(2 * faces),
        seeThrough: new Uint8Array(faces),
    };
    for (let i = 0; i < corners; i++) {
        part.corners[3 * i] = file.readInt16LE(xyList + 4 * i) / UNITS;
        part.corners[3 * i + 1] = -file.readInt16LE(xyList + 4 * i + 2) / UNITS;
        part.corners[3 * i + 2] = file.readInt16LE(zList + 2 * i) / UNITS;
    }
    for (let i = 0; i < faces; i++) {
        const face = faceList + FACE_BYTES * i;
        /* u and v of the four corners: the first two have the palette and the page between them */
        part.uv[8 * i] = file.readUInt8(face);
        part.uv[8 * i + 1] = file.readUInt8(face + 1);
        part.uv[8 * i + 2] = file.readUInt8(face + 4);
        part.uv[8 * i + 3] = file.readUInt8(face + 5);
        for (let k = 0; k < 4; k++) part.uv[8 * i + 4 + k] = file.readUInt8(face + 8 + k);
        const paint = file.readUInt8(face + 7);
        part.paint[2 * i] = (paint & UNTEXTURED) === UNTEXTURED ? -1 : paint & UNTEXTURED;
        part.paint[2 * i + 1] = file.readUInt16LE(face + 2) >> 6;
        part.seeThrough[i] = (paint & SEE_THROUGH) === 0 ? 0 : 1;
        for (let k = 0; k < 4; k++) {
            const corner = file.readUInt8(face + 12 + k);
            guard(corner < corners, 'a face of Silent Hill has a corner its part has not');
            part.at[4 * i + k] = corner;
        }
    }
    return part;
}

/** A file of shared pieces, or a square's own. */
export function readShPieces(contents: Uint8Array): ShPieces {
    const file = new Bytes(contents);
    guard(PIECES_MAGIC.every((byte, i) => file.readUInt8(i) === byte), "these aren't Silent Hill's pieces");
    const [materials, models] = [file.readUInt32LE(4), file.readUInt32LE(12)];
    return {
        materials: times(file.readUInt8(3), i => nameAt(file, materials + MATERIAL_BYTES * i)),
        models: new Map(times(file.readUInt8(8), i => {
            const model = models + MODEL_BYTES * i;
            const parts = file.readUInt32LE(model + 12);
            return [nameAt(file, model), times(file.readUInt8(model + 8), j => readPart(file, parts + PART_BYTES * j))] as const;
        })),
    };
}

function readPlaced(file: Bytes): ShPlacedPiece[] {
    const [names, groups] = [file.readUInt32LE(0x14), file.readUInt32LE(0x18)];
    const known = times(file.readUInt8(8), i => ({ isShared: file.readUInt32LE(names + PIECE_NAME_BYTES * i) !== 0, name: nameAt(file, names + PIECE_NAME_BYTES * i + 4) }));
    return times(file.readUInt8(9), i => groups + GROUP_BYTES * i).flatMap(group => {
        const list = file.readUInt32LE(group + 12);
        return times(file.readUInt8(group), (j): ShPlacedPiece => {
            const at = list + PLACED_BYTES * j;
            const piece = known[file.readUInt32LE(at)];
            guard(piece !== undefined, 'a square of Silent Hill places a piece it has no name for');
            const turn = times(9, k => file.readInt16LE(at + 4 + 2 * k) / TURN_ONE);
            /* the file's y runs down: what turns y into x or z, or them into y, changes its sign with it */
            for (const k of [1, 3, 5, 7]) turn[k] = 0 - (turn[k] ?? 0);
            return { ...piece, turn, move: [file.readInt32LE(at + 24) / UNITS, 0 - file.readInt32LE(at + 28) / UNITS, file.readInt32LE(at + 32) / UNITS] };
        });
    });
}

function readGround(file: Bytes): Pick<ShBlock, 'floors' | 'edges'> {
    const list = (field: number): number => COLLISION + file.readUInt32LE(COLLISION + field);
    const [points, floors, edges] = [list(12), list(16), list(20)];
    const [pointCount, floorCount] = [file.readUInt8(COLLISION + 8), file.readUInt8(COLLISION + 9)];
    const pointAt = (number: number): readonly [number, number] => {
        guard(number < pointCount, "an edge of Silent Hill's ground has a point its square has not");
        return [file.readInt16LE(points + POINT_BYTES * number) / UNITS, file.readInt16LE(points + POINT_BYTES * number + 4) / UNITS];
    };
    return {
        floors: times(floorCount, i => {
            const at = floors + FLOOR_BYTES * i;
            return {
                x: file.readInt16LE(at) / UNITS,
                y: 0 - file.readInt16LE(at + 2) / UNITS,
                z: file.readInt16LE(at + 4) / UNITS,
                slopeX: 0 - file.readInt16LE(at + 8) / TURN_ONE,
                slopeZ: 0 - file.readInt16LE(at + 10) / TURN_ONE,
            };
        }),
        edges: times(file.readUInt8(COLLISION + 10), i => {
            const at = edges + EDGE_BYTES * i;
            const sides = [file.readUInt8(at + 8), file.readUInt8(at + 9)] as const;
            guard(sides.every(side => side === SH_NO_FLOOR || side < floorCount), "an edge of Silent Hill's ground is on a floor its square has not");
            return { from: pointAt(file.readUInt8(at + 6)), to: pointAt(file.readUInt8(at + 7)), sides };
        }),
    };
}

/** One square of 40 m. */
export function readShBlock(contents: Uint8Array): ShBlock {
    const file = new Bytes(contents);
    guard(file.readUInt8(0) === BLOCK_MAGIC, "this isn't one of Silent Hill's squares");
    return { placed: readPlaced(file), pieces: readShPieces(contents.subarray(file.readUInt32LE(4))), ...readGround(file) };
}

/** How high a floor is at a spot of its square. */
export const shHeightOf = (floor: ShFloor, x: number, z: number): number => floor.y + floor.slopeX * (x - floor.x) + floor.slopeZ * (z - floor.z);

type Run = readonly [from: number, to: number];

/** How far a spot is from a line, and how far off the line itself drawn on: of two that meet nearest it, the second tells its side. */
function offLine({ from, to }: ShEdge, x: number, z: number): { readonly near: number; readonly right: number } {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1;
    const along = Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[1]) * dz) / (length * length)));
    return { near: Math.hypot(x - from[0] - along * dx, z - from[1] - along * dz), right: ((x - from[0]) * dz - (z - from[1]) * dx) / length };
}

/** Whether a spot is on the side of its nearest line that the floor is on. */
function isOnSide(edges: readonly ShEdge[], floor: number, x: number, z: number): boolean {
    let best = { near: Infinity, right: 0, isRight: false };
    for (const edge of edges) {
        const off = offLine(edge, x, z);
        const isNearer = off.near < best.near - SAME_M || (off.near < best.near + SAME_M && Math.abs(off.right) > Math.abs(best.right));
        if (isNearer) best = { ...off, isRight: edge.sides[0] === floor };
    }
    return best.right > 0 === best.isRight;
}
const SAME_M = 1e-6;
/** Every corner is on a whole unit: between two units no row goes through one, or along a line. */
const OFF_GRID_M = 1 / (4 * UNITS);

/**
 * Where a floor is across its square at each z, as runs along x. One that runs on into the next square has no line where it
 * leaves its own, so it is told by which side of its lines it is on and not by going round it.
 */
export function shFloorRuns({ edges }: Pick<ShBlock, 'edges'>, floor: number): (row: number) => Run[] {
    const own = edges.filter(({ sides }) => sides[0] !== sides[1] && sides.includes(floor));
    return row => {
        const z = row + OFF_GRID_M;
        const cuts = own.filter(({ from, to }) => from[1] > z !== to[1] > z).map(({ from, to, sides }) => ({
            x: from[0] + ((to[0] - from[0]) * (z - from[1])) / (to[1] - from[1]),
            isInAfter: (sides[0] === floor) === to[1] > from[1],
        })).sort((a, b) => a.x - b.x);
        const [first] = cuts;
        if (!first) return own.length > 0 && isOnSide(own, floor, SH_BLOCK_M / 2, z) ? [[0, SH_BLOCK_M]] : [];
        const runs = cuts.flatMap(({ x, isInAfter }, i): Run[] => (isInAfter ? [[x, cuts[i + 1]?.x ?? SH_BLOCK_M]] : []));
        return first.isInAfter ? runs : [[0, first.x], ...runs];
    };
}
