import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, LocationMetaSchema, parseMesh, type AssetOutput, type GameState, type MapLayer, type SpoilerLevel, SPOILER_LEVELS } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SH_BUILDS, SH_RAM, SH_SAVE, SH_WORK, SH_CHARACTER } from './addresses.js';
import { buildShPart, shExtractorFor, shParts } from './assets.js';
import { seedShConsole, setFlag, sheetsOf, STANDS, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_ALL_GROUPS } from './evidence.js';
import { SH_MAP_FILE_BASE } from './map-tables.js';
import { madeUpMap } from './maps.fixtures.js';
import { SH_PLACE_NAMES, shPlaceOf, type ShPlace } from './places.js';
import { readShRaw } from './raw.js';
import { SH_ON, shFloorFlag, shOwnSheet, shSheetId, shSheetsId, shSheetMesh } from './sheet-maps.js';
import { SH_PLACE_SHEETS, shSheetsOf } from './sheet-numbers.js';
import { SH_SHEET_NUMBERS } from './sheets/marks.js';
import { buildShSheetPart, openShSheets, SH_MARKS_ASSET } from './sheets/pictures.js';
import { li, lui, madeUpDisc, ori, sra, word, type Write } from './sheets/sheets.fixtures.js';
import { sizeOf } from './sheets/mesh-size.fixtures.js';
import { shState } from './source.js';
import { shFloorId, type ShWorldFloor } from './world/floors.js';
import type { ShDrawnWorld } from './world/world-map.js';
import { shWorldOf } from './world/worlds.js';

/* The paper maps on the Map, from the made-up disc and the made-up console: marks on sheet 9 alone. */
const SHEET = 9;
const disc = openPsxDisc(madeUpDisc());
guardNotNull(disc, 'the made-up disc opens');
/* where the steps are on them has a test of its own (`step-pins.test.ts`) */
const noPins = () => [];
/** How every sheet lies in these tests: two dots to a metre, from its middle. The floors of the world have tests of their own (`world/`). */
const LIES = [2, 0, 320, 0, -2, 240] as const;
/** A world of one square a sheet, that nothing is drawn of. */
function bareWorld(place: ShPlace): ShDrawnWorld {
    const world = shWorldOf(place);
    guardNotNull(world, `${place} is in a world`);
    const [placing, sheets] = [{ x: 0, z: 0, quarters: 0, isByDoor: false }, shSheetsOf(place)];
    const floors = (sheets.length === 0 ? [0] : sheets).map((sheet): ShWorldFloor => ({
        world, sheet, affine: LIES, frame: { width: 200, height: 300 }, squares: [{ square: { x: 0, z: 0 }, cell: '0:0', placing, places: [place], yard: null }],
    }));
    return { floors, draw: floor => [{ kind: 'floorplan', id: shFloorId(floor), drawing: { width: 200, height: 300, layers: [] } }] };
}
const groundwork = { pinsOn: noPins, affineOf: () => LIES, worldOf: bareWorld };
const opened = { ...openShSheets(disc), ...groundwork };
/** All that the part with this sheet gives. */
const partOf = (sheet: number): AssetOutput[] => {
    const part = shParts().find(p => p.id.split('-').includes(String(sheet)));
    guardNotNull(part, `no part has sheet ${sheet}`);
    return buildShPart(part.id, opened);
};

