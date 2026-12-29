import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, LocationMetaSchema, parseMesh, type AssetOutput, type GameState, type MapLayer } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SH_BUILDS, SH_RAM, SH_SAVE, SH_WORK, SH_CHARACTER } from './addresses.js';
import { buildShPart, shExtractorFor, shParts } from './assets.js';
import { ON_SHEET, seedShConsole, setFlag, sheetsOf, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_ALL_GROUPS } from './evidence.js';
import { SH_PLACE_NAMES } from './places.js';
import { readShRaw } from './raw.js';
import { SH_PLACE_SHEETS, shSheetId } from './sheet-maps.js';
import { SH_SHEET_NUMBERS } from './sheets/marks.js';
import { openShSheets } from './sheets/pictures.js';
import { madeUpDisc } from './sheets/sheets.fixtures.js';
import { shState } from './source.js';

/* The paper maps on the Map, from the made-up disc and the made-up console: marks on sheet 9 alone, which the Map leaves out. */
const SHEET = 9;
const disc = openPsxDisc(madeUpDisc());
guardNotNull(disc, 'the made-up disc opens');
const sheetDisc = openShSheets(disc);
/** All that the part with this sheet gives. */
const partOf = (sheet: number): AssetOutput[] => {
    const part = shParts().find(p => p.id.split('-').includes(String(sheet)));
    guardNotNull(part, `no part has sheet ${sheet}`);
    return buildShPart(part.id, sheetDisc);
};

function layerFor(place: string, sheet: number): MapLayer {
    const output = partOf(sheet).find(o => o.kind === 'location' && o.id === place);
    const layer = output?.kind === 'location' ? output.location.map?.layers.find(l => l.id === shSheetId(sheet)) : undefined;
    guardNotNull(layer, `no floor ${sheet} in ${place}`);
    return layer;
}
function stateOf(psx: Console): GameState {
    const raw = readShRaw(psx.memory);
    const state = raw && shState(raw, 1, sheetsOf(psx), SH_ALL_GROUPS);
    guardNotNull(state, 'the made-up console gives a state');
    return state;
}
const holding = (...sheets: number[]): Console => {
    const psx = seedShConsole();
    psx.writeU32(SH_RAM.save + SH_SAVE.sheets, sheets.reduce((bits, n) => bits | (1 << n), 0) >>> 0);
    return psx;
};
/** The cells of a floor the Map draws. */
const drawn = (layer: MapLayer, state: GameState): string[] =>
    Object.keys(layer.secretWhen ?? {}).filter(cell => cellViewFor(layer, state, 'found')(cell) === 'shown');

