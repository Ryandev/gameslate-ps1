import { guardNotNull } from '@mabelguide/sdk';
import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMapEvent, ShPoint } from '../map-tables.js';
import { shPlaceOf } from '../places.js';
import { shSheetsOf } from '../sheet-numbers.js';
import { shArrow } from '../sheets/arrow.js';
import type { ShProgram } from '../sheets/program.js';
import { SH_BLOCK_M } from './block.js';
import { shSquareId, type ShSquare } from './block-sets.js';

/*
 * Where a square of the world belongs. The streets and the sewers lie on the disc as they lie in the game, but the rooms
 * of the school and the hospital are scattered, and so are the yards behind the streets. The game knows where such a
 * room is by the numbers it places its own arrow with. A square with no such number is put where the door to it is:
 * the two sides of a door are one spot. The disc's build and the running game ask here alike, so they can't disagree.
 *
 * A floor is measured in metres, x to the right of its sheet's streets and z up them. Its `affine` puts it on the sheet.
 */
type OnFloor = Pick<ShPoint, 'x' | 'z'>;

/** A floor's place on its sheet of 640 by 480, as the Map's `affine` has it. */
export type ShAffine = readonly [a: number, b: number, x: number, c: number, d: number, y: number];

export interface ShPlacing {
    /** Added to a spot's own metres, after it is turned. */
    readonly x: number;
    readonly z: number;
    /** Quarters of a turn, clockwise from above. */
    readonly quarters: number;
    /** The game has no number for it, and a door put it there. */
    readonly isByDoor: boolean;
}
export type ShPlacer = (square: ShSquare) => ShPlacing | null;

export const shSquareOf = ({ x, z }: OnFloor): ShSquare => ({ x: Math.floor(x / SH_BLOCK_M), z: Math.floor(z / SH_BLOCK_M) });

const QUARTERS = 4;
const QUARTER_DEG = 90;

const turned = ({ x, z }: OnFloor, quarters: number): OnFloor => {
    if (quarters === 1) return { x: z, z: 0 - x };
    if (quarters === 2) return { x: 0 - x, z: 0 - z };
    if (quarters === 3) return { x: 0 - z, z: x };
    return { x, z };
};

export function shPlaced({ x, z, quarters }: Pick<ShPlacing, 'x' | 'z' | 'quarters'>, at: OnFloor): OnFloor {
    const own = turned(at, quarters);
    return { x: x + own.x, z: z + own.z };
}

/** A place on a sheet, in its own dots, as one on the floor in metres. */
export function shOffSheet([a, b, x0, c, d, y0]: ShAffine, x: number, y: number): OnFloor {
    const size = a * d - b * c;
    return { x: 0 + (d * (x - x0) - b * (y - y0)) / size, z: 0 + (a * (y - y0) - c * (x - x0)) / size };
}

/** Two squares that lie on the floor as they lie on the disc: he can walk from one into the other. */
export const shIsOneFrame = (a: ShPlacing, b: ShPlacing): boolean => a.quarters === b.quarters && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01;

/** The opening is in the same streets as the old town after it, and the game has no arrow of its own for it. */
const ARROW_OF: ReadonlyMap<number, number> = new Map([[CONSTANTS.MapIdx_MAP0_S00, CONSTANTS.MapIdx_MAP2_S00]]);
/** The map whose streets a town's sheet is drawn to the scale of. The other sheets have one scale whatever the map. */
const STREETS_OF: ReadonlyMap<number, number> = new Map([
    [CONSTANTS.PaperMapIdx_OldTown, CONSTANTS.MapIdx_MAP2_S00],
    [CONSTANTS.PaperMapIdx_FogCentralTown, CONSTANTS.MapIdx_MAP2_S02],
    [CONSTANTS.PaperMapIdx_AltCentralTown, CONSTANTS.MapIdx_MAP2_S02],
    [CONSTANTS.PaperMapIdx_ResortTown, CONSTANTS.MapIdx_MAP5_S01],
]);

const isBetween = (sheet: number, first: number, last: number): boolean => sheet >= first && sheet <= last;
/** The sheets of the school and the hospital, whose rooms the game places one at a time. */
const isByRoom = (sheet: number): boolean =>
    isBetween(sheet, CONSTANTS.PaperMapIdx_FogSchoolBF, CONSTANTS.PaperMapIdx_AltSchoolRF) ||
    isBetween(sheet, CONSTANTS.PaperMapIdx_FogHospitalBF, CONSTANTS.PaperMapIdx_AltHospital3F);

