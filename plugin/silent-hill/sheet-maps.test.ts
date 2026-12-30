import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, LocationMetaSchema, parseMesh, type AssetOutput, type GameState, type MapLayer, type SpoilerLevel, SPOILER_LEVELS } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SH_BUILDS, SH_RAM, SH_SAVE, SH_WORK, SH_CHARACTER } from './addresses.js';
import { buildShPart, shExtractorFor, shParts } from './assets.js';
import { ON_SHEET, seedShConsole, setFlag, sheetsOf, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_ALL_GROUPS } from './evidence.js';
import { SH_PLACE_NAMES, shPlaceOf } from './places.js';
import { readShRaw } from './raw.js';
import { shOwnSheet, shSheetId, shSheetMesh } from './sheet-maps.js';
import { SH_PLACE_SHEETS, shSheetsOf } from './sheet-numbers.js';
import { SH_SHEET_NUMBERS } from './sheets/marks.js';
import { openShSheets } from './sheets/pictures.js';
import { li, lui, madeUpDisc, ori, sra, word, type Write } from './sheets/sheets.fixtures.js';
import { shState } from './source.js';

/* The paper maps on the Map, from the made-up disc and the made-up console: marks on sheet 9 alone. */
const SHEET = 9;
const disc = openPsxDisc(madeUpDisc());
guardNotNull(disc, 'the made-up disc opens');
/* where the steps are on them has a test of its own (`step-pins.test.ts`) */
const noPins = () => [];
const opened = { ...openShSheets(disc), pinsOn: noPins };
/** All that the part with this sheet gives. */
const partOf = (sheet: number): AssetOutput[] => {
    const part = shParts().find(p => p.id.split('-').includes(String(sheet)));
    guardNotNull(part, `no part has sheet ${sheet}`);
    return buildShPart(part.id, opened);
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
const drawn = (layer: MapLayer, state: GameState | null, level: SpoilerLevel = 'found'): string[] =>
    [...new Set([...Object.keys(layer.secretWhen ?? {}), ...Object.keys(layer.drawnWhen ?? {})])].filter(cell => cellViewFor(layer, state, level)(cell) === 'shown');
const marksDrawn = (layer: MapLayer, state: GameState | null, level: SpoilerLevel): string[] => drawn(layer, state, level).filter(cell => cell !== 'paper');

/** The mesh's rectangles: whose cell each is, where it lies and which part of the picture is on it. */
function quadsOf(data: Uint8Array) {
    const mesh = parseMesh(data);
    const view = new DataView(mesh.vertices.buffer, mesh.vertices.byteOffset);
    const corners = Array.from(mesh.indices ?? [], i => {
        const at = i * 36;
        return { x: view.getFloat32(at, true), z: view.getFloat32(at + 8, true), tile: [0, 1, 2, 3].map(k => view.getUint16(at + 20 + 2 * k, true)) };
    });
    return (mesh.triangleCells ?? []).filter((_, i) => i % 2 === 0).map((cell, q) => {
        const own = corners.slice(q * 6, q * 6 + 6);
        const [xs, zs] = [own.map(c => c.x), own.map(c => c.z)];
        return { cell, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], tile: own[0]?.tile ?? [] };
    });
}