describe('Silent Hill’s paper maps on the Map', () => {
    it('SH1-17: gives every sheet to the places it is for, and each place its own', () => {
        const listed = Object.values(SH_PLACE_SHEETS).flat();
        expect([...new Set(listed)].sort((a, b) => a - b)).toEqual(SH_SHEET_NUMBERS);
        for (const { id, label, locations = [] } of shParts()) {
            const outputs = buildShPart(id, sheetDisc);
            expect(outputs.filter(o => o.kind === 'location').map(o => o.id)).toEqual(locations);
            /* a place waits for every picture its floors name, so all of them are in its own part */
            const made = outputs.filter(o => o.kind === 'floorplan').map(o => o.id);
            const floors = outputs.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : [])).map(l => l.id);
            expect([...new Set(floors)]).toEqual(made);
            expect(label).toMatch(/^Paper maps, \d+ of 10$/);
        }
    });

    it('SH1-17: makes only what the core takes', () => {
        for (const output of partOf(SHEET)) expect(isValidAssetOutput(output), output.kind).toBe(true);
        for (const output of partOf(SHEET)) if (output.kind === 'location') expect(LocationMetaSchema.safeParse(output.location).success).toBe(true);
    });

    it('SH1-17: names a floor by nothing the place itself doesn’t say', () => {
        for (const sheet of SH_SHEET_NUMBERS)
            for (const output of partOf(sheet))
                if (output.kind === 'location')
                    for (const { name } of output.location.map?.layers ?? []) {
                        const isOwn = name === Object.entries(SH_PLACE_NAMES).find(([id]) => id === output.id)?.[1];
                        expect(isOwn || /^(Basement|[123]F|Roof|Upper level|Lower level)$/.test(name), `${output.id}: ${name}`).toBe(true);
                    }
    });

    it('SH1-18: draws a sheet only once he has it, and lists its floor no earlier', () => {
        const layer = layerFor('school-other', SHEET);
        const [without, has] = [stateOf(holding(1)), stateOf(holding(1, SHEET))];
        expect(drawn(layer, without)).toEqual([]);
        expect(drawn(layer, has)).toEqual(['paper']);
        guardNotNull(layer.revealWhen, 'the floor waits');
        expect([without, has].map(s => layer.revealWhen && evaluate(layer.revealWhen, s))).toEqual(['unmet', 'met']);
    });

    it('SH1-19: draws the sheet’s own picture over the whole of it, and nothing of the marks yet', () => {
        const [atlas, plan, solid] = partOf(SHEET).filter(o => o.id === shSheetId(SHEET));
        if (atlas?.kind !== 'image' || solid?.kind !== 'mesh') throw new Error('a picture, a plan, a mesh');
        expect([atlas.purpose, atlas.width, atlas.height, plan?.kind, solid.atlas]).toEqual(['atlas', 640, 480, 'floorplan', atlas.id]);
        const pixel = (x: number, y: number) => [...atlas.pixels.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 4)];
        expect([pixel(9, 7), pixel(10, 7)]).toEqual([[255, 0, 0, 255], [0, 0, 0, 255]]);
        const mesh = parseMesh(solid.data);
        const view = new DataView(mesh.vertices.buffer, mesh.vertices.byteOffset);
        const corners = Array.from(mesh.indices ?? [], i => [0, 8, 12, 16].map(at => view.getFloat32(i * 36 + at, true)));
        expect(corners).toEqual([[0, 0, 0, 0], [640, 0, 1, 0], [0, 480, 0, 1], [640, 0, 1, 0], [640, 480, 1, 1], [0, 480, 0, 1]]);
        expect(mesh.triangleCells).toEqual(['paper', 'paper']);
        const psx = holding(1, SHEET);
        setFlag(psx, 503);
        expect(Object.keys(stateOf(psx).flags).filter(f => f.startsWith('mark'))).toEqual([]);
    });

    it('SH1-20: puts Harry where the game’s arrow is, on the floor of the sheet it opens', () => {
        const { position } = stateOf(holding(1));
        expect(position).toEqual({ ...ON_SHEET, y: 0, headingDeg: 90, roomId: 1 });
        const layer = layerFor('old-town', 1);
        expect(layer).toMatchObject({ rooms: [1], affine: [1, 0, 0, 0, 1, 0], headingSign: 1, headingOffsetDeg: 0 });
    });

    it('SH1-20: has no place for him without the sheet, on another place’s sheet, or where the game draws no arrow', () => {
        const at = (psx: Console, sheet: number) => {
            psx.write(SH_RAM.save + SH_SAVE.sheet, 1, sheet);
            return stateOf(psx).position;
        };
        expect(at(holding(1), 1)).not.toBeNull();
        expect(at(holding(4), 1)).toBeNull();
        expect(at(holding(1, SHEET), SHEET)).toBeNull();
        expect(at(holding(1), 0)).toBeNull();
        const off = holding(1);
        off.write(SH_RAM.sysWork + SH_WORK.player + SH_CHARACTER.x, 4, 4000 * SH_CHARACTER.one);
        expect(at(off, 1)).toBeNull();
    });

    it('SH1-18: reads nothing of the maps before he has one, so a town without one still has a state', () => {
        const psx = holding();
        const raw = readShRaw(psx.memory);
        guardNotNull(raw, 'a sample');
        const never = () => { throw new Error('asked for'); };
        expect(shState(raw, 1, never, SH_ALL_GROUPS)).toMatchObject({ locationId: 'old-town', position: null, flags: { sheet_1: false } });
        expect(shState({ ...raw, sheets: 1 << CONSTANTS.PaperMapIdx_OldTown }, 1, () => null, SH_ALL_GROUPS)).toBeNull();
    });
});

describe('Silent Hill’s disc', () => {
    it('SH1-17: builds from the build that is pinned and says which another is', () => {
        const file = madeUpDisc();
        const id = openPsxDisc(file)?.buildId ?? '';
        const [pinned] = SH_BUILDS;
        guardNotNull(pinned, 'one is pinned');
        const ours = shExtractorFor([{ ...pinned, id }]);
        expect(ours.listAssets([file], 'files').assets).toEqual(shParts());
        expect(ours.buildAsset('sheets-15', [file]).map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh', 'location']);
        expect(shExtractorFor().listAssets([file], 'files')).toEqual({ assets: [], notes: [`made-up.iso is another build of Silent Hill, ${id}, which isn’t supported.`] });
        expect(shExtractorFor().listAssets([], 'files').notes).toEqual(['No Silent Hill disc found: choose the .bin or .iso file of your US disc.']);
    });
});
