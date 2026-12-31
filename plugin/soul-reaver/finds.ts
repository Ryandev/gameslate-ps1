import { guard, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { SrPlaced } from './layout.js';
import { srSpot } from './spots.js';
import { srCell } from './stacked.js';

/*
 * What can be found for good, and the warp gates, where the player's own disc puts them. The game gives each thing placed in its
 * world a number of its own, and keeps a mark for the ones that are gone.
 */
export const SR_FOUND_SET = 'found';
/** How many bytes of marks the game keeps: one for each number. */
export const SR_FOUND_BYTES = 832;
export const SR_CATEGORIES = { health: 'health', glyph: 'glyph', warp: 'warp' } as const;

interface Kind {
    readonly label: string;
    readonly category: string;
    /** Once taken it is gone; a warp gate stays. */
    readonly isTaken: boolean;
}
/** By the names of the game's own objects. */
const KINDS: ReadonlyMap<string, Kind> = new Map([
    ['healthu', { label: 'Health upgrade', category: SR_CATEGORIES.health, isTaken: true }],
    ['eaggotu', { label: 'Glyph energy upgrade', category: SR_CATEGORIES.glyph, isTaken: true }],
    ['warpg', { label: 'Warp gate', category: SR_CATEGORIES.warp, isTaken: false }],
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
                id: `${thing.name}_${thing.number}`, label: kind.label, category: kind.category, kind: 'poi', cell: srCell(i), world: srSpot(thing.at, at),
                ...(kind.isTaken ? { collectedBy: srFoundWhen(thing.number) } : {}),
            }];
        });
    });
}
