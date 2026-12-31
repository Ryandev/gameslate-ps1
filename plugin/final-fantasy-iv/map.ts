import { guardNotNull, type FloorplanDrawingOutput, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { cornersFor, drawingOf, frameOf } from '../tile-map.js';
import type { Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import { FFIV_KIND, FFIV_SIZE, isFfivOpen, type FfivChest, type FfivField, type FfivHappens, type FfivSpot } from './field.js';
import { ffivChestOpen, ffivHappened } from './marks.js';
import { getFfivThing } from './names.js';
import { ffivFrame, type FfivFrame } from './paint.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ffivFloorOf, ffivPlaceOf, FFIV_WORLD_NAME, FFIV_WORLDS, type FfivFloor, type FfivPlace } from './places.js';
import { ffivWayInId, ffivWayInTo } from './ways-in.js';
import { FFIV_TOWER_DOOR, FFIV_WAY_DOWN, type FfivWorld } from './world.js';

/*
 * A map on the Map is the game's own squares, seen as the game shows them: from above, up is up. The state's place is
 * (x, 0, y) in squares, so a layer only makes it larger.
 */
const FLOOR = '#33406e';
const LAND = '#4c5a3c';
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const middleOf = ({ x, y }: FfivSpot): Vec3 => [x + 0.5, 0, y + 0.5];

/** Where a way out leads: a map, a world, or back to wherever the player came in from. */
export type FfivTarget = { readonly to: 'map'; readonly map: number } | { readonly to: 'world'; readonly world: number } | { readonly to: 'back' };
interface FfivExit extends FfivSpot {
    readonly target: FfivTarget;
}
/** What leads into each map: the maps and the worlds with a door to it. */
export type FfivWaysIn = ReadonlyMap<number, readonly FfivTarget[]>;

const keyOf = (target: FfivTarget): string => (target.to === 'map' ? `map ${target.map}` : target.to === 'world' ? `world ${target.world}` : 'back');

/** Where one comes out who walks off a map: where its only way in is, if it has one. */
function backFrom(map: number, waysIn: FfivWaysIn): FfivTarget {
    const from = new Map((waysIn.get(map) ?? []).map(target => [keyOf(target), target]));
    const [only] = from.values();
    return from.size === 1 && only ? only : { to: 'back' };
}

function exitsOf(field: FfivField, { ways }: FfivHappens, waysIn: FfivWaysIn): FfivExit[] {
    const back = backFrom(field.map, waysIn);
    const leaves = Array.from({ length: FFIV_SIZE * FFIV_SIZE }, (_, i) => ({ x: i % FFIV_SIZE, y: Math.floor(i / FFIV_SIZE) }))
        .filter(({ x, y }) => (field.kindAt(x, y) & FFIV_KIND.leaves) !== 0 && isFfivOpen(field.kindAt(x, y)));
    return [...ways.map(({ x, y, ...way }): FfivExit => ({ x, y, target: way.to === 'map' ? { to: 'map', map: way.map } : { to: 'world', world: way.world } })), ...leaves.map(spot => ({ ...spot, target: back }))];
}

/** Squares side by side with one thing to say are one pin, in their middle. */
export function together<T extends FfivSpot>(spots: readonly T[], alike: (a: T, b: T) => boolean): { readonly first: T; readonly at: Vec3 }[] {
    const left = new Set(spots);
    return spots.flatMap(first => {
        if (!left.delete(first)) return [];
        const group = [first];
        for (const spot of group)
            for (const other of [...left])
                if (alike(other, spot) && Math.abs(other.x - spot.x) <= 1 && Math.abs(other.y - spot.y) <= 1) {
                    left.delete(other);
                    group.push(other);
                }
        const middle = (axis: 'x' | 'y'): number => (group.reduce((least, s) => Math.min(least, s[axis]), first[axis]) + group.reduce((most, s) => Math.max(most, s[axis]), first[axis]) + 1) / 2;
        return [{ first, at: [middle('x'), 0, middle('y')] satisfies Vec3 }];
    });
}

/** Which part of the map it is in, by name. */
function partOf([x, , y]: Vec3, { left, top, across, down }: FfivFrame): string {
    const third = (at: number, from: number, length: number, [low, high]: readonly [string, string]): string => (at < from + length / 3 ? low : at > from + (2 * length) / 3 ? high : '');
    return `${third(y, top, down, ['north', 'south'])}${third(x, left, across, ['west', 'east'])}` || 'middle';
}
/** Ways out that would say the same say where they are too. */
function toldApart(pins: readonly MapLandmark[], frame: FfivFrame): MapLandmark[] {
    return pins.map(pin => (pins.filter(p => p.label === pin.label).length === 1 ? pin : { ...pin, label: `${pin.label}, ${partOf(pin.world, frame)}` }));
}

/** What a way out says, named once the player has been there; within a place, by its floor. */
function wayOut(here: FfivPlace, target: FfivTarget): Pick<MapLandmark, 'label' | 'area' | 'backTo'> {
    if (target.to === 'back') return { label: 'Back the way you came', backTo: 'came-from' };
    if (target.to === 'world') {
        const world = FFIV_WORLDS[target.world];
        return { label: `To the ${FFIV_WORLD_NAME}`, ...(world ? { area: world.id } : {}) };
    }
    const [there, floor] = [ffivPlaceOf(target.map), ffivFloorOf(target.map)];
    if (there === undefined || floor === undefined) return { label: 'Way out' };
    return there === here ? { label: `To ${floor.name}`, area: there.id } : { label: `To ${there.name}`, area: there.id };
}

const contentsOf = ({ holds, isGuarded }: FfivChest): string => `${'item' in holds ? getFfivThing(holds.item).label : `${holds.gil} gil`}${isGuarded ? ', after a fight' : ''}`;

export interface FfivRoom {
    readonly place: FfivPlace;
    readonly floor: FfivFloor;
    readonly field: FfivField;
    readonly happens: FfivHappens;
    readonly waysIn: FfivWaysIn;
}
export interface FfivDrawnFloor {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
    readonly frame: FfivFrame;
}
export const ffivLayerId = (map: number): string => `map-${map.toString(16).padStart(3, '0')}`;

/** The ground that can be come to from the doors, the chests and where things happen: open ground behind a wall is left out. */
function groundOf({ kindAt }: FfivField, starts: readonly FfivSpot[], { left, top, across, down }: FfivFrame): Uint8Array {
    const cells = new Uint8Array(across * down);
    const isOpen = ({ x, y }: FfivSpot): boolean => x >= left && y >= top && x < left + across && y < top + down && isFfivOpen(kindAt(x, y));
    const cellOf = ({ x, y }: FfivSpot): number => (y - top) * across + x - left;
    const queue = starts.filter(isOpen);
    for (const spot of queue) cells[cellOf(spot)] = 1;
    for (const { x, y } of queue)
        for (const [dx, dy] of STEPS) {
            const next = { x: x + dx, y: y + dy };
            if (!isOpen(next) || cells[cellOf(next)] === 1) continue;
            cells[cellOf(next)] = 1;
            queue.push(next);
        }
    return cells;
}

const around = ({ x, y }: FfivSpot): FfivSpot[] => STEPS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));

