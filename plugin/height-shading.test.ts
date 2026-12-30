import { decodeHeights, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    bridgeEdges,
    distinctTriangles,
    heightAt,
    onGround,
    outlineOf,
    shadeRoom,
    yUp,
    type GroundEdge,
    type GroundTriangle,
    type ShadedRoom,
} from './height-shading.js';
import type { Vec3 } from './topdown.js';

/** A level floor from (x0, z0) to (x1, z1), its edges in order round it. */
function floor(y: number, x0: number, z0: number, x1: number, z1: number) {
    const [a, b, c, d]: [Vec3, Vec3, Vec3, Vec3] = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    return {
        ground: [[a, b, c], [a, c, d]] satisfies GroundTriangle[],
        edges: [[a, b], [b, c], [c, d], [d, a]] satisfies GroundEdge[],
    };
}
const BRIDGE = { clearance: 100, stretch: 10 };

describe('ground shaded by height', () => {
    it('turns the game\'s y over, and a level 0 stays a plain 0', () => {
        expect(yUp([1, -40, 3])).toEqual([1, 40, 3]);
        expect(Object.is(yUp([1, 0, 3])[1], 0)).toBe(true);
    });

    it('reads a slope\'s height at a spot, and none outside it or on an upright face', () => {
        const slope: GroundTriangle = [[0, 0, 0], [100, 200, 0], [0, 0, 100]];
        expect(heightAt(slope, 25, 10)).toBeCloseTo(50);
        expect(heightAt(slope, 80, 80)).toBeNull();
        expect(heightAt([[0, 0, 0], [100, 0, 0], [50, 90, 0]], 50, 0)).toBeNull();
    });

    it('HEIGHT-03: a bridge\'s edges are found where they cross other ground, and only there', () => {
        const lower = floor(0, 0, 0, 200, 200);
        /* crosses the lower floor from side to side and sticks out 100 past it at each end */
        const bridge = floor(150, -100, 80, 300, 120);
        const found = bridgeEdges([...lower.ground, ...bridge.ground], [...lower.edges, ...bridge.edges], BRIDGE);
        expect(found).toHaveLength(2 * (200 / BRIDGE.stretch));
        for (const [a, b] of found) {
            expect([a[1], b[1]]).toEqual([150, 150]);
            expect([80, 120]).toContain(a[2]);
            expect(a[2]).toBe(b[2]);
            for (const x of [a[0], b[0]]) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThanOrEqual(200);
            }
        }
    });

    it('HEIGHT-03: a drop, or a step too low to walk under, is no bridge', () => {
        const low = floor(0, 0, 0, 200, 200);
        /* a ledge along each side of the low floor: its edges run either way round */
        for (const [x0, z0, x1, z1] of [[200, 0, 400, 200], [-200, 0, 0, 200], [0, 200, 200, 400], [0, -200, 200, 0]] as const) {
            const beside = floor(150, x0, z0, x1, z1);
            const ground = [...low.ground, ...beside.ground];
            expect(bridgeEdges(ground, beside.edges, BRIDGE)).toEqual([]);
            expect(bridgeEdges(ground, beside.edges.map(([a, b]): GroundEdge => [b, a]), BRIDGE)).toEqual([]);
        }
        const step = floor(99, 50, 50, 150, 150);
        expect(bridgeEdges([...low.ground, ...step.ground], step.edges, BRIDGE)).toEqual([]);
        const clear = floor(100, 50, 50, 150, 150);
        expect(bridgeEdges([...low.ground, ...clear.ground], clear.edges, BRIDGE)).toHaveLength(40);
    });

    it('HEIGHT-03: of three floors, the middle one and the top one are both bridges', () => {
        const floors = [floor(0, 0, 0, 200, 200), floor(150, 50, 50, 150, 150), floor(300, 80, 80, 120, 120)];
        const found = bridgeEdges(floors.flatMap(f => f.ground), floors.flatMap(f => f.edges), BRIDGE);
        expect(found.filter(([a]) => a[1] === 150)).toHaveLength(40);
        expect(found.filter(([a]) => a[1] === 300)).toHaveLength(16);
        expect(found).toHaveLength(56);
    });

    it('HEIGHT-07: puts a pin on the ground at its spot, or on the nearest beside a blocked one', () => {
        const ground = [...floor(40, 0, 0, 100, 100).ground, ...floor(300, 200, 0, 300, 100).ground];
        expect(onGround(ground, [95, 0, 50])).toEqual([95, 40, 50]);
        expect(onGround(ground, [205, 0, 50])).toEqual([205, 300, 50]);
        /* on the wide floor's rim, with a narrow one's middle nearer than its own */
        expect(onGround([...floor(300, 100, 0, 104, 100).ground, ...ground], [99, 0, 50])).toEqual([99, 40, 50]);
        expect(onGround(ground, [120, 0, 50])).toEqual([120, 40, 50]);
        expect(onGround(ground, [180, 0, 50])).toEqual([180, 300, 50]);
        /* past a slope's side: the side's own height there */
        expect(onGround([[[0, 0, 0], [100, 200, 0], [0, 0, 100]]], [50, 0, -10])).toEqual([50, 100, -10]);
        /* of two floors, the one nearest the pin's own height */
        const stacked = [...floor(0, 0, 0, 100, 100).ground, ...floor(300, 0, 0, 100, 100).ground];
        expect(onGround(stacked, [50, 290, 40])).toEqual([50, 300, 40]);
        expect(onGround(stacked, [50, 20, 40])).toEqual([50, 0, 40]);
        expect(onGround([], [50, 20, 40])).toEqual([50, 20, 40]);
    });

    it('keeps a triangle stored twice once, and one of the same shape at another height too', () => {
        const [a, b, c]: GroundTriangle = [[0, 0, 0], [10, 0, 0], [10, 0, 10]];
        const above: GroundTriangle = [[0, 50, 0], [10, 50, 0], [10, 50, 10]];
        expect(distinctTriangles([[a, b, c], [b, c, a], above])).toHaveLength(2);
    });

    it('draws the line round a set of triangles without the sides they share', () => {
        const { ground, edges } = floor(0, 0, 0, 10, 10);
        const ends = (list: readonly GroundEdge[]) => list.map(e => e.map(v => v.join()).sort().join('|')).sort();
        expect(ends(outlineOf(ground))).toEqual(ends(edges));
    });

    const room = (more: Partial<ShadedRoom> = {}): ShadedRoom => ({
        at: ([x, , z]) => [x * 2, 500 - z],
        ...floor(30, 0, 0, 200, 200),
        bridge: BRIDGE,
        reach: 600,
        floor: [{ fill: '#111111', paths: ['M0 0L1 0L1 1Z'] }],
        walls: [{ stroke: '#ffffff', paths: ['M0 0L1 0'] }],
        over: [{ stroke: '#00ff00', paths: ['M0 0L1 1'] }],
        ...more,
    });

    it('HEIGHT-01: hands over each corner in the drawing\'s units with its height, and each edge its span', () => {
        const slope: GroundTriangle = [[0, 10, 0], [100, 60, 0], [0, 10, 100]];
        const { heights } = shadeRoom(room({ ground: [slope], edges: [[slope[1], slope[2]]] }));
        expect(heights?.reach).toBe(600);
        const { triangles, walls } = decodeHeights(heights?.data ?? new Uint8Array());
        expect([...triangles]).toEqual([0, 500, 10, 200, 500, 60, 0, 400, 10]);
        expect([...walls]).toEqual([200, 500, 0, 400, 10, 60]);
    });

    it('HEIGHT-04, HEIGHT-05: marks the old fills and walls for the app to swap, and leaves the lines over them', () => {
        const over = floor(200, 50, 50, 150, 150);
        const base = room();
        const drawn = shadeRoom({ ...base, ground: [...base.ground, ...over.ground], edges: [...base.edges, ...over.edges] });
        const kinds = drawn.layers.map(l => (l.ground ? 'ground' : l.walls ? 'walls' : 'line'));
        /* the outline under it all, the fill, the pack's own line, the bridge's, the walls */
        expect(kinds).toEqual(['line', 'ground', 'line', 'line', 'walls']);
        expect(drawn.layers[1]).toEqual({ ...base.floor[0], ground: true });
        expect(drawn.layers[2]).toEqual(base.over[0]);
        expect(drawn.layers[4]).toEqual({ ...base.walls[0], walls: true });
        expect(drawn.layers[3]?.paths).toHaveLength(40);
        const drawing = { width: 1000, height: 1000, ...drawn };
        expect(isValidAssetOutput({ kind: 'floorplan', id: 'room', drawing })).toBe(true);
    });

    it('draws no bridge where the game can have none, and a room with no ground as it always was', () => {
        const { bridge: _none, ...noBridge } = room();
        expect(shadeRoom(noBridge).layers).toHaveLength(4);
        const bare = shadeRoom(room({ ground: [], edges: [] }));
        expect(bare.heights).toBeUndefined();
        expect(bare.layers.some(l => l.ground || l.walls)).toBe(false);
        expect(bare.layers).toHaveLength(3);
    });
});
