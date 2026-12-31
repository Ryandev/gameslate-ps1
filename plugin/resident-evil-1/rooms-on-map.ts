import { RE2_FLOOR_AT, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3PlanOf, type Re3Spot } from '../resident-evil-3/room-plan.js';
import { isInRe3Shape } from '../resident-evil-3/room-shapes.js';
import { re3InDots, RE3_UNITS_A_DOT, type Re3Laid } from '../resident-evil-3/sheets.js';
import { re1PlaceKey, type Re1Boxes } from './map-pictures.js';
import type { Re1DiscRoom, Re1PlacedDoor } from './rooms-disc.js';
import { re1FloorOf, type Re1Place } from './rooms-named.js';
import { re1IsBeside, re1LaidOut, type Re1Laid, type Re1Link } from './rooms-laid.js';

/*
 * The rooms of a floor as they are, laid out by their doors. A room has a file for each of the two who are played, for the return and for
 * the Arrange game: its walls are taken from the first there is, and where the player comes in from all of them.
 */

export interface Re1Disc {
    readonly rooms: readonly Re1DiscRoom[];
    readonly boxes: Re1Boxes;
}
/** A door used from less than this is for a scene, and a thing with no more is brought by one. */
export const RE1_LEAST_REACH = 100;
/** The player stands about this many dots into a room on either side of a door, and a door's own mark is in its wall. */
const THROUGH_A_WALL = 3;
const FROM_THE_DOOR = 2;
/** Further inside a wall than this nobody comes in. */
const WELL_INSIDE = 250;
/** The two marks of one door are no further than this, in the room's units, from where it lets the player in. */
const SAME_DOOR = 4000;

export const re1IsSame = (a: Re1Place, b: Re1Place): boolean => a.sheet === b.sheet && a.place === b.place;
export const re1IsUsed = ({ width, depth }: Pick<Re1PlacedDoor, 'width' | 'depth'>): boolean => Math.min(width, depth) >= RE1_LEAST_REACH;

/** A spot of a room in dots, from its own nought. */
export const re1InDots = (x: number, z: number): readonly [x: number, y: number] => re3InDots({ moved: 0 }, x, z);
const OWN: Re3Laid = { toSheet: re1InDots, toRoom: (x, y) => [x * RE3_UNITS_A_DOT, 0 - y * RE3_UNITS_A_DOT] };

/** A scene that carries the player off gives no spot. */
const isNowhere = ({ arrives: { x, z } }: Re1PlacedDoor): boolean => x === 0 && z === 0;

/** The place's first file: the ordinary game's before the Arrange one's. */
export const re1FirstOf = (disc: Re1Disc, place: Re1Place): Re1DiscRoom | undefined => disc.rooms.find(r => re1IsSame(r, place));

function doorsOf(disc: Re1Disc, place: Re1Place): Re1PlacedDoor[] {
    const all = disc.rooms.filter(r => re1IsSame(r, place)).flatMap(r => r.doors.filter(re1IsUsed));
    return all.filter((d, i) => all.findIndex(o => o.x === d.x && o.z === d.z && re1IsSame(o.to, d.to)) === i);
}

/** The room on its own, or null when none of its floor is found. */
export function re1PlanOf(disc: Re1Disc, place: Re1Place): Re2Plan | null {
    const room = re1FirstOf(disc, place);
    if (!room) return null;
    const onFloor = ({ x, z }: { readonly x: number; readonly z: number }): Re3Spot => ({ x, y: 0, z });
    const into = disc.rooms.flatMap(r => r.doors.filter(d => re1IsSame(d.to, place) && !isNowhere(d)).map(d => onFloor(d.arrives)));
    /* a room of the return has doors that lead to where no floor is: were the walls there gone, all of it would be */
    const isInWall = ({ x, z }: Re3Spot): boolean => room.shapes.some(s => s.isWall && isInRe3Shape(s, x, z, WELL_INSIDE));
    const arrivals = into.filter((a, i) => !isInWall(a) && into.findIndex(b => a.x === b.x && a.z === b.z) === i);
    const uses = [...room.spots, ...room.things].filter(re1IsUsed).map(onFloor);
    const plan = re3PlanOf({ shapes: room.shapes, starts: arrivals.length > 0 ? arrivals : room.doors.map(onFloor), uses, ways: doorsOf(disc, place), laid: OWN, isHere: () => true });
    return plan?.squares.some(s => s >= RE2_FLOOR_AT) ? plan : null;
}

/** By a quarter turn from looking along x: which way on the page that is. */
const TURN = 4096;
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

function linksOf(disc: Re1Disc, places: readonly Re1Place[]): Re1Link[] {
    return places.flatMap(from => doorsOf(disc, from).flatMap((door): Re1Link[] => {
        const { to, arrives } = door;
        if (re1IsSame(from, to) || isNowhere(door) || !places.some(p => re1IsSame(p, to)) || !re1IsBeside(disc.boxes, from, to)) return [];
        const away = (back: Re1PlacedDoor): number => Math.hypot(back.x - arrives.x, back.z - arrives.z);
        const back = doorsOf(disc, to).filter(d => re1IsSame(d.to, from) && away(d) < SAME_DOOR).reduce<Re1PlacedDoor | null>((best, d) => (best && away(best) <= away(d) ? best : d), null);
        const [stepX, stepY] = STEPS[Math.round((arrives.facing * STEPS.length) / TURN) % STEPS.length] ?? STEPS[0];
        const far = back ? THROUGH_A_WALL : THROUGH_A_WALL + FROM_THE_DOOR;
        const [[outX, outY], [inX, inY]] = [re1InDots(door.x, door.z), back ? re1InDots(back.x, back.z) : re1InDots(arrives.x, arrives.z)];
        return [{ from: re1PlaceKey(from), to: re1PlaceKey(to), dx: outX + stepX * far - inX, dy: outY + stepY * far - inY }];
    }));
}

export interface Re1PlacedRoom {
    readonly place: number;
    readonly plan: Re2Plan;
    /** Where the room's own nought is, in dots of its floor. */
    readonly at: readonly [x: number, y: number];
}
/** Every room of a floor that has ground to be drawn. */
export function re1RoomsOn(disc: Re1Disc, sheet: number, floor: number): Re1PlacedRoom[] {
    const all = disc.rooms.filter(r => r.sheet === sheet && re1FloorOf(sheet, r.place) === floor);
    const places = [...new Set(all.map(r => r.place))].sort((a, b) => a - b).flatMap(place => {
        const plan = re1PlanOf(disc, { sheet, place });
        return plan ? [{ sheet, place, plan, key: re1PlaceKey({ sheet, place }) }] : [];
    });
    const laid: Re1Laid = re1LaidOut(places, linksOf(disc, places), disc.boxes);
    return places.map(({ place, plan, key }) => {
        const at = laid.get(key) ?? [0, 0];
        return { place, at, plan: { ...plan, x: plan.x + at[0], y: plan.y + at[1] } };
    });
}