export function ffivFloor({ place, floor, field, happens, waysIn }: FfivRoom, arrivals: readonly FfivSpot[]): FfivDrawnFloor {
    const [id, frame] = [ffivLayerId(floor.map), ffivFrame(field)];
    const { left, top, across, down } = frame;
    const drawn = frameOf(across, down);
    const exits = exitsOf(field, happens, waysIn);
    const saves = Array.from({ length: FFIV_SIZE * FFIV_SIZE }, (_, i) => ({ x: i % FFIV_SIZE, y: Math.floor(i / FFIV_SIZE) })).filter(({ x, y }) => (field.kindAt(x, y) & FFIV_KIND.save) !== 0);
    const pins = [
        ...toldApart(together(exits, (a, b) => keyOf(a.target) === keyOf(b.target)).map(({ first, at }): MapLandmark => ({ id: `exit_${id}_${first.x}_${first.y}`, ...wayOut(place, first.target), world: at, kind: 'exit' })), frame),
        ...happens.chests.flatMap(chest => treasurePins({
            id: `chest_${chest.mark}`, label: chest.isChest ? 'Chest' : 'Something hidden', world: middleOf(chest), kind: 'poi', category: PIN_CATEGORIES.treasure, tint: 'yellow',
            collectedBy: ffivChestOpen(chest.mark), contents: contentsOf(chest),
        })),
        ...together(saves, () => true).map(({ first, at }): MapLandmark => ({ id: `save_${id}_${first.x}_${first.y}`, label: 'Save point', world: at, kind: 'poi', category: PIN_CATEGORIES.saves })),
    ];
    const cells = groundOf(field, [...arrivals, ...exits, ...happens.events, ...happens.chests.flatMap(around)], frame);
    return {
        frame,
        layer: {
            id, name: floor.name, priority: place.floors.indexOf(floor) + 1, rooms: [floor.map], svg: `maps/${id}.svg`,
            affine: [drawn.scale, 0, -left * drawn.scale, 0, drawn.scale, -top * drawn.scale], viewBox: drawn.viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...cornersFor(id, pins, left + across, top + down)],
        },
        drawing: drawingOf(cells, across, down, drawn, FLOOR),
    };
}

