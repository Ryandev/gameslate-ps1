import { guardNotNull, meshWithCells, type Condition, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_PLACE_NAMES, SH_PLACE_REACHED, type ShPlace } from './places.js';
import { SH_HOSPITAL, SH_HOSPITAL_CHANGED, SH_SCHOOL, SH_SCHOOL_CHANGED, shSheetsOf } from './sheet-numbers.js';
import { SH_SHEET_SIZE, shMarksDrawn, type ShSheet } from './sheets/marks.js';
import type { ShWorldFloor } from './world/floors.js';
import { shHeadingOffset, shOffSheet, type ShAffine } from './world/placing.js';
import { shFloorLayer } from './world/world-map.js';
import { hasShPaper } from './world/worlds.js';

/*
 * A place's floors on the Map: the game's own world (`world/`), and beside them the game's paper map as one floor, never
 * the one the Map opens by itself. All are measured in metres.
 *
 * A sheet is a flat mesh with a picture: the paper, then each of the red pen's marks over it. Paper and marks are
 * cells: the paper is nothing at all until the save says he has the sheet, and a mark, at every spoiler level,
 * until the pen has drawn it there too. A door has two, scribbled out and open, and never shows both.
 */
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
    ...[SH_SCHOOL, SH_SCHOOL_CHANGED].flatMap(s => s.map((n, i) => [n, BUILDING_FLOORS[i] ?? 'Roof'] as const)),
    ...[SH_HOSPITAL, SH_HOSPITAL_CHANGED].flatMap(s => s.map((n, i) => [n, BUILDING_FLOORS[i] ?? '3F'] as const)),
    [CONSTANTS.PaperMapIdx_FogSewer1F, 'Upper level'],
    [CONSTANTS.PaperMapIdx_FogSewer2F, 'Lower level'],
]);

/** The floor these sheets are on together. */
export const shSheetsId = (sheets: readonly number[]): string => `sheet-${sheets.join('-')}`;
export const shSheetId = (sheet: number): string => shSheetsId([sheet]);
/** The state's flag for a sheet he has. */
export const shSheetFlag = (sheet: number): string => `sheet_${sheet}`;
/** The state's flag for a mark drawn on a sheet he has, by the game's own number for it. */
export const shMarkFlag = (flag: number): string => `mark_${flag}`;

/** The state's flag for the floor he is on, or was last on, by its sheet. */
export const shFloorFlag = (sheet: number): string => `${SH_ON}${sheet}`;
export const SH_ON = 'on_sheet_';

const paperCell = (sheet: number): string => `paper-${sheet}`;
const markCell = (sheet: number, flag: number): string => `mark-${sheet}-${flag}`;

const { width: WIDTH, height: HEIGHT } = SH_SHEET_SIZE;

/** What is marked on a sheet, by its number. */
export type ShSheetPins = (sheet: number) => readonly MapLandmark[];

/** What a place's floors are made of. */
export interface ShFloorParts {
    readonly pinsOn: ShSheetPins;
    readonly sheets: readonly ShSheet[];
    readonly affineOf: (sheet: number) => ShAffine;
    /** The floors drawn from the game's world. */
    readonly floors: readonly ShWorldFloor[];
}

const PAPER_NAME = 'Paper map';

/** The sheets of a place as one floor: of several it shows only the one of the floor he is on. */
function paperLayer(sheets: readonly ShSheet[], { name, affine, isOneOfMore }: { readonly name: string; readonly affine: ShAffine; readonly isOneOfMore: boolean }): MapLayer {
    const numbers = sheets.map(s => s.number);
    const [first] = numbers;
    guardNotNull(first, 'a paper map has a sheet');
    const isUp = (sheet: number): Condition => (!isOneOfMore ? { flag: shSheetFlag(sheet) } : { all: [{ flag: shSheetFlag(sheet) }, { flag: shFloorFlag(sheet) }] });
    const drawn = sheets.flatMap(({ number, marks }) => marks.flatMap(m => m.forms).map(({ flag }): [string, Condition] => [markCell(number, flag), { all: [isUp(number), { flag: shMarkFlag(flag) }] }]));
    const papers = numbers.map((number): [string, Condition] => [paperCell(number), isUp(number)]);
    return {
        id: shSheetsId(numbers),
        name,
        priority: 1,
        /* he is on the floor of the world it is the map of, so no room is ever on the paper */
        rooms: [],
        svg: `maps/${shSheetsId(numbers)}.svg`,
        affine: [...affine],
        headingOffsetDeg: shHeadingOffset(affine),
        headingSign: 1,
        revealWhen: { any: numbers.map(isUp) },
        /* one sheet lies on another, so of several only his is ever drawn, whatever may be shown */
        ...(!isOneOfMore ? { secretWhen: Object.fromEntries(papers), drawnWhen: Object.fromEntries(drawn) } : { drawnWhen: Object.fromEntries([...papers, ...drawn]) }),
        landmarks: cornersOf(first, affine),
    };
}

