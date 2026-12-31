import { extent, type Condition, type LocationMeta, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { re2BoundsOf, type RoomCell } from '../resident-evil-2/room-drawings.js';
import type { Re2PlacedPlan } from '../resident-evil-2/room-joins.js';
import { RE2_SQUARES } from '../resident-evil-2/room-plan.js';
import type { Re2Cut } from '../resident-evil-2/places.js';
import { RE3_PLACES as PLACES, type Re3PageName } from './place-names.js';
import { re3ShiftOf, type Re3Sheets } from './sheets.js';

/*
 * The game's areas as the Map's places, and the pages of its map as their floors. A spot is a dot of the sheet. A room has a cell for each
 * way it is drawn: known of, been in, and with the player in it.
 */

export type Re3Area = keyof typeof PLACES;
export const isRe3Area = (id: string): id is Re3Area => Object.hasOwn(PLACES, id);
export const RE3_AREAS: readonly Re3Area[] = Object.keys(PLACES).filter(isRe3Area);
export const re3PagesOf = (area: Re3Area): readonly Re3PageName[] => PLACES[area].pages;

/** The area a page is in; none for a sheet the story hasn't. */
export const re3AreaOf = (sheet: number, floor: number): Re3Area | undefined => RE3_AREAS.find(area => re3PagesOf(area).some(p => p.sheet === sheet && p.floor === floor));

type Page = Pick<Re3PageName, 'sheet' | 'floor'>;
export const re3PageId = ({ sheet, floor }: Page): string => `page-${sheet}-${floor}`;

/* the state's flags: a room the Map may draw, one the player has been in, and the one they are in */
export const re3ShownFlag = (sheet: number, place: number): string => `room_${sheet}_${place}`;
export const re3BeenFlag = (sheet: number, place: number): string => `${re3ShownFlag(sheet, place)}_been`;
export const re3HereFlag = (sheet: number, place: number): string => `${re3ShownFlag(sheet, place)}_here`;

/** Whether any room of an area has been drawn: the app names the area from then on, before its map is built too. */
export const re3AreaFlag = (area: string): string => `area_${area}`;

/** Carried or in the item box: a page asks this of a thing that is put away as often as it is carried. */
export const re3HaveFlag = (item: string): string => `have_${item}`;

export const re3CellsOf = (place: number): RoomCell[] => (['outline', 'been', 'here'] as const).map(ink => ({ id: `room-${place}-${ink}`, ink }));
function whenOf({ ink }: RoomCell, sheet: number, place: number): Condition {
    const [shown, been, here] = [re3ShownFlag, re3BeenFlag, re3HereFlag].map((flag): Condition => ({ flag: flag(sheet, place) }));
    if (!shown || !been || !here) return { any: [] };
    if (ink === 'here') return here;
    return ink === 'been' ? { all: [been, { not: here }] } : { all: [shown, { not: been }, { not: here }] };
}

/** The room itself, for what is in it: no drawing has this cell, and a pin in it is kept back as the room is. */
export const re3RoomCell = (place: number): string => `room-${place}`;
/** Its locked doors, which are marked on a room that is drawn only in outline too. */
export const re3DoorsCell = (place: number): string => `doors-${place}`;

/** Where Next's own mark in it is drawn: with the room, or where no room that the mark could wait in is. */
export const re3GoalCell = (place: number): string => `goals-${place}`;

export interface Re3Page extends Re3PageName {
    readonly plans: readonly Re2PlacedPlan[];
}

const MARGIN = 8;
/** The part of the sheet that is drawn: every page of an area is cut alike, so that a floor lies over the one below. */
export function re3CutOf(pages: readonly Re3Page[]): Re2Cut {
    const rooms = pages.flatMap(p => p.plans.map(({ plan }) => re2BoundsOf(plan)));
    const [across, down] = [extent(rooms.flatMap(r => [r.x, r.x + r.width]), 'the rooms of an area'), extent(rooms.flatMap(r => [r.y, r.y + r.height]), 'the rooms of an area')];
    return { x: across.min - MARGIN, y: down.min - MARGIN, width: across.max - across.min + 2 * MARGIN, height: down.max - down.min + 2 * MARGIN };
}

/** The rooms of a page that Next's mark may wait in for one on it: enough for nearly every step, and each is one more pin to weigh. */
const NEAREST = 8;
export function re3NearestTo({ plans }: Re3Page, place: number): number[] {
    const middleOf = ({ plan }: Re2PlacedPlan): readonly [x: number, y: number] => [plan.x + plan.across / RE2_SQUARES / 2, plan.y + plan.down / RE2_SQUARES / 2];
    const goal = plans.find(p => p.piece === place);
    if (!goal) return [];
    const [x, y] = middleOf(goal);
    const away = (plan: Re2PlacedPlan): number => Math.hypot(middleOf(plan)[0] - x, middleOf(plan)[1] - y);
    return plans.filter(p => p !== goal).sort((a, b) => away(a) - away(b)).slice(0, NEAREST).map(p => p.piece);
}

function goalShown(page: Re3Page, place: number): Condition {
    const shown: Condition = { flag: re3ShownFlag(page.sheet, place) };
    const others = re3NearestTo(page, place).map((other): Condition => ({ flag: re3ShownFlag(page.sheet, other) }));
    /* the only room of a page has nowhere else for it to wait */
    return { any: [shown, others.length > 0 ? { not: { any: others } } : { not: shown }] };
}

const anyShown = ({ sheet, plans }: Re3Page): Condition => ({ any: plans.map(p => ({ flag: re3ShownFlag(sheet, p.piece) })) });

/** How far each room of a floor is moved, by the number the state tells the player's room with. */
export type Re3Shifts = Readonly<Record<string, readonly [x: number, y: number]>>;

/** A page as a floor of the Map: the first Resident Evil's are told the same way. */
export function re3LayerOf(page: Re3Page, cut: Re2Cut, pins: readonly MapLandmark[], shifts: Re3Shifts): MapLayer {
    const id = re3PageId(page);
    const cells = page.plans.flatMap(({ piece }) => re3CellsOf(piece).map(cell => ({ cell, piece })));
    const goals = page.plans.map(({ piece }): [string, Condition] => [re3GoalCell(piece), goalShown(page, piece)]);
    const corners = [[0, 0], [cut.width, 0], [0, cut.height]] as const;
    return {
        id,
        name: page.name,
        priority: 1,
        rooms: page.plans.map(p => re3RoomNumber(page.sheet, p.piece)),
        roomShift: Object.fromEntries(Object.entries(shifts).map(([room, [x, y]]) => [room, [x, y]])),
        svg: `maps/${id}.svg`,
        affine: [1, 0, -cut.x, 0, 1, -cut.y],
        headingOffsetDeg: 0,
        headingSign: 1,
        revealWhen: anyShown(page),
        exploredWhen: Object.fromEntries([
            ...page.plans.flatMap(({ piece }): [string, Condition][] => [[re3RoomCell(piece), { flag: re3BeenFlag(page.sheet, piece) }], [re3DoorsCell(piece), { flag: re3ShownFlag(page.sheet, piece) }]]),
            ...goals,
        ]),
        secretWhen: Object.fromEntries([
            ...[...cells.map(({ cell, piece }) => ({ id: cell.id, piece })), ...page.plans.flatMap(({ piece }) => [re3RoomCell(piece), re3DoorsCell(piece)].map(id => ({ id, piece })))]
                .map(({ id, piece }): [string, Condition] => [id, { flag: re3ShownFlag(page.sheet, piece) }]),
            ...goals,
        ]),
        drawnWhen: Object.fromEntries(cells.map(({ cell, piece }): [string, Condition] => [cell.id, whenOf(cell, page.sheet, piece)])),
        landmarks: [
            ...corners.map(([x, y], i): MapLandmark => ({ id: `corner_${page.sheet}_${page.floor}_${i}`, label: 'Map corner', world: [cut.x + x, 0, cut.y + y], kind: 'calibration' })),
            ...pins,
        ],
    };
}

/** The number a place of a sheet has as the state's room. */
const PLACES_A_SHEET = 0x100;
export const re3RoomNumber = (sheet: number, place: number): number => sheet * PLACES_A_SHEET + place;

/**
 * Where each room of a floor lies on it: what the app adds to a spot told within the room, by the state's room. In a room without one it
 * draws no player.
 */
export const re3ShiftsOn = (sheets: Re3Sheets, { sheet, plans }: Pick<Re3Page, 'sheet' | 'plans'>): Re3Shifts =>
    Object.fromEntries(plans.flatMap(({ piece }) => {
        const shift = re3ShiftOf(sheets, { sheet, place: piece });
        return shift ? [[String(re3RoomNumber(sheet, piece)), shift] as const] : [];
    }));

export function re3Location(area: Re3Area, pages: readonly Re3Page[], cut: Re2Cut, on: { readonly pins: (page: Re3Page) => readonly MapLandmark[]; readonly shifts: (page: Re3Page) => Re3Shifts }): LocationMeta {
    return {
        name: PLACES[area].name,
        reachedWhen: { flag: re3AreaFlag(area) },
        map: { viewBox: [cut.width, cut.height], hysteresisMs: 0, layers: pages.map(page => re3LayerOf(page, cut, on.pins(page), on.shifts(page))) },
    };
}
