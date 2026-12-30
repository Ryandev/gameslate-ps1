import { SH_BLOCK_M, shFloorRuns, shHeightOf, type ShBlock } from './block.js';
import { shSquareId, type ShSquare } from './block-sets.js';

/*
 * Where he can walk, from what the game stops him with. Its floors lie on one another: a room's own floor runs on
 * under the walls and the desks, which are floors higher up. So what counts at a spot is the highest, and that is
 * asked on a fine grid. From the doors he goes on to whatever is no higher than a step, over the edge of a square too.
 */
export const SH_NOTHING = 0;
export const SH_ROAD = 1;
export const SH_FLOOR = 2;
export const SH_SLOPE = 3;
export const SH_THING = 4;

/** What he steps up or down without a thought. */
const STEP_M = 0.5;
/** Higher than this over the floor and it is a wall, or the top of one. */
const THING_M = 2;
/** Half of what he needs to get through: a slit between two walls is no way on. */
const HALF_WIDTH_M = 0.3;
/** Lower than the kerb, and what is drawn as road is the road and no pavement. */
const KERB_M = 0.05;
/** Steeper than this is a stair or a ramp. */
const SLOPE = 0.05;
/** Further off the level of the ground than this is no floor to begin from. */
const LOW_M = 1.5;
/** How far from a door's own spot the floor in front of it can be. */
const DOOR_REACH_M = 1.2;

export interface ShWalkSquare {
    readonly square: ShSquare;
    readonly block: ShBlock;
    /** Where the doors and the events are, from its own corner. */
    readonly spots: readonly (readonly [x: number, z: number])[];
    /** Whether the game draws anything at a spot: where it doesn't, a floor is only there to catch what falls. */
    readonly isDrawn: (x: number, z: number) => boolean;
    /** Whether the game's road is at a spot of it. */
    readonly isRoad: (x: number, z: number) => boolean;
    /** What he can walk on into from it lies next to it on the floor too. */
    readonly isJoined: (next: ShSquare) => boolean;
}
export interface ShWalkable {
    /** Spots along a square's side. */
    readonly side: number;
    /** For each square, a row of `side` spots after another, from its corner: one of the kinds above. */
    readonly kinds: readonly Uint8Array[];
    /** The kind of a spot a step past a square's edge; -1 where nothing drawn is joined to it. */
    readonly past: (square: number, column: number, row: number) => number;
}

interface Heights {
    readonly height: Float32Array;
    readonly isSlope: Uint8Array;
}
const NO_HEIGHT = -1000;

/** The highest floor at each spot of a square. */
function heightsOf(block: ShBlock, side: number): Heights {
    const height = new Float32Array(side * side).fill(NO_HEIGHT);
    const isSlope = new Uint8Array(side * side);
    const spots = side / SH_BLOCK_M;
    block.floors.forEach((floor, number) => {
        const runsAt = shFloorRuns(block, number);
        const slope = Math.hypot(floor.slopeX, floor.slopeZ) > SLOPE ? 1 : 0;
        for (let row = 0; row < side; row++) {
            const z = (row + 0.5) / spots;
            for (const [from, to] of runsAt(z)) {
                const end = Math.min(side, Math.ceil(to * spots - 0.5));
                for (let column = Math.max(0, Math.ceil(from * spots - 0.5)); column < end; column++) {
                    const at = row * side + column;
                    const here = shHeightOf(floor, (column + 0.5) / spots, z);
                    if (here <= (height[at] ?? NO_HEIGHT)) continue;
                    height[at] = here;
                    isSlope[at] = slope;
                }
            }
        }
    });
    return { height, isSlope };
}

/** All the squares' spots in one row, and how to get from one to the next. */
class Grid {
    readonly height: Float32Array;
    readonly isSlope: Uint8Array;
    readonly road: Uint8Array;
    readonly kind: Uint8Array;
    private readonly next: readonly (readonly [right: number, left: number, up: number, down: number])[];

