import { meshWithCells, type Condition, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark, type MapLayer } from '@gameslate/sdk';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_PLACE_NAMES, SH_PLACE_REACHED, type ShPlace } from './places.js';
import { SH_SHEET_SIZE } from './sheets/marks.js';

/*
 * The game's paper maps as the Map's floors: a place has the sheets the game opens there. The state's
 * position is already a place on the sheet, in its 640 by 480, so a floor's own drawing needs no scale.
 *
 * A sheet is a flat mesh with a picture, since a mesh knows its cells: the paper is one, and nothing at all
 * until the save says he has the sheet. The red pen's marks can be cells beside it, each drawn by its own flag,
 * once the app has a condition that holds at every spoiler level (core #1064): at "Everything" it draws every
 * cell there is, a door both scribbled out and open.
 */
const sheets = (first: number, last: number = first): readonly number[] => Array.from({ length: last - first + 1 }, (_, i) => first + i);

const OLD_TOWN = sheets(CONSTANTS.PaperMapIdx_OldTown);
const CENTRAL = sheets(CONSTANTS.PaperMapIdx_FogCentralTown);
const CENTRAL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltCentralTown);
const RESORT = sheets(CONSTANTS.PaperMapIdx_ResortTown);
const SCHOOL = sheets(CONSTANTS.PaperMapIdx_FogSchoolBF, CONSTANTS.PaperMapIdx_FogSchoolRF);
const SCHOOL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltSchoolBF, CONSTANTS.PaperMapIdx_AltSchoolRF);
const HOSPITAL = sheets(CONSTANTS.PaperMapIdx_FogHospitalBF, CONSTANTS.PaperMapIdx_FogHospital3F);
const HOSPITAL_CHANGED = sheets(CONSTANTS.PaperMapIdx_AltHospitalBF, CONSTANTS.PaperMapIdx_AltHospital3F);

/** The sheets of each place that has any. The changed form of a place has sheets, and marks, of its own. */
export const SH_PLACE_SHEETS: Partial<Readonly<Record<ShPlace, readonly number[]>>> = {
    'old-town-start': OLD_TOWN,
    cafe: OLD_TOWN,
    'old-town': OLD_TOWN,
    'old-town-indoors': OLD_TOWN,
    school: SCHOOL,
    'school-other': SCHOOL_CHANGED,
    'school-boiler': SCHOOL_CHANGED,
    'school-after': SCHOOL,
    church: OLD_TOWN,
    central: CENTRAL,
    police: CENTRAL,
    hospital: HOSPITAL,
    'hospital-other': HOSPITAL_CHANGED,
    'hospital-after': HOSPITAL,
    'antique-shop': CENTRAL_CHANGED,
    'central-other': CENTRAL_CHANGED,
    'town-center': CENTRAL_CHANGED,
    'hospital-visit': HOSPITAL_CHANGED,
    rooftop: CENTRAL_CHANGED,
    sewers: sheets(CONSTANTS.PaperMapIdx_FogSewer1F, CONSTANTS.PaperMapIdx_FogSewer2F),
    resort: RESORT,
    'resort-indoors': RESORT,
    motel: RESORT,
    'resort-other': RESORT,
    boat: RESORT,
    lighthouse: RESORT,
    'lake-sewers': sheets(CONSTANTS.PaperMapIdx_AltSewer),
};

export const shSheetsOf = (place: ShPlace): readonly number[] => SH_PLACE_SHEETS[place] ?? [];

/** The town's middle, before and after it changes: two numbers for one sheet of paper, and one arrow. */
const OTHER_OF_TOWN: ReadonlyMap<number, number> = new Map([
    [CONSTANTS.PaperMapIdx_FogCentralTown, CONSTANTS.PaperMapIdx_AltCentralTown],
    [CONSTANTS.PaperMapIdx_AltCentralTown, CONSTANTS.PaperMapIdx_FogCentralTown],
]);

/**
 * The place's own sheet for the one the game has on show. Many doors leave the sheet as it was, so the police station
 * and the antique shop can be entered on either of the town's two; the place still lists one. Undefined on any other
 * place's sheet: the town's is up for a scene back in the school, and when he first wakes in the changed hospital.
 */
export const shOwnSheet = (place: ShPlace, sheet: number): number | undefined => [sheet, OTHER_OF_TOWN.get(sheet)].find(own => own !== undefined && shSheetsOf(place).includes(own));

