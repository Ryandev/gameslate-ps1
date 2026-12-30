import { guardNotNull } from '@gameslate/sdk';
import { CONSTANTS } from '../decomp-addresses.js';
import { shSheetsFinder, type ShMaps } from '../map-sheets.js';
import type { ShPoint } from '../map-tables.js';
import type { ShPlace } from '../places.js';
import { shSheetsOf } from '../sheet-numbers.js';
import { SH_SHEET_SIZE } from '../sheets/marks.js';
import type { ShProgram } from '../sheets/program.js';
import { shSquareId, type ShSquare } from './block-sets.js';
import { SH_NO_PAPER, shAsOnDisc, shIsOneFrame, shPlacer, shSheetAffine, shSquareOf, type ShAffine, type ShPlacer, type ShPlacing } from './placing.js';
import { hasShPaper, isShByRoom, isShStreets, shMapsOf, type ShSharedWorld } from './worlds.js';

/*
 * The floors of a world: which of its squares are on which sheet, and where. The disc has no such list. A square with a
 * door in it is on the sheet the doors say, and one without is on that of the square he walks into it from.
 */
export interface ShDrawnSquare {
    readonly square: ShSquare;
    /** What the Map calls it. A room can be drawn more than once (`nowhere.ts`). */
    readonly cell: string;
    readonly placing: ShPlacing;
    /** The places whose story comes to it. */
    readonly places: readonly ShPlace[];
    /** Behind the streets, on no sheet the doors settle, or on many, as a lift is: drawn only while he is in it, or in a square of the same yard. */
    readonly yard: readonly ShSquare[] | null;
    /** The rooms it is seen from, where each square is a room of its own: itself and those a door away. */
    readonly from?: readonly ShSquare[];
}
export interface ShWorldFloor {
    readonly world: ShSharedWorld;
    readonly sheet: number;
    readonly affine: ShAffine;
    /** The size of what `affine` puts it on: the sheet's, until the floor is given a frame of its own (`world-map.ts`). */
    readonly frame: { readonly width: number; readonly height: number };
    readonly squares: readonly ShDrawnSquare[];
    /** Which of several floors on one sheet, from 1: rooms no door leads between are each on their own. */
    readonly part?: number;
}

export const shFloorId = ({ world, sheet, part }: Pick<ShWorldFloor, 'world' | 'sheet' | 'part'>): string => `${world.id}-${sheet}${part === undefined ? '' : `-${part}`}`;

interface Found {
    readonly square: ShSquare;
    readonly placing: ShPlacing;
    readonly places: Set<ShPlace>;
    /** Every sheet it is on: a lift or a stair is on several, and one map may have it on another than the next. */
    readonly sheets: Set<number>;
}

const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The squares he can walk into from one: next to it on the disc, and still next to it on the floor. */
const besides = (squares: ReadonlyMap<string, Found>, { square, placing }: Found): Found[] =>
    BESIDE.flatMap(([x, z]) => {
        const next = squares.get(shSquareId({ x: square.x + x, z: square.z + z }));
        return next && shIsOneFrame(next.placing, placing) ? [next] : [];
    });

/** Every spot of a map that its own doors and events name, and where the other maps' doors lead to in it. */
export function shSpotsIn(maps: ShMaps, map: number): ShPoint[] {
    const own = (maps.get(map) ?? []).flatMap(({ at, to, state }) => [at, state === CONSTANTS.SysState_LoadRoom ? to : null]);
    const into = [...maps].flatMap(([from, events]) => (from === map ? [] : events.filter(e => e.state === CONSTANTS.SysState_LoadOverlay && e.toMap === map).map(e => e.to)));
    /* the first point of a list is often nowhere at all */
    return [...own, ...into].filter(spot => spot !== null).filter(({ x, z }) => x !== 0 || z !== 0);
}

/** What one map says of its world: where the squares are, and which it brings him to. */
interface MapRead {
    readonly place: ShPlace;
    readonly placer: ShPlacer;
    readonly spots: readonly { readonly id: string; readonly sheets: readonly number[] }[];
    readonly comesTo: ReadonlySet<string>;
}

function findSquares(shared: ShSharedWorld, squares: readonly ShSquare[], program: ShProgram, maps: ShMaps): ReadonlyMap<string, Found> {
    const all = shMapsOf(shared);
    const together = all.map(m => m.map);
    const sheetsAt = shSheetsFinder(maps);
    const read = all.map(({ map, place }): MapRead => {
        const placer = hasShPaper(shared) ? shPlacer(program, { map, together, events: maps.get(map) ?? [] }) : shAsOnDisc;
        const spots = shSpotsIn(maps, map).map(spot => ({ id: shSquareId(shSquareOf(spot)), sheets: sheetsAt(map, spot) }));
        return { place, placer, spots, comesTo: new Set(spots.map(s => s.id)) };
    });
    const found = new Map<string, Found>();
    for (const square of squares) {
        const id = shSquareId(square);
        /* two maps can put a square in two places: the ones he is in it on go before the ones he only might be */
        const byUse = [...read.filter(m => m.comesTo.has(id)), ...read.filter(m => !m.comesTo.has(id))];
        const placing = byUse.reduce<ShPlacing | null>((put, { placer }) => put ?? placer(square), null);
        if (placing) found.set(id, { square, placing, places: new Set<ShPlace>(), sheets: new Set<number>() });
    }
    for (const { place, spots } of read)
        for (const { id, sheets } of spots) {
            const here = found.get(id);
            here?.places.add(place);
            for (const sheet of sheets) here?.sheets.add(sheet);
        }
    return found;
}

