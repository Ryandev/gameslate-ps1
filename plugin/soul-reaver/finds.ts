import { guard, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { SrPlaced } from './layout.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { srSpot } from './spots.js';
import { srCell } from './stacked.js';

/*
 * What can be found for good, and the warp gates, where the player's own disc puts them. The game gives each thing placed in its
 * world a number of its own, and keeps a mark for the ones that are gone.
 */
export const SR_FOUND_SET = 'found';
/** How many bytes of marks the game keeps: one for each number. */
export const SR_FOUND_BYTES = 832;

interface Kind {
    readonly pin: Pick<MapLandmark, 'label' | 'category'>;
    /** Once taken it is gone; a warp gate stays. */
    readonly isTaken: boolean;
}
/** By the names of the game's own objects. */
const KINDS: ReadonlyMap<string, Kind> = new Map([
    ['healthu', { pin: { label: 'Health upgrade', category: PIN_CATEGORIES.health }, isTaken: true }],
    ['eaggotu', { pin: { label: 'Glyph energy upgrade', category: PIN_CATEGORIES.glyph }, isTaken: true }],
    ['warpg', { pin: { label: 'Warp gate', category: PIN_CATEGORIES.warp }, isTaken: false }],
]);

export function srFoundWhen(number: number): Condition {
    guard(number > 0 && number < SR_FOUND_BYTES * 8, () => `the game keeps no mark for number ${number}`);
    return { bit: { set: SR_FOUND_SET, index: number >> 3, mask: 1 << (number & 7) } };
}

export function srFinds(placed: readonly SrPlaced[]): MapLandmark[] {
    return placed.flatMap(({ level, at }, i) => {
        const seen = new Set<string>();
        return level.things.flatMap((thing): MapLandmark[] => {
            const kind = KINDS.get(thing.name);
            /* a warp gate is two halves in one spot */
            if (kind === undefined || (!kind.isTaken && seen.has(thing.name))) return [];
            seen.add(thing.name);
            return [{
                id: `${thing.name}_${thing.number}`, ...kind.pin, kind: 'poi', cell: srCell(i), world: srSpot(thing.at, at),
                ...(kind.isTaken ? { collectedBy: srFoundWhen(thing.number) } : {}),
            }];
        });
    });
}
