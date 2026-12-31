import type { ShFaces } from './faces.js';
import type { FacePlate } from '../../world-drawing/face-mesh.js';

/*
 * What is under the open sky of the streets, seen from above on a grid. In some squares the road has no floor of its own, being
 * the ground at height 0, so the road is where the disc's own faces lie there. It has nothing at all for the inside of
 * a block of houses: that is filled in plain. Where the ground is torn away it goes down, and stays dark.
 */
export const SH_GRID_M = 0.5;

/** How far off 0 the road and its kerbs are. */
const ROAD = { below: -0.6, above: 0.8 } as const;
/** Lower than this the ground is torn. */
const TORN_M = -1.2;
/** Around what is torn, this far. */
const TORN_REACH_M = 3;
/** Outside the town, this much of the houses is drawn. */
const RIM_M = 5;
/** Under the road, so that it hides nothing, and off the whole metre, where the game has ground of its own. */
const PLATE_Y = -1.05;

const NOTHING = 0;
const DRAWN = 1;
const HOUSE = 2;
const TORN = 3;

export interface ShGround {
    readonly left: number;
    readonly near: number;
    readonly across: number;
    readonly down: number;
    /** 1 where the road is. */
    readonly road: Uint8Array;
    /** What each spot is: `NOTHING`, `DRAWN`, `HOUSE` or `TORN`. */
    readonly kind: Uint8Array;
}

/** Every spot of the grid whose middle is in a triangle seen from above. */
function eachSpot(ground: ShGround, [ax, az, bx, bz, cx, cz]: readonly [number, number, number, number, number, number], mark: (spot: number) => void): void {
    const firstRow = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5));
    const lastRow = Math.min(ground.down - 1, Math.floor(Math.max(az, bz, cz) - 0.5));
    for (let row = firstRow; row <= lastRow; row++) {
        const z = row + 0.5;
        let [from, to] = [Infinity, -Infinity];
        const cross = (px: number, pz: number, qx: number, qz: number): void => {
            if (pz > z === qz > z) return;
            const x = px + ((qx - px) * (z - pz)) / (qz - pz);
            if (x < from) from = x;
            if (x > to) to = x;
        };
        cross(ax, az, bx, bz);
        cross(bx, bz, cx, cz);
        cross(cx, cz, ax, az);
        const last = Math.min(ground.across - 1, Math.floor(to - 0.5));
        for (let column = Math.max(0, Math.ceil(from - 0.5)); column <= last; column++) mark(row * ground.across + column);
    }
}

function markFaces(ground: ShGround, faces: ShFaces, isStreet: (square: number) => boolean): void {
    const { left, near, road, kind, across, down } = ground;
    const { at } = faces;
    const [x, y, z] = [new Float64Array(4), new Float64Array(4), new Float64Array(4)];
    for (let face = 0; face < faces.count; face++) {
        if (!isStreet(faces.square[face] ?? 0)) continue;
        for (let k = 0; k < 4; k++) {
            x[k] = ((at[12 * face + 3 * k] ?? 0) - left) / SH_GRID_M;
            y[k] = at[12 * face + 3 * k + 1] ?? 0;
            z[k] = ((at[12 * face + 3 * k + 2] ?? 0) - near) / SH_GRID_M;
        }
        const [x0 = 0, x1 = 0, x2 = 0, x3 = 0] = x;
        const [z0 = 0, z1 = 0, z2 = 0, z3 = 0] = z;
        const [y0 = 0, y1 = 0, y2 = 0, y3 = 0] = y;
        const [lowest, highest] = [Math.min(y0, y1, y2, y3), Math.max(y0, y1, y2, y3)];
        const isRoad = lowest > ROAD.below && highest < ROAD.above;
        const mark = (spot: number): void => {
            kind[spot] = DRAWN;
            if (isRoad) road[spot] = 1;
        };
        eachSpot(ground, [x0, z0, x1, z1, x2, z2], mark);
        eachSpot(ground, [x2, z2, x1, z1, x3, z3], mark);
        if (lowest > TORN_M) continue;
        for (let k = 0; k < 4; k++) {
            const [column, row] = [Math.floor(x[k] ?? 0), Math.floor(z[k] ?? 0)];
            if ((y[k] ?? 0) < TORN_M && column >= 0 && column < across && row >= 0 && row < down) kind[row * across + column] = TORN;
        }
    }
}

/** From the spots of a list outwards, a step at a time, while `enter` lets it. */
function outwards(ground: ShGround, from: number[], steps: number, enter: (spot: number, by: number, step: number) => boolean): void {
    const { across, down } = ground;
    let edge = from;
    for (let step = 0; step < steps && edge.length > 0; step++) {
        const next: number[] = [];
        for (const spot of edge) {
            const column = spot % across;
            if (column > 0 && enter(spot - 1, spot, step)) next.push(spot - 1);
            if (column < across - 1 && enter(spot + 1, spot, step)) next.push(spot + 1);
            if (spot >= across && enter(spot - across, spot, step)) next.push(spot - across);
            if (spot < across * (down - 1) && enter(spot + across, spot, step)) next.push(spot + across);
        }
        edge = next;
    }
}

const spotsOf = (kind: Uint8Array, is: (kind: number) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < kind.length; i++) if (is(kind[i] ?? NOTHING)) out.push(i);
    return out;
};

