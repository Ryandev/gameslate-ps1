import { describe, expect, it } from 'vitest';
import { shSquareId } from './block-sets.js';
import type { ShFaces } from './faces.js';
import type { ShDrawnSquare } from './floors.js';
import { shSinkHidden } from './overlaps.js';
import { SH_FLOOR, SH_NOTHING } from './walkable.js';

/* Faces and rooms made up. Each room is its own square of 40 m, put with its corner at (0, 0), so they lie on one another. */
type Box = readonly [left: number, near: number, right: number, far: number];
interface MadeFace {
    readonly room: number;
    readonly box: Box;
    readonly y?: number;
    /** How much higher the right side is. */
    readonly rise?: number;
}
interface MadeRoom {
    readonly walked?: Box;
    readonly yard?: boolean;
}
const SIDE = 40;
const DOT_PER_METRE = 1;
const LEAST_M = 0.02;

function heights(made: readonly MadeFace[], rooms: readonly MadeRoom[], quarters = 0): number[] {
    const turned = (x: number, z: number): readonly [number, number] => (quarters === 0 ? [x, z] : [0 - x, 0 - z]);
    const at = made.flatMap(({ box: [left, near, right, far], y = 0, rise = 0 }) =>
        [[left, y, near], [left, y, far], [right, y + rise, near], [right, y + rise, far]].flatMap(([x = 0, up = 0, z = 0]) => {
            const [px, pz] = turned(x, z);
            return [px, up, pz];
        }));
    const faces: ShFaces = { count: made.length, at: Float32Array.from(at), uv: new Uint8Array(8 * made.length), tile: new Uint16Array(made.length), square: Uint16Array.from(made, f => f.room), tiles: [] };
    const squares = rooms.map(({ yard }, x): ShDrawnSquare => {
        const square = { x, z: 0 };
        const placing = quarters === 0 ? { x: -SIDE * x, z: 0, quarters, isByDoor: false } : { x: SIDE * x, z: 0, quarters, isByDoor: false };
        return { square, cell: shSquareId(square), placing, places: [], yard: yard ? [square] : null };
    });
    const kinds = rooms.map(({ walked: [left, near, right, far] = [0, 0, 0, 0] }) =>
        Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (i % SIDE >= left && i % SIDE < right && Math.floor(i / SIDE) >= near && Math.floor(i / SIDE) < far ? SH_FLOOR : SH_NOTHING)));
    shSinkHidden(faces, squares, { walkable: { side: SIDE, kinds, past: () => -1 }, dotsPerMetre: DOT_PER_METRE });
    return made.map((_, i) => faces.at[12 * i + 1] ?? NaN);
}
/** Which is seen, and that the other is still there, clearly lower and not by much. */
function topOf(made: readonly MadeFace[], rooms: readonly MadeRoom[], quarters = 0): number {
    const [a = NaN, b = NaN] = heights(made, rooms, quarters);
    expect(Math.abs(a - b)).toBeGreaterThan(LEAST_M);
    expect(Math.abs(a - b)).toBeLessThan(0.1);
    expect(Math.max(a, b)).toBe(0);
    return a > b ? 0 : 1;
}

const HALL: Box = [0, 0, 10, 10];
const BY_DOOR: Box = [4, 4, 8, 8];

describe('faces in one plane', () => {
    it.each([0, 2])('SH1-29: has the floor he can walk on over a copy of it in the next room, turned %i quarters', quarters => {
        expect(topOf([{ room: 0, box: HALL }, { room: 1, box: BY_DOOR }], [{ walked: HALL }, { walked: [20, 20, 30, 30] }], quarters)).toBe(0);
        expect(topOf([{ room: 0, box: HALL }, { room: 1, box: BY_DOOR }], [{ walked: [20, 20, 30, 30] }, { walked: BY_DOOR }], quarters)).toBe(1);
    });

    it('SH1-29: has the bigger room’s over the other’s where he can walk on both, whichever comes first', () => {
        const [big, small]: [MadeRoom, MadeRoom] = [{ walked: [0, 0, 20, 20] }, { walked: HALL }];
        expect(topOf([{ room: 0, box: BY_DOOR }, { room: 1, box: BY_DOOR }], [big, small])).toBe(0);
        expect(topOf([{ room: 0, box: BY_DOOR }, { room: 1, box: BY_DOOR }], [small, big])).toBe(1);
    });

    it('SH1-29: has the smaller face over the other where he can walk on neither, and in one room', () => {
        expect(topOf([{ room: 0, box: HALL }, { room: 1, box: BY_DOOR }], [{}, {}])).toBe(1);
        expect(topOf([{ room: 0, box: BY_DOOR }, { room: 0, box: HALL }], [{ walked: HALL }])).toBe(0);
    });

    it('SH1-29: has a yard over the streets, being drawn only while he is in it', () => {
        expect(topOf([{ room: 0, box: HALL }, { room: 1, box: BY_DOOR }], [{ walked: HALL }, { yard: true }])).toBe(1);
    });

    it('SH1-29: keeps a patch on its own floor when that goes under another room’s', () => {
        const [hall = NaN, copy = NaN, patch = NaN] = heights([{ room: 0, box: HALL }, { room: 1, box: HALL }, { room: 1, box: BY_DOOR }], [{ walked: HALL }, {}]);
        expect(hall).toBeGreaterThan(patch);
        expect(patch).toBeGreaterThan(copy);
    });

    it('SH1-29: has what lay a little under a face that is put lower still under it', () => {
        const [, copy = NaN, below = NaN] = heights([{ room: 0, box: HALL }, { room: 1, box: HALL }, { room: 1, box: HALL, y: -0.01 }], [{ walked: HALL }, {}]);
        expect(copy - below).toBeGreaterThan(LEAST_M);
    });

    it('SH1-29: does the same with two slopes', () => {
        expect(topOf([{ room: 0, box: HALL, rise: 3 }, { room: 1, box: HALL, rise: 3 }], [{ walked: HALL }, {}])).toBe(0);
    });

    it('SH1-29: leaves alone what only meets at an edge, lies well over another, slopes another way or is never drawn with it', () => {
        const rooms = [{ walked: HALL }, {}];
        expect(heights([{ room: 0, box: HALL }, { room: 1, box: [10, 0, 20, 10] }], rooms)).toEqual([0, 0]);
        expect(heights([{ room: 0, box: HALL }, { room: 1, box: HALL, y: -1 }], rooms)).toEqual([0, -1]);
        expect(heights([{ room: 0, box: HALL }, { room: 1, box: HALL, rise: 1 }], rooms)).toEqual([0, 0]);
        expect(heights([{ room: 0, box: HALL }, { room: 1, box: HALL }], [{ yard: true }, { yard: true }])).toEqual([0, 0]);
    });
});
