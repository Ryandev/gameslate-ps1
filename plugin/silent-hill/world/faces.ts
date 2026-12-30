import { guard, guardNotNull } from '@mabelguide/sdk';
import { SH_BLOCK_M, type ShPart, type ShPieces, type ShPlacedPiece } from './block.js';
import { shSquareId, type ShSet, type ShWorld } from './block-sets.js';
import type { ShDrawnSquare } from './floors.js';
import { shPlaced } from './placing.js';
import type { ShTile } from './textures.js';

/*
 * Every face of a floor that can be seen from above, put where it belongs. A street has over a hundred thousand, and
 * this runs in the app's sandbox, so they are kept as plain lists of numbers.
 */
export interface ShFaces {
    readonly count: number;
    /** x, y and z of four corners, drawn as 0 1 2 and 2 1 3. */
    readonly at: Float32Array;
    /** u and v of the four, in dots of the picture. */
    readonly uv: Uint8Array;
    readonly tile: Uint16Array;
    /** Which of the floor's squares it is in. */
    readonly square: Uint16Array;
    readonly tiles: readonly ShTile[];
}

const CORNERS = 4;
const FIRST_FACES = 1 << 13;

class FaceList {
    count = 0;
    at = new Float32Array(FIRST_FACES * CORNERS * 3);
    uv = new Uint8Array(FIRST_FACES * CORNERS * 2);
    tile = new Uint16Array(FIRST_FACES);
    square = new Uint16Array(FIRST_FACES);
    readonly tiles: ShTile[] = [];
    private readonly known = new Map<string, number>();

    /** Room for one face more. */
    grow(): void {
        if (this.count < this.tile.length) return;
        const size = 2 * this.tile.length;
        const more = { at: new Float32Array(size * CORNERS * 3), uv: new Uint8Array(size * CORNERS * 2), tile: new Uint16Array(size), square: new Uint16Array(size) };
        more.at.set(this.at);
        more.uv.set(this.uv);
        more.tile.set(this.tile);
        more.square.set(this.square);
        Object.assign(this, more);
    }

    tileFor(picture: string, row: number, isSeeThrough: boolean): number {
        const key = `${picture}:${row}:${isSeeThrough ? 1 : 0}`;
        const had = this.known.get(key);
        if (had !== undefined) return had;
        const made = this.tiles.push({ picture, row, isSeeThrough, left: 255, top: 255, right: 0, bottom: 0 }) - 1;
        this.known.set(key, made);
        return made;
    }
}

/** A part's corners on the floor. */
function placeCorners({ corners }: ShPart, { turn, move }: ShPlacedPiece, { square, placing }: ShDrawnSquare): Float32Array {
    const out = new Float32Array(corners.length);
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = turn;
    const [left, up, near] = [move[0] + square.x * SH_BLOCK_M, move[1], move[2] + square.z * SH_BLOCK_M];
    /* where x and z go when the square is turned */
    const [zero, along, on] = [shPlaced(placing, { x: 0, z: 0 }), shPlaced(placing, { x: 1, z: 0 }), shPlaced(placing, { x: 0, z: 1 })];
    const [xx, xz, zx, zz] = [along.x - zero.x, along.z - zero.z, on.x - zero.x, on.z - zero.z];
    for (let n = 0; n < corners.length; n += 3) {
        const [x, y, z] = [corners[n] ?? 0, corners[n + 1] ?? 0, corners[n + 2] ?? 0];
        const inX = a * x + b * y + c * z + left;
        const inZ = g * x + h * y + i * z + near;
        out[n] = xx * inX + zx * inZ + zero.x;
        out[n + 1] = d * x + e * y + f * z + up;
        out[n + 2] = xz * inX + zz * inZ + zero.z;
    }
    return out;
}

/** Less than this of a face to be seen from above and it stands upright. */
const UPRIGHT = 1e-4;

/** Turned to the ground: a ceiling, or the underside of something, which the game doesn't draw from above either. */
function isUnderside(at: Float32Array, from: number): boolean {
    const [x, z] = [at[from] ?? 0, at[from + 2] ?? 0];
    const seen = ((at[from + 5] ?? 0) - z) * ((at[from + 6] ?? 0) - x) - ((at[from + 3] ?? 0) - x) * ((at[from + 8] ?? 0) - z);
    return seen < 0 - UPRIGHT;
}

function addPart(list: FaceList, part: ShPart, corners: Float32Array, { tiles, square }: { tiles: (material: number, row: number, isSeeThrough: boolean) => number; square: number }): void {
    for (let face = 0; face < part.seeThrough.length; face++) {
        const material = part.paint[2 * face] ?? -1;
        if (material < 0) continue;
        const tile = tiles(material, part.paint[2 * face + 1] ?? 0, part.seeThrough[face] === 1);
        if (tile < 0) continue;
        list.grow();
        const to = list.count * CORNERS;
        for (let k = 0; k < CORNERS; k++) {
            const corner = 3 * (part.at[4 * face + k] ?? 0);
            list.at[3 * (to + k)] = corners[corner] ?? 0;
            list.at[3 * (to + k) + 1] = corners[corner + 1] ?? 0;
            list.at[3 * (to + k) + 2] = corners[corner + 2] ?? 0;
        }
        if (isUnderside(list.at, 3 * to)) continue;
        const bounds = list.tiles[tile];
        guardNotNull(bounds, 'a face has its tile');
        for (let k = 0; k < CORNERS; k++) {
            const [u, v] = [part.uv[8 * face + 2 * k] ?? 0, part.uv[8 * face + 2 * k + 1] ?? 0];
            list.uv[2 * (to + k)] = u;
            list.uv[2 * (to + k) + 1] = v;
            if (u < bounds.left) bounds.left = u;
            if (u > bounds.right) bounds.right = u;
            if (v < bounds.top) bounds.top = v;
            if (v > bounds.bottom) bounds.bottom = v;
        }
        list.tile[list.count] = tile;
        list.square[list.count] = square;
        list.count++;
    }
}

export function shFaces(world: Pick<ShWorld, 'picture'>, set: ShSet, squares: readonly ShDrawnSquare[]): ShFaces {
    const list = new FaceList();
    const shared = set.shared();
    const has = new Map<string, boolean>();
    const isOnDisc = (picture: string): boolean => {
        const known = has.get(picture) ?? world.picture(picture) !== null;
        has.set(picture, known);
        return known;
    };
    const tilesOf = ({ materials }: ShPieces) => (material: number, row: number, isSeeThrough: boolean): number => {
        const picture = materials[material];
        /* the disc has no picture for one of its materials: the game draws nothing there */
        return picture === undefined || !isOnDisc(picture) ? -1 : list.tileFor(picture, row, isSeeThrough);
    };
    const ofShared = shared && tilesOf(shared);
    squares.forEach((drawn, square) => {
        const { placed, pieces } = set.block(drawn.square);
        const ofOwn = tilesOf(pieces);
        for (const piece of placed) {
            const model = (piece.isShared ? shared : pieces)?.models.get(piece.name);
            const tiles = piece.isShared ? ofShared : ofOwn;
            /* a few squares name a shared piece the disc no longer has (`world.disc.test.ts` counts them) */
            guard(model !== undefined || piece.isShared, () => `square ${shSquareId(drawn.square)} has no piece ${piece.name}`);
            if (model && tiles) for (const part of model) addPart(list, part, placeCorners(part, piece, drawn), { tiles, square });
        }
    });
    return list;
}
