import { namesMatcher, revealOnly, type Catalogue, type Condition, type ReferenceEntry, type ReferenceSection, type Walkthrough } from '@gameslate/sdk';
import { AFTER } from './notes/after.js';
import { HOW_TO } from './notes/how-to.js';
import { PUZZLES } from './notes/puzzles.js';
import type { GuideStep } from './notes/shape.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { SH_STEP_SPOTS, shSpotsPlace, shStepPinId } from './step-spots.js';
import { SH_SAFE_TO_NAME, shStepOver } from './steps.js';

/*
 * The guide's words (`notes/`) as the app's pages, and what the save says of them. A step's `doneWhen`
 * and `spoiler` are notes that give the story away: neither goes on a page.
 */

const STEPS: readonly GuideStep[] = WALKTHROUGH.flatMap(c => c.steps);

/** Always true once the save's marks are read, and unknown until then: with it, no step reads as "not done" on the title screen. */
const STORY_READ: Condition = { any: [{ flag: 'reachedCafe' }, { not: { flag: 'reachedCafe' } }] };

function doneOf(step: GuideStep): { done?: Condition } {
    const over = shStepOver(step.id);
    /* `not` keeps a step that isn't over "not tracked" too: `all` alone would call it not done */
    return over.length === 0 ? {} : { done: { any: [{ all: [STORY_READ, { any: [...over] }] }, { not: STORY_READ }] } };
}

/** The player has come to the chapter that step `at` is in: the one before it is over. Always so for the first. */
function reachedChapter(at: number): { revealWhen?: Condition } {
    const chapter = WALKTHROUGH.findIndex(c => c.steps.some(s => s.id === STEPS[at]?.id));
    const before = WALKTHROUGH[chapter - 1]?.steps.at(-1);
    return before === undefined ? {} : { revealWhen: { any: [...shStepOver(before.id)] } };
}

/** The player has come to step `at`: the last one before it that has to be done is over. */
function reachedStep(at: number): { revealWhen?: Condition } {
    const before = STEPS.slice(0, at).filter(s => !s.optional && shStepOver(s.id).length > 0).at(-1);
    return before === undefined ? {} : { revealWhen: { any: [...shStepOver(before.id)] } };
}

/** Come to, or done out of turn already: what is still to come isn't told by its title. */
function openStep(step: GuideStep): { revealWhen?: Condition } {
    const { revealWhen } = reachedStep(indexOf(step.id));
    return revealWhen === undefined ? {} : { revealWhen: { any: [revealWhen, ...shStepOver(step.id)] } };
}

const indexOf = (id: string): number => STEPS.findIndex(s => s.id === id);

const textOf = (step: GuideStep): string =>
    [`${step.place}. ${step.text}`, ...(step.missable ? [`Can be lost: ${step.missable.what}, until ${step.missable.until}.`] : [])].join(' ');

const STEP_WORDS: readonly string[] = STEPS.map(step => `${step.title} ${textOf(step)}`);
const STEP_WORDS_LOWER = STEP_WORDS.map(words => words.toLowerCase());

/** The last of a name's longest words. No text has the name without it, and looking for it is quick where the whole search isn't. */
const longestWord = (name: string): string => name.toLowerCase().split(/[^a-z0-9]+/).reduce((longest, word) => (word.length >= longest.length ? word : longest), '');

/** From when a thing may be named: once the chapter that first names it has come. One no step names waits until it is held. */
export function shNamedFromStep(name: string): { revealWhen?: Condition } {
    const word = longestWord(name);
    const at = STEP_WORDS.findIndex((words, i) => STEP_WORDS_LOWER[i]?.includes(word) === true && namesMatcher([name])(words));
    return at < 0 ? {} : { revealWhen: SH_SAFE_TO_NAME, ...reachedChapter(at) };
}

/** The mark the Map has for a step (`step-pins.ts`), and the place it is in. */
function markOf(step: GuideStep): { locationId?: string; pinId?: string } {
    const place = shSpotsPlace(SH_STEP_SPOTS[step.id] ?? []);
    return place === undefined ? {} : { locationId: place, pinId: shStepPinId(step.id) };
}

const walkthrough: Walkthrough = {
    chapters: WALKTHROUGH.map(chapter => {
        const [first] = chapter.steps;
        /* its title and places tell what is to come, so a chapter waits until it is reached */
        const gate = first ? reachedChapter(indexOf(first.id)) : {};
        return {
            id: chapter.id,
            title: chapter.title,
            ...gate,
            steps: chapter.steps.map(step => ({ id: step.id, title: step.title, text: textOf(step), ...markOf(step), ...openStep(step), ...doneOf(step) })),
        };
    }),
};

const howTo: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: HOW_TO.map(({ id, title, lines, rows }) => ({
        id: `how_${id}`,
        title,
        ...(lines ? { notes: [...lines] } : {}),
        ...(rows ? { rows: rows.map(r => ({ ...r })) } : {}),
    })),
};

const puzzles: ReferenceSection = {
    id: 'puzzles',
    title: 'Puzzles',
    intro: 'Each appears when you come to it. Open one for a nudge, then the answer.',
    badge: '',
    defaultOpen: false,
    entries: PUZZLES.map(({ id, title, summary, from, notes }) => ({ id: `puzzle_${id}`, title, summary, ...reachedStep(indexOf(from)), notes: [...notes] })),
};

/** Who it is can tell, so a line names the place, and the name comes when the player opens it. */
const fights: ReferenceSection = {
    id: 'fights',
    title: 'Fights',
    intro: 'Each appears when you come to it, by where it is.',
    badge: '',
    defaultOpen: false,
    entries: STEPS.flatMap((step, at): ReferenceEntry[] =>
        step.fight
            ? [{ id: `fight_${step.id}`, title: `Fight: ${step.place}`, summary: 'Who is there, and how to win.', ...reachedStep(at), notes: [`${step.fight.name}. ${step.fight.tip}`] }]
            : [],
    ),
};

const after: ReferenceSection = {
    id: 'after',
    title: 'For later',
    intro: 'What your choices change. These give the story away, so each stays shut until you ask.',
    badge: '',
    defaultOpen: false,
    entries: AFTER.map(({ id, title, notes }) => ({ id: `after_${id}`, title, revealWhen: revealOnly('it tells how the story can end'), notes: [...notes] })),
};

export const SH_GUIDE: Pick<Catalogue, 'missions' | 'walkthrough' | 'reference'> = {
    missions: [],
    walkthrough,
    reference: [howTo, puzzles, fights, after],
};