/** The paper map of a place, which is all its sheets. */
function layerFor(place: ShPlace, sheet: number): MapLayer {
    const output = partOf(sheet).find(o => o.kind === 'location' && o.id === place);
    const layer = output?.kind === 'location' ? output.location.map?.layers.find(l => l.id === shSheetsId(shSheetsOf(place))) : undefined;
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
/** In a map of the game's, with this sheet on show and one event where he stands. */
function consoleIn(map: number, sheet: number, held: readonly number[]): Console {
    const psx = holding(...held);
    for (const [address, bytes] of INDOORS) psx.writeBytes(address, Uint8Array.from(bytes));
    psx.write(SH_RAM.save + SH_SAVE.map, 1, map);
    psx.write(SH_RAM.save + SH_SAVE.sheet, 1, sheet);
    psx.writeBytes(SH_MAP_FILE_BASE, madeUpMap([STANDS], [{ point: 0 }]));
    return psx;
}
const placedIn = (map: number, sheet: number, held: readonly number[]): GameState['position'] => stateOf(consoleIn(map, sheet, held)).position;

/** On the changed school's lowest floor, unless the state says which. */
const onFloor = (state: GameState): GameState => (shSheetsOf('school-other').some(n => state.flags[shFloorFlag(n)]) ? state : { ...state, flags: { ...state.flags, [shFloorFlag(SHEET)]: true } });
/** The cells of a floor the Map draws. */
const drawn = (layer: MapLayer, state: GameState | null, level: SpoilerLevel = 'found'): string[] =>
    [...new Set([...Object.keys(layer.secretWhen ?? {}), ...Object.keys(layer.drawnWhen ?? {})])].filter(cell => cellViewFor(layer, state && onFloor(state), level)(cell) === 'shown');
const marksDrawn = (layer: MapLayer, state: GameState | null, level: SpoilerLevel): string[] => drawn(layer, state, level).filter(cell => cell !== 'paper-9');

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
            expect([...new Set(floors)].sort()).toEqual(made.sort());
            expect(label).toMatch(/^Maps, \d+ of 13$/);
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
                        const own = Object.entries(SH_PLACE_NAMES).find(([id]) => id === output.id)?.[1] ?? '';
                        const isOwn = name === own || own.startsWith(`${name}, `);
                        expect(isOwn || /^(Basement|[123]F|Roof|Upper level|Lower level|Paper map)$/.test(name), `${output.id}: ${name}`).toBe(true);
                    }
    });

    it('SH1-18: draws a sheet only once he has it, and lists its floor no earlier', () => {
        const layer = layerFor('school-other', SHEET);
        const [without, has] = [onFloor(stateOf(holding(1))), onFloor(stateOf(holding(1, SHEET)))];
        expect(drawn(layer, without)).toEqual([]);
        expect(drawn(layer, has)).toEqual(['paper-9']);
        guardNotNull(layer.revealWhen, 'the floor waits');
        expect([without, has].map(s => layer.revealWhen && evaluate(layer.revealWhen, s))).toEqual(['unmet', 'met']);
    });

    it.each(SPOILER_LEVELS)('SH1-19: at the level "%s", draws a mark once the pen has, each form by its own flag, and none on a sheet he hasn’t', level => {
        const layer = layerFor('school-other', SHEET);
        const psx = holding(1, SHEET);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual([]);
        /* 501 and 504 are no mark's */
        for (const flag of [501, 503, 504]) setFlag(psx, flag);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual(['mark-9-503']);
        setFlag(psx, 505);
        expect(marksDrawn(layer, stateOf(psx), level)).toEqual(['mark-9-503', 'mark-9-505']);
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
        const pictures = new Map([SH_MARKS_ASSET, shSheetId(SHEET)].flatMap(id => buildShSheetPart(id, opened)).flatMap(o => (o.kind === 'image' ? [[o.id, o] as const] : [])));
        const [sheet, paper] = [opened.sheets.find(o => o.number === SHEET), pictures.get(shSheetId(SHEET))];
        guardNotNull(sheet, 'the sheet');
        guardNotNull(paper, 'its picture');
        const { mesh, atlas } = shSheetMesh([{ sheet, paper }], pictures, LIES);
        const quads = quadsOf(mesh);
        expect(quads.map(({ cell, box }) => [cell, ...box])).toEqual([
            ['paper-9', -160, -120, 160, 120],
            ['mark-9-502', 20, 19, 24, 20],
            ['mark-9-503', 20, 17, 25, 20],
            ['mark-9-505', -60, -41, -56, -40],
        ]);
        /* each mark's own bit of paper, all under the sheet, none over another */
        expect(quads.map(q => q.tile)).toEqual([[0, 0, 640, 480], [0, 480, 8, 2], [8, 480, 10, 6], [18, 480, 8, 2]]);
        expect([atlas.width, atlas.height]).toEqual([640, 486]);
        const pixel = (x: number, y: number) => [...atlas.pixels.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 4)];
        expect([pixel(9, 7), pixel(10, 7)]).toEqual([[255, 0, 0, 255], [0, 0, 0, 255]]);
        expect([pixel(1, 481)[3], pixel(2, 481)[3]]).toEqual([0, 255]);
    });

    it.each([['a dot', 1], ['ten dots', 10], ['fifteen dots', 15]])('SH1-32: keeps a sheet of %s to a metre as flat as the app takes for a picture it can draw without 3D graphics', (_, dots) => {
        const blank = { width: 640, height: 480, pixels: new Uint8Array(640 * 480 * 4) };
        const piece = { id: 'piece', file: 5, left: 0, top: 0, width: 1, height: 1 };
        const sheet = { number: SHEET, pictureFile: 4, marks: [{ number: 1, x: 2, y: 1, forms: [{ flag: 502, piece, width: 1, height: 1 }] }] };
        const { mesh } = shSheetMesh([{ sheet, paper: blank }], new Map([['piece', { width: 1, height: 1, pixels: new Uint8Array(4) }]]), [dots, 0, 0, 0, 0 - dots, 0]);
        const { height, width } = sizeOf(mesh);
        expect(width).toBeCloseTo(640 / dots, 3);
        /* over the paper, and by no more than a hundredth of its width */
        expect(height).toBeGreaterThan(0);
        expect(height / width).toBeLessThan(0.01);
    });

    it('SH1-19: draws a mark as the paper less what the pen takes, so its red is the paper’s own', () => {
        const plain = (width: number, height: number, colour: readonly number[]) => ({ width, height, pixels: Uint8Array.from({ length: width * height * 4 }, (_, i) => colour[i % 4] ?? 0) });
        const piece = { id: 'piece', file: 5, left: 0, top: 0, width: 1, height: 1 };
        const marks = [{ number: 1, x: 2, y: 1, forms: [{ flag: 502, piece, width: 2, height: 1 }] }];
        const { atlas } = shSheetMesh([{ sheet: { number: SHEET, pictureFile: 4, marks }, paper: plain(8, 4, [120, 110, 40, 255]) }], new Map([['piece', plain(2, 1, [0, 100, 90, 255])]]), LIES);
        expect([...atlas.pixels.slice(8 * 4 * 4, 8 * 4 * 4 + 12)]).toEqual([120, 10, 0, 255, 120, 10, 0, 255, 0, 0, 0, 0]);
        /* the paper itself keeps its colour: the mark is drawn over it, and can go */
        expect([...atlas.pixels.slice((8 + 2) * 4, (8 + 3) * 4)]).toEqual([120, 110, 40, 255]);
    });

    it('SH1-19: cuts a mark off at the paper’s edge, as the game’s screen does', () => {
        const blank = (width: number, height: number) => ({ width, height, pixels: new Uint8Array(width * height * 4) });
        const piece = { id: 'piece', file: 5, left: 0, top: 0, width: 31, height: 31 };
        const sheet = { number: SHEET, pictureFile: 4, marks: [{ number: 1, x: 600, y: 460, forms: [{ flag: 502, piece, width: 62, height: 31 }] }] };
        const [, mark] = quadsOf(shSheetMesh([{ sheet, paper: blank(640, 480) }], new Map([['piece', blank(62, 31)]]), LIES).mesh);
        expect(mark).toEqual({ cell: 'mark-9-502', box: [140, -120, 160, -110], tile: [0, 480, 40, 20] });
    });

    it('SH1-32: has all the sheets of a building on one floor beside its own, and draws the one he is on', () => {
        const numbers = shSheetsOf('school-other');
        const outputs = partOf(SHEET);
        const place = outputs.find(o => o.kind === 'location' && o.id === 'school-other');
        const layers = place?.kind === 'location' ? (place.location.map?.layers ?? []) : [];
        expect(layers.map(l => l.name)).toEqual(['Basement', '1F', '2F', 'Roof', 'Paper map']);
        const paper = layers.at(-1);
        guardNotNull(paper, 'the paper');
        expect([paper.id, paper.rooms]).toEqual([shSheetsId(numbers), []]);
        for (const output of outputs) expect(isValidAssetOutput(output), output.kind).toBe(true);
        const on = (sheet: number, held: readonly number[], level: SpoilerLevel) => {
            const psx = holding(...held);
            setFlag(psx, 503);
            const state = stateOf(psx);
            return drawn(paper, { ...state, flags: { ...state.flags, [shFloorFlag(sheet)]: true } }, level);
        };
        for (const level of SPOILER_LEVELS) {
            expect(on(SHEET, [SHEET, 10], level)).toEqual(['paper-9', 'mark-9-503']);
            expect(on(10, [SHEET, 10], level)).toEqual(['paper-10']);
            /* a floor whose sheet he hasn't got shows no other's */
            expect(on(11, [SHEET, 10], level)).toEqual([]);
        }
        const solid = outputs.find(o => o.kind === 'mesh' && o.id === paper.id);
        if (solid?.kind !== 'mesh') throw new Error('a mesh');
        const quads = quadsOf(solid.data);
        const papers = quads.filter(q => q.cell?.startsWith('paper-'));
        expect(papers.map(q => q.cell)).toEqual(numbers.map(n => `paper-${n}`));
        /* one over another on the Map, and each from its own part of the picture */
        expect(new Set(papers.map(q => q.box.join())).size).toBe(1);
        expect(new Set(papers.map(q => q.tile.join())).size).toBe(numbers.length);
    });

    it('SH1-20: has Harry in the streets where he stands, on the floor of the town’s sheet, whether he has it or not', () => {
        for (const held of [[], [1]]) expect(stateOf(holding(...held)).position).toEqual({ ...STANDS, headingDeg: 90, roomId: 1 });
        /* and says which square of the world that is: 40 m each, from -80 and from 120 */
        expect(Object.keys(stateOf(holding()).flags).filter(f => f.startsWith('in_'))).toEqual(['in_old-town_-2_3']);
    });

    it('SH1-20: has no place for him on another place’s sheet, on no sheet of several, or where nothing leads', () => {
        const at = (psx: Console, sheet: number, map: number) => {
            psx.write(SH_RAM.save + SH_SAVE.map, 1, map);
            psx.write(SH_RAM.save + SH_SAVE.sheet, 1, sheet);
            return stateOf(psx).position;
        };
        /* the school has four floors, and with no sheet up nothing says which */
        expect(placedIn(CONSTANTS.MapIdx_MAP1_S00, 0, [6])).toBeNull();
        expect(placedIn(CONSTANTS.MapIdx_MAP1_S00, SHEET, [SHEET])).toBeNull();
        expect(placedIn(CONSTANTS.MapIdx_MAP1_S00, 6, [])).toMatchObject({ roomId: 6 });
        /* the streets have one */
        expect(at(holding(1), 0, CONSTANTS.MapIdx_MAP2_S00)).not.toBeNull();
        const off = holding(1, 4);
        off.write(SH_RAM.sysWork + SH_WORK.player + SH_CHARACTER.x, 4, 4000 * SH_CHARACTER.one);
        expect(at(off, 1, CONSTANTS.MapIdx_MAP2_S00)).toBeNull();
    });

    it('SH1-33: has him in the room he is in where there is no paper map, each room’s number its own', () => {
        const nowhere = placedIn(CONSTANTS.MapIdx_MAP7_S00, 0, []);
        /* 2 squares left and 3 up of the first, in the middle of the Map */
        expect(nowhere).toMatchObject({ x: STANDS.x + 60, z: STANDS.z - 140, roomId: 1000 + 126 * 256 + 131 });
        expect(placedIn(CONSTANTS.MapIdx_MAP6_S04, 0, [])).toMatchObject({ x: STANDS.x, z: STANDS.z });
    });

    it('SH1-20: puts him on the place’s own sheet where the game still shows the town’s other one', () => {
        const [before, changed] = [CONSTANTS.PaperMapIdx_FogCentralTown, CONSTANTS.PaperMapIdx_AltCentralTown];
        const inPlace = (map: number, sheet: number): GameState => stateOf(consoleIn(map, sheet, []));
        for (const [map, own] of [[CONSTANTS.MapIdx_MAP2_S04, before], [CONSTANTS.MapIdx_MAP4_S01, changed]] as const) {
            const [at, other] = [inPlace(map, own), inPlace(map, own === before ? changed : before)];
            expect(at.position).not.toBeNull();
            expect(other.position).toEqual(at.position);
            for (const state of [at, other]) expect(Object.keys(state.flags).filter(f => f.startsWith(SH_ON))).toEqual([shFloorFlag(own)]);
        }
    });

    it('SH1-20: is on the school’s sheets when back in it, and on none while the scene there shows the town’s', () => {
        const groundFloor = CONSTANTS.PaperMapIdx_FogSchoolBF + 1;
        const back = (sheet: number) => placedIn(CONSTANTS.MapIdx_MAP1_S06, sheet, [CONSTANTS.PaperMapIdx_OldTown, groundFloor]);
        expect(back(groundFloor)).toMatchObject({ roomId: groundFloor });
        expect(back(CONSTANTS.PaperMapIdx_OldTown)).toBeNull();
    });

    it('SH1-03: has no state where the game’s own numbers for its maps can’t be read', () => {
        const raw = readShRaw(holding().memory);
        guardNotNull(raw, 'a sample');
        expect(shState(raw, 1, () => null, SH_ALL_GROUPS)).toBeNull();
    });
});

describe('Silent Hill’s disc', () => {
    it('SH1-17: builds from the build that is pinned and says which another is', () => {
        const file = madeUpDisc();
        const id = openPsxDisc(file)?.buildId ?? '';
        const [pinned] = SH_BUILDS;
        guardNotNull(pinned, 'one is pinned');
        const ours = shExtractorFor([{ ...pinned, id }], () => groundwork);
        expect(ours.listAssets([file], 'files').assets).toEqual(shParts());
        expect(ours.buildAsset('sheets-15', [file]).map(o => o.kind)).toEqual(['floorplan', 'image', 'floorplan', 'mesh', 'location']);
        expect(shExtractorFor().listAssets([file], 'files')).toEqual({ assets: [], notes: [`made-up.iso is another build of Silent Hill, ${id}, which isn’t supported.`] });
        expect(shExtractorFor().listAssets([], 'files').notes).toEqual(['No Silent Hill disc found: choose the .bin or .iso file of your US disc.']);
    });
});
