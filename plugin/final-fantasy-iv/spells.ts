import type { Condition } from '@mabelguide/sdk';

/*
 * Who learns what, by the game's numbers for spells: those who are with the party to the end. A name and the level it
 * comes at are read off the player's disc (lists.ts); what comes another way is told here.
 */
export const FFIV_SPELLS_SET = 'spells';
/** The save has thirteen lists of 24 places, a spell's number in each place that is taken. */
export const FFIV_SPELL_LISTS = 13;
export const FFIV_SPELLS_IN_LIST = 24;
/** The app's marks: nine bytes a list, a bit for each number. */
const BYTES = 9;

const STORY = 'The story teaches it.';
const START = 'Known from the start.';
const SIDE = 'Won in a side trip. Missions says where, once it is open to you.';
const left = (by: string): string => `Now and then ${by} leave it behind. Use it from the items.`;

interface Learner {
    readonly list: number;
    readonly name: string;
    readonly spells: readonly number[];
    /** How those come that no level brings. */
    readonly how: Readonly<Record<number, string>>;
    /** The mark of the story from which these may be told. */
    readonly from: number;
}
const span = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
export const FFIV_LEARNERS: readonly Learner[] = [
    { list: 0, name: 'Cecil', spells: [0x0e, 0x17, 0x0d, 0x0f, 0x16, 0x12], how: { 0x0e: START }, from: 0x0b },
    { list: 3, name: 'Rydia: black magic', spells: [...span(0x19, 0x2f), 0x30], how: { 0x1d: STORY, 0x1e: STORY, 0x21: STORY, 0x24: STORY }, from: 0x0f },
    {
        list: 4, name: 'Rydia: summons', spells: span(0x31, 0x3f), from: 0x0f,
        how: {
            0x35: START, 0x36: STORY, 0x37: STORY, 0x38: STORY, 0x39: STORY, 0x3a: STORY, 0x3b: SIDE, 0x3c: SIDE, 0x3d: SIDE, 0x3e: SIDE, 0x3f: SIDE,
            0x31: left('Imps and Trickers'), 0x32: left('Balloons and Grenades'), 0x33: left('Eagles, Roc Babies and Cocatrices'), 0x34: left('Mages'),
        },
    },
    { list: 7, name: 'Rosa', spells: [...span(0x01, 0x18)], how: { 0x01: START, 0x07: START, 0x0d: START, 0x0e: START, 0x17: START, 0x16: STORY }, from: 0x11 },
    { list: 12, name: 'Edge', spells: span(0x42, 0x47), how: { 0x42: START, 0x43: STORY, 0x44: STORY }, from: 0x34 },
];
export const FFIV_SPELL_COUNT = FFIV_LEARNERS.reduce((sum, { spells }) => sum + spells.length, 0);

const placeOf = (list: number, spell: number): { index: number; mask: number } => ({ index: list * BYTES + (spell >> 3), mask: 1 << (spell & 7) });
export const ffivKnows = (list: number, spell: number): Condition => ({ bit: { set: FFIV_SPELLS_SET, ...placeOf(list, spell) } });

/** The save's lists as marks, and how many of those told here are known. */
export function ffivSpellMarks(lists: readonly (readonly number[])[]): { marks: number[]; known: number } {
    const marks = Array.from({ length: FFIV_SPELL_LISTS * BYTES }, () => 0);
    for (const [list, spells] of lists.entries())
        for (const spell of spells) {
            const { index, mask } = placeOf(list, spell);
            if (spell !== 0 && spell < BYTES * 8) marks[index] = (marks[index] ?? 0) | mask;
        }
    const isKnown = (list: number, spell: number): boolean => ((marks[placeOf(list, spell).index] ?? 0) & placeOf(list, spell).mask) !== 0;
    return { marks, known: FFIV_LEARNERS.reduce((sum, { list, spells }) => sum + spells.filter(spell => isKnown(list, spell)).length, 0) };
}
