import type { MapLandmark } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import type { Spot, SuikodenGround } from '../suikoden/ground.js';
import { cornersFor, drawingOf, FLOOR, frameOf, LAND, type SuikodenFloor } from '../suikoden/map.js';
import { suikoden2Contents, type Suikoden2ThingNames } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import {
    SUIKODEN2_MARKS_SET, SUIKODEN2_TAKEN_SET, suikoden2FileOf, suikoden2PlaceOf, suikoden2Room, suikoden2RoomName, suikoden2WorldOf, type Suikoden2Place, type Suikoden2WorldPart,
} from './places.js';
import type { Suikoden2Door, Suikoden2Treasure, Suikoden2Way } from './ways.js';

/*
 * A screen on the Map is the game's own ground, seen as the game shows it: from above, up is up. The state's place is
 * (x, 0, y) in halves of a tile, eight pixels each, on the World Map too.
 */
const TREASURE = 'Treasure';
const worldOf = ({ x, y }: Spot): Vec3 => [x, 0, y];

/** Several of a place's screens can be on one ground: they are one floor here. */
export interface Suikoden2Room {
    readonly place: Suikoden2Place;
    readonly file: string;
    readonly screens: readonly [number, ...number[]];
    readonly ground: SuikodenGround;
    readonly doors: readonly Suikoden2Door[];
    readonly treasures: readonly Suikoden2Treasure[];
    /** The screen whose name a screen's floor has: the first on the same ground. None for one the file lacks: two doors on the disc say such a screen. */
    readonly floorOf: (file: string, screen: number) => number | undefined;
}
export const suikoden2LayerId = (file: string, screen: number): string => `${file.toLowerCase()}-${screen}`;

/** Where a way out leads, named once the player has been there; within a place, by the part it is. */
function wayOut({ file, screens: [screen], floorOf }: Suikoden2Room, { place, screen: to }: Suikoden2Way): Pick<MapLandmark, 'label' | 'area'> {
    const world = place && suikoden2WorldOf(place.zone, place.area);
    if (world) return { label: 'To the World Map', area: world.id };
    const target = place === null ? file : suikoden2FileOf(place.zone, place.area);
    const [here, there] = [suikoden2PlaceOf(file), target === null ? undefined : suikoden2PlaceOf(target)];
    if (here === undefined || there === undefined || target === null) return { label: 'Way out' };
    if (there !== here) return { label: `To ${there.name}`, area: there.id };
    const floor = floorOf(target, to ?? 0);
    const name = floor === undefined ? null : suikoden2RoomName(there, target, floor);
    return { label: name === null || name === suikoden2RoomName(here, file, screen) ? 'To another part' : `To ${name}`, area: there.id };
}

function floorWith(id: string, name: string, rooms: readonly [number, ...number[]], { width, height, floor }: SuikodenGround, pins: readonly MapLandmark[], fill: string): SuikodenFloor {
    const frame = frameOf(width, height);
    return {
        layer: {
            id, name, priority: rooms[0] + 1, rooms: [...rooms], svg: `maps/${id}.svg`,
            affine: [frame.scale, 0, 0, 0, frame.scale, 0], viewBox: frame.viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...cornersFor(id, pins, width, height)],
        },
        drawing: drawingOf(floor, width, height, frame, fill),
    };
}

export function suikoden2Floor(on: Suikoden2Room, names: Suikoden2ThingNames): SuikodenFloor {
    const { place, file, screens, ground, doors, treasures } = on;
    const [first, ...others] = screens;
    const id = suikoden2LayerId(file, first);
    const pins = [
        ...doors.map(({ event, way, at }): MapLandmark => ({ id: `exit_${id}_${event}`, ...wayOut(on, way), world: worldOf(at), kind: 'exit' })),
        ...treasures.flatMap(({ event, at, gifts, mark }) => treasurePins({
            id: `treasure_${id}_${event}`, label: TREASURE, world: worldOf(at), kind: 'poi', category: PIN_CATEGORIES.treasure, tint: 'yellow',
            collectedBy: { bit: { set: mark.isTaken ? SUIKODEN2_TAKEN_SET : SUIKODEN2_MARKS_SET, index: mark.index, mask: mark.mask } }, contents: suikoden2Contents(gifts, names),
        })),
    ];
    return floorWith(id, suikoden2RoomName(place, file, first), [suikoden2Room(file, first), ...others.map(screen => suikoden2Room(file, screen))], ground, pins, FLOOR);
}

/** The World Map's part, with a pin for each place that is gone into from it. */
export function suikoden2WorldFloor({ id, name }: Suikoden2WorldPart, ground: SuikodenGround, doors: readonly Suikoden2Door[]): SuikodenFloor {
    const pins = doors.flatMap(({ event, way: { place }, at }): MapLandmark[] => {
        const there = place === null ? undefined : suikoden2PlaceOf(suikoden2FileOf(place.zone, place.area) ?? '');
        return there === undefined ? [] : [{ id: `place_${id}_${event}`, label: there.name, world: worldOf(at), kind: 'exit', area: there.id }];
    });
    return floorWith(id, name, [0], ground, pins, LAND);
}
