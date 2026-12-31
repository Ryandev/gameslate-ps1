import { decodeHeights, isValidAssetOutput, strokesAtEveryHeight, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SPYRO_FIRST } from './formats.js';
import { madeLevel, madePictures, madeWorld, MADE_LEVEL, type MadeWorld } from './level.fixtures.js';
import { spyroLevelMap, spyroWorld } from './level-map.js';
import { SPYRO_LID_STEP, spyroLid } from './lids.js';
import { spyroReach, spyroStandable } from './reach.js';
import { spyroGround } from './world.js';

const INKS = { floor: '#111111', lid: '#222222', edge: '#333333' };
const { side, ground: GROUND, roof } = MADE_LEVEL;
const START = { x: 8192 + side / 2, y: 8192 + side / 2, z: GROUND + 350 };
const mapOf = (level: MadeWorld = madeLevel(), { stands = [START], ...more }: { isFlown?: boolean; shadeMetres?: number; stands?: { x: number; y: number; z: number }[] } = {}) => spyroLevelMap({ world: () => madeWorld(level), pictures: madePictures }, { format: SPYRO_FIRST, id: 'here', name: 'Here', stands, inks: INKS, ...more });
type Kind<K extends AssetOutput['kind']> = Extract<AssetOutput, { kind: K }>;
const isKind = <K extends AssetOutput['kind']>(kind: K) => (output: AssetOutput): output is Kind<K> => output.kind === kind;
function meshOf(outputs: readonly AssetOutput[]) {
    const mesh = outputs.find(isKind('mesh'));
    if (!mesh || !('data' in mesh) || !(mesh.data instanceof Uint8Array)) throw new Error('no mesh');
    const { data } = mesh;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const corners = view.getUint32(16, true);
    const colours = Array.from({ length: corners }, (_, i) => view.getUint32(32 + 36 * i + 28, true));
    const heights = Array.from({ length: corners }, (_, i) => view.getFloat32(32 + 36 * i + 4, true));
    return { triangles: (view.getUint32(8, true) + view.getUint32(12, true)) / 3, seeThrough: view.getUint32(12, true) / 3, colours, heights };
}
const lidCell = `over_${Math.floor(roof / SPYRO_LID_STEP)}`;

