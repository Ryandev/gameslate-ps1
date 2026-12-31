import type { GridKinds } from '../../world-drawing/grid-edges.js';
import type { MeshFaces } from '../../world-drawing/face-mesh.js';
import type { MgsCollision, MgsFloor, MgsSpot, MgsWall } from './collision.js';

/*
 * Where he can walk on a floor, from what the game stops him with, on a grid. Its floors include the ceilings and the
 * tops of things, so it is walked: from where the game sets things out and lets him in, on to whatever is no higher
 * than a step, and never through a wall.
 */
export const MGS_NOTHING = 0;
export const MGS_FLOOR = 1;
export const MGS_SLOPE = 2;

export const MGS_SPOT_M = 0.125;
const MM = 1000;
/** What he steps up or down without a thought. */
const STEP_MM = 510;
/** Lower than this over his feet, and a wall is only a line on the floor; higher up it is over his head. */
const [KNEE_MM, HEAD_MM] = [300, 1500];
/** A floor and what is drawn of it are this near: a grating, a stair under its slope. */
const DRAWN_NEAR_MM = 600;
/** Less than this is no place at all: four square metres. */
const LEAST_SPOTS = 4 / MGS_SPOT_M ** 2;
/** How far from a thing's own spot the floor under it can be. */
const REACH_MM = 1500;
/** The game's mark for a wall that stops no one. */
const LETS_THROUGH = 1;

export interface MgsGrid {
    /** Its corner, in metres. */
    readonly left: number;
    readonly near: number;
    readonly side: number;
}
const NO_FLOOR = NaN;
type Corners = readonly [MgsSpot, MgsSpot, MgsSpot, MgsSpot];

/** The height of a slanting floor at a place: the plane through three of its corners. */
function planeOf([a, b, c, d]: Corners): (x: number, z: number) => number {
    const third = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]) === 0 ? d : c;
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [third[0] - a[0], third[1] - a[1], third[2] - a[2]];
    const by = ux * vz - vx * uz;
    return (x, z) => (by === 0 ? a[1] : a[1] + (((uy * vz - vy * uz) * (x - a[0]) + (ux * vy - vx * uy) * (z - a[2])) / by));
}

/** Where a row of the grid is inside four corners, from and to. */
function acrossAt(corners: Corners, z: number): readonly [number, number] {
    let [from, to] = [Infinity, -Infinity];
    corners.forEach(([ax, , az], i) => {
        const [bx, , bz] = corners[(i + 1) % corners.length] ?? [ax, 0, az];
        if (az > z === bz > z) return;
        const x = ax + ((bx - ax) * (z - az)) / (bz - az);
        from = Math.min(from, x);
        to = Math.max(to, x);
    });
    return [from, to];
}

/** Heights over a grid, as many as lie over one another at each spot. */
class Heights {
    readonly sheets: Float32Array[] = [];
    constructor(private readonly grid: MgsGrid) {}

    /** The heights of a four-cornered face at every spot whose middle is in it. */
    put(corners: Corners, isPut: (spot: number, sheet: number) => void = () => undefined): void {
        const { side, left, near } = this.grid;
        const heightAt = planeOf(corners);
        const zs = corners.map(c => (c[2] / MM - near) / MGS_SPOT_M - 0.5);
        /* spread-ok: four corners */
        for (let row = Math.max(0, Math.ceil(Math.min(...zs))); row <= Math.min(side - 1, Math.floor(Math.max(...zs))); row++) {
            const z = (near + (row + 0.5) * MGS_SPOT_M) * MM;
            const [from, to] = acrossAt(corners, z).map(x => (x / MM - left) / MGS_SPOT_M - 0.5);
            for (let column = Math.max(0, Math.ceil(from ?? 0)); column <= Math.min(side - 1, Math.floor(to ?? -1)); column++) {
                const spot = row * side + column;
                isPut(spot, this.add(spot, heightAt((left + (column + 0.5) * MGS_SPOT_M) * MM, z)));
            }
        }
    }
    /** It goes on the first sheet that has nothing there yet; -1 where that height is there already. */
    private add(spot: number, height: number): number {
        for (let i = 0; ; i++) {
            const sheet = this.sheets[i] ?? new Float32Array(this.grid.side ** 2).fill(NO_FLOOR);
            this.sheets[i] = sheet;
            const here = sheet[spot] ?? NO_FLOOR;
            if (Math.abs(here - height) < 1) return -1;
            if (!Number.isNaN(here)) continue;
            sheet[spot] = height;
            return i;
        }
    }
    has(spot: number, height: number, near: number): boolean {
        return this.sheets.some(sheet => Math.abs((sheet[spot] ?? NO_FLOOR) - height) <= near);
    }
}

class Walk {
    readonly kinds: Uint8Array;
    private readonly floors: Heights;
    private readonly drawn: Heights;
    private readonly reached: Uint8Array[] = [];
    private readonly slopes = new Set<number>();
    private readonly wallsAt = new Map<number, MgsWall[]>();
    constructor(private readonly grid: MgsGrid, private readonly range: Pick<MgsWalked, 'from' | 'to' | 'deepMm'>) {
        this.kinds = new Uint8Array(grid.side * grid.side);
        this.floors = new Heights(grid);
        this.drawn = new Heights(grid);
    }
    private column(x: number): number { return Math.floor((x / MM - this.grid.left) / MGS_SPOT_M); }
    private row(z: number): number { return Math.floor((z / MM - this.grid.near) / MGS_SPOT_M); }

