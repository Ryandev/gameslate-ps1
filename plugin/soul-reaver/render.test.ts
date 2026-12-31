import { Bytes, evaluate, guard, parseMesh, type AssetOutput, type Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../topdown.js';
import { HALL, makeSrLevel, makeSrPictures, PLAIN_PICTURE, type MadeLevel } from './level.fixtures.js';
import { readSrLevel } from './level.js';
import { srPlaceOutputs } from './map.js';
import { srPicture } from './pictures.js';
import { SR_ALL_GROUPS } from './evidence.js';
import { srState } from './source.js';

const PLACE = { id: 'hall', name: 'A Hall', levels: ['aa1'] };
const outputsOf = (levels: readonly MadeLevel[], pictures = makeSrPictures()) => srPlaceOutputs(PLACE, levels.map(made => readSrLevel(makeSrLevel(made))), () => pictures);
const meshOf = (outputs: readonly AssetOutput[], id: string) => {
    const [mesh, atlas] = [outputs.find(o => o.kind === 'mesh' && o.id === id), outputs.find(o => o.kind === 'image')];
    guard(mesh?.kind === 'mesh' && atlas?.kind === 'image', 'no mesh with its picture');
    guard(mesh.atlas === atlas.id, 'the mesh wears that picture');
    return { mesh: parseMesh(mesh.data), view: new DataView(mesh.data.buffer, mesh.data.byteOffset), atlas };
};
/** What the first corner of a face shows: its light over the dot it lies on, as the app puts them together. */
const shownAt = ({ view, atlas }: ReturnType<typeof meshOf>, corner = 0): number[] => {
    const at = 32 + 36 * corner;
    const [u, v, left, top, width, height] = [view.getFloat32(at + 12, true), view.getFloat32(at + 16, true), ...[20, 22, 24, 26].map(k => view.getUint16(at + k, true))];
    const dot = 4 * (((top ?? 0) + Math.floor((v ?? 0) * (height ?? 0))) * atlas.width + (left ?? 0) + Math.floor((u ?? 0) * (width ?? 0)));
    return [0, 1, 2].map(k => Math.round(((atlas.pixels[dot + k] ?? 0) * view.getUint8(at + 28 + k)) / 255));
};
const grey = (n: number): Vec3 => [n, n, n];
const all = (light: Vec3): Vec3[] => [light, light, light, light];
/** A colour as the console packs it, each part from 0 to 31. */
const packed = (red: number, green: number, blue: number): number => red | (green << 5) | (blue << 10);

describe('Soul Reaver’s Map as the game draws it', () => {
    it('SR-09: a dot is its colour in the picture under the light of its corner, 128 for as it is', () => {
        const half = makeSrPictures({ [PLAIN_PICTURE.palette]: [0, packed(16, 8, 31)] });
        const [plain, dim] = [128, 64].map(n => shownAt(meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1, light: all(grey(n)) }], half), 'hall-material')));
        /* five bits spread over eight: 16 is 132, 8 is 66, 31 is 255 */
        expect(plain).toEqual([132, 66, 255]);
        for (const [i, n] of [66, 33, 128].entries()) expect(Math.abs((dim?.[i] ?? 0) - n)).toBeLessThanOrEqual(1);
    });

    it('SR-09: a light past 128 makes a dark picture lighter, as the console does', () => {
        const dark = makeSrPictures({ [PLAIN_PICTURE.palette]: [0, packed(8, 8, 8)] });
        const shown = shownAt(meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1, light: all(grey(255)) }], dark), 'hall-material'));
        for (const n of shown) expect(Math.abs(n - 66 * (255 / 128))).toBeLessThanOrEqual(2);
    });

    it('SR-09: each side of the world has the light the game keeps for it, over one picture', () => {
        const outputs = outputsOf([{ ...HALL, name: 'aa1', id: 1, light: all([128, 64, 0]), spectralLight: all([0, 64, 128]) }]);
        const [here, there] = ['hall-material', 'hall-spectral'].map(id => shownAt(meshOf(outputs, id)));
        expect(outputs.filter(o => o.kind === 'image')).toHaveLength(1);
        expect(here).toEqual([255, 128, 0]);
        expect(there).toEqual([0, 128, 255]);
    });

    it('SR-09: draws what is seen and not solid, but no ceiling, gate, or face the game doesn’t show', () => {
        const trees = [{ id: 0, flags: 0 }, { id: 1, flags: 2 }, { id: 2, flags: 1 }, { id: -1, flags: 0 }];
        const faces: MadeLevel['faces'] = [{ of: [0, 1, 2] }, { of: [2, 1, 0] }, { of: [0, 2, 3], kind: 0x44 }, { of: [0, 2, 3], tree: 1 }, { of: [0, 1, 3], tree: 1 }, { of: [0, 2, 3], tree: 2 }, { of: [0, 2, 3], tree: 3 }];
        expect(meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1, trees, faces }]), 'hall-material').mesh.triangleCells).toHaveLength(3);
    });

    it('SR-09: water lets the ground through, and a dot without a colour is a hole', () => {
        const water = meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1, faces: [{ of: [0, 1, 2], kind: 8 }] }]), 'hall-material').atlas.pixels;
        const alphas = (pixels: Uint8Array): Set<number> => new Set(pixels.filter((_, i) => i % 4 === 3));
        expect([...alphas(water)].filter(a => a > 0 && a < 255)).toHaveLength(1);
        const holed = makeSrPictures({ [PLAIN_PICTURE.palette]: [0, 0] });
        const { atlas } = meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1 }], holed), 'hall-material');
        expect(atlas.pixels.filter((n, i) => i % 4 === 3 && n > 0)).toHaveLength(9);
    });

    it('SR-09: leaves out a face that wears no picture', () => {
        const blank = { ...PLAIN_PICTURE, page: 0, palette: 0 };
        expect(meshOf(outputsOf([{ ...HALL, name: 'aa1', id: 1, faces: [{ of: [0, 1, 2] }, { of: [0, 2, 3], worn: blank }] }]), 'hall-material').mesh.triangleCells).toHaveLength(1);
        const bytes = makeSrLevel({ ...HALL, name: 'aa1', id: 1 });
        const none = Uint8Array.from({ length: bytes.length }, (_, i) => bytes.readUInt8(i));
        /* the second face's place in the list of pictures */
        none.set([0xff, 0xff], 0x1000 + 12 + 10);
        expect(meshOf(srPlaceOutputs(PLACE, [readSrLevel(new Bytes(none))], () => makeSrPictures()), 'hall-material').mesh.triangleCells).toHaveLength(1);
    });

    it('SR-09: refuses a picture that isn’t the level’s own', () => {
        const memory = makeSrPictures();
        expect(() => srPicture(memory, { page: 7, palette: PLAIN_PICTURE.palette })).toThrow('outside the level’s own');
        expect(() => srPicture(memory, { page: 8, palette: 3 })).toThrow('outside the level’s own');
        expect(() => srPicture(memory, { page: 0x88, palette: PLAIN_PICTURE.palette })).toThrow('another depth');
    });
});