function cornersOf(number: number, affine: ShAffine, { width, height }: ShWorldFloor['frame'] = SH_SHEET_SIZE): MapLandmark[] {
    return [[0, 0], [width, 0], [0, height]].map(([left = 0, top = 0], i): MapLandmark => {
        const { x, z } = shOffSheet(affine, left, top);
        return { id: `corner_${number}_${i}`, label: 'Map corner', world: [x, 0, z], kind: 'calibration' };
    });
}

/** The sheets of a place that go on one floor: all together that lie alike. */
export function shPapersOf(numbers: readonly number[], affineOf: ShFloorParts['affineOf']): readonly (readonly number[])[] {
    const alike = new Map<string, number[]>();
    for (const n of numbers) alike.set(affineOf(n).join(), [...(alike.get(affineOf(n).join()) ?? []), n]);
    return [...alike.values()];
}

/** What is marked on the sheet a room's door is on may be far from the room. */
function isInFrame({ affine: [a, b, x0, c, d, y0], frame }: ShWorldFloor, { world: [x, , z] }: MapLandmark): boolean {
    const [across, down] = [a * x + b * z + x0, c * x + d * z + y0];
    return across >= 0 && across <= frame.width && down >= 0 && down <= frame.height;
}

/** The rooms of a place that is only "indoors" in a part of the town have no name of their own. */
const INDOORS = 'Indoors';

/** One building of a place takes the place's name: only the one he is in is listed until he asks for more. */
function floorName(place: ShPlace, { part, sheet, world }: ShWorldFloor): string {
    if (part !== undefined && !hasShPaper(world)) return `Part ${part}`;
    const name = SH_PLACE_NAMES[place];
    return name.startsWith(INDOORS) ? INDOORS : (FLOOR_NAMES.get(sheet) ?? name);
}

/** A place with the floors of its sheets. `reachedWhen` is the registry's own, which this stands in for. */
export function shLocation(place: ShPlace, parts: ShFloorParts): LocationMeta {
    const mark = SH_PLACE_REACHED[place];
    const numbers = shSheetsOf(place);
    const nameOf = (number: number): string => FLOOR_NAMES.get(number) ?? SH_PLACE_NAMES[place];
    const floors = parts.floors.filter(f => f.world.places.includes(place));
    const ofWorld = floors.map(floor => shFloorLayer(floor, {
        place,
        name: floorName(place, floor),
        isHeld: { flag: shSheetFlag(floor.sheet) },
        landmarks: [...cornersOf(floor.sheet, floor.affine, floor.frame), ...parts.pinsOn(floor.sheet).filter(pin => isInFrame(floor, pin))],
    }));
    const papers = shPapersOf(numbers, parts.affineOf).map((on, _, all) => {
        const sheets = on.map(number => {
            const sheet = parts.sheets.find(s => s.number === number);
            guardNotNull(sheet, `no sheet ${number}`);
            return sheet;
        });
        const [first = 0] = on;
        const name = all.length > 1 ? `${PAPER_NAME}, ${nameOf(first).toLowerCase()}` : PAPER_NAME;
        return paperLayer(sheets, { name, affine: parts.affineOf(first), isOneOfMore: numbers.length > 1 });
    });
    return {
        name: SH_PLACE_NAMES[place],
        ...(mark === undefined ? {} : { reachedWhen: { flag: mark } }),
        map: { viewBox: [WIDTH, HEIGHT], hysteresisMs: 0, layers: [...ofWorld, ...papers] },
    };
}