/** How far apart two spots of a square are asked for, to see how the arrow moves in it. */
const STEP_M = 4;
/** Well inside a square, for the game counts its edge in the one before. */
const INSIDE_M = 18;
/** Further out than any square of the game's. */
const FURTHEST = 9;

const arrowIn = (program: ShProgram, { sheet, map }: { sheet: number; map: number }, square: ShSquare) => (dx: number, dz: number) =>
    shArrow(program, { sheet, map: ARROW_OF.get(map) ?? map, x: square.x * SH_BLOCK_M + INSIDE_M + dx, z: square.z * SH_BLOCK_M + INSIDE_M + dz, headingDeg: 0 });

/** The arrow's own rule in a square: its dots for a metre each way; null where it has none, or stands on one spot. */
function arrowRule(program: ShProgram, on: { sheet: number; map: number }, square: ShSquare): ShAffine | null {
    const arrow = arrowIn(program, on, square);
    const [here, along, up] = [arrow(0, 0), arrow(STEP_M, 0), arrow(0, STEP_M)];
    if (!here || !along || !up) return null;
    const [a, c, b, d] = [(along.x - here.x) / STEP_M, (along.y - here.y) / STEP_M, (up.x - here.x) / STEP_M, (up.y - here.y) / STEP_M];
    if (a * d - b * c === 0) return null;
    const [x, z] = [square.x * SH_BLOCK_M + INSIDE_M, square.z * SH_BLOCK_M + INSIDE_M];
    return [a, b, here.x - a * x - b * z, c, d, here.y - c * x - d * z];
}

const SQUARES: readonly ShSquare[] = Array.from({ length: (2 * FURTHEST + 1) ** 2 }, (_, i) => ({ x: Math.floor(i / (2 * FURTHEST + 1)) - FURTHEST, z: (i % (2 * FURTHEST + 1)) - FURTHEST }));

/** How a sheet's floor lies on it, by the numbers the game places its arrow with. */
export function shSheetAffine(program: ShProgram, sheet: number): ShAffine {
    const map = STREETS_OF.get(sheet) ?? 0;
    for (const square of SQUARES) {
        const rule = arrowRule(program, { sheet, map }, square);
        if (!rule) continue;
        /* scattered rooms have no one place to measure from: the sheet's own corner is as good as any */
        const dots = Math.abs(rule[0]);
        return isByRoom(sheet) ? [dots, 0, 0, 0, 0 - dots, 0] : rule;
    }
    throw new Error(`Silent Hill places nothing on sheet ${sheet}`);
}

/** What a rule comes to on a floor: the turn and the move that put a spot where the rule has it on the sheet. */
function onFloor([a, b, x, c, d, y]: ShAffine, [ra, , rx, rc, , ry]: ShAffine): ShPlacing | null {
    const size = a * d - b * c;
    /* `0 +` keeps a minus nought out of it */
    const back = (dx: number, dy: number): OnFloor => ({ x: 0 + (d * dx - b * dy) / size, z: 0 + (a * dy - c * dx) / size });
    /* where a metre along x goes tells the turn */
    const along = back(ra, rc);
    const quarters = [0, 1, 2, 3].find(q => {
        const own = turned({ x: 1, z: 0 }, q);
        return Math.abs(own.x - along.x) + Math.abs(own.z - along.z) < 0.01;
    });
    return quarters === undefined ? null : { ...back(rx - x, ry - y), quarters, isByDoor: false };
}

const DOORS: readonly number[] = [CONSTANTS.SysState_LoadRoom, CONSTANTS.SysState_LoadOverlay];
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export interface ShFloorMaps {
    readonly map: number;
    /** The maps made of the same squares as this one, itself among them. */
    readonly together: readonly number[];
    /** This map's own events, from the disc or from the console's memory. */
    readonly events: readonly ShMapEvent[];
}