describe('Soul Reaver’s levels over one another', () => {
    /* the second lies over the first, 1000 up, and the third beside them */
    const over: MadeLevel[] = [
        { ...HALL, name: 'aa1', id: 11, gates: [{ to: 'aa2,1', gate: 1, corner: [0, 0, 0] }, { to: 'aa3,1', gate: 2, corner: [1000, 0, 0] }] },
        { ...HALL, name: 'aa2', id: -12, gates: [{ to: 'aa1,1', gate: 1, corner: [0, 0, -1000] }] },
        { ...HALL, name: 'aa3', id: 13, gates: [{ to: 'aa1,2', gate: 1, corner: [0, 0, 0] }] },
    ];
    const outputs = outputsOf(over);
    const drawnWhen = outputs.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []))[0]?.drawnWhen ?? {};
    const inLevel = (level: number) => {
        const state = srState({ mode: 0, level, isSpectral: false, x: 0, y: 0, height: 0, turnDeg: 0, health: 200_000, coils: 1, pieces: 0, glyph: 0, glyphMost: 0, abilities: 0, found: [], marked: [], lit: [] }, 1, SR_ALL_GROUPS);
        guard(state !== null, 'a state');
        return (condition: Condition | undefined) => (condition ? evaluate(condition, state) : 'always');
    };

    it('SR-10: what lies over the level he is in isn’t drawn while he is under it, and is from anywhere else', () => {
        expect(Object.keys(drawnWhen)).toEqual(['part_2']);
        expect([11, -12, 13].map(level => inLevel(level)(drawnWhen.part_2))).toEqual(['unmet', 'met', 'met']);
    });

    it('SR-10: a level less than a floor higher isn’t over the one it lies on', () => {
        const near = outputsOf([{ ...HALL, name: 'aa1', id: 11, gates: [{ to: 'aa2,1', gate: 1, corner: [0, 0, 0] }] }, { ...HALL, name: 'aa2', id: 12, gates: [{ to: 'aa1,1', gate: 1, corner: [0, 0, -400] }] }]);
        const layers = near.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
        expect(layers.length).toBeGreaterThan(0);
        expect(layers.flatMap(l => Object.keys(l.drawnWhen ?? {}))).toEqual([]);
    });

    it('SR-10: both drawings say which level each of their parts is', () => {
        const plan = outputs.find(o => o.kind === 'floorplan');
        guard(plan?.kind === 'floorplan', 'no drawing');
        for (const { paths, cells } of plan.drawing.layers) expect(cells).toHaveLength(paths.length);
        /* the lowest first: the third is level with the first, and drawn with it */
        expect(plan.drawing.layers.filter(l => l.ground).map(l => [...new Set(l.cells)])).toEqual([['part_1', 'part_3'], ['part_2']]);
        expect(new Set(meshOf(outputs, 'hall-material').mesh.triangleCells)).toEqual(new Set(['part_1', 'part_2', 'part_3']));
    });
});
