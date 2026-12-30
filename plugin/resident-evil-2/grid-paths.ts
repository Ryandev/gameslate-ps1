/*
 * A figure made of small squares, as the outlines round it: lines that run on are one, and a stair of squares is the slope it stands for.
 */

export interface Grid {
    readonly across: number;
    readonly down: number;
}
export interface GridPoint {
    readonly x: number;
    readonly y: number;
}

/** How far, in squares, an outline may leave the squares' own corners. */
const SLACK = 0.8;

const distance = (p: GridPoint, a: GridPoint, b: GridPoint): number => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const length = Math.hypot(dx, dy);
    return length === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x)) / length;
};

function straightened(points: readonly GridPoint[]): GridPoint[] {
    const [first, last] = [points[0], points.at(-1)];
    if (!first || !last || points.length < 3) return [...points];
    const far = points.reduce((best, p, i) => (distance(p, first, last) > best.by ? { i, by: distance(p, first, last) } : best), { i: 0, by: SLACK });
    if (far.i === 0) return [first, last];
    return [...straightened(points.slice(0, far.i + 1)).slice(0, -1), ...straightened(points.slice(far.i))];
}

/** From each corner of the squares, the corners its sides lead on to, the figure on the right hand. */
function sidesOf({ across, down }: Grid, isIn: (x: number, y: number) => boolean): Map<number, number[]> {
    const next = new Map<number, number[]>();
    const add = (x1: number, y1: number, x2: number, y2: number): void => {
        const from = y1 * (across + 1) + x1;
        next.set(from, [...(next.get(from) ?? []), y2 * (across + 1) + x2]);
    };
    for (let y = 0; y < down; y++) {
        for (let x = 0; x < across; x++) {
            if (!isIn(x, y)) continue;
            if (!isIn(x, y - 1)) add(x, y, x + 1, y);
            if (!isIn(x + 1, y)) add(x + 1, y, x + 1, y + 1);
            if (!isIn(x, y + 1)) add(x + 1, y + 1, x, y + 1);
            if (!isIn(x - 1, y)) add(x, y + 1, x, y);
        }
    }
    return next;
}

/** The outlines of the squares that are `isIn`; one round a hole runs the other way. `isIn` is false past the grid. */
export function outlinesOf(grid: Grid, isIn: (x: number, y: number) => boolean): GridPoint[][] {
    const next = sidesOf(grid, isIn);
    const pointAt = (corner: number): GridPoint => ({ x: corner % (grid.across + 1), y: Math.floor(corner / (grid.across + 1)) });
    const loops: GridPoint[][] = [];
    for (const start of [...next.keys()]) {
        while ((next.get(start)?.length ?? 0) > 0) {
            const loop = [pointAt(start)];
            for (let at = next.get(start)?.pop(); at !== undefined && at !== start; at = next.get(at)?.pop()) loop.push(pointAt(at));
            /* cut where it is furthest from its start, or a loop would straighten to nothing */
            const from = pointAt(start);
            const half = loop.reduce((best, p, i) => (Math.hypot(p.x - from.x, p.y - from.y) > best.by ? { i, by: Math.hypot(p.x - from.x, p.y - from.y) } : best), { i: 0, by: 0 }).i;
            loops.push([...straightened(loop.slice(0, half + 1)).slice(0, -1), ...straightened([...loop.slice(half), from]).slice(0, -1)]);
        }
    }
    return loops;
}