/** 1 where something is drawn on all four sides, however far: the inside of the town. */
function insideOf({ kind, across, down }: ShGround): Uint8Array {
    const sides = new Uint8Array(kind.length);
    const sweep = (start: number, step: number, count: number, bit: number): void => {
        let isPast = false;
        for (let i = 0, spot = start; i < count; i++, spot += step) {
            if (kind[spot] !== NOTHING) isPast = true;
            else if (isPast) sides[spot] = (sides[spot] ?? 0) | bit;
        }
    };
    for (let row = 0; row < down; row++) {
        sweep(row * across, 1, across, 1);
        sweep((row + 1) * across - 1, -1, across, 2);
    }
    for (let column = 0; column < across; column++) {
        sweep(column, across, down, 4);
        sweep((down - 1) * across + column, 0 - across, down, 8);
    }
    return sides.map(all => (all === 15 ? 1 : 0));
}

/** Fills what is between the streets with houses, but for round what is torn. */
export function shFillHouses(ground: ShGround): void {
    const { kind } = ground;
    outwards(ground, spotsOf(kind, k => k === TORN), TORN_REACH_M / SH_GRID_M, spot => {
        if (kind[spot] !== NOTHING) return false;
        kind[spot] = TORN;
        return true;
    });
    const inside = insideOf(ground);
    outwards(ground, spotsOf(kind, k => k !== NOTHING), ground.across + ground.down, (spot, by, step) => {
        if (kind[spot] !== NOTHING || (inside[spot] !== 1 && step >= RIM_M / SH_GRID_M)) return false;
        kind[spot] = kind[by] === TORN ? TORN : HOUSE;
        return true;
    });
}

export interface ShBounds {
    readonly left: number;
    readonly near: number;
    readonly right: number;
    readonly far: number;
}

/** What is drawn at each spot; `isStreet` says which of the floor's squares count. */
export function shGround(faces: ShFaces, { left, near, right, far }: ShBounds, isStreet: (square: number) => boolean): ShGround {
    const [across, down] = [Math.ceil((right - left) / SH_GRID_M), Math.ceil((far - near) / SH_GRID_M)];
    const ground: ShGround = { left, near, across, down, road: new Uint8Array(across * down), kind: new Uint8Array(across * down) };
    markFaces(ground, faces, isStreet);
    return ground;
}

const spotAt = ({ left, near, across, down }: ShGround, x: number, z: number): number => {
    const [column, row] = [Math.floor((x - left) / SH_GRID_M), Math.floor((z - near) / SH_GRID_M)];
    return column >= 0 && column < across && row >= 0 && row < down ? row * across + column : -1;
};

/**
 * Whether the game draws anything within a step of there, as it is before the houses are filled in. A gap between what is drawn no
 * wider than twice `gapM` is drawn too: he walks through the water of the sewers, which has no face.
 */
export function shDrawnNear(ground: ShGround, gapM = 0): (x: number, z: number) => boolean {
    const near = { ...ground, kind: ground.kind.map(kind => (kind === NOTHING ? NOTHING : DRAWN)) };
    const grow = (into: number, steps: number): void => {
        outwards(near, spotsOf(near.kind, kind => kind !== (into === DRAWN ? NOTHING : DRAWN)), steps, spot => {
            if (near.kind[spot] === into) return false;
            near.kind[spot] = into;
            return true;
        });
    };
    const steps = Math.round(gapM / SH_GRID_M);
    grow(DRAWN, steps + 1);
    grow(NOTHING, steps);
    return (x, z) => near.kind[spotAt(ground, x, z)] === DRAWN;
}

export function isShRoad(ground: ShGround, x: number, z: number): boolean {
    const spot = spotAt(ground, x, z);
    return spot >= 0 && ground.road[spot] === 1;
}

interface Run {
    readonly from: number;
    readonly to: number;
    readonly first: number;
}

/** The spots of one square that are `wanted`, as rectangles: runs along x, and runs alike one above the other as one. */
export function shRectangles({ across, left, near }: ShGround, wanted: (spot: number) => boolean, bounds: ShBounds): ShBounds[] {
    const [first, last] = [Math.round((bounds.left - left) / SH_GRID_M), Math.round((bounds.right - left) / SH_GRID_M)];
    const [low, high] = [Math.round((bounds.near - near) / SH_GRID_M), Math.round((bounds.far - near) / SH_GRID_M)];
    const out: ShBounds[] = [];
    const close = ({ from, to, first: row }: Run, end: number): void => {
        out.push({ left: left + from * SH_GRID_M, right: left + to * SH_GRID_M, near: near + row * SH_GRID_M, far: near + end * SH_GRID_M });
    };
    let open = new Map<number, Run>();
    for (let row = low; row <= high; row++) {
        const runs = new Map<number, Run>();
        for (let column = first; row < high && column < last; column++) {
            if (!wanted(row * across + column)) continue;
            const from = column;
            while (column < last && wanted(row * across + column)) column++;
            const above = open.get(from);
            runs.set(from, above?.to === column ? above : { from, to: column, first: row });
        }
        for (const run of open.values()) if (runs.get(run.from) !== run) close(run, row);
        open = runs;
    }
    return out;
}

/** The houses of a square, as plates of the mesh. */
export const shHouses = (ground: ShGround, bounds: ShBounds, square: number): FacePlate[] =>
    shRectangles(ground, spot => ground.kind[spot] === HOUSE, bounds).map(box => ({ ...box, square, y: PLATE_Y }));