/** A world, with a pin for each place that is gone into from it. */
export function ffivWorldFloor(world: number, { size, squares, kindOf, doors, events, wayDown }: FfivWorld): FfivDrawnFloor {
    const id = FFIV_WORLDS[world]?.id ?? `world-${world}`;
    const drawn = frameOf(size, size);
    const named = doors.flatMap(door => {
        const place = ffivPlaceOf(door.map);
        return place ? [{ ...door, place }] : [];
    });
    const seen = new Map<string, number>();
    const doorPin = (at: Vec3, place: FfivPlace): MapLandmark => {
        const nth = (seen.get(place.id) ?? 0) + 1;
        seen.set(place.id, nth);
        return { id: ffivWayInId(id, place.id, nth), label: place.name, world: at, kind: 'exit', area: place.id, ...ffivWayInTo(place.id, nth) };
    };
    const pins = together(named, (a, b) => a.place === b.place).map(({ first, at }) => doorPin(at, first.place));
    for (const { at } of together(wayDown, () => true)) pins.push({ id: 'way_down', label: 'Way down', world: at, kind: 'exit', area: FFIV_WORLDS[1].id, hiddenWhen: { not: ffivHappened(FFIV_WAY_DOWN.event) } });
    if (world === FFIV_TOWER_DOOR.world) {
        const place = ffivPlaceOf(FFIV_TOWER_DOOR.map);
        guardNotNull(place, 'the tower under the ground is no place');
        const door = events.find(spot => spot.event === FFIV_TOWER_DOOR.event);
        guardNotNull(door, 'the tower under the ground has no door');
        pins.push({ ...doorPin(middleOf(door), place), hiddenWhen: ffivHappened(FFIV_TOWER_DOOR.shutBy) });
    }
    return {
        frame: { left: 0, top: 0, across: size, down: size },
        layer: {
            id, name: FFIV_WORLD_NAME, priority: 1, rooms: [0], svg: `maps/${id}.svg`,
            affine: [drawn.scale, 0, 0, 0, drawn.scale, 0], viewBox: drawn.viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...cornersFor(id, pins, size, size)],
        },
        drawing: drawingOf(Uint8Array.from(squares, square => kindOf(square) & FFIV_KIND.low), size, size, drawn, LAND),
    };
}
