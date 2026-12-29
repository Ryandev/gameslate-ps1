import { guardNotNull, meshWithCells, type Condition, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark, type MapLayer } from '@gameslate/sdk';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_PLACE_NAMES, SH_PLACE_REACHED, type ShPlace } from './places.js';
import { SH_SHEET_SIZE, shMarksDrawn, type ShSheet } from './sheets/marks.js';

/*
 * The game's paper maps as the Map's floors: a place has the sheets the game opens there. The state's
 * position is already a place on the sheet, in its 640 by 480, so a floor's own drawing needs no scale.
 *
 * A sheet is a flat mesh with a picture: the paper, then each of the red pen's marks over it. Paper and marks are
 * cells: the paper is nothing at all until the save says he has the sheet, and a mark, at every spoiler level,
 * until the pen has drawn it there too. A door has two, scribbled out and open, and never shows both.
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
/** The state's flag for a mark drawn on a sheet he has, by the game's own number for it. */
export const shMarkFlag = (flag: number): string => `mark_${flag}`;

const PAPER = 'paper';
const markCell = (flag: number): string => `mark-${flag}`;

const { width: WIDTH, height: HEIGHT } = SH_SHEET_SIZE;

/** What is marked on a sheet, by its number. */
export type ShSheetPins = (sheet: number) => readonly MapLandmark[];

function layerOf({ number, marks }: ShSheet, place: ShPlace, pinsOn: ShSheetPins): MapLayer {
    const isHeld: Condition = { flag: shSheetFlag(number) };
    const drawn = marks.flatMap(m => m.forms).map(({ flag }): [string, Condition] => [markCell(flag), { all: [isHeld, { flag: shMarkFlag(flag) }] }]);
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
        drawnWhen: Object.fromEntries(drawn),
        landmarks: [
            ...corners.map(([x, y], i): MapLandmark => ({ id: `corner_${number}_${i}`, label: 'Map corner', world: [x, 0, y], kind: 'calibration' })),
            ...pinsOn(number),
        ],
    };
}

/** A place with the floors of its sheets. `reachedWhen` is the registry's own, which this stands in for. */
export function shLocation(place: ShPlace, pinsOn: ShSheetPins, all: readonly ShSheet[]): LocationMeta {
    const mark = SH_PLACE_REACHED[place];
    const layers = shSheetsOf(place).map(number => {
        const sheet = all.find(s => s.number === number);
        guardNotNull(sheet, `no sheet ${number}`);
        return layerOf(sheet, place, pinsOn);
    });
    return {
        name: SH_PLACE_NAMES[place],
        ...(mark === undefined ? {} : { reachedWhen: { flag: mark } }),
        map: { viewBox: [WIDTH, HEIGHT], hysteresisMs: 0, layers },
    };
}

const PAPER_COLOUR = '#5b6466';
/** What the core draws a floor from when it can't draw the picture: the sheet's own shape, and no more. */
export const SH_SHEET_DRAWING: FloorplanDrawingOutput = {
    width: WIDTH,
    height: HEIGHT,
    layers: [{ fill: PAPER_COLOUR, paths: [`M0 0H${WIDTH}V${HEIGHT}H0Z`], cells: [PAPER] }],
};

/** A part of the picture, put on the sheet at (x, y). */
interface Laid {
    readonly cell: string;
    readonly x: number;
    readonly y: number;
    readonly from: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
}

const VERTEX_BYTES = 36;
const HEADER_BYTES = 32;
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]] as const;
/** A mark lies just over the paper, so that neither shows through the other. */
const MARK_HEIGHT = 1;
/** How the picture ends at a part's edge: held, not repeated. */
const HELD = 2;
const FULL = 255;