const PAPER_COLOUR = '#5b6466';
/** What the core draws a floor from when it can't draw the picture: the sheet's own shape, and no more. */
export const shSheetDrawing = (sheets: readonly number[]): FloorplanDrawingOutput => ({
    width: WIDTH,
    height: HEIGHT,
    layers: [{ fill: PAPER_COLOUR, paths: sheets.map(() => `M0 0H${WIDTH}V${HEIGHT}H0Z`), cells: sheets.map(paperCell) }],
});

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
/**
 * A mark lies just over the paper, so that neither shows through the other: by one of the sheet's own dots, whatever
 * that is in metres. The app draws a sheet without 3D graphics only while it is flat, under a hundredth of its width.
 */
const MARK_HEIGHT_DOTS = 1;
/** How the picture ends at a part's edge: held, not repeated. */
const HELD = 2;
const FULL = 255;

function meshOf(papers: readonly Laid[], marks: readonly Laid[], affine: ShAffine): Uint8Array {
    const laid = [...papers, ...marks];
    const out = new Uint8Array(HEADER_BYTES + laid.length * CORNERS.length * VERTEX_BYTES);
    const view = new DataView(out.buffer);
    const [a, , , c] = affine;
    const markHeightM = MARK_HEIGHT_DOTS / Math.hypot(a, c);
    out.set([...'GS3D'].map(c => c.charCodeAt(0)));
    view.setUint32(4, 1, true);
    view.setUint32(8, papers.length * CORNERS.length, true);
    view.setUint32(12, marks.length * CORNERS.length, true);
    laid.forEach(({ x, y, from }, n) => {
        CORNERS.forEach(([u, v], corner) => {
            const at = HEADER_BYTES + (n * CORNERS.length + corner) * VERTEX_BYTES;
            const on = shOffSheet(affine, x + u * from.width, y + v * from.height);
            const place = [on.x, n < papers.length ? 0 : markHeightM, on.z, u, v];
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

export interface ShPapered {
    readonly sheet: ShSheet;
    readonly paper: ShPicture;
}

/** The sheets of a floor as its mesh, and the one picture that is cut from: each paper, and under it its marks in rows, each on its own bit of paper. */
export function shSheetMesh(papered: readonly ShPapered[], pieces: ReadonlyMap<string, ShPicture>, affine: ShAffine): { readonly mesh: Uint8Array; readonly atlas: ShPicture } {
    const width = papered.reduce((most, { paper }) => Math.max(most, paper.width), 0);
    const put: { readonly picture: ShPicture; readonly laid: Laid }[] = [];
    const at = { left: 0, top: 0, tallest: 0 };
    const place = (picture: ShPicture, laid: Omit<Laid, 'from'>): { picture: ShPicture; laid: Laid } => {
        if (at.left + picture.width > width) Object.assign(at, { left: 0, top: at.top + at.tallest, tallest: 0 });
        const from = { left: at.left, top: at.top, width: picture.width, height: picture.height };
        at.left += picture.width;
        at.tallest = Math.max(at.tallest, picture.height);
        return { picture, laid: { ...laid, from } };
    };
    const papers = papered.map(({ sheet, paper }) => {
        const whole = place(paper, { cell: paperCell(sheet.number), x: 0, y: 0 });
        for (const { x, y, flag, piece } of shMarksDrawn(sheet, () => true)) {
            const pen = pieces.get(piece.id);
            guardNotNull(pen, `no picture of ${piece.id}`);
            put.push(place(drawnOver(paper, pen, x, y), { cell: markCell(sheet.number, flag), x, y }));
        }
        return whole;
    });
    const height = at.top + at.tallest;
    const pixels = new Uint8Array(width * height * CHANNELS);
    for (const { picture, laid: { from } } of [...papers, ...put]) {
        const row = from.width * CHANNELS;
        for (let y = 0; y < from.height; y++) pixels.set(picture.pixels.subarray(y * row, (y + 1) * row), ((from.top + y) * width + from.left) * CHANNELS);
    }
    return { mesh: meshOf(papers.map(p => p.laid), put.map(m => m.laid), affine), atlas: { width, height, pixels } };
}
