import { guardNotNull, type Condition, type Walkthrough } from '@mabelguide/sdk';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { textsNaming } from '../texts-naming.js';
import type { Re2Chapter, Re2Sign, Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2RoomMark } from './sheets.js';

/*
 * The walkthrough of all four stories as the app's one: each step is there only in the stories that have it, and none is
 * before the story is known. A chapter with no step of the story played goes by itself.
 */

const STORY_IDS: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
const any = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { any: [...conditions] });
const all = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { all: [...conditions] });

/** A room by the number of its file: the part from 1, then the room in hex. */
export const re2RoomOf = (name: string): { readonly stage: number; readonly room: number } => ({ stage: Number(name.slice(0, 1)) - 1, room: parseInt(name.slice(1), 16) });

/** The number of the mark a sign is, in its own set. */
export function re2MarkOf(sign: Re2Sign): number {
    if (sign.kind !== 'been') return sign.mark;
    const { stage, room } = re2RoomOf(sign.room);
    const mark = re2RoomMark(stage, room);
    guardNotNull(mark, `there is no room ${sign.room}`);
    return mark;
}

const SETS = { pickups: RE2_FLAG_SETS.pickups, latePickups: RE2_FLAG_SETS.latePickups, story: RE2_FLAG_SETS.story, scenes: RE2_FLAG_SETS.scenes, been: RE2_FLAG_SETS.rooms } as const;
export const re2SignSet = (sign: Re2Sign): Condition => {
    const mark = re2MarkOf(sign);
    return { bit: { set: SETS[sign.kind], index: mark >> 3, mask: 1 << (mark & 7) } };
};

/** What the game itself shows a step over by; null for one it keeps no mark of. */
export function re2StepOver({ done, orDone = [] }: Pick<Re2Step, 'done' | 'orDone'>): Condition | null {
    const ways = [...(done.length === 0 ? [] : [all(done.map(re2SignSet))]), ...orDone.map(re2SignSet)];
    return ways.length === 0 ? null : any(ways);
}

export const re2IsPlayed = (stories: readonly Re2StoryId[]): Condition => any(stories.map(variant => ({ variant })));

/** A story's last step, which no mark ends, is never over while it is there: with no `done` at all, a detour done late would pass it by. */
const overIn = (step: Re2Step): Condition => {
    const over = re2StepOver(step) ?? { not: re2IsPlayed(step.stories) };
    return all([over, ...(step.waitsFor ?? []).map(waited)]);
};

/** A step waited for is over, or isn't of the story played. */
function waited(wait: NonNullable<Re2Step['waitsFor']>[number]): Condition {
    const { step: id, stories } = typeof wait === 'string' ? { step: wait, stories: STORY_IDS } : wait;
    const step = stepById(id);
    const over = re2StepOver(step);
    guardNotNull(over, `${id} is waited for and has no mark`);
    const inPlay = step.stories.filter(s => stories.includes(s));
    return inPlay.length === STORY_IDS.length ? over : { any: [over, { not: re2IsPlayed(inPlay) }] };
}

const MAIN: readonly Re2Step[] = RE2_CHAPTERS.filter(c => !c.optional).flatMap(c => c.steps);
const stepById = (id: string): Re2Step => {
    const step = MAIN.find(s => s.id === id);
    guardNotNull(step, `no step ${id}`);
    return step;
};

/** The step before `step` in one story: the one that has to be over before it is come to. */
const before = (step: Re2Step, story: Re2StoryId): Re2Step | undefined =>
    step.after ? stepById(step.after) : MAIN.slice(0, MAIN.indexOf(step)).filter(s => s.stories.includes(story)).at(-1);

/** The player has come to it, in a story that has it. */
function reached(step: Re2Step): Condition {
    const byStep = new Map<Re2Step | undefined, Re2StoryId[]>();
    for (const story of step.stories) byStep.set(before(step, story), [...(byStep.get(before(step, story)) ?? []), story]);
    return any([...byStep].map(([last, stories]) => {
        const over = last && re2StepOver(last);
        return over ? { all: [re2IsPlayed(stories), over] } : re2IsPlayed(stories);
    }));
}

/* asked for by every thing a step names, so each step's is made once */
const opened = new Map<Re2Step, Condition>();

/** Come to, or done out of turn already: a title says what is to come. */
function openStep(step: Re2Step): Condition {
    const known = opened.get(step);
    if (known) return known;
    const over = re2StepOver(step);
    const open: Condition = over ? { any: [reached(step), { all: [re2IsPlayed(step.stories), over] }] } : reached(step);
    opened.set(step, open);
    return open;
}

/** A chapter's heading waits for the first of its steps that the story has. */
function openChapter({ steps }: Re2Chapter): Condition {
    const firsts = STORY_IDS.flatMap(story => steps.find(s => s.stories.includes(story)) ?? []);
    return any([...new Set(firsts)].map(reached));
}

export const re2StepText = ({ place, text }: Re2Step): string => `${place}. ${text}`;
/** The step's own pin on its area's map (`goals.ts`). */
export const re2StepPin = ({ id }: Re2Step): string => `goal_${id}`;

export const RE2_WALKTHROUGH: Walkthrough = {
    chapters: RE2_CHAPTERS.map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        ...(chapter.optional ? { optional: true } : {}),
        revealWhen: openChapter(chapter),
        steps: chapter.steps.map(step => ({
            id: step.id,
            title: step.title,
            text: re2StepText(step),
            locationId: step.area,
            pinId: re2StepPin(step),
            when: re2IsPlayed(step.stories),
            revealWhen: openStep(step),
            done: overIn(step),
        })),
    })),
};

const EVERY_STEP: readonly Re2Step[] = RE2_CHAPTERS.flatMap(c => c.steps);
const stepsNaming = textsNaming(EVERY_STEP.map(s => `${s.title} ${re2StepText(s)}`));

/** The steps that name a thing: once one is come to, the thing may be named. */
export function re2NamedFrom(name: string): Condition[] {
    return stepsNaming(name).flatMap(at => EVERY_STEP[at] ?? []).map(openStep);
}

/** The player has come to the step, or done it already. */
export function re2CameTo(id: Re2Step['id']): Condition {
    const step = EVERY_STEP.find(s => s.id === id);
    guardNotNull(step, `no step ${id}`);
    return openStep(step);
}

/** One of the stories is the one played. None told: everybody's. */
export const re2PlayedIn = (stories: readonly Re2StoryId[] | undefined): { readonly when?: Condition } => (stories ? { when: re2IsPlayed(stories) } : {});
