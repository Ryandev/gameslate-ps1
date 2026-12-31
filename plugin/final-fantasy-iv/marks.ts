import type { Condition } from '@mabelguide/sdk';
import { FFIV_CHESTS_SET, FFIV_EVENTS_SET, FFIV_OWNED_SET } from './places.js';

/* The game's own marks, by its numbers: what has happened, and which chests are open. */
const bitOf = (set: string, number: number): Condition => ({ bit: { set, index: number >> 3, mask: 1 << (number & 7) } });
export const ffivChestOpen = (chest: number): Condition => bitOf(FFIV_CHESTS_SET, chest);
/** In the bag, or on somebody. */
export const ffivOwns = (item: number): Condition => bitOf(FFIV_OWNED_SET, item);

const EVENTS = new Map<number, Condition>();
/** One object for each mark, however often it is asked for. */
export function ffivHappened(event: number): Condition {
    const mark = EVENTS.get(event) ?? bitOf(FFIV_EVENTS_SET, event);
    EVENTS.set(event, mark);
    return mark;
}
export const ffivAnyOf = (events: readonly number[]): Condition => {
    const [first, ...more] = events.map(ffivHappened);
    return first !== undefined && more.length === 0 ? first : { any: events.map(ffivHappened) };
};