    constructor(readonly squares: readonly ShWalkSquare[], readonly side: number) {
        const size = side * side;
        this.height = new Float32Array(squares.length * size);
        this.isSlope = new Uint8Array(squares.length * size);
        this.road = new Uint8Array(squares.length * size);
        this.kind = new Uint8Array(squares.length * size);
        const byId = new Map(squares.map(({ square }, i) => [shSquareId(square), i]));
        squares.forEach(({ block, isRoad, isDrawn }, i) => {
            const { height, isSlope } = heightsOf(block, side);
            const spotM = SH_BLOCK_M / side;
            for (let spot = 0; spot < size; spot++) {
                const [x, z] = [((spot % side) + 0.5) * spotM, (Math.floor(spot / side) + 0.5) * spotM];
                const here = height[spot] ?? NO_HEIGHT;
                const hasFloor = here !== NO_HEIGHT;
                if ((!hasFloor || Math.abs(here) < KERB_M) && isRoad(x, z)) {
                    this.road[i * size + spot] = 1;
                    if (!hasFloor) height[spot] = 0;
                } else if (hasFloor && !isDrawn(x, z)) height[spot] = NO_HEIGHT;
            }
            this.height.set(height, i * size);
            this.isSlope.set(isSlope, i * size);
        });
        this.next = squares.map(({ square, isJoined }) => {
            const to = (x: number, z: number): number => {
                const beside = { x: square.x + x, z: square.z + z };
                return isJoined(beside) ? (byId.get(shSquareId(beside)) ?? -1) : -1;
            };
            return [to(1, 0), to(-1, 0), to(0, 1), to(0, -1)];
        });
    }

    /** The spot `way` of another (0 right, 1 left, 2 up, 3 down), into the next square if need be; -1 for none. */
    step(at: number, way: number): number {
        const { side } = this;
        const size = side * side;
        const spot = at % size;
        const column = spot % side;
        if (way === 0 && column < side - 1) return at + 1;
        if (way === 1 && column > 0) return at - 1;
        if (way === 2 && spot < size - side) return at + side;
        if (way === 3 && spot >= side) return at - side;
        const square = this.next[(at - spot) / size]?.[way] ?? -1;
        if (square < 0) return -1;
        if (way === 0) return square * size + spot - (side - 1);
        if (way === 1) return square * size + spot + (side - 1);
        if (way === 2) return square * size + spot - (size - side);
        return square * size + spot + (size - side);
    }
}

const isStep = ({ height }: Grid, a: number, b: number): boolean => Math.abs((height[a] ?? 0) - (height[b] ?? 0)) <= STEP_M;

/** Whether he has room to stand there: `reach` spots each way are floor he could step on to. */
function hasRoom(grid: Grid, at: number, reach: number): boolean {
    if (grid.height[at] === NO_HEIGHT) return false;
    for (let way = 0; way < 4; way++)
        for (let step = 0, here = at; step < reach; step++) {
            const next = grid.step(here, way);
            if (next < 0 || grid.height[next] === NO_HEIGHT || !isStep(grid, here, next)) return false;
            here = next;
        }
    return true;
}

/** The lowest spot close to a door: what is higher there is the wall it is in. */
function startAt(grid: Grid, square: number, [x, z]: readonly [number, number], halfWidth: number): number {
    const { side, height } = grid;
    const [column, row] = [Math.floor((x * side) / SH_BLOCK_M), Math.floor((z * side) / SH_BLOCK_M)];
    const reach = Math.ceil((DOOR_REACH_M * side) / SH_BLOCK_M);
    let [best, lowest] = [-1, Infinity];
    for (let down = Math.max(0, row - reach); down <= Math.min(side - 1, row + reach); down++)
        for (let across = Math.max(0, column - reach); across <= Math.min(side - 1, column + reach); across++) {
            const at = square * side * side + down * side + across;
            const here = height[at] ?? NO_HEIGHT;
            const off = Math.hypot(across - column, down - row);
            if (off > reach || !hasRoom(grid, at, halfWidth)) continue;
            /* near counts for a little, so that of one floor it is the spot itself */
            const rank = Math.abs(here) + (off / reach) * 0.1;
            if (rank < lowest) [best, lowest] = [at, rank];
        }
    return best;
}

/**
 * In a square with no door or event, that he got to from none: a spot of its lowest floor. Grounds have gates that open later,
 * and the last fight's room has nothing in it that names a place.
 */
function startUnasked(grid: Grid, { spots }: ShWalkSquare, square: number, halfWidth: number): number {
    const size = grid.side * grid.side;
    if (spots.length > 0 || grid.kind.subarray(square * size, (square + 1) * size).some(kind => kind !== SH_NOTHING)) return -1;
    let [best, lowest] = [-1, LOW_M];
    for (let at = square * size; at < (square + 1) * size; at++) {
        const height = Math.abs(grid.height[at] ?? NO_HEIGHT);
        if (height < lowest && hasRoom(grid, at, halfWidth)) [best, lowest] = [at, height];
    }
    return best;
}

