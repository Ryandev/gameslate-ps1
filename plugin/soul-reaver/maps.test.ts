import type { AssetOutput } from '@mabelguide/sdk';
import { guard, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildSrPart, srAssets, srParts } from './assets.js';
import { layOutSrLevels } from './layout.js';
import { HALL, makeSrLevel, makeSrPictures, type MadeLevel } from './level.fixtures.js';
import { readSrLevel } from './level.js';
import { srPlaceOutputs } from './map.js';
import { SR_PLACES, srLevelNumber, srPlaceOfLevel, srRoom } from './places.js';
import { upwardOf } from './spots.js';
import { srSquaresOf, srStoreysOf } from './stacked.js';

const level = (made: MadeLevel) => readSrLevel(makeSrLevel(made));
const first = level({ ...HALL, name: 'aa1', id: 7, gates: [{ to: 'aa2,5', gate: 1, corner: [1000, 0, 0] }] });
/* counts from a middle of its own: its gate is at 300, 40, -10 there */
const second = level({ ...HALL, name: 'aa2', id: -9, gates: [{ to: 'aa1,1', gate: 5, corner: [300, 40, -10] }], spectral: { 1: [1500, 0, 90] } });
const PLACE = { id: 'halls', name: 'Two Halls', levels: ['aa1', 'aa2'] };
const locationIn = (outputs: readonly AssetOutput[]) => {
    const found = outputs.find(o => o.kind === 'location');
    guard(found?.kind === 'location' && found.location.map !== undefined, 'no place');
    return found.location.map;
};

