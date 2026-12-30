import { extent, guardNotNull, type Condition, type LocationMeta, type MapLandmark, type MapLayer } from '@gameslate/sdk';
import { re2ExploredOf, re2IsHalves, RE2_LOOKS, RE2_NARROWED, re2RoomsDrawn, type Re2Drawn, type Re2MapRaw } from './map-rules.js';
import type { Re2Page } from './pages.js';
import { RE2_PLACES as PLACES, type Re2PageName } from './place-names.js';
import { isMarked, type Re2Raw } from './raw.js';
import { re2NearestTo, type Re2Floors } from './sheets.js';

/*
 * The game's areas as the Map's places, and its pages as their floors. The state's position is already a place on
 * the page, in the 320 by 240 the game draws it in, so a floor only moves it by where the area is cut from.
 *
 * Each room is a cell for each look the game may give it, and only the one it has now is drawn. A room neither been in
 * nor on a map that is held is nothing at all, below spoiler level Everything.
 */

export type Re2Place = keyof typeof PLACES;
export const isRe2Place = (id: string): id is Re2Place => Object.hasOwn(PLACES, id);
export const RE2_PLACE_IDS: readonly Re2Place[] = Object.keys(PLACES).filter(isRe2Place);
const pagesOf = (place: Re2Place): readonly Re2PageName[] => PLACES[place].pages;
export const re2PlaceName = (place: Re2Place): string => PLACES[place].name;
export const re2FloorsIn = (place: Re2Place): readonly number[] => pagesOf(place).map(p => p.floor);

const PLACE_OF: ReadonlyMap<number, Re2Place> = new Map(RE2_PLACE_IDS.flatMap(place => pagesOf(place).map(p => [p.floor, place] as const)));
/** The one room upstairs in the station that has no piece on any page: the game turns to the streets' first page for it. */
const NO_PIECE = { stage: 0, room: 0x1c, place: 'police-station' } as const;

/** The place a page is in. Every one of the game's is in one (`places.test.ts`). */
export function re2PlaceOfFloor(floor: number): Re2Place {
    const place = PLACE_OF.get(floor);
    guardNotNull(place, `page ${floor} is in no place`);
    return place;
}

/** The place the player is in. */
export function re2PlaceOf({ stage, room }: Pick<Re2Raw, 'stage' | 'room'>, { floor }: Re2Page): Re2Place {
    if (stage === NO_PIECE.stage && room === NO_PIECE.room) return NO_PIECE.place;
    return re2PlaceOfFloor(floor);
}

export const re2FloorId = (floor: number): string => `page-${floor}`;

/* the state's flags: a floor the game would turn to, a room it draws, the look it has, and a room's whole width */
export const re2FloorFlag = (floor: number): string => `page_${floor}`;
export const re2ShownFlag = (floor: number, piece: number): string => `room_${floor}_${piece}`;
const lookName = ({ look, isSecond }: Re2Drawn): string => `${look}${isSecond ? 'b' : ''}`;
/** The player has been in the room. */
export const re2BeenFlag = (floor: number, piece: number): string => `${re2ShownFlag(floor, piece)}_been`;
/** The player is in the room now. */
export const re2HereFlag = (floor: number, piece: number): string => `${re2ShownFlag(floor, piece)}_here`;
export const re2LookFlag = (floor: number, piece: number, drawn: Re2Drawn): string => `${re2ShownFlag(floor, piece)}_${lookName(drawn)}`;
export const RE2_WHOLE_FLAG = `${re2ShownFlag(RE2_NARROWED.floor, RE2_NARROWED.piece)}_whole`;

/** What the Map draws now, by the game's own rule. A look a room hasn't got is left out: the Map draws only what is told. */
export function re2MapFlags(raw: Re2MapRaw & Pick<Re2Raw, 'floorsSeen'>, floors: Re2Floors, page: Re2Page): Record<string, boolean> {
    const explored = re2ExploredOf(raw);
    return Object.fromEntries([
        ...floors.map((_, floor) => [re2FloorFlag(floor), isMarked(raw.floorsSeen, floor)] as const),
        ...re2RoomsDrawn(floors, page, explored).flatMap((rooms, floor) => rooms.flatMap(({ isShown, drawn }, i) => [
            [re2ShownFlag(floor, i), isShown] as const,
            [re2BeenFlag(floor, i), explored.hasSeen(floors[floor]?.pieces[i]?.mark ?? NaN)] as const,
            [re2HereFlag(floor, i), floor === page.floor && i === page.piece] as const,
            ...(drawn === null ? [] : [[re2LookFlag(floor, i, drawn), true] as const]),
        ])),
        [RE2_WHOLE_FLAG, !explored.isScenarioB] as const,
    ]);
}

/** A cell of a drawing: a room in one look. `isRest` is the part of the narrowed room that only scenario A has. */
export interface Re2Cell {
    readonly id: string;
    readonly drawn: Re2Drawn;
    readonly isRest: boolean;
}