/** From these spots on to every one that `enter` lets in. */
function flood(grid: Grid, from: readonly number[], enter: (to: number, by: number) => boolean, steps = Infinity): void {
    const todo = new Int32Array(grid.kind.length + from.length);
    let [read, written] = [0, 0];
    for (const at of from) todo[written++] = at;
    let [step, edge] = [0, written];
    while (read < written && step < steps) {
        const at = todo[read++] ?? 0;
        for (let way = 0; way < 4; way++) {
            const to = grid.step(at, way);
            if (to >= 0 && grid.height[to] !== NO_HEIGHT && grid.kind[to] === SH_NOTHING && enter(to, at)) todo[written++] = to;
        }
        if (read === edge) [step, edge] = [step + 1, written];
    }
}

/** What is as low as a thing but runs on to where there is nothing is the wall of the room, and what is built against it. */
function dropWalls(grid: Grid): void {
    const { kind } = grid;
    const todo: number[] = [];
    const drop = (at: number): void => {
        kind[at] = SH_NOTHING;
        todo.push(at);
    };
    const isAtEnd = (at: number): boolean => [0, 1, 2, 3].some(way => {
        const to = grid.step(at, way);
        return to < 0 || kind[to] === SH_NOTHING;
    });
    const ends: number[] = [];
    for (let at = 0; at < kind.length; at++) if (kind[at] === SH_THING && isAtEnd(at)) ends.push(at);
    ends.forEach(drop);
    for (let at = todo.pop(); at !== undefined; at = todo.pop())
        for (let way = 0; way < 4; way++) {
            const to = grid.step(at, way);
            if (to >= 0 && kind[to] === SH_THING) drop(to);
        }
}

const kindAt = (grid: Grid, at: number): number => {
    if (grid.road[at] === 1) return SH_ROAD;
    return grid.isSlope[at] === 1 ? SH_SLOPE : SH_FLOOR;
};

export function shWalkable(squares: readonly ShWalkSquare[], side: number): ShWalkable {
    const grid = new Grid(squares, side);
    const size = side * side;
    const halfWidth = Math.max(1, Math.round((HALF_WIDTH_M * side) / SH_BLOCK_M));
    const starts = squares.flatMap(({ spots }, i) => spots.map(spot => startAt(grid, i, spot, halfWidth)).filter(at => at >= 0));
    const walked: number[] = [];
    const walk = (at: number): boolean => {
        grid.kind[at] = kindAt(grid, at);
        walked.push(at);
        return true;
    };
    const walkOn = (from: readonly number[]): void => { flood(grid, from, (to, by) => isStep(grid, to, by) && hasRoom(grid, to, halfWidth) && walk(to)); };
    for (const start of starts) if (grid.kind[start] === SH_NOTHING) walk(start);
    walkOn(walked.slice());
    squares.forEach((square, i) => {
        const start = startUnasked(grid, square, i, halfWidth);
        if (start >= 0 && walk(start)) walkOn([start]);
    });
    /* and up to the walls, into the corners: that many steps across and as many along */
    flood(grid, walked.slice(), (to, by) => isStep(grid, to, by) && walk(to), 2 * halfWidth);
    /* what stands on it, however many heights that has, is measured from the floor he sees it from */
    const base = new Float32Array(grid.height);
    flood(grid, walked, (to, by) => {
        const over = (grid.height[to] ?? 0) - (base[by] ?? 0);
        if (over <= 0 || over > THING_M) return false;
        base[to] = base[by] ?? 0;
        grid.kind[to] = SH_THING;
        return true;
    });
    dropWalls(grid);
    return {
        side,
        kinds: squares.map((_, i) => grid.kind.subarray(i * size, (i + 1) * size)),
        past: (square, column, row) => {
            const inside = square * size + Math.max(0, Math.min(side - 1, row)) * side + Math.max(0, Math.min(side - 1, column));
            const way = column >= side ? 0 : column < 0 ? 1 : row >= side ? 2 : 3;
            const to = grid.step(inside, way);
            return to < 0 ? -1 : (grid.kind[to] ?? -1);
        },
    };
}