describe('a level as a map', () => {
    it('SPYRO-07: draws the faces seen from above, with the game’s colours on them, and leaves out undersides', () => {
        const { triangles, seeThrough, heights, colours } = meshOf(mapOf().outputs);
        /* six squares of ground, one of them water, and the top of the roof */
        expect([triangles, seeThrough]).toEqual([14, 2]);
        expect(new Set(heights.map(h => Math.round(h * 1000)))).toEqual(new Set([GROUND, roof]));
        /* the picture is as bright as it can be made, so a colour of 128 is laid on as it is: 255 of 128 */
        expect(colours[0]).toBe(0xffffffff);
        expect(colours).toContain(0xff2040c0);
    });

    it('SPYRO-07: lights a picture past white as the console does, by one measure for all that wear it', () => {
        const [face] = madeLevel().faces;
        if (!face) throw new Error('no face');
        const redsOf = (...lights: number[]): number[] => {
            const { outputs } = mapOf({ ...madeLevel(), faces: lights.map(colour => ({ ...face, colour })) });
            const atlas = outputs.find(isKind('image'));
            if (!atlas || !(atlas.pixels instanceof Uint8Array)) throw new Error('no picture');
            const { pixels } = atlas;
            return [...new Set(Array.from({ length: pixels.length / 4 }, (_, i) => pixels[4 * i] ?? 0))].sort((a, b) => a - b);
        };
        /* grey dots of 132 as they are; half as bright again, white staying white; and between the two */
        expect([redsOf(0x808080), redsOf(0xc0c0c0), redsOf(0x808080, 0xc0c0c0)]).toEqual([[0, 132, 255], [0, 198, 255], [0, 165, 255]]);
    });

    it('SPYRO-08: opens a roof over ground he can walk on while he is under it, and here alone', () => {
        const { layer, outputs } = mapOf(madeLevel(), { stands: [START, { x: START.x + side, y: START.y, z: roof }] });
        expect(layer.drawnWhen).toEqual({ [lidCell]: { any: [{ not: { at: 'here' } }, { counter: 'height', gte: Math.floor(roof / SPYRO_LID_STEP) * SPYRO_LID_STEP + 300 }] } });
        const plan = outputs.find(isKind('floorplan'));
        expect(plan?.drawing.layers.map(({ cells, fill, stroke }) => [cells?.[0], fill ?? stroke])).toEqual([['ground', INKS.floor], ['ground', INKS.edge], [lidCell, INKS.lid], [lidCell, INKS.edge]]);
    });

    it('SPYRO-08: a ledge no higher than a jump, and a hill with nothing under it, are no roof', () => {
        const flat = (z: number): number[] => [0, 0, z, 0, 100, z, 100, 100, z];
        const over = (z: number, ground: readonly number[]): number => spyroLid({ reached: () => ground }, flat(z), 0, 3);
        expect(over(5000, [3300])).toBe(-1);
        expect(over(5000, [3000])).toBe(4);
        expect(over(5000, [])).toBe(-1);
        expect(over(5000, [5000, 9000])).toBe(-1);
    });

    it('SPYRO-09: outlines the ground he can get to, without water and without a line inside it', () => {
        const plan = mapOf().outputs.find(isKind('floorplan'));
        const [fill, edge] = plan?.drawing.layers ?? [];
        /* an L of five squares: round its ten corners and back, whatever it is made of */
        const points = (d = ''): number => new Set(d.split(/[ML]/).filter(Boolean)).size;
        expect(points(fill?.paths[0])).toBe(10);
        expect(points(edge?.paths[0])).toBe(10);
        expect(edge?.paths[0]?.match(/M/g)).toHaveLength(1);
    });

    it('SPYRO-09: leaves out ground he has no way to, and a slope too steep to stand on', () => {
        const level = madeLevel();
        const far = [[60000, 8192, GROUND], [60000, 12000, GROUND], [64000, 12000, GROUND]] as const;
        const ground = spyroGround(madeWorld({ ...level, ground: [...level.ground, { corners: far }] }), SPYRO_FIRST);
        const reach = spyroReach(ground, [START]);
        expect(spyroStandable(ground)).toHaveLength(13);
        /* the roof is no step from anywhere, so it is left out too unless something is known to be on it */
        expect(reach.triangles).toHaveLength(10);
        expect(spyroReach(ground, [START, { x: 61000, y: 11800, z: GROUND }]).triangles).toHaveLength(11);
        const slope = (rise: number) => spyroStandable(spyroGround(madeWorld({ faces: [], ground: [{ corners: [[0, 0, 0], [0, 1600, 0], [1600, 1600, rise]] }] }), SPYRO_FIRST));
        expect(slope(1600)).toHaveLength(1);
        expect(slope(1760)).toHaveLength(0);
    });

    it('SPYRO-14: hands over the ground’s heights with their cells, in the metres he is told in, and marks what they stand for', () => {
        const [plain, shaded] = [undefined, 10].map(shadeMetres => mapOf(madeLevel(), { stands: [START, { x: START.x + side, y: START.y, z: roof }], ...(shadeMetres === undefined ? {} : { shadeMetres }) }).outputs.find(isKind('floorplan'))?.drawing);
        expect(plain?.heights).toBeUndefined();
        if (!shaded?.heights) throw new Error('no heights');
        expect(isValidAssetOutput({ kind: 'floorplan', id: 'here', drawing: shaded })).toBe(true);
        const { triangles, walls, cells } = decodeHeights(shaded.heights.data);
        const told = new Set(Array.from({ length: triangles.length / 3 }, (_, i) => Math.round((triangles[3 * i + 2] ?? 0) * 1000)));
        /* he is told 300 over what he stands on */
        expect([...told].sort((a, b) => a - b)).toEqual([GROUND, roof].map(z => z + 300).sort((a, b) => a - b));
        expect(walls.length).toBeGreaterThan(0);
        expect([...(cells?.names ?? [])].sort()).toEqual(['ground', lidCell].sort());
        expect(strokesAtEveryHeight(shaded)).toEqual([]);
        expect(shaded.layers.filter(l => l.ground).map(l => l.fill)).toEqual([INKS.floor, INKS.lid]);
        expect(shaded.layers.filter(l => l.walls).map(l => l.stroke)).toEqual([INKS.edge, INKS.edge]);
    });

    it('SPYRO-10: a level he flies through has all its ground and nothing that opens', () => {
        const { layer, outputs } = mapOf(madeLevel(), { isFlown: true });
        expect(layer.drawnWhen).toBeUndefined();
        expect(outputs.find(isKind('floorplan'))?.drawing.layers).toHaveLength(2);
    });

    it('SPYRO-07: lies with the north up, a place on the map where the game has it', () => {
        const { layer, corners } = mapOf();
        const at = (x: number, y: number): readonly [number, number] => {
            const [wx, , wz] = spyroWorld({ x, y, z: 0 });
            return [layer.affine[0] * wx + layer.affine[2], layer.affine[4] * wz + layer.affine[5]];
        };
        expect(at(9000, 9000)[0]).toBeGreaterThan(at(8500, 9000)[0]);
        expect(at(9000, 9500)[1]).toBeLessThan(at(9000, 9000)[1]);
        const [width, height] = layer.viewBox ?? [0, 0];
        expect(corners.map(({ world: [x, , z] }) => [Math.round(layer.affine[0] * x + layer.affine[2]), Math.round(layer.affine[4] * z + layer.affine[5])])).toEqual([[0, 0], [width, 0], [0, height]]);
    });
});
