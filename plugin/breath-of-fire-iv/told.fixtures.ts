import { ConditionSchema, evaluate, type Condition } from '@mabelguide/sdk';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_STEPS } from './story.js';
import { BOF4_ALONG_BY, storyStates } from './thing-list.js';

/** One text that can be shown: where it is kept, and how many steps are over when it first is. */
export interface ToldText {
    readonly from: string;
    readonly text: string;
    readonly at: number;
}
/** What says when a thing is there, and what is no text: an id, a file, a kind. */
const [WHENS, NOT_TOLD] = [['when', 'revealWhen', 'seenWhen'], new Set(['collectedBy', 'completeWhen', 'id', 'icon', 'picture', 'file', 'kind'])];
/** A button's use has a `when` too, which is words. */
const isCondition = (key: string, value: unknown): boolean => WHENS.includes(key) && typeof value === 'object' && !Array.isArray(value);

/** Every text in a thing of any shape, each with all the conditions it lies under. One never told within the story isn't there. */
export function textsIn(thing: unknown, from: string, under: readonly Condition[] = []): ToldText[] {
    if (typeof thing === 'string') {
        const at = storyStates().findIndex(state => under.every(when => evaluate(when, state) === 'met'));
        return at < 0 ? [] : [{ from, text: thing, at }];
    }
    if (typeof thing !== 'object' || thing === null) return [];
    const parts = Object.entries(thing);
    const own = parts.filter(([key, value]) => isCondition(key, value)).map(([, when]) => ConditionSchema.parse(when));
    const id = 'id' in thing && typeof thing.id === 'string' ? thing.id : undefined;
    return parts.filter(([key, value]) => !NOT_TOLD.has(key) && !isCondition(key, value)).flatMap(([key, value]) => textsIn(value, id ?? (Array.isArray(thing) ? from : key), [...under, ...own]));
}

/** How many steps are over once each of the party has come along. */
const ALONG = BOF4_PEOPLE.map((who, i) => ({ who, turn: BOF4_ALONG_BY[i] === null ? 0 : BOF4_STEPS.findIndex(({ id }) => id === `step_${BOF4_ALONG_BY[i]}`) + 1 }));
/** Who is named before they have come along, and in what. */
export const namedEarly = (texts: readonly ToldText[]): string[] => [...new Set(texts.flatMap(({ from, text, at }) => ALONG.filter(({ who, turn }) => at < turn && new RegExp(`\\b${who}\\b`, 'i').test(text)).map(({ who }) => `${who}: ${from}`)))];
