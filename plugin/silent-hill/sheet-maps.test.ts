import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, LocationMetaSchema, parseMesh, type AssetOutput, type GameState, type MapLayer } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SH_BUILDS, SH_RAM, SH_SAVE, SH_WORK, SH_CHARACTER } from './addresses.js';
import { buildShPart, shExtractorFor, shParts } from './assets.js';
import { ON_SHEET, seedShConsole, setFlag, sheetsOf, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_ALL_GROUPS } from './evidence.js';
import { SH_PLACE_NAMES, shPlaceOf } from './places.js';
import { readShRaw } from './raw.js';
import { SH_PLACE_SHEETS, shOwnSheet, shSheetId, shSheetsOf } from './sheet-maps.js';
import { SH_SHEET_NUMBERS } from './sheets/marks.js';
import { openShSheets } from './sheets/pictures.js';
import { li, lui, madeUpDisc, ori, sra, word, type Write } from './sheets/sheets.fixtures.js';
import { shState } from './source.js';

/* The paper maps on the Map, from the made-up disc and the made-up console: marks on sheet 9 alone, which the Map leaves out. */
const SHEET = 9;
const disc = openPsxDisc(madeUpDisc());
guardNotNull(disc, 'the made-up disc opens');
/* where the steps are on them has a test of its own (`step-pins.test.ts`) */
const noPins = () => [];
const sheetDisc = { ...openShSheets(disc), pinsOn: noPins };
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
/**
 * The sheets each map can be on: those its doors set, and those they leave as they were (`paperMapIdx` of the points in
 * `src/maps/<map>/map_points.h`, where a door in `map_events.c` leads; `Game_PlayerMapPositionSet`,
 * `src/bodyprog/events/player_pos_update.c`, leaves the sheet alone at 0).
 */
const { MapIdx_MAP4_S04 } = CONSTANTS;
const SHEETS_BY_DOOR: readonly (readonly [map: number, sheets: readonly number[]])[] = [
    [CONSTANTS.MapIdx_MAP0_S00, [1]],
    [CONSTANTS.MapIdx_MAP0_S01, [1]],
    [CONSTANTS.MapIdx_MAP0_S02, [1]],
    [CONSTANTS.MapIdx_MAP1_S00, [5, 6]],
    [CONSTANTS.MapIdx_MAP1_S01, [7, 8]],
    [CONSTANTS.MapIdx_MAP1_S02, [9, 10]],
    [CONSTANTS.MapIdx_MAP1_S03, [11, 12]],
    [CONSTANTS.MapIdx_MAP1_S06, [5, 6, 7]],
    [CONSTANTS.MapIdx_MAP2_S00, [1]],
    [CONSTANTS.MapIdx_MAP2_S01, [1]],
    [CONSTANTS.MapIdx_MAP2_S02, [2, 3]],
    [CONSTANTS.MapIdx_MAP2_S04, [2, 3]],
    [CONSTANTS.MapIdx_MAP3_S00, [17]],
    [CONSTANTS.MapIdx_MAP3_S01, [16, 17, 18, 19]],
    [CONSTANTS.MapIdx_MAP3_S03, [22, 23]],
    [CONSTANTS.MapIdx_MAP3_S04, [21]],
    [CONSTANTS.MapIdx_MAP3_S05, [20]],
    [CONSTANTS.MapIdx_MAP3_S06, [17]],
    [CONSTANTS.MapIdx_MAP4_S01, [2, 3]],
    [CONSTANTS.MapIdx_MAP4_S02, [2, 3]],
    [CONSTANTS.MapIdx_MAP4_S03, [2, 3]],
    [MapIdx_MAP4_S04, [2, 3, 21]],
    [CONSTANTS.MapIdx_MAP4_S05, [3]],
    [CONSTANTS.MapIdx_MAP5_S00, [13, 14]],
    [CONSTANTS.MapIdx_MAP5_S01, [4]],
    [CONSTANTS.MapIdx_MAP5_S02, [4]],
    [CONSTANTS.MapIdx_MAP5_S03, [4]],
    [CONSTANTS.MapIdx_MAP6_S00, [4]],
    [CONSTANTS.MapIdx_MAP6_S01, [4]],
    [CONSTANTS.MapIdx_MAP6_S02, [4]],
    [CONSTANTS.MapIdx_MAP6_S03, [15]],
];

