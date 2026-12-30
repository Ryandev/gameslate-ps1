import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMaps } from '../map-sheets.js';
import type { ShPoint } from '../map-tables.js';
import { SH_PLACED_MAPS } from '../places.js';
import { shSquareId, type ShSquare, type ShWorld } from './block-sets.js';
import type { ShDrawnSquare, ShWorldFloor } from './floors.js';
import { SH_NO_PAPER, shPlaced, shRoomPlacer, shSquareOf, type ShPlacing } from './placing.js';
import { shMapsOf, type ShSharedWorld } from './worlds.js';

/*
 * Rooms that can't be laid out: the doors of the last part of the game lead where they couldn't, on purpose, and it has
 * no paper map to say where anything is. So each room is drawn in the middle of the floor with the rooms a door
 * away round it, and only that of the room he is in is ever shown. A room is drawn once for itself, and once more
 * beside each room it has a door to.
 */
const QUARTERS = 4;
const HALF_TURN_DEG = 180;
const QUARTER_DEG = 90;

export interface ShRoomDoor {
    readonly from: ShPoint;
    readonly to: ShPoint;
}

const isSamePoint = (a: ShPoint, b: ShPoint): boolean => a.x === b.x && a.z === b.z;

/** The doors between two rooms that he can go through both ways: only at those does the disc say which way each room is turned. */
export function shRoomDoors(world: ShSharedWorld, maps: ShMaps): ShRoomDoor[] {
    const ways = shMapsOf(world).flatMap(({ map }) => (maps.get(map) ?? []).flatMap(({ at, to, state }) => (state === CONSTANTS.SysState_LoadRoom && at && to ? [{ from: at, to }] : [])));
    const isBack = (way: ShRoomDoor, back: ShRoomDoor): boolean => isSamePoint(way.from, back.to) && isSamePoint(way.to, back.from);
    const between = ways.filter(({ from, to }) => shSquareId(shSquareOf(from)) !== shSquareId(shSquareOf(to)));
    return between.filter((way, i) => ways.some(back => isBack(way, back)) && between.findIndex(other => isSamePoint(other.from, way.from) && isSamePoint(other.to, way.to)) === i);
}

/** The next room beside this one: it goes on through the door the way he was going, and the two sides of the door are one spot. */
export function shBesideRoom({ from, to }: ShRoomDoor, room: ShPlacing): ShPlacing {
    const turn = Math.round((from.facingDeg + HALF_TURN_DEG - to.facingDeg) / QUARTER_DEG);
    const quarters = (((room.quarters + turn) % QUARTERS) + QUARTERS) % QUARTERS;
    const [here, own] = [shPlaced(room, from), shPlaced({ x: 0, z: 0, quarters }, to)];
    return { x: here.x - own.x, z: here.z - own.z, quarters, isByDoor: true };
}

/**
 * The rooms of a world: those its maps name a spot in. A map that names none, as the last fight's, is in a room of its
 * set that no other map names.
 */
export function shRoomsOf(shared: ShSharedWorld, world: ShWorld, maps: ShMaps): ShSquare[] {
    const own = shMapsOf(shared).map(m => m.map);
    const [first = 0] = own;
    const set = world.setOf(first);
    const namedBy = (of: readonly number[]): Set<string> =>
        new Set(of.flatMap(map => (maps.get(map) ?? []).flatMap(({ at, to, state }) => [at, state === CONSTANTS.SysState_LoadRoom ? to : null])).flatMap(spot => (spot && (spot.x !== 0 || spot.z !== 0) ? [shSquareId(shSquareOf(spot))] : [])));
    const named = namedBy(own);
    if (named.size > 0) return set.squares.filter(s => named.has(shSquareId(s)));
    const others = namedBy(SH_PLACED_MAPS.filter(map => !own.includes(map) && world.setOf(map).name === set.name));
    return set.squares.filter(s => !others.has(shSquareId(s)));
}

/** How far from the middle a room and what is round it may go, in metres, to share a floor's frame: a closet beside the longest corridor is a dot. */
const REACHES_M = [10, 15, Infinity] as const;

/** `reachOf` says how far from the middle a room so placed goes. */
export function shBySize(floor: ShWorldFloor, reachOf: (square: ShDrawnSquare) => number): ShWorldFloor[] {
    const roomOf = ({ yard }: ShDrawnSquare): string => (yard ?? []).map(shSquareId).join();
    const reach = new Map<string, number>();
    for (const square of floor.squares) reach.set(roomOf(square), Math.max(reach.get(roomOf(square)) ?? 0, reachOf(square)));
    const sizeOf = (square: ShDrawnSquare): number => REACHES_M.findIndex(most => (reach.get(roomOf(square)) ?? 0) <= most);
    const sizes = REACHES_M.map((_, size) => floor.squares.filter(square => sizeOf(square) === size)).filter(squares => squares.length > 0);
    return sizes.map((squares, i) => ({ ...floor, squares, ...(sizes.length === 1 ? {} : { part: i + 1 }) }));
}

/** `isOver` says of two rooms so placed whether one lies on the other. */
export function shNowhereFloor(shared: ShSharedWorld, rooms: readonly ShSquare[], doors: readonly ShRoomDoor[], isOver: (a: ShDrawnSquare, b: ShDrawnSquare) => boolean): ShWorldFloor {
    const places = [...shared.places];
    const squares = rooms.flatMap(room => {
        const placing = shRoomPlacer(room);
        const id = shSquareId(room);
        if (!placing) return [];
        const drawn: ShDrawnSquare[] = [{ square: room, cell: id, placing, places, yard: [room] }];
        for (const door of doors) {
            const square = shSquareOf(door.to);
            const known = rooms.find(r => shSquareId(r) === shSquareId(square));
            const cell = `${id}_${shSquareId(square)}`;
            if (shSquareId(shSquareOf(door.from)) !== id || !known || drawn.some(d => d.cell === cell)) continue;
            const next: ShDrawnSquare = { square: known, cell, placing: shBesideRoom(door, placing), places, yard: [room] };
            /* there is no such place: what would lie on a room that is drawn already is left out */
            if (!drawn.some(d => isOver(d, next))) drawn.push(next);
        }
        return drawn;
    });
    return { world: shared, sheet: 0, affine: SH_NO_PAPER, frame: { width: 0, height: 0 }, squares };
}
