import type { ShWalkable } from './walkable.js';

/*
 * The edges of what a grid says, as lines. Each goes round its shape along the sides of the grid's spots, and is then
 * straightened, so that a wall at a slant is one line and not a stair. A line changes where what is behind it does.
 */
export type ShDot = readonly [column: number, row: number];
/** A length of a shape's edge with one thing behind it all along. */
export interface ShEdgeRun {
    readonly behind: number;
    readonly dots: readonly ShDot[];
}
/** One shape's edge, all the way round. */
export type ShRing = readonly ShEdgeRun[];

/** The four sides of a spot, each going round it the same way: where from, where to, and which spot is past it. */
const SIDES = [
    { from: [0, 0], to: [1, 0], past: [0, -1] },
    { from: [1, 0], to: [1, 1], past: [1, 0] },
    { from: [1, 1], to: [0, 1], past: [0, 1] },
    { from: [0, 1], to: [0, 0], past: [-1, 0] },
] as const;

interface Side {
    readonly to: number;
    readonly behind: number;
}

/** How far a dot is from the line between two others. */
function offLine([x, z]: ShDot, [ax, az]: ShDot, [bx, bz]: ShDot): number {
    const [dx, dz] = [bx - ax, bz - az];
    const length = dx * dx + dz * dz;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length));
    return Math.hypot(ax + t * dx - x, az + t * dz - z);
}

/** The fewest of a line's own dots that stay this near to all the rest. */
export function shStraightened(dots: readonly ShDot[], near: number): ShDot[] {
    const keep = new Uint8Array(dots.length);
    keep[0] = 1;
    keep[dots.length - 1] = 1;
    const todo: [number, number][] = [[0, dots.length - 1]];
    for (let next = todo.pop(); next; next = todo.pop()) {
        const [first, last] = next;
        const [a, b] = [dots[first], dots[last]];
        if (!a || !b) continue;
        let [furthest, off] = [-1, near];
        for (let i = first + 1; i < last; i++) {
            const dot = dots[i];
            const here = dot ? offLine(dot, a, b) : 0;
            if (here > off) [furthest, off] = [i, here];
        }
        if (furthest < 0) continue;
        keep[furthest] = 1;
        todo.push([first, furthest], [furthest, last]);
    }
    return dots.filter((_, i) => keep[i] === 1);
}

/** Goes from side to side until it is back; the list is emptied as it goes. */
function follow(start: number, sides: Map<number, Side[]>): { readonly at: number; readonly behind: number }[] {
    const ring: { at: number; behind: number }[] = [];
    for (let at = start; ; ) {
        const side = sides.get(at)?.pop();
        if (!side) return ring;
        ring.push({ at, behind: side.behind });
        at = side.to;
    }
}

/** Every ring round the spots of a square that `isIn`. What is behind each side is a kind, or -1 for nothing drawn. */
export function shRings({ side, kinds, past }: ShWalkable, square: number, isIn: (kind: number) => boolean, near: number): ShRing[] {
    const kind = kinds[square] ?? new Uint8Array(0);
    const wide = side + 1;
    const sides = new Map<number, Side[]>();
    const starts: number[] = [];
    for (let row = 0; row < side; row++)
        for (let column = 0; column < side; column++) {
            if (!isIn(kind[row * side + column] ?? 0)) continue;
            for (const { from, to, past: [dx, dz] } of SIDES) {
                const [x, z] = [column + dx, row + dz];
                const isInside = x >= 0 && x < side && z >= 0 && z < side;
                const behind = isInside ? (kind[z * side + x] ?? 0) : past(square, x, z);
                if (isInside && isIn(behind)) continue;
                const start = (row + from[1]) * wide + column + from[0];
                const list = sides.get(start);
                const made = { to: (row + to[1]) * wide + column + to[0], behind };
                if (list) list.push(made);
                else sides.set(start, [made]);
                starts.push(start);
            }
        }
    const dotAt = (at: number): ShDot => [at % wide, Math.floor(at / wide)];
    const rings: ShRing[] = [];
    for (const start of starts) {
        const ring = follow(start, sides);
        if (ring.length === 0) continue;
        /* begin where what is behind changes, or at the corner furthest from the start, so that no run is cut in two */
        const change = ring.findIndex(({ behind }, i) => behind !== ring[(i + ring.length - 1) % ring.length]?.behind);
        const first = Math.max(0, change);
        const inOrder = [...ring.slice(first), ...ring.slice(0, first)];
        const runs: { behind: number; dots: ShDot[] }[] = [];
        for (const { at, behind } of inOrder) {
            const last = runs[runs.length - 1];
            if (last?.behind === behind) last.dots.push(dotAt(at));
            else {
                last?.dots.push(dotAt(at));
                runs.push({ behind, dots: [dotAt(at)] });
            }
        }
        const end = inOrder[0];
        if (end) runs[runs.length - 1]?.dots.push(dotAt(end.at));
        rings.push(runs.map(({ behind, dots }) => ({ behind, dots: runs.length === 1 ? closed(dots, near) : shStraightened(dots, near) })));
    }
    return rings;
}

/** A ring with one thing behind it has no end to straighten between: it is cut at two of its own corners, far from each other. */
function closed(dots: readonly ShDot[], near: number): ShDot[] {
    const ring = dots.slice(1);
    const furthest = ([x, z]: ShDot): number => ring.reduce((best, dot, i) => (Math.hypot(dot[0] - x, dot[1] - z) > best.off ? { i, off: Math.hypot(dot[0] - x, dot[1] - z) } : best), { i: 0, off: -1 }).i;
    const first = furthest(ring[0] ?? [0, 0]);
    const second = furthest(ring[first] ?? [0, 0]);
    const from = [...ring.slice(first), ...ring.slice(0, first + 1)];
    const half = (second - first + ring.length) % ring.length;
    return [...shStraightened(from.slice(0, half + 1), near), ...shStraightened(from.slice(half), near).slice(1)];
}
