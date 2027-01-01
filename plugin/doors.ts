import type { MapLandmark } from '@mabelguide/sdk';
import { DOORWAY } from './room-names.js';
import type { Vec3 } from './topdown.js';

/*
 * One door, whose script picks the room behind it by the story, is several doors to a disc's reader, all
 * on one spot. A map shows the player one pin there.
 */

export interface DoorOnMap {
    /** its place in the disc's own list, which its pin's id is made of */
    readonly idx: number;
    readonly label: string;
    readonly world: Vec3;
}

/** What is true of a door that has each of these labels: at most two places, else no name. */
export function sharedDoorLabel(labels: readonly string[]): string {
    const [one, other, ...more] = new Set(labels.filter(l => l !== DOORWAY));
    if (one === undefined || more.length > 0) return DOORWAY;
    return other === undefined ? one : `${one} or ${other.replace(/^To /, '')}`;
}

/** The doors on each spot, in the order of the first on each. */
export function doorsBySpot<D extends DoorOnMap>(doors: readonly D[]): Array<{ first: D; label: string; doors: readonly D[] }> {
    const spots = new Map<string, [D, ...D[]]>();
    for (const door of doors) {
        const spot = spots.get(door.world.join());
        if (spot) spot.push(door);
        else spots.set(door.world.join(), [door]);
    }
    return [...spots.values()].map(on => ({ first: on[0], label: sharedDoorLabel(on.map(d => d.label)), doors: on }));
}

/**
 * The ways in to one place, in the order of the rooms (floors) that have a way back: the app opens the third way in on the
 * floor of the third way back. A room with more ways back than ways in takes one of the last, or every later way in
 * would open the room before its own. Not needed once a pin can name its own floor (the core's #807).
 */
export function inOrderOfWaysBack<T extends { readonly fieldMapId: number }>(ways: readonly T[], backRooms: readonly number[]): T[] {
    const left = [...ways];
    const ordered = backRooms.flatMap(room => {
        const own = left.findIndex(way => way.fieldMapId === room);
        const noWayBack = left.findIndex(way => !backRooms.includes(way.fieldMapId));
        return left.splice(own >= 0 ? own : noWayBack, 1);
    });
    return [...ordered, ...left];
}

/** A way out's pin, and the one place behind it: none where it leads no further than its own place, or to one of several. */
export interface WayOut {
    readonly pin: MapLandmark;
    readonly to: string | undefined;
}

/** The place that every door of a spot leads to, or none: a tap never picks one of several. */
export function onlyPlaceBehind(doors: ReadonlyArray<{ readonly to: string | undefined }>): string | undefined {
    const [one, ...more] = new Set(doors.map(d => d.to));
    return more.length > 0 ? undefined : one;
}

/**
 * The ways out of one floor, each opening its place's map at a tap. The app takes a place in the `opensPlace` of one pin a
 * floor: Next's own way in, else the first. The others lead there by their `area`, which a tap reads too.
 */
export function waysOpening(ways: readonly WayOut[]): MapLandmark[] {
    const openers = new Map<string, MapLandmark>();
    for (const { pin, to } of ways) if (to !== undefined && (!openers.has(to) || pin.goal?.locationId === to)) openers.set(to, pin);
    return ways.map(({ pin, to }) => (to === undefined ? pin : openers.get(to) === pin ? { ...pin, opensPlace: to } : { ...pin, area: to }));
}
