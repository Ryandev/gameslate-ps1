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