/** Two numbers of one sheet of paper: what is on one is on the other, at the same place. */
export const shIsSamePaper = (a: number, b: number): boolean => a === b || OTHER_OF_TOWN.get(a) === b;

const BUILDING_FLOORS = ['Basement', '1F', '2F'] as const;
const FLOOR_NAMES: ReadonlyMap<number, string> = new Map([
    ...[SCHOOL, SCHOOL_CHANGED].flatMap(s => s.map((n, i) => [n, BUILDING_FLOORS[i] ?? 'Roof'] as const)),
    ...[HOSPITAL, HOSPITAL_CHANGED].flatMap(s => s.map((n, i) => [n, BUILDING_FLOORS[i] ?? '3F'] as const)),
    [CONSTANTS.PaperMapIdx_FogSewer1F, 'Upper level'],
    [CONSTANTS.PaperMapIdx_FogSewer2F, 'Lower level'],
]);

export const shSheetId = (sheet: number): string => `sheet-${sheet}`;
/** The state's flag for a sheet he has. */
export const shSheetFlag = (sheet: number): string => `sheet_${sheet}`;

const PAPER = 'paper';

const { width: WIDTH, height: HEIGHT } = SH_SHEET_SIZE;

/** What is marked on a sheet, by its number. */
export type ShSheetPins = (sheet: number) => readonly MapLandmark[];

function layerOf(number: number, place: ShPlace, pinsOn: ShSheetPins): MapLayer {
    const isHeld: Condition = { flag: shSheetFlag(number) };
    const corners = [[0, 0], [WIDTH, 0], [0, HEIGHT]] as const;
    return {
        id: shSheetId(number),
        name: FLOOR_NAMES.get(number) ?? SH_PLACE_NAMES[place],
        priority: 1,
        rooms: [number],
        svg: `maps/${shSheetId(number)}.svg`,
        affine: [1, 0, 0, 0, 1, 0],
        headingOffsetDeg: 0,
        headingSign: 1,
        revealWhen: isHeld,
        secretWhen: { [PAPER]: isHeld },
        landmarks: [
            ...corners.map(([x, y], i): MapLandmark => ({ id: `corner_${number}_${i}`, label: 'Map corner', world: [x, 0, y], kind: 'calibration' })),
            ...pinsOn(number),
        ],
    };
}

/** A place with the floors of its sheets. `reachedWhen` is the registry's own, which this stands in for. */
export function shLocation(place: ShPlace, pinsOn: ShSheetPins): LocationMeta {
    const mark = SH_PLACE_REACHED[place];
    return {
        name: SH_PLACE_NAMES[place],
        ...(mark === undefined ? {} : { reachedWhen: { flag: mark } }),
        map: { viewBox: [WIDTH, HEIGHT], hysteresisMs: 0, layers: shSheetsOf(place).map(number => layerOf(number, place, pinsOn)) },
    };
}

const PAPER_COLOUR = '#5b6466';
/** What the core draws a floor from when it can't draw the picture: the sheet's own shape, and no more. */
export const SH_SHEET_DRAWING: FloorplanDrawingOutput = {
    width: WIDTH,
    height: HEIGHT,
    layers: [{ fill: PAPER_COLOUR, paths: [`M0 0H${WIDTH}V${HEIGHT}H0Z`], cells: [PAPER] }],
};

const VERTEX_BYTES = 36;
const HEADER_BYTES = 32;
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]] as const;
/** How the picture ends at the sheet's edge: held, not repeated. */
const HELD = 2;
const FULL = 255;

/** Any sheet: two triangles, which its own picture covers. */
export function shSheetMesh(): Uint8Array {
    const out = new Uint8Array(HEADER_BYTES + CORNERS.length * VERTEX_BYTES);
    const view = new DataView(out.buffer);
    out.set([...'GS3D'].map(c => c.charCodeAt(0)));
    view.setUint32(4, 1, true);
    view.setUint32(8, CORNERS.length, true);
    CORNERS.forEach(([u, v], corner) => {
        const at = HEADER_BYTES + corner * VERTEX_BYTES;
        [u * WIDTH, 0, v * HEIGHT, u, v].forEach((value, i) => { view.setFloat32(at + 4 * i, value, true); });
        [0, 0, WIDTH, HEIGHT].forEach((value, i) => { view.setUint16(at + 20 + 2 * i, value, true); });
        out.set([FULL, FULL, FULL, FULL, HELD, HELD], at + 28);
    });
    return meshWithCells(out, [PAPER, PAPER]);
}
