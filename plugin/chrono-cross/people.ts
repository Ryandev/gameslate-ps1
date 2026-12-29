import { readFieldScript } from './field-script.js';
import { talkOps } from './treasures.js';

/*
 * Who in a room is somebody (CC-32). The game keeps a room's people, creatures, chests, doors, statues
 * and curtains in one list, all drawn alike; what tells them apart is what a press of Cross does.
 */

/** What an entity does when the player presses Cross at it. */
export type Answer = 'none' | 'says' | 'turnsAndSays';

/** A message in a box, and one with the speaker's portrait. */
const SAYS: readonly (number | undefined)[] = [0xe0, 0xe3, 0xe4];
/** Turns whoever runs it to face someone; no door, chest or statue on the disc has it in its talk. */
const TURNS = 0x2e;

/*
 * A body that only answers is a person's with this many bones or more. On the disc everything that
 * turns to the player has 20 or more, but for one of 13; the valves, doors, berries and chests that
 * answer with a line have 3 at most, and nothing that answers has 14 to 16 (2026-12-29).
 */
const LEAST_BONES = 16;

/** How each entity of a room answers, by the room's unpacked script; `null` when the script can't be read. */
export function answersOf(script: Uint8Array): Answer[] | null {
    const read = readFieldScript(script);
    return (
        read &&
        read.slots.map((_, entity) => {
            const ops = talkOps(read, entity);
            if (!ops.some(op => SAYS.includes(op[0]))) return 'none';
            return ops.some(op => op[0] === TURNS) ? 'turnsAndSays' : 'says';
        })
    );
}

export const isSomebody = ({ answer, bones }: { readonly answer: Answer; readonly bones: number }): boolean =>
    answer === 'turnsAndSays' || (answer === 'says' && bones >= LEAST_BONES);
