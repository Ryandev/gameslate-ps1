import { guardNotNull } from '@gameslate/sdk';
import { CONSTANTS } from '../decomp-addresses.js';
import { shSheetFinder, type ShMaps } from '../map-sheets.js';
import type { ShPoint } from '../map-tables.js';
import type { ShPlace } from '../places.js';
import { shSheetsOf } from '../sheet-numbers.js';
import { SH_SHEET_SIZE } from '../sheets/marks.js';
import type { ShProgram } from '../sheets/program.js';
import { shSquareId, type ShSquare } from './block-sets.js';
import { SH_NO_PAPER, shAsOnDisc, shIsOneFrame, shPlacer, shSheetAffine, shSquareOf, type ShAffine, type ShPlacing } from './placing.js';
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
    /** Behind the streets, or on no sheet the doors settle: drawn only while he is in it, or in a square of the same yard. */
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
    sheet?: number;
}

const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The squares he can walk into from one: next to it on the disc, and still next to it on the floor. */
const besides = (squares: ReadonlyMap<string, Found>, { square, placing }: Found): Found[] =>
    BESIDE.flatMap(([x, z]) => {
        const next = squares.get(shSquareId({ x: square.x + x, z: square.z + z }));
        return next && shIsOneFrame(next.placing, placing) ? [next] : [];
    });

/** Every spot of a map that its own doors and events name, and where the other maps' doors lead to in it. */
function spotsIn(maps: ShMaps, map: number): ShPoint[] {
    const own = (maps.get(map) ?? []).flatMap(({ at, to, state }) => [at, state === CONSTANTS.SysState_LoadRoom ? to : null]);
    const into = [...maps].flatMap(([from, events]) => (from === map ? [] : events.filter(e => e.state === CONSTANTS.SysState_LoadOverlay && e.toMap === map).map(e => e.to)));
    /* the first point of a list is often nowhere at all */
    return [...own, ...into].filter(spot => spot !== null).filter(({ x, z }) => x !== 0 || z !== 0);
}

function findSquares(shared: ShSharedWorld, squares: readonly ShSquare[], program: ShProgram, maps: ShMaps): ReadonlyMap<string, Found> {
    const all = shMapsOf(shared);
    const together = all.map(m => m.map);
    const sheetAt = shSheetFinder(maps);
    const found = new Map<string, Found>();
    for (const { map, place } of all) {
        const placer = hasShPaper(shared) ? shPlacer(program, { map, together, events: maps.get(map) ?? [] }) : shAsOnDisc;
        for (const square of squares) {
            const placing = placer(square);
            if (placing && !found.has(shSquareId(square))) found.set(shSquareId(square), { square, placing, places: new Set<ShPlace>() });
        }
        for (const spot of spotsIn(maps, map)) {
            const here = found.get(shSquareId(shSquareOf(spot)));
            if (!here) continue;
            here.places.add(place);
            here.sheet ??= sheetAt(map, spot);
        }
    }
    return found;
}

/** What he walks on into is on the same sheet. */
function spread(squares: ReadonlyMap<string, Found>): void {
    const todo = [...squares.values()].filter(s => s.sheet !== undefined);
    for (let next = todo.shift(); next; next = todo.shift()) {
        const { sheet } = next;
        for (const beside of besides(squares, next)) {
            if (beside.sheet !== undefined) continue;
            beside.sheet = sheet;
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
    if (others.length === 0) for (const square of found.values()) square.sheet ??= only;
    else spread(found);
    const all = [...found.values()];
    return sheets.flatMap(sheet => {
        const floor = { world: shared, sheet, affine: sheet === 0 ? SH_NO_PAPER : shSheetAffine(program, sheet), frame: SH_SHEET_SIZE };
        if (isShByRoom(shared)) return indoorFloors(floor, found, shared.kind === 'grounds' ? each => [each, ...besides(found, each)] : doorsAway(found, shared, maps));
        const streets = isShStreets(shared) ? streetsPlacing(all.filter(each => each.sheet === sheet)) : undefined;
        const drawn = all.flatMap((each): ShDrawnSquare[] => {
            const { square, placing } = each;
            const isBehind = streets ? !shIsOneFrame(placing, streets) : placing.isByDoor;
            const isYard = each.sheet === undefined ? each.places.size > 0 : each.sheet === sheet && isBehind;
            if (!isYard && each.sheet !== sheet) return [];
            return [{ square, cell: shSquareId(square), placing, places: [...each.places], yard: isYard ? reached(each, f => besides(found, f)).map(f => f.square) : null }];
        });
        return [{ ...floor, squares: drawn }];
    });
}
