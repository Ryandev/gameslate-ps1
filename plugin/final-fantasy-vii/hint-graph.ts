import { guardNotNull, type HintGraph } from '@mabelguide/sdk';
import { FF7_GAME_ID } from './addresses.js';
import { ff7NextFlag } from './next-flag.js';
import { STEP_HINTS } from './notes/hints.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7FieldLocation, FF7_WORLD_ID } from './places.js';
import { FF7_STEP_PLACE } from './steps.js';

/*
 * The chat's own hints (FF7-40), as the registry has them: `hints.json` is made from this by its test. A hint answers only
 * while Next is its step, which the state says by one flag, and in the part of the game that step is played in.
 */
/** The disc's fields, in the runs that lie together in the game: the first of each. */
const PARTS = [65, 116, 133, 146, 161, 170, 181, 187, 191, 223, 227, 270, 328, 343, 349, 353, 359, 436, 441, 450, 471, 484, 514, 525, 551, 575, 600, 617, 625, 650, 658, 686, 700, 712, 723, 728, 744, 787] as const;

function fieldsBeside(field: number): string[] {
    const at = PARTS.filter(first => first <= field).length - 1;
    const [first, next] = [PARTS[at], PARTS[at + 1]];
    guardNotNull(first, () => `field ${field} is in no part of the game`);
    guardNotNull(next, () => `field ${field} is past the last part of the game`);
    return Array.from({ length: next - first }, (_, i) => ff7FieldLocation(first + i));
}

export function ff7HintGraph(): HintGraph {
    const steps = WALKTHROUGH.flatMap(c => c.steps);
    const placeOf = (at: number): string[] => {
        const place = FF7_STEP_PLACE[steps[at]?.id ?? ''];
        return typeof place === 'number' ? fieldsBeside(place) : place === undefined ? [] : [place];
    };
    return {
        schemaVersion: 1,
        gameId: FF7_GAME_ID,
        hints: steps.flatMap(({ id, text }, at) => {
            const written = STEP_HINTS[id];
            if (!written) return [];
            /* a step starts where the one before it ended */
            const locationIds = [...new Set([...placeOf(at - 1), ...placeOf(at), FF7_WORLD_ID])];
            return [{ id: `hint_${id}`, locationIds, requires: { flags: [ff7NextFlag(id)] }, excludes: {}, reveals: [], isPlotSpoiler: false, tiers: { '1': written[0], '2': written[1], '3': text } }];
        }),
    };
}

/** One line for each hint: whole, the file is mostly the numbers of fields. */
export const ff7HintFile = ({ hints, ...head }: HintGraph): string =>
    `${JSON.stringify(head).slice(0, -1)},"hints":[\n${hints.map(hint => JSON.stringify(hint)).join(',\n')}\n]}\n`;
