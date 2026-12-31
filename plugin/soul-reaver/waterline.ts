import type { GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';

/*
 * The water that is seen from above. The app lays a drawing's own colours over its greys, so water is cut where the ground
 * stands over it: a walkway, an island, the bank.
 */
export type WaterShape = readonly Vec3[];
/** Ground this much higher is over the water, in metres. */
const OVER_M = 0.05;
/** Less than this is no shape but a side they share. */
const LEAST_AREA = 1e-6;

const heightOf = (t: GroundTriangle): number => (t[0][1] + t[1][1] + t[2][1]) / 3;
/** Which side of a line a spot is on, seen from above, and how far: nothing on it. */
const sideOf = (a: Vec3, b: Vec3, p: Vec3): number => (b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]);
const areaOf = (shape: WaterShape): number => {
    const [first] = shape;
    return first ? shape.reduce((sum, p, i) => sum + sideOf(first, p, shape[(i + 1) % shape.length] ?? first), 0) / 2 : 0;
};

/** The part of a shape on one side of a line. */
function partOn(shape: WaterShape, a: Vec3, b: Vec3, wanted: 1 | -1): WaterShape {
    const kept: Vec3[] = [];
    shape.forEach((p, i) => {
        const q = shape[(i + 1) % shape.length] ?? p;
        const [here, next] = [sideOf(a, b, p) * wanted, sideOf(a, b, q) * wanted];
        if (here >= 0) kept.push(p);
        if (here * next >= 0) return;
        const along = here / (here - next);
        kept.push([p[0] + (q[0] - p[0]) * along, p[1] + (q[1] - p[1]) * along, p[2] + (q[2] - p[2]) * along]);
    });
    return Math.abs(areaOf(kept)) > LEAST_AREA ? kept : [];
}

/** What is left of a shape beside a triangle: past its first side, then its second, then its third. */
function without(shape: WaterShape, [a, b, c]: GroundTriangle): WaterShape[] {
    const inside = areaOf([a, b, c]) > 0 ? 1 : -1;
    const left: WaterShape[] = [];
    let rest = shape;
    for (const [from, to] of [[a, b], [b, c], [c, a]] as const) {
        const beside = partOn(rest, from, to, inside === 1 ? -1 : 1);
        if (beside.length > 0) left.push(beside);
        rest = partOn(rest, from, to, inside);
        if (rest.length === 0) return left;
    }
    return left;
}

const apart = (shape: WaterShape, t: GroundTriangle): boolean =>
    ([0, 2] as const).some(axis => {
        const [low, high] = [Math.min(t[0][axis], t[1][axis], t[2][axis]), Math.max(t[0][axis], t[1][axis], t[2][axis])];
        return shape.every(p => p[axis] <= low) || shape.every(p => p[axis] >= high);
    });

export function waterInSight(water: readonly GroundTriangle[], ground: readonly GroundTriangle[]): WaterShape[] {
    const standing = ground.map(t => ({ t, height: heightOf(t) })).filter(({ t }) => Math.abs(areaOf(t)) > LEAST_AREA);
    return water.flatMap(pond => {
        const level = heightOf(pond) + OVER_M;
        let shapes: WaterShape[] = [pond];
        for (const { t, height } of standing) if (height > level && !apart(pond, t)) shapes = shapes.flatMap(s => (apart(s, t) ? [s] : without(s, t)));
        return shapes;
    });
}