/**
 * A lift has its own copy of the hall outside it, at the height of the hall's own on each floor, and the two show through one
 * another as the Map turns. So a room on more sheets than a stair between two floors is shown only while he is in it.
 */
const MOST_SHEETS_SHOWN = 2;

/** What he walks on into is on the same sheet. */
function spread(squares: ReadonlyMap<string, Found>): void {
    const todo = [...squares.values()].filter(s => s.sheets.size > 0);
    for (let next = todo.shift(); next; next = todo.shift()) {
        for (const beside of besides(squares, next)) {
            if (beside.sheets.size > 0) continue;
            for (const sheet of next.sheets) beside.sheets.add(sheet);
            todo.push(beside);
        }
    }
}

/** The rooms with a door between them, or that he walks from one into the other. */
function doorsAway(squares: ReadonlyMap<string, Found>, shared: ShSharedWorld, maps: ShMaps): (from: Found) => Found[] {
    const pairs = shMapsOf(shared).flatMap(({ map }) => (maps.get(map) ?? []).flatMap(({ at, to, state }) => (state === CONSTANTS.SysState_LoadRoom && at && to ? [[shSquareId(shSquareOf(at)), shSquareId(shSquareOf(to))] as const] : [])));
    return from => {
        const id = shSquareId(from.square);
        const beyond = pairs.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])).flatMap(other => squares.get(other) ?? []);
        return [...new Set([from, ...besides(squares, from), ...beyond])];
    };
}

/** All that he can get to from one, a step at a time. */
function reached(from: Found, next: (from: Found) => readonly Found[]): Found[] {
    const all = new Set([from]);
    /* a set is gone through as it grows */
    for (const each of all) for (const other of next(each)) all.add(other);
    return [...all];
}

function indoorFloors(floor: Omit<ShWorldFloor, 'squares'>, squares: ReadonlyMap<string, Found>, next: (from: Found) => readonly Found[]): ShWorldFloor[] {
    const groups: Found[][] = [];
    for (const each of squares.values()) if (!groups.some(group => group.includes(each))) groups.push(reached(each, next));
    return groups.map((group, i) => ({
        ...floor,
        ...(groups.length === 1 ? {} : { part: i + 1 }),
        squares: group.map(each => ({ square: each.square, cell: shSquareId(each.square), placing: each.placing, places: [...each.places], yard: null, from: next(each).map(f => f.square) })),
    }));
}

/** The placing most of a floor's squares share: the streets are one frame, and what the game puts elsewhere is behind them. */
function streetsPlacing(squares: readonly Found[]): ShPlacing | undefined {
    const alike = (a: Found): number => squares.filter(b => shIsOneFrame(a.placing, b.placing)).length;
    return squares.reduce<Found | undefined>((best, each) => (best && alike(best) >= alike(each) ? best : each), undefined)?.placing;
}

export function shWorldFloors(shared: ShSharedWorld, squares: readonly ShSquare[], program: ShProgram, maps: ShMaps): ShWorldFloor[] {
    const [place] = shared.places;
    guardNotNull(place, 'a world has a place');
    const sheets = hasShPaper(shared) ? shSheetsOf(place) : [0];
    const [only, ...others] = sheets;
    const found = findSquares(shared, squares, program, maps);
    if (others.length === 0) for (const square of found.values()) square.sheets.add(only ?? 0);
    else spread(found);
    const all = [...found.values()];
    return sheets.flatMap(sheet => {
        const floor = { world: shared, sheet, affine: sheet === 0 ? SH_NO_PAPER : shSheetAffine(program, sheet), frame: SH_SHEET_SIZE };
        if (isShByRoom(shared)) return indoorFloors(floor, found, shared.kind === 'grounds' ? each => [each, ...besides(found, each)] : doorsAway(found, shared, maps));
        const streets = isShStreets(shared) ? streetsPlacing(all.filter(each => each.sheets.has(sheet))) : undefined;
        const drawn = all.flatMap((each): ShDrawnSquare[] => {
            const { square, placing } = each;
            const isBehind = streets ? !shIsOneFrame(placing, streets) : placing.isByDoor;
            const isYard = each.sheets.size === 0 ? each.places.size > 0 : each.sheets.has(sheet) && (isBehind || each.sheets.size > MOST_SHEETS_SHOWN);
            if (!isYard && !each.sheets.has(sheet)) return [];
            return [{ square, cell: shSquareId(square), placing, places: [...each.places], yard: isYard ? reached(each, f => besides(found, f)).map(f => f.square) : null }];
        });
        return [{ ...floor, squares: drawn }];
    });
}