function meshOf(paper: Laid, marks: readonly Laid[]): Uint8Array {
    const laid = [paper, ...marks];
    const out = new Uint8Array(HEADER_BYTES + laid.length * CORNERS.length * VERTEX_BYTES);
    const view = new DataView(out.buffer);
    out.set([...'GS3D'].map(c => c.charCodeAt(0)));
    view.setUint32(4, 1, true);
    view.setUint32(8, CORNERS.length, true);
    view.setUint32(12, marks.length * CORNERS.length, true);
    laid.forEach(({ x, y, from }, n) => {
        CORNERS.forEach(([u, v], corner) => {
            const at = HEADER_BYTES + (n * CORNERS.length + corner) * VERTEX_BYTES;
            const place = [x + u * from.width, n === 0 ? 0 : MARK_HEIGHT, y + v * from.height, u, v];
            place.forEach((value, i) => { view.setFloat32(at + 4 * i, value, true); });
            [from.left, from.top, from.width, from.height].forEach((value, i) => { view.setUint16(at + 20 + 2 * i, value, true); });
            out.set([FULL, FULL, FULL, FULL, HELD, HELD], at + 28);
        });
    });
    return meshWithCells(out, laid.flatMap(({ cell }) => [cell, cell]));
}

export interface ShPicture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

const CHANNELS = 4;

/** What a mark leaves of the paper under it, as the game draws it: the paper less what the pen takes, and nothing where the pen hasn't been. */
function drawnOver(paper: ShPicture, pen: ShPicture, x: number, y: number): ShPicture {
    /* the game's screen ends where the paper does, and cuts off a mark that hangs over */
    const [width, height] = [Math.min(pen.width, paper.width - x), Math.min(pen.height, paper.height - y)];
    const pixels = new Uint8Array(width * height * CHANNELS);
    for (let down = 0; down < height; down++)
        for (let across = 0; across < width; across++) {
            const at = (down * width + across) * CHANNELS;
            const from = ((y + down) * paper.width + x + across) * CHANNELS;
            const by = (down * pen.width + across) * CHANNELS;
            for (let c = 0; c < CHANNELS - 1; c++) pixels[at + c] = Math.max(0, (paper.pixels[from + c] ?? 0) - (pen.pixels[by + c] ?? 0));
            pixels[at + CHANNELS - 1] = pen.pixels[by + CHANNELS - 1] ?? 0;
        }
    return { width, height, pixels };
}

/** A sheet's mesh and the one picture it is cut from: the paper on top, each mark on its own bit of paper in rows under it. */
export function shSheetMesh(sheet: ShSheet, paper: ShPicture, pieces: ReadonlyMap<string, ShPicture>): { readonly mesh: Uint8Array; readonly atlas: ShPicture } {
    const at = { left: 0, top: paper.height, tallest: 0 };
    const marks = shMarksDrawn(sheet, () => true).map(({ x, y, flag, piece }) => {
        const pen = pieces.get(piece.id);
        guardNotNull(pen, `no picture of ${piece.id}`);
        const picture = drawnOver(paper, pen, x, y);
        const { width, height } = picture;
        if (at.left + width > paper.width) Object.assign(at, { left: 0, top: at.top + at.tallest, tallest: 0 });
        const from = { left: at.left, top: at.top, width, height };
        at.left += width;
        at.tallest = Math.max(at.tallest, height);
        return { picture, laid: { cell: markCell(flag), x, y, from } };
    });
    const height = at.top + at.tallest;
    const pixels = new Uint8Array(paper.width * height * CHANNELS);
    pixels.set(paper.pixels);
    for (const { picture, laid: { from } } of marks) {
        const row = from.width * CHANNELS;
        for (let y = 0; y < from.height; y++) pixels.set(picture.pixels.subarray(y * row, (y + 1) * row), ((from.top + y) * paper.width + from.left) * CHANNELS);
    }
    const whole = { left: 0, top: 0, width: paper.width, height: paper.height };
    return { mesh: meshOf({ cell: PAPER, x: 0, y: 0, from: whole }, marks.map(m => m.laid)), atlas: { width: paper.width, height, pixels } };
}
