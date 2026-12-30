import { describe, expect, it } from 'vitest';
import { SH_NO_FLOOR, type ShBlock, type ShEdge, type ShFloor } from './block.js';
import type { ShSquare } from './block-sets.js';
import { SH_FLOOR, SH_NOTHING, SH_ROAD, SH_SLOPE, SH_THING, shWalkable, type ShWalkSquare } from './walkable.js';

/* Two spots to a metre, so a place in metres is twice its spot. */
const SIDE = 80;
interface Made {
    readonly box: readonly [left: number, near: number, right: number, far: number];
    readonly y: number;
    readonly slopeX?: number;
}

function blockOf(made: readonly Made[]): ShBlock {
    const floors = made.map(({ box: [x, z], y, slopeX = 0 }): ShFloor => ({ x, y, z, slopeX, slopeZ: 0 }));
    const edges = made.flatMap(({ box: [left, near, right, far] }, i): ShEdge[] => {
        const corners = [[left, near], [right, near], [right, far], [left, far]] as const;
        return corners.map((from, k) => ({ from, to: corners[(k + 1) % 4] ?? from, sides: [SH_NO_FLOOR, i] }));
    });
    return { placed: [], pieces: { materials: [], models: new Map() }, floors, edges };
}
const none = (): boolean => false;
const squareOf = (made: readonly Made[], more: Partial<ShWalkSquare> = {}): ShWalkSquare => ({ square: { x: 0, z: 0 }, block: blockOf(made), spots: [[3, 3]], isDrawn: () => true, isRoad: none, isJoined: none, ...more });
const kindsIn = (squares: readonly ShWalkSquare[]) => {
    const { kinds } = shWalkable(squares, SIDE);
    return (x: number, z: number, square = 0): number | undefined => kinds[square]?.[Math.floor(z * 2) * SIDE + Math.floor(x * 2)];
};
const ROOM: Made = { box: [2, 2, 12, 12], y: 0 };

describe('where he can walk in a square', () => {
    it('SH1-31: goes by the highest floor at a spot, for a room’s own runs on under its desks and walls', () => {
        const at = kindsIn([squareOf([ROOM, { box: [6, 6, 8, 8], y: 0.9 }, { box: [2, 10, 12, 11], y: 3 }])]);
        expect(at(4, 4)).toBe(SH_FLOOR);
        expect(at(7, 7)).toBe(SH_THING);
        /* the wall, and what is behind it: no door leads there */
        expect([at(5, 10.5), at(5, 11.5), at(1, 1)]).toEqual([SH_NOTHING, SH_NOTHING, SH_NOTHING]);
        /* right into the room's corners */
        expect([at(2, 2), at(11.5, 9.5)]).toEqual([SH_FLOOR, SH_FLOOR]);
    });

    it('SH1-31: takes a low thing that runs on to where there is nothing for the wall it is part of', () => {
        const at = kindsIn([squareOf([ROOM, { box: [6, 9, 8, 12], y: 1.5 }])]);
        expect([at(7, 10), at(7, 8)]).toEqual([SH_NOTHING, SH_FLOOR]);
    });

    it('SH1-31: goes up a slope and a step, and not over a drop', () => {
        const at = kindsIn([squareOf([ROOM, { box: [12, 2, 16, 12], y: 0, slopeX: 0.5 }, { box: [16, 2, 20, 12], y: 2.3 }, { box: [20, 2, 24, 12], y: -4 }])]);
        expect([at(13, 5), at(18, 5), at(22, 5)]).toEqual([SH_SLOPE, SH_FLOOR, SH_NOTHING]);
    });

    it('SH1-31: goes through no slit he couldn’t, but through a doorway', () => {
        const beyond = (wide: number) => kindsIn([squareOf([ROOM, { box: [12, 6, 14, 6 + wide], y: 0 }, { box: [14, 2, 24, 12], y: 0 }])])(20, 7);
        expect([beyond(0.5), beyond(1.5)]).toEqual([SH_NOTHING, SH_FLOOR]);
    });

    it('SH1-31: walks on into the next square where the two lie side by side, and nowhere else', () => {
        const pair = (joined: boolean): ShWalkSquare[] => {
            const beside = (x: number) => (next: ShSquare): boolean => joined && next.x === x;
            return [
                squareOf([{ box: [30, 2, 40, 12], y: 0 }], { spots: [[35, 5]], isJoined: beside(1) }),
                /* its own door leads nowhere he can stand */
                squareOf([{ box: [0, 2, 10, 12], y: 0 }], { square: { x: 1, z: 0 }, spots: [[35, 35]], isJoined: beside(0) }),
            ];
        };
        expect([kindsIn(pair(true))(5, 5, 1), kindsIn(pair(false))(5, 5, 1)]).toEqual([SH_FLOOR, SH_NOTHING]);
        const { past } = shWalkable(pair(true), SIDE);
        expect([past(0, SIDE, 10), past(0, SIDE, 60), past(0, -1, 10)]).toEqual([SH_FLOOR, SH_NOTHING, -1]);
    });

    it('SH1-31: begins on the lowest floor of a square that nothing leads into, and on none far off the ground', () => {
        const unasked = (made: readonly Made[]) => kindsIn([squareOf(made, { spots: [] })])(5, 5);
        expect([unasked([ROOM, { box: [20, 2, 24, 12], y: 1 }]), unasked([{ ...ROOM, y: 3 }])]).toEqual([SH_FLOOR, SH_NOTHING]);
    });

    it('SH1-31: counts no floor where the game draws nothing', () => {
        const at = kindsIn([squareOf([ROOM], { isDrawn: x => x < 8 })]);
        expect([at(5, 5), at(10, 5)]).toEqual([SH_FLOOR, SH_NOTHING]);
    });

    it('SH1-31: has the road where the game has no floor but draws one', () => {
        const at = kindsIn([squareOf([ROOM], { isRoad: x => x < 20 })]);
        expect([at(16, 5), at(25, 5)]).toEqual([SH_ROAD, SH_NOTHING]);
    });

    it('SH1-31: has the road where the game draws one on a floor of its own, and the pavement a kerb above it as floor', () => {
        const at = kindsIn([squareOf([{ box: [2, 2, 12, 12], y: 0 }, { box: [12, 2, 20, 12], y: 0.15 }], { isRoad: () => true })]);
        expect([at(6, 5), at(16, 5)]).toEqual([SH_ROAD, SH_FLOOR]);
    });
});
