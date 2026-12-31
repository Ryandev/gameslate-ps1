import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { mgsCollision, type MgsCollision, type MgsSpot } from './collision.js';
import { madeUpWalls } from './stage.fixtures.js';
import { MGS_NOTHING, MGS_SPOT_M, mgsWalked, type MgsWalked } from './walked.js';

/* The made-up room, 10 m by 8, with a crate of 2 m by 2 standing 2 m left of its middle. */
const GRID = { left: -8, near: -8, side: 128 } as const;
const [room] = mgsCollision(madeUpWalls());
guardNotNull(room, 'the room');
const FACES = { at: Float32Array.from([-5, 0, -4, 5, 0, -4, -5, 0, 4, 5, 0, 4]), count: 1 };
const START: MgsSpot = [3000, 0, 0];

function walkedAt(collision: MgsCollision, spots: Partial<Pick<MgsWalked, 'spots' | 'maybe' | 'from' | 'to'>> = {}) {
    const { kinds: [kinds] } = mgsWalked(GRID, { collisions: [collision], faces: FACES, spots: [START], maybe: [], from: -1, to: 1, deepMm: 0, ...spots });
    guardNotNull(kinds, 'a floor');
    return (x: number, z: number): boolean => kinds[Math.floor((z - GRID.near) / MGS_SPOT_M) * GRID.side + Math.floor((x - GRID.left) / MGS_SPOT_M)] !== MGS_NOTHING;
}

describe('Metal Gear Solid: where he can walk', () => {
    it('MGS-04: is the room round the crate, and neither inside the crate nor outside the room', () => {
        const isWalked = walkedAt(room);
        expect([isWalked(3, 0), isWalked(-4, 0), isWalked(-2, 2)]).toEqual([true, true, true]);
        expect([isWalked(-2, 0), isWalked(6, 0)]).toEqual([false, false]);
    });

    it('MGS-04: goes through a wall that the game marks as stopping no one, and over a kerb', () => {
        expect(walkedAt({ ...room, walls: room.walls.map(w => ({ ...w, marks: 1 })) })(-2, 0)).toBe(true);
        expect(walkedAt({ ...room, walls: room.walls.map(w => ({ ...w, heights: [200, 200] as const })) })(-2, 0)).toBe(true);
    });

    it('MGS-04: belongs to the floor of its own height, and is found when no spot in it is known', () => {
        expect(walkedAt(room, { from: 1, to: 4 })(3, 0)).toBe(false);
        expect(walkedAt(room, { spots: [], maybe: [START] })(3, 0)).toBe(true);
        expect(walkedAt(room, { spots: [] })(3, 0)).toBe(true);
    });
});