const { outline, been, here, changedOutline, changedBeen, changedHere, otherHalf, otherHalfHere } = RE2_LOOKS;
const only = (...looks: readonly Re2Drawn['look'][]): Re2Drawn[] => looks.map(look => ({ look, isSecond: false }));
const both = (looks: readonly Re2Drawn[]): Re2Drawn[] => looks.flatMap(({ look }) => [{ look, isSecond: false }, { look, isSecond: true }]);
/* a room has its changed looks even if this disc's story never changes it: the other disc's changes two that this one's doesn't */
const looksOf = (floor: number, index: number): Re2Drawn[] =>
    re2IsHalves(floor, index)
        ? [...only(outline, here), ...both(only(been, changedBeen, otherHalf, otherHalfHere))]
        : only(outline, been, here, changedOutline, changedBeen, changedHere);

/** The cells of one room on a page: one for each look the game may give it. */
export function re2CellsOf(floor: number, index: number): Re2Cell[] {
    const isNarrowed = floor === RE2_NARROWED.floor && index === RE2_NARROWED.piece;
    return looksOf(floor, index).flatMap(drawn => {
        const id = `room-${index}-${lookName(drawn)}`;
        return [{ id, drawn, isRest: false }, ...(isNarrowed ? [{ id: `${id}-rest`, drawn, isRest: true }] : [])];
    });
}

/** The room itself, for what is in it: no drawing has this cell, and a pin in it is kept back as the room is. */
export const re2RoomCell = (piece: number): string => `room-${piece}`;
/** Its locked doors, which the game marks on a room it draws only in outline too. */
export const re2DoorsCell = (piece: number): string => `doors-${piece}`;

/** Where Next's own mark in it is drawn: with the room, or where no room that the mark could wait in is. */
export const re2GoalCell = (piece: number): string => `goals-${piece}`;
const goalShown = (floor: number, piece: number, floors: Re2Floors): Condition => {
    const shown: Condition = { flag: re2ShownFlag(floor, piece) };
    const others = re2NearestTo({ floor, piece }, floors).map((p): Condition => ({ flag: re2ShownFlag(p.floor, p.piece) }));
    /* the only room of a page has nowhere else for it to wait */
    return { any: [shown, others.length > 0 ? { not: { any: others } } : { not: shown }] };
};

/** Where on the screen an area's pages are drawn, all of them cut alike so that a floor lies over the one below. */
export interface Re2Cut {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}
const MARGIN = 8;
export function re2CutOf(place: Re2Place, floors: Re2Floors): Re2Cut {
    const pieces = re2FloorsIn(place).flatMap(floor => floors[floor]?.pieces ?? []);
    const across = extent(pieces.flatMap(p => [p.x, p.x + p.width]), `the rooms of ${place}`);
    const down = extent(pieces.flatMap(p => [p.y, p.y + p.height]), `the rooms of ${place}`);
    return { x: across.min - MARGIN, y: down.min - MARGIN, width: across.max - across.min + 2 * MARGIN, height: down.max - down.min + 2 * MARGIN };
}

function layerOf({ floor, name }: Re2PageName, floors: Re2Floors, cut: Re2Cut, pins: readonly MapLandmark[]): MapLayer {
    const pieces = floors[floor]?.pieces ?? [];
    const goals = pieces.map((_, i): [string, Condition] => [re2GoalCell(i), goalShown(floor, i, floors)]);
    const cells = pieces.flatMap((_, i) => re2CellsOf(floor, i).map(cell => ({ ...cell, i })));
    const looks = cells.map(({ id, drawn, isRest, i }): [string, Condition] => [
        id,
        isRest ? { all: [{ flag: re2LookFlag(floor, i, drawn) }, { flag: RE2_WHOLE_FLAG }] } : { flag: re2LookFlag(floor, i, drawn) },
    ]);
    const corners = [[0, 0], [cut.width, 0], [0, cut.height]] as const;
    return {
        id: re2FloorId(floor),
        name,
        priority: 1,
        rooms: [floor],
        svg: `maps/${re2FloorId(floor)}.svg`,
        affine: [1, 0, -cut.x, 0, 1, -cut.y],
        headingOffsetDeg: 0,
        headingSign: 1,
        revealWhen: { flag: re2FloorFlag(floor) },
        exploredWhen: Object.fromEntries([
            ...pieces.flatMap((_, i): [string, Condition][] => [[re2RoomCell(i), { flag: re2BeenFlag(floor, i) }], [re2DoorsCell(i), { flag: re2ShownFlag(floor, i) }]]),
            ...goals,
        ]),
        secretWhen: Object.fromEntries([
            ...[...cells, ...pieces.flatMap((_, i) => [re2RoomCell(i), re2DoorsCell(i)].map(id => ({ id, i })))].map(({ id, i }): [string, Condition] => [id, { flag: re2ShownFlag(floor, i) }]),
            ...goals,
        ]),
        drawnWhen: Object.fromEntries(looks),
        landmarks: [
            ...corners.map(([x, y], i): MapLandmark => ({ id: `corner_${floor}_${i}`, label: 'Map corner', world: [cut.x + x, 0, cut.y + y], kind: 'calibration' })),
            ...pins,
        ],
    };
}

export function re2Location(place: Re2Place, floors: Re2Floors, pinsOn: (floor: number) => readonly MapLandmark[]): LocationMeta {
    const cut = re2CutOf(place, floors);
    return {
        name: re2PlaceName(place),
        reachedWhen: { any: re2FloorsIn(place).map(floor => ({ flag: re2FloorFlag(floor) })) },
        map: { viewBox: [cut.width, cut.height], hysteresisMs: 0, layers: pagesOf(place).map(page => layerOf(page, floors, cut, pinsOn(page.floor))) },
    };
}