describe('Silent Hill’s paper maps on the Map', () => {
    it('SH1-17: gives every sheet to the places it is for, and each place its own', () => {
        const listed = Object.values(SH_PLACE_SHEETS).flat();
        expect([...new Set(listed)].sort((a, b) => a - b)).toEqual(SH_SHEET_NUMBERS);
        for (const { id, label, locations = [] } of shParts()) {
            const outputs = buildShPart(id, opened);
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

    it.each(SPOILER_LEVELS)('SH1-19: at the level "%s", draws a mark once the pen has, each form by its own flag, and none on a sheet he hasn’t', level => {
        const layer = layerFor('school-other', SHEET);
        const psx = holding(1, SHEET);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual([]);
        /* 501 and 504 are no mark's */
        for (const flag of [501, 503, 504]) setFlag(psx, flag);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual(['mark-503']);
        setFlag(psx, 505);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual(['mark-503', 'mark-505']);
        const unheld = holding(1);
        for (const flag of [502, 503, 505]) setFlag(unheld, flag);
        expect(marksDrawn(layer, stateOf(unheld), level)).toEqual([]);
        expect(Object.keys(stateOf(unheld).flags).filter(f => f.startsWith('mark_'))).toEqual([]);
        /* the map alone holds it back too, whatever a state says of a mark on a sheet he hasn't */
        const { flags, ...rest } = stateOf(unheld);
        expect(marksDrawn(layer, { ...rest, flags: { ...flags, mark_503: true } }, level)).toEqual([]);
        expect(marksDrawn(layer, null, level)).toEqual([]);
    });

    it('SH1-19: lays each mark where the game does, cut from its own part of the picture', () => {
        const [atlas, plan, solid] = partOf(SHEET).filter(o => o.id === shSheetId(SHEET));
        if (atlas?.kind !== 'image' || solid?.kind !== 'mesh') throw new Error('a picture, a plan, a mesh');
        expect([atlas.purpose, plan?.kind, solid.atlas]).toEqual(['atlas', 'floorplan', atlas.id]);
        const quads = quadsOf(solid.data);
        expect(quads.map(({ cell, box }) => [cell, ...box])).toEqual([
            ['paper', 0, 0, 640, 480],
            ['mark-502', 360, 200, 368, 202],
            ['mark-503', 360, 200, 370, 206],
            ['mark-505', 200, 320, 208, 322],
        ]);
        /* each mark's own bit of paper, all under the sheet, none over another */
        expect(quads.map(q => q.tile)).toEqual([[0, 0, 640, 480], [0, 480, 8, 2], [8, 480, 10, 6], [18, 480, 8, 2]]);
        expect([atlas.width, atlas.height]).toEqual([640, 486]);
        const pixel = (x: number, y: number) => [...atlas.pixels.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 4)];
        expect([pixel(9, 7), pixel(10, 7)]).toEqual([[255, 0, 0, 255], [0, 0, 0, 255]]);
        expect([pixel(1, 481)[3], pixel(2, 481)[3]]).toEqual([0, 255]);
    });

    it('SH1-19: draws a mark as the paper less what the pen takes, so its red is the paper’s own', () => {
        const plain = (width: number, height: number, colour: readonly number[]) => ({ width, height, pixels: Uint8Array.from({ length: width * height * 4 }, (_, i) => colour[i % 4] ?? 0) });
        const piece = { id: 'piece', file: 5, left: 0, top: 0, width: 1, height: 1 };
        const marks = [{ number: 1, x: 2, y: 1, forms: [{ flag: 502, piece, width: 2, height: 1 }] }];
        const { atlas } = shSheetMesh({ number: SHEET, pictureFile: 4, marks }, plain(8, 4, [120, 110, 40, 255]), new Map([['piece', plain(2, 1, [0, 100, 90, 255])]]));
        expect([...atlas.pixels.slice(8 * 4 * 4, 8 * 4 * 4 + 12)]).toEqual([120, 10, 0, 255, 120, 10, 0, 255, 0, 0, 0, 0]);
        /* the paper itself keeps its colour: the mark is drawn over it, and can go */
        expect([...atlas.pixels.slice((8 + 2) * 4, (8 + 3) * 4)]).toEqual([120, 110, 40, 255]);
    });

    it('SH1-19: cuts a mark off at the paper’s edge, as the game’s screen does', () => {
        const blank = (width: number, height: number) => ({ width, height, pixels: new Uint8Array(width * height * 4) });
        const piece = { id: 'piece', file: 5, left: 0, top: 0, width: 31, height: 31 };
        const sheet = { number: SHEET, pictureFile: 4, marks: [{ number: 1, x: 600, y: 460, forms: [{ flag: 502, piece, width: 62, height: 31 }] }] };
        const [, mark] = quadsOf(shSheetMesh(sheet, blank(640, 480), new Map([['piece', blank(62, 31)]])).mesh);
        expect(mark).toEqual({ cell: 'mark-502', box: [600, 460, 640, 480], tile: [0, 480, 40, 20] });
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
