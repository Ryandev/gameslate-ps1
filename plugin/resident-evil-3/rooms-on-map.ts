import { RE2_FLOOR_AT, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3PlaceOf, type Re3Place, type Re3RoomId } from './program.js';
import { re3PlanOf, type Re3RealRoom, type Re3Spot } from './room-plan.js';
import { RE3_STOREY } from './room-shapes.js';
import type { Re3Disc, Re3DiscRoom } from './rooms-disc.js';
import type { Re3Door } from './scripts.js';
import { re3LaidAt } from './sheets.js';

/*
 * The rooms of a sheet: each place's own room, and the ways between them. Of the rooms that share a place, as one does with itself later in
 * the story, the place's own number is drawn, or the first that is sent there.
 */

/** The two sides of a door are no further apart than this, in dots of the sheet: one that is further is used from a spot a scene puts the player at. */
export const RE3_DOOR_APART = 8;
/** A door used from less than this is for a scene. */
const LEAST_REACH = 100;
/** A room has no more storeys than this. */
const MOST_LEVEL = 16;

export interface Re3PlacedRoom {
    readonly place: Re3Place;
    readonly room: Re3DiscRoom;
    readonly plan: Re2Plan;
}

const isSame = (a: Re3RoomId, b: Re3RoomId): boolean => a.stage === b.stage && a.room === b.room;
const isSamePlace = (a: Re3Place, b: Re3Place): boolean => a.sheet === b.sheet && a.place === b.place;
export const re3NameOf = ({ stage, room }: Re3RoomId): string => `${stage + 1}${room.toString(16).toUpperCase().padStart(2, '0')}`;

type Dot = readonly [x: number, y: number];
export function re3DotOf({ places, sheets }: Re3Disc, room: Re3RoomId, { x, z }: { readonly x: number; readonly z: number }): { readonly place: Re3Place; readonly dot: Dot } | null {
    const place = re3PlaceOf(places, room, x);
    const laid = re3LaidAt(sheets, place);
    return laid && { place, dot: laid.toSheet(x, z) };
}

/** How far the spot a door is used from is from where it lets the player in, in dots; null when they are not on one sheet. */
export function re3ApartOf(disc: Re3Disc, room: Re3RoomId, door: Re3Door): number | null {
    const [here, there] = [re3DotOf(disc, room, door), re3DotOf(disc, door.to, door.arrives)];
    return here && there && here.place.sheet === there.place.sheet ? Math.hypot(here.dot[0] - there.dot[0], here.dot[1] - there.dot[1]) : null;
}

const isUsedThere = (disc: Re3Disc, room: Re3RoomId, door: Re3Door): boolean => door.reach >= LEAST_REACH && (re3ApartOf(disc, room, door) ?? 0) <= RE3_DOOR_APART;

/** Where the player stands at each way between a room and another place: at its door, or where the other room's door lets them in. */
function waysOf(disc: Re3Disc, room: Re3DiscRoom): Pick<Re3Spot, 'x' | 'z'>[] {
    const leadsAway = (from: Re3RoomId, door: Re3Door): boolean => {
        const [here, there] = [re3DotOf(disc, from, door), re3DotOf(disc, door.to, door.arrives)];
        return here !== null && there !== null && !isSamePlace(here.place, there.place);
    };
    const out = room.doors.filter(d => leadsAway(room, d));
    const there = out.filter(d => isUsedThere(disc, room, d));
    const back = disc.rooms.filter(r => !there.some(d => isSame(d.to, r))).flatMap(r => r.doors.filter(d => isSame(d.to, room) && leadsAway(r, d) && isUsedThere(disc, r, d)).map(d => d.arrives));
    return [...there, ...back];
}

/** A scene that carries the player off gives no spot: where it leaves them is in the scene. */
const isNowhere = ({ x, y, z }: Re3Spot): boolean => x === 0 && y === 0 && z === 0;

function realRoomOf(disc: Re3Disc, room: Re3DiscRoom, place: Re3Place): Re3RealRoom | null {
    const laid = re3LaidAt(disc.sheets, place);
    if (!laid) return null;
    const arrivals = disc.rooms.flatMap(r => r.doors.filter(d => isSame(d.to, room) && !isNowhere(d.arrives)).map(d => d.arrives));
    const uses = room.uses.filter(u => u.reach >= LEAST_REACH && u.level <= MOST_LEVEL).map(({ x, z, level }) => ({ x, z, y: -RE3_STOREY * level }));
    const starts = arrivals.length > 0 ? arrivals : room.doors.map(({ x, z, level }) => ({ x, z, y: -RE3_STOREY * level }));
    return { shapes: room.shapes, starts, uses, ways: waysOf(disc, room), laid, isHere: x => isSamePlace(re3PlaceOf(disc.places, room, x), place) };
}

const hasFloor = (plan: Re2Plan): boolean => plan.squares.some(s => s >= RE2_FLOOR_AT);

/** Every place of a sheet that has a room, with the room as it is. A place whose rooms have no floor to be found is left out. */
export function re3RoomsOnSheet(disc: Re3Disc, sheet: number): Re3PlacedRoom[] {
    const sent = disc.rooms.flatMap(room => {
        const whole = re3PlaceOf(disc.places, room, -Infinity);
        const halves = disc.places.halves.filter(h => isSame(h.room, room)).map(h => re3PlaceOf(disc.places, room, h.from));
        return [whole, ...halves].filter(p => p.sheet === sheet).map(place => ({ place, room, isOwn: place.moved === 0 && room.stage === place.sheet && room.room === place.place }));
    });
    const places = [...new Set(sent.map(s => s.place.place))].sort((a, b) => a - b);
    return places.flatMap((place): Re3PlacedRoom[] => {
        for (const one of sent.filter(s => s.place.place === place).sort((a, b) => Number(b.isOwn) - Number(a.isOwn))) {
            const real = realRoomOf(disc, one.room, one.place);
            const plan = real && re3PlanOf(real);
            if (plan && hasFloor(plan)) return [{ place: one.place, room: one.room, plan }];
        }
        return [];
    });
}