describe('Soul Reaver’s Map', () => {
    it('SR-04: puts a level where the two halves of their gate meet', () => {
        const { placed, seams } = layOutSrLevels([first, second]);
        expect(placed.map(({ level: { name }, at }) => [name, at])).toEqual([['aa1', [0, 0, 0]], ['aa2', [700, -40, 10]]]);
        expect(seams).toEqual([]);
    });

    it('SR-04: a way round that comes back somewhere else leaves a seam, and the level where it was first put', () => {
        const around = level({ ...HALL, name: 'aa2', id: 2, gates: [{ to: 'aa1,1', gate: 5, corner: [300, 40, -10] }, { to: 'aa1,1', gate: 6, corner: [400, 40, -10] }] });
        const { placed, seams } = layOutSrLevels([first, around]);
        expect(placed[1]?.at).toEqual([700, -40, 10]);
        expect(seams).toEqual(['aa1 aa2']);
    });

    it('SR-04: makes no map of a gate whose halves aren’t one opening, or of a level that no gate leads to', () => {
        const narrow = level({ ...HALL, name: 'aa2', id: 2, gates: [{ to: 'aa1,1', gate: 5, corner: [300, 40, -10], size: [0, 100, 300] }] });
        expect(() => layOutSrLevels([first, narrow])).toThrow('has two sizes');
        expect(() => layOutSrLevels([first, level({ ...HALL, name: 'aa2', id: 2 })])).toThrow('aa2 has no gate 5');
        expect(() => layOutSrLevels([first, second, level({ ...HALL, name: 'aa3', id: 3 })])).toThrow('no gate leads to aa3');
    });

    it('SR-05: has the corners each side of the world has', () => {
        expect(second.faces('material')[0]?.corners[1]).toEqual([1000, 0, 0]);
        expect(second.faces('spectral')[0]?.corners).toEqual([[0, 0, 0], [1500, 0, 90], [1000, 200, 0]]);
        expect(first.faces('spectral')).toEqual(first.faces('material'));
    });

    it('SR-03: leaves out what nothing stands on: gates, signals and what isn’t solid', () => {
        const made = level({ ...HALL, name: 'aa1', id: 1, trees: [{ id: 0, flags: 0 }, { id: 1, flags: 2 }, { id: 2, flags: 1 }, { id: -1, flags: 0 }], faces: [{ of: [0, 1, 2] }, { of: [0, 2, 3], kind: 0x44 }, { of: [1, 2, 3], kind: 8 }, { of: [3, 2, 1], tree: 1 }, { of: [3, 1, 0], tree: 2 }, { of: [1, 0, 2], tree: 3 }] });
        expect(made.faces('material').map(f => [f.corners[0][0], f.corners[0][1], f.isWater])).toEqual([[0, 0, false], [1000, 0, true], [0, 200, false]]);
    });

    it('SR-03: a floor looks up, a ceiling down and a wall neither way', () => {
        expect(upwardOf([[0, 0, 0], [1, 0, 0], [0, 1, 0]])).toBe(1);
        expect(upwardOf([[0, 0, 0], [0, 1, 0], [1, 0, 0]])).toBe(-1);
        expect(upwardOf([[0, 0, 0], [1, 0, 0], [0, 0, 1]])).toBe(0);
    });

    it('SR-05: a place has a map for each side, in one frame, and each finds him by the level and the side he is in', () => {
        const { layers } = locationIn(srPlaceOutputs(PLACE, [first, second], () => makeSrPictures()));
        expect(layers.map(l => [l.id, l.rooms])).toEqual([['halls-material', [14, -18]], ['halls-spectral', [15, -17]]]);
        expect(layers[1]?.roomShift).toEqual({ 15: [0, 0], '-17': [3.5, 0.2] });
        expect(layers[0]?.affine).toEqual(layers[1]?.affine);
    });

    it('SR-03: draws the ground of both levels, with its heights', () => {
        const outputs = srPlaceOutputs(PLACE, [first, second], () => makeSrPictures());
        const plan = outputs.find(o => o.kind === 'floorplan' && o.id === 'halls-material');
        guard(plan?.kind === 'floorplan', 'no drawing');
        /* two triangles a hall, in one shape each */
        expect(plan.drawing.layers.filter(l => l.ground).map(l => l.paths.map(p => p.split('M').length - 1))).toEqual([[2], [2]]);
        expect(plan.drawing.heights?.data.length).toBeGreaterThan(0);
    });

    it('SR-13: Outline’s blue goes round the ground that stands over the water', () => {
        const pond: MadeLevel = { ...HALL, name: 'aa1', id: 1, corners: [...HALL.corners, [0, 50, 400], [1000, 50, 400], [500, 100, 400]], faces: [{ of: [0, 1, 2], kind: 8 }, { of: [0, 2, 3], kind: 8 }, { of: [4, 5, 6] }] };
        const blueOf = (faces: MadeLevel['faces']) => {
            const plan = srPlaceOutputs(PLACE, [readSrLevel(makeSrLevel({ ...pond, faces }))], () => makeSrPictures()).find(o => o.kind === 'floorplan');
            guard(plan?.kind === 'floorplan', 'no drawing');
            return plan.drawing.layers.find(l => l.fill === '#2f6f8f')?.paths.join('').split('M').length ?? 0;
        };
        expect(blueOf(pond.faces.slice(0, 2))).toBe(1 + 2);
        expect(blueOf(pond.faces)).toBeGreaterThan(1 + 2);
    });

    it('SR-14: marks what can be found, and one warp gate for its two halves, where the disc puts them, on both sides', () => {
        const things: MadeLevel['things'] = [{ name: 'healthu', number: 12, at: [400, 100, 200] }, { name: 'crate', number: 13, at: [0, 0, 0] }, { name: 'warpg', number: 14, at: [0, 0, 0] }, { name: 'warpg', number: 15, at: [0, 0, 0] }];
        const { layers } = locationIn(srPlaceOutputs(PLACE, [first, level({ ...HALL, name: 'aa2', id: -9, gates: [{ to: 'aa1,1', gate: 5, corner: [300, 40, -10] }], things })], () => makeSrPictures()));
        expect(layers).toHaveLength(2);
        for (const { landmarks, roomShift } of layers) {
            const pins = landmarks.filter(l => l.kind !== 'calibration');
            const [across = 0, down = 0] = Object.values(roomShift ?? {})[1] ?? [];
            expect(pins.map(p => [p.label, p.category, p.cell, p.collectedBy])).toEqual([['Health upgrade', 'health', 'part_2', { bit: { set: 'found', index: 1, mask: 16 } }], ['Warp gate', 'warp', 'part_2', undefined]]);
            /* where he would be, stood on it */
            expect(pins[0]?.world[0]).toBeCloseTo(2 + across, 6);
            expect(pins[0]?.world[2]).toBeCloseTo(down - 0.5, 6);
        }
    });

    it('SR-03: leaves out what stops only blocks or monsters', () => {
        const ground = (flags: number) => level({ ...HALL, name: 'aa1', id: 1, trees: [{ id: 0, flags }] }).faces('material').length;
        expect([0, 1, 0x1000, 0x100, 0x2000, 0x4000, 0x4101].map(ground)).toEqual([2, 2, 2, 0, 0, 0, 0]);
    });

    it('SR-04: a gate that is less than nothing wide is no way through', () => {
        const { placed } = layOutSrLevels([
            level({ ...HALL, name: 'aa1', id: 7, gates: [{ to: 'aa2,9', gate: 2, corner: [0, 0, 0], size: [-500, 0, 300] }, { to: 'aa2,5', gate: 1, corner: [1000, 0, 0] }] }), second]);
        expect(placed[1]?.at).toEqual([700, -40, 10]);
    });

    it('SR-15: draws the levels that lie over no other together, and one over another after it', () => {
        const spots = (levels: Parameters<typeof srSquaresOf>[0][]) => srStoreysOf(levels.map(srSquaresOf));
        expect(spots([{ level: first, at: [0, 0, 3000] }, { level: first, at: [0, 0, 0] }, { level: first, at: [5000, 0, 1000] }, { level: first, at: [0, 0, 6000] }])).toEqual([1, 0, 0, 2]);
        const row = Array.from({ length: 60 }, (_, i) => level({ ...HALL, name: `aa${i + 1}`, id: i + 1, gates: [{ to: `aa${i + 2},5`, gate: 1, corner: [1000, 0, 0] }, { to: `aa${i},1`, gate: 5, corner: [0, 0, 0] }] }));
        const outputs = srPlaceOutputs({ id: 'row', name: 'A Row', levels: row.map(l => l.name) }, row, () => makeSrPictures());
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
        const plan = outputs.find(o => o.kind === 'floorplan');
        guard(plan?.kind === 'floorplan', 'no drawing');
        const floor = plan.drawing.layers.filter(l => l.ground);
        /* the walls over the ground they stand round */
        expect(plan.drawing.layers.findIndex(l => l.walls)).toBeGreaterThan(plan.drawing.layers.findIndex(l => l.ground));
        expect(floor.map(l => [l.paths.length, new Set(l.cells).size])).toEqual([[60, 60]]);
    });

    it('SR-06: says nothing of what is still to come while it builds, and why there is nothing to build', () => {
        const labels = srParts().map(p => p.label).join(' ');
        for (const { name } of SR_PLACES) expect(labels).not.toContain(name);
        expect(srAssets.listAssets([], 'files')).toEqual({ assets: [], notes: ['No Soul Reaver disc found: choose the .bin, .img or .iso file of your US disc.'] });
        expect(() => buildSrPart('nowhere', { level: () => makeSrLevel({ ...HALL, name: 'aa1', id: 1 }), pictures: () => makeSrPictures() })).toThrow('unknown Soul Reaver part');
    });

    it('SR-11: names a place by what is there, and no person', () => {
        /* a person's place says whose it is */
        for (const { name } of SR_PLACES) expect(name).not.toMatch(/[’']s /);
        expect(SR_PLACES.map(p => p.name)).toContain('The lair past the Necropolis');
    });

    it('SR-02: knows a level by the number the game makes from its name', () => {
        /* b is one on from a, and counts 32 times; c is one on from b */
        expect(srLevelNumber('abc12')).toBe((0 * 4 + 32) * 4 + 1 + 12);
        const numbers = SR_PLACES.flatMap(p => p.levels.map(srLevelNumber));
        expect(new Set(numbers).size).toBe(numbers.length);
        expect(srPlaceOfLevel(srLevelNumber('huba6'))).toBe('stronghold');
        expect(srPlaceOfLevel(1)).toBeUndefined();
        expect(srRoom(-9, true)).toBe(-17);
    });
});
