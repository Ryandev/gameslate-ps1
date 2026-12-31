import type { MapLandmark } from '@mabelguide/sdk';

/** How far across and how far down among its place's pins one lies, from 0 at the north-west to 1. */
export function mgsSpotsOfPlace(pins: readonly MapLandmark[], { world: [x, , z = 0] }: MapLandmark): { x: number; z: number } {
    const share = (at: number, all: readonly number[]): number => (at - Math.min(...all)) / (Math.max(...all) - Math.min(...all));
    return { x: share(x, pins.map(pin => pin.world[0])), z: share(z, pins.map(pin => pin.world[2] ?? 0)) };
}
