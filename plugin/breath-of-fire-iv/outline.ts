import type { FloorplanDrawingOutput } from '@mabelguide/sdk';
import { edgePaths, shadeRoom, type GroundEdge, type GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import { isBof4Open, type Bof4Ground, type Bof4Slope } from './ground.js';

/*
 * A floor's ground as an Outline: what can be walked, at its own heights, and a line where one can't go on. Cells that
 * lie in one plane are drawn as one, or a field would be thousands of pieces.
 */
const FLOOR = '#4a4636';
const EDGE = '#efe2bd';
const EDGE_WIDTH = 2.2;
/** How many cells up or down is as light or dark as the ground gets. */
const HEIGHT_REACH = 6;
const BRIDGE = { clearance: 1.5, stretch: 1 } as const;
const LEVEL = 0.01;

const isNear = (a: number, b: number): boolean => Math.abs(a - b) < LEVEL;
/** Whether one plane goes on into the other, so many cells across and down. */
const goesOn = (a: Bof4Slope, b: Bof4Slope, across: number, down: number): boolean =>
    isNear(a.acrossX, b.acrossX) && isNear(a.acrossZ, b.acrossZ) && isNear(a.height + a.acrossX * across + a.acrossZ * down, b.height);

interface Patch {
    readonly x: number;
    readonly z: number;
    readonly across: number;
    down: number;
    readonly slope: Bof4Slope;
}

function patchesOf({ width, height, walked, slopes }: Bof4Ground): Patch[] {
    const slopeAt = (x: number, z: number): Bof4Slope | null => (x < width && walked[z * width + x] === 1 ? (slopes[z * width + x] ?? null) : null);
    const patches: Patch[] = [];
    let above = new Map<number, Patch>();
    for (let z = 0; z < height; z++) {
        const row = new Map<number, Patch>();
        for (let x = 0; x < width;) {
            const slope = slopeAt(x, z);
            if (slope === null) {
                x++;
                continue;
            }
            let across = 1;
            for (let next = slopeAt(x + across, z); next && goesOn(slope, next, across, 0); next = slopeAt(x + across, z)) across++;
            const over = above.get(x);
            if (over?.across === across && goesOn(over.slope, slope, 0, over.down)) {
                over.down++;
                row.set(x, over);
            } else {
                const patch: Patch = { x, z, across, down: 1, slope };
                patches.push(patch);
                row.set(x, patch);
            }
            x += across;
        }
        above = row;
    }
    return patches;
}

/** A spot of a plane, in cells from the middle of its first. */
const spotOn = ({ height, acrossX, acrossZ }: Bof4Slope, cellX: number, cellZ: number, x: number, z: number): Vec3 =>
    [x, height + acrossX * (x - cellX - 0.5) + acrossZ * (z - cellZ - 0.5), z];

export function bof4Triangles(ground: Bof4Ground): GroundTriangle[] {
    return patchesOf(ground).flatMap(({ x, z, across, down, slope }): GroundTriangle[] => {
        const corner = (right: number, below: number): Vec3 => spotOn(slope, x, z, x + right * across, z + below * down);
        const [a, b, c, d] = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
        return [[a, b, c], [c, b, d]];
    });
}

/** Where one can't go on: the ground's end, a rail, a ledge. */
export function bof4Edges(ground: Bof4Ground): GroundEdge[] {
    const { width, height, walked, slopes } = ground;
    const edges: GroundEdge[] = [];
    const isWalked = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < width && z < height && walked[z * width + x] === 1;
    const sideOf = (x: number, z: number, isDown: boolean): GroundEdge | null => {
        const [ox, oz] = isDown ? [x - 1, z] : [x, z - 1];
        const [here, there] = [isWalked(x, z), isWalked(ox, oz)];
        if (!here && !there) return null;
        const [one, other] = [z * width + x, oz * width + ox];
        if (here && there && (isBof4Open(ground, one, other) || isBof4Open(ground, other, one))) return null;
        const [cx, cz] = here ? [x, z] : [ox, oz];
        const slope = slopes[cz * width + cx];
        return slope ? [spotOn(slope, cx, cz, x, z), isDown ? spotOn(slope, cx, cz, x, z + 1) : spotOn(slope, cx, cz, x + 1, z)] : null;
    };
    const follow = (lines: number, count: number, isDown: boolean): void => {
        for (let line = 0; line <= lines; line++) {
            let open: GroundEdge | null = null;
            for (let i = 0; i <= count; i++) {
                const next: GroundEdge | null = i === count ? null : isDown ? sideOf(line, i, true) : sideOf(i, line, false);
                if (open && next && isStraight(open, next)) {
                    open = [open[0], next[1]];
                    continue;
                }
                if (open) edges.push(open);
                open = next;
            }
        }
    };
    follow(width, height, true);
    follow(height, width, false);
    return edges;
}
/** Whether the second goes on from the first, at the same height all along. */
const isStraight = ([a, b]: GroundEdge, [c, d]: GroundEdge): boolean => isNear(b[1], c[1]) && isNear(a[1], b[1]) && isNear(c[1], d[1]);

export function bof4Drawing(ground: Bof4Ground, at: (v: Vec3) => readonly [number, number], [width, height]: readonly [number, number]): FloorplanDrawingOutput {
    const [triangles, edges] = [bof4Triangles(ground), bof4Edges(ground)];
    const paths = triangles.map(t => `M${t.map(v => at(v).map(n => Math.round(n * 10) / 10).join(' ')).join('L')}Z`);
    return {
        width, height,
        ...shadeRoom({
            at, ground: triangles, edges, bridge: BRIDGE, reach: HEIGHT_REACH,
            floor: [{ fill: FLOOR, paths }], walls: [{ stroke: EDGE, strokeWidth: EDGE_WIDTH, lineCap: 'round', paths: edgePaths(at, edges) }], over: [],
        }),
    };
}