/** Where each square of a map is on its floor; null for a map without a sheet, and for a square nothing leads to. */
export function shPlacer(program: ShProgram, { map, together, events }: ShFloorMaps): ShPlacer {
    const sheetOf = (inMap: number): number | undefined => {
        const place = shPlaceOf(inMap);
        return place === undefined ? undefined : shSheetsOf(place)[0];
    };
    const place = shPlaceOf(map);
    const [sheet, ...others] = place === undefined ? [] : shSheetsOf(place);
    if (sheet === undefined) return () => null;
    const floor = shSheetAffine(program, sheet);
    const byDoor = new Map<string, ShPlacing>();
    /* the levels of the sewers lie side by side in the world, each with its own scale of paper */
    const floors = [{ sheet, floor }, ...others.map(other => ({ sheet: other, floor: shSheetAffine(program, other) }))];
    const byNumber = (inMap: number, square: ShSquare): ShPlacing | null => {
        for (const on of floors) {
            const rule = arrowRule(program, { sheet: on.sheet, map: inMap }, square);
            if (rule) return onFloor(on.floor, rule);
        }
        return null;
    };
    const find = (inMap: number, square: ShSquare): ShPlacing | null => (together.includes(inMap) ? byDoor.get(shSquareId(square)) : undefined) ?? byNumber(inMap, square);
    const put = (square: ShSquare, spot: OnFloor, spotOnFloor: OnFloor): void => {
        /* an indoors the game shows as one spot still has the arrow turned as it lies to the street */
        const facing = arrowIn(program, { sheet, map }, square)(0, 0)?.headingDeg ?? 0;
        const streets = Math.atan2(floor[1], 0 - floor[4]) / (Math.PI / 2);
        const quarters = (Math.round(facing / QUARTER_DEG - streets) + QUARTERS) % QUARTERS;
        const own = turned(spot, quarters);
        byDoor.set(shSquareId(square), { x: spotOnFloor.x - own.x, z: spotOnFloor.z - own.z, quarters, isByDoor: true });
    };
    const doors = events.flatMap(({ at, to, state, toMap }) => {
        const other = state === CONSTANTS.SysState_LoadOverlay ? toMap : map;
        return at && to && DOORS.includes(state) && sheetOf(other) === sheet ? [{ at, to, other }] : [];
    });
    const throughDoors = (): boolean => {
        let isNew = false;
        for (const { at, to, other } of doors) {
            const [from, into] = [find(map, shSquareOf(at)), find(other, shSquareOf(to))];
            if (from && !into && together.includes(other)) put(shSquareOf(to), to, shPlaced(from, at));
            else if (into && !from) put(shSquareOf(at), at, shPlaced(into, to));
            else continue;
            isNew = true;
        }
        return isNew;
    };
    /**
     * What lies beside a square that was put somewhere went there with it. In the open he walks from one into the next.
     * A building has a room to a square, and the ones with no door are the same shaft, further up.
     */
    const beside = (): boolean => {
        const spots = events.flatMap(e => [e.at, e.state === CONSTANTS.SysState_LoadRoom ? e.to : null]).filter(spot => spot !== null);
        for (const spot of spots) {
            const square = shSquareOf(spot);
            if (find(map, square)) continue;
            for (const [x, z] of BESIDE) {
                const next = byDoor.get(shSquareId({ x: square.x + x, z: square.z + z }));
                if (!next) continue;
                const off = isByRoom(sheet) ? turned({ x: x * SH_BLOCK_M, z: z * SH_BLOCK_M }, next.quarters) : { x: 0, z: 0 };
                byDoor.set(shSquareId(square), { ...next, x: next.x + off.x, z: next.z + off.z });
                return true;
            }
        }
        return false;
    };
    /** Rooms no door ties to the street, but which the game has one spot for on the paper: the first is put on it. */
    const atItsSpot = (): boolean => {
        for (const { at } of events) {
            if (!at || (at.x === 0 && at.z === 0) || find(map, shSquareOf(at))) continue;
            const square = shSquareOf(at);
            const arrow = arrowIn(program, { sheet, map }, square)(0, 0);
            if (!arrow) continue;
            put(square, { x: (square.x + 0.5) * SH_BLOCK_M, z: (square.z + 0.5) * SH_BLOCK_M }, shOffSheet(floor, arrow.x, arrow.y));
            return true;
        }
        return false;
    };
    while (throughDoors() || beside() || atItsSpot());
    return square => find(map, square);
}

/** North up, as every sheet has it. */
export const SH_NO_PAPER: ShAffine = [1, 0, 0, 0, -1, 0];
/** Where there is no paper, but what he walks through is all in one place. */
export const shAsOnDisc: ShPlacer = () => ({ x: 0, z: 0, quarters: 0, isByDoor: false });

/** Where there is no paper to put anything on, every room is alone: its own middle is the middle of the Map. */
export const shRoomPlacer: ShPlacer = ({ x, z }) => ({ x: 0 - (x + 0.5) * SH_BLOCK_M, z: 0 - (z + 0.5) * SH_BLOCK_M, quarters: 0, isByDoor: false });

/** How the arrow on a floor's sheet is turned for a heading of 0. */
export function shHeadingOffset([, b, , , d]: ShAffine): number {
    const deg = (Math.atan2(b, 0 - d) * 180) / Math.PI;
    guardNotNull(Number.isFinite(deg) ? deg : null, 'a floor lies some way on its sheet');
    return deg;
}