/** Made-up numbers for the arrow in the police station, the shop and the school, for where the made-up console has him: 2 blocks left, 3 up. */
const HIS_BLOCK = 1824;
const INDOORS: readonly Write[] = [
    word(0x80068780, li(HIS_BLOCK)), word(0x800687bc, li(30)), word(0x800687c4, li(-20)),
    word(0x8006865c, li(-50)), word(0x80068664, li(10)),
    word(0x80067cd0, li(-3)), word(0x80067d78, lui(0x20)), word(0x80067d7c, ori(0)), word(0x80067e04, sra(3)),
    [0x800ae774 + 2 * (2 * 7 + 5), [15, 25]],
];
/** Where he is on the Map, in a map of the game's with this sheet on show. */
function placedIn(map: number, sheet: number, held: readonly number[]): GameState['position'] {
    const psx = holding(...held);
    for (const [address, bytes] of INDOORS) psx.writeBytes(address, Uint8Array.from(bytes));
    psx.write(SH_RAM.save + SH_SAVE.map, 1, map);
    psx.write(SH_RAM.save + SH_SAVE.sheet, 1, sheet);
    return stateOf(psx).position;
}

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

    it('SH1-17: has a floor for every sheet a door of the game leaves a place on', () => {
        const without = SHEETS_BY_DOOR.flatMap(([map, sheets]) => {
            const place = shPlaceOf(map);
            guardNotNull(place, `no place for map ${map}`);
            return sheets.flatMap(sheet => {
                const own = shOwnSheet(place, sheet);
                return own !== undefined && shSheetsOf(place).includes(own) ? [] : [[map, sheet]];
            });
        });
        /* he first wakes in that hospital with the town's sheet still on show: he isn't on it */
        expect(without).toEqual([[MapIdx_MAP4_S04, 2], [MapIdx_MAP4_S04, 3]]);
    });

    it('SH1-17: lists no two floors of one place that are the same sheet of paper', () => {
        const [before, changed] = [CONSTANTS.PaperMapIdx_FogCentralTown, CONSTANTS.PaperMapIdx_AltCentralTown];
        const both = Object.entries(SH_PLACE_SHEETS).filter(([, sheets]) => sheets.includes(before) && sheets.includes(changed));
        expect(both).toEqual([]);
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

    it('SH1-20: puts him on the place’s own sheet where the game still shows the town’s other one', () => {
        const [before, changed] = [CONSTANTS.PaperMapIdx_FogCentralTown, CONSTANTS.PaperMapIdx_AltCentralTown];
        const inPlace = (map: number, sheet: number, ...held: number[]) => placedIn(map, sheet, held);
        const police = inPlace(CONSTANTS.MapIdx_MAP2_S04, before, before, changed);
        expect(police).toMatchObject({ roomId: before });
        expect(inPlace(CONSTANTS.MapIdx_MAP2_S04, changed, before, changed)).toEqual(police);
        const shop = inPlace(CONSTANTS.MapIdx_MAP4_S01, changed, before, changed);
        expect(shop).toMatchObject({ roomId: changed });
        expect(inPlace(CONSTANTS.MapIdx_MAP4_S01, before, before, changed)).toEqual(shop);
        /* a floor he hasn't got the sheet of isn't drawn, so he isn't either */
        expect(inPlace(CONSTANTS.MapIdx_MAP4_S01, before, before)).toBeNull();
        expect(inPlace(CONSTANTS.MapIdx_MAP4_S01, before, changed)).toBeNull();
    });

    it('SH1-20: is on the school’s sheets when back in it, and on none while the scene there shows the town’s', () => {
        const groundFloor = CONSTANTS.PaperMapIdx_FogSchoolBF + 1;
        const back = (sheet: number) => placedIn(CONSTANTS.MapIdx_MAP1_S06, sheet, [CONSTANTS.PaperMapIdx_OldTown, groundFloor]);
        expect(back(groundFloor)).toMatchObject({ roomId: groundFloor });
        expect(back(CONSTANTS.PaperMapIdx_OldTown)).toBeNull();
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
        const ours = shExtractorFor([{ ...pinned, id }], () => noPins);
        expect(ours.listAssets([file], 'files').assets).toEqual(shParts());
        expect(ours.buildAsset('sheets-15', [file]).map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh', 'location']);
        expect(shExtractorFor().listAssets([file], 'files')).toEqual({ assets: [], notes: [`made-up.iso is another build of Silent Hill, ${id}, which isn’t supported.`] });
        expect(shExtractorFor().listAssets([], 'files').notes).toEqual(['No Silent Hill disc found: choose the .bin or .iso file of your US disc.']);
    });
});
