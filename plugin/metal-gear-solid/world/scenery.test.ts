import { describe, expect, it } from 'vitest';
import type { GridKinds } from '../../world-drawing/grid-edges.js';
import type { MgsFaces, MgsTile } from './faces.js';
import { mgsWithoutScenery } from './scenery.js';
import { MGS_FLOOR, MGS_NOTHING, MGS_SPOT_M } from './walked.js';

/* A made-up floor of 100 spots by 100 with a way 20 spots wide down its middle. */
const SIDE = 100;
const GRID = { left: 0, near: 0, side: SIDE } as const;
const way = (from: number, to: number): GridKinds => ({ side: SIDE, past: () => MGS_NOTHING, kinds: [Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (i % SIDE >= from && i % SIDE < to ? MGS_FLOOR : MGS_NOTHING))] });
const [LID, STONE, CLIFF] = [0, 1, 2];
const tile = (picture: number, isLid = false): MgsTile => ({ picture, isLid, isSeeThrough: false, left: 0, top: 0, right: 1, bottom: 1 });
const TILES = [tile(1, true), tile(2), tile(3)];

/** Faces from one spot across to another, each with its tile. */
function facesOf(list: readonly (readonly [from: number, to: number, tile: number])[]): MgsFaces {
    const at = list.flatMap(([from, to]) => [[from, 10], [to, 10], [from, 20], [to, 20]].flatMap(([x = 0, z = 0]) => [(x + 0.5) * MGS_SPOT_M, 0, (z + 0.5) * MGS_SPOT_M]));
    return { count: list.length, at: Float32Array.from(at), uv: new Float32Array(8 * list.length), tile: Uint16Array.from(list, one => one[2]), square: new Uint16Array(list.length), tiles: TILES };
}
const kept = (list: readonly (readonly [number, number, number])[], walked = way(40, 60), anywhere = walked): number[] =>
    [...mgsWithoutScenery(facesOf(list), { walked, anywhere, grid: GRID }, [3]).at].filter((_, i) => i % 12 === 0).map(x => Math.round(x / MGS_SPOT_M - 0.5));

describe('Metal Gear Solid: what only blocks the view', () => {
    it('MGS-19: takes the black lid off a way he walks, and leaves it on the walls beside it', () => {
        expect(kept([[45, 55, LID], [30, 41, LID], [10, 20, LID]])).toEqual([30, 10]);
        expect(kept([[45, 55, STONE]])).toEqual([45]);
    });

    it('MGS-19: leaves out what is far from anywhere he walks, on any floor, and what is only the country round', () => {
        const farOff = Math.ceil(4 / MGS_SPOT_M) + 2;
        expect(kept([[39 - farOff, 39 - farOff + 1, STONE], [30, 39, STONE], [45, 55, CLIFF]])).toEqual([30]);
        expect(kept([[1, 2, STONE]], way(40, 60), way(0, 60))).toEqual([1]);
    });

    it('MGS-19: leaves a floor whole where nothing is known to be walked', () => {
        expect(kept([[1, 2, STONE]], way(0, 0))).toEqual([1]);
    });
});