    floor({ corners, isFlat }: MgsFloor): void {
        this.floors.put(corners, (spot, sheet) => { if (!isFlat && sheet >= 0) this.slopes.add(sheet * this.kinds.length + spot); });
    }
    /** Something the game draws, seen from above: where it draws no ground, a floor is only there to catch what falls. */
    draw(corners: Corners): void { this.drawn.put(corners); }

    wall(wall: MgsWall): void {
        if ((wall.marks & LETS_THROUGH) !== 0) return;
        const [[ax, , az], [bx, , bz]] = [wall.from, wall.to];
        const steps = Math.max(1, Math.ceil((2 * Math.hypot(bx - ax, bz - az)) / (MGS_SPOT_M * MM)));
        for (let i = 0; i <= steps; i++) {
            const spot = this.row(az + ((bz - az) * i) / steps) * this.grid.side + this.column(ax + ((bx - ax) * i) / steps);
            const list = this.wallsAt.get(spot);
            if (!list) this.wallsAt.set(spot, [wall]);
            else if (list[list.length - 1] !== wall) list.push(wall);
        }
    }
    /** A wall that he meets walking at a height. */
    private isStopped(spot: number, height: number): boolean {
        return (this.wallsAt.get(spot) ?? []).some(({ from, to, heights }) => {
            const low = Math.min(from[1], to[1]);
            const high = Math.max(from[1] + heights[0], to[1] + heights[1]);
            return high > height + KNEE_MM && low < height + HEAD_MM;
        });
    }

    /** From the floor under a spot, or next to it. */
    begin([x, y, z]: MgsSpot): void {
        const { side } = this.grid;
        const [column, row] = [this.column(x), this.row(z)];
        if (column < 0 || row < 0 || column >= side || row >= side) return;
        const spot = row * side + column;
        this.floors.sheets.forEach((sheet, i) => {
            const height = sheet[spot] ?? NO_FLOOR;
            if (height <= y + STEP_MM && height > y - REACH_MM) this.go(i, spot);
        });
    }
    /** From everywhere the game draws a floor. */
    beginAnywhere(): void {
        this.floors.sheets.forEach((_, i) => { for (let spot = 0; spot < this.kinds.length; spot++) this.go(i, spot); });
    }
    private isGround(spot: number, height: number): boolean {
        return this.drawn.sheets.length === 0 || this.drawn.has(spot, height, DRAWN_NEAR_MM + this.range.deepMm);
    }
    private go(first: number, start: number): void {
        const { side } = this.grid;
        const { sheets } = this.floors;
        const todo = [first, start];
        while (todo.length > 0) {
            const spot = todo.pop() ?? 0;
            const i = todo.pop() ?? 0;
            const reached = this.reached[i] ?? new Uint8Array(this.kinds.length);
            this.reached[i] = reached;
            const height = sheets[i]?.[spot] ?? NO_FLOOR;
            if (reached[spot] === 1 || Number.isNaN(height)) continue;
            reached[spot] = 1;
            if (!this.isGround(spot, height)) continue;
            this.mark(spot, height, this.slopes.has(i * this.kinds.length + spot));
            if (this.isStopped(spot, height)) continue;
            const column = spot % side;
            for (const next of [column > 0 ? spot - 1 : -1, column < side - 1 ? spot + 1 : -1, spot - side, spot + side]) {
                if (next < 0 || next >= this.kinds.length) continue;
                for (let k = 0; k < sheets.length; k++) {
                    if (Math.abs((sheets[k]?.[next] ?? NO_FLOOR) - height) <= STEP_MM) todo.push(k, next);
                }
            }
        }
    }
    private mark(spot: number, height: number, isSlope: boolean): void {
        if (height / MM < this.range.from || height / MM >= this.range.to) return;
        if (this.kinds[spot] !== MGS_SLOPE) this.kinds[spot] = isSlope ? MGS_SLOPE : MGS_FLOOR;
    }
}

export interface MgsWalked {
    readonly collisions: readonly MgsCollision[];
    /** What the game draws there, seen from above. */
    readonly faces: Pick<MeshFaces, 'at' | 'count'>;
    /** Where he is known to be able to stand, in millimetres; and where he may be, for a place with too little of the first. */
    readonly spots: readonly MgsSpot[];
    readonly maybe: readonly MgsSpot[];
    readonly from: number;
    readonly to: number;
    /** How far under what is drawn he still stands: in water, to the bottom of it. */
    readonly deepMm: number;
}

/** The corners of a face, round it, in millimetres. */
function cornersOf({ at }: Pick<MeshFaces, 'at'>, face: number): Corners {
    const corner = (k: number): MgsSpot => [(at[12 * face + 3 * k] ?? 0) * MM, (at[12 * face + 3 * k + 1] ?? 0) * MM, (at[12 * face + 3 * k + 2] ?? 0) * MM];
    return [corner(0), corner(1), corner(3), corner(2)];
}

const isAnything = ({ kinds }: Pick<Walk, 'kinds'>): boolean => kinds.reduce((all, kind) => all + Math.min(1, kind), 0) >= LEAST_SPOTS;

export function mgsWalked(grid: MgsGrid, { collisions, faces, spots, maybe, ...range }: MgsWalked): GridKinds {
    const walk = new Walk(grid, range);
    for (const { floors, walls } of collisions) {
        for (const floor of floors) walk.floor(floor);
        for (const wall of walls) walk.wall(wall);
    }
    for (let face = 0; face < faces.count; face++) walk.draw(cornersOf(faces, face));
    for (const spot of spots) walk.begin(spot);
    if (!isAnything(walk)) for (const spot of maybe) walk.begin(spot);
    if (!isAnything(walk)) walk.beginAnywhere();
    return { side: grid.side, kinds: [walk.kinds], past: () => MGS_NOTHING };
}
