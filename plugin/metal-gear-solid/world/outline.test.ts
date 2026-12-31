import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { mgsCollision, type MgsCollision } from './collision.js';
import { mgsOutline, mgsTrue, MGS_MAP_COLOURS } from './outline.js';
import { madeUpWalls } from './stage.fixtures.js';
import { mgsWalked } from './walked.js';

/* The made-up room, 10 m by 8, at one dot a metre. */
const GRID = { left: -8, near: -8, side: 128 } as const;
const [room] = mgsCollision(madeUpWalls());
guardNotNull(room, 'the room');
const floorOf = (collision: MgsCollision): Parameters<typeof mgsOutline>[0]['floor'] => ({ id: 'one', name: '', from: -1, to: 2, drawnFrom: -1, parts: [{ name: 1, collision, models: [] }], placed: [] });
function wallsOf(collision: MgsCollision): string[] {
    const walked = mgsWalked(GRID, { collisions: [room ?? collision], faces: { at: Float32Array.from([-5, 0, -4, 5, 0, -4, -5, 0, 4, 5, 0, 4]), count: 1 }, spots: [[3000, 0, 0]], maybe: [], from: -1, to: 1, deepMm: 0 });
    const { layers } = mgsOutline({ floor: floorOf(collision), walked, grid: GRID, affine: [1, 0, 0, 0, 1, 0], frame: { width: 20, height: 20 } });
    return layers.filter(layer => layer.stroke === MGS_MAP_COLOURS.wall).flatMap(layer => layer.paths).flatMap(path => path.split('M').filter(line => line));
}

describe('Metal Gear Solid: the lines of the Outline', () => {
    it('MGS-20: are the walls beside where he walks', () => {
        expect(wallsOf(room)).toContain('-5 4L-5 -4');
    });

    it('MGS-20: stop where his floor does, and none is drawn that has no floor of his beside it', () => {
        const [wall] = room.walls;
        guardNotNull(wall, 'a wall');
        const out = { ...wall, from: [5000, 0, -4000] as const, to: [30_000, 0, -4000] as const };
        const away = { ...wall, from: [20_000, 0, -4000] as const, to: [20_000, 0, 4000] as const };
        const long = { ...wall, from: [-5000, 0, -4000] as const, to: [15_000, 0, -4000] as const };
        const own = wallsOf(room);
        expect(wallsOf({ ...room, walls: [...room.walls, out, away] })).toEqual(own);
        const [line = ''] = wallsOf({ ...room, walls: [long] });
        expect(Number(/L(-?[\d.]+)/.exec(line)?.[1])).toBeCloseTo(5, 0);
    });

    it('MGS-20: are straight where the wall is, though the grid under it has a step', () => {
        expect(mgsTrue([[0, 0], [20, 1], [20, 20], [0, 20]])).toEqual([[0, 0], [20, 0], [20, 1], [20, 20], [0, 20]]);
        expect(mgsTrue([[0, 0], [20, 7], [20, 20], [0, 20]])).toEqual([[0, 0], [20, 7], [20, 20], [0, 20]]);
    });
});
