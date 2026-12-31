import { guardNotNull, type Condition, type Walkthrough } from '@mabelguide/sdk';
import { textsNaming } from '../texts-naming.js';

/*
 * A walkthrough of several stories as the app's one: each step is there only in the stories that have it, and none is before the
 * story is known. A chapter with no step of the story played goes by itself. The first two Resident Evils are told so.
 */

type StepId = `step_${string}`;
export interface StoryStep<Story extends string, Sign> {
    /** Never changes once released: a player's own ticks are kept by it. */
    readonly id: StepId;
    /** What to do, and never how it turns out. */
    readonly title: string;
    /** The place in our words; the text begins with it. */
    readonly place: string;
    readonly text: string;
    readonly stories: readonly Story[];
    /** It is over when all of these are set; when empty, `untracked` says why there is none. */
    readonly done: readonly Sign[];
    /** Or when any of these is, where the game has another mark for the same thing. */
    readonly orDone?: readonly Sign[];
    readonly untracked?: string;
    /** For a chapter's last step that can be done early: the steps before it that a later chapter needs. Its tick waits for them,
     * since Next leaves a chapter for good once its last step is done. In the stories named, or in all. */
    readonly waitsFor?: readonly (StepId | { readonly step: StepId; readonly stories: readonly Story[] })[];
    /** For a detour: the step after which it can be done. */
    readonly after?: StepId;
    /** The step of the other stories that sends for the same thing at the same spot: a pin is one step's, so the two have its mark together. */
    readonly sharesPin?: StepId;
}
export interface StoryChapter<Step> {
    readonly id: `chapter_${string}`;
    readonly title: string;
    /** The stories go on without any of it. */
    readonly optional?: true;
    readonly steps: readonly Step[];
}

export const anyOf = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { any: [...conditions] });
const allOf = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { all: [...conditions] });

export const isPlayed = (stories: readonly string[]): Condition => anyOf(stories.map(variant => ({ variant })));
export const storyStepText = ({ place, text }: { readonly place: string; readonly text: string }): string => `${place}. ${text}`;
/** The step's own pin on its area's map. */
export const storyStepPin = ({ id, sharesPin }: { readonly id: StepId; readonly sharesPin?: StepId }): string => `goal_${sharesPin ?? id}`;

interface Told<Story extends string, Sign, Step> {
    readonly stories: readonly Story[];
    readonly chapters: readonly StoryChapter<Step>[];
    readonly signSet: (sign: Sign) => Condition;
    readonly areaOf: (step: Step) => string;
}
export interface StoryGuide<Sign> {
    readonly walkthrough: Walkthrough;
    /** What the game itself shows a step over by; null for one it keeps no mark of. */
    readonly stepOver: (step: { readonly done: readonly Sign[]; readonly orDone?: readonly Sign[] }) => Condition | null;
    /** The player has come to the step, or done it already. */
    readonly cameTo: (id: StepId) => Condition;
    /** The steps that name a thing: once one is come to, the thing may be named. */
    readonly namedFrom: (name: string) => Condition[];
}

export function storyGuide<Story extends string, Sign, Step extends StoryStep<Story, Sign>>({ stories: STORY_IDS, chapters, signSet, areaOf }: Told<Story, Sign, Step>): StoryGuide<Sign> {
    const main: readonly Step[] = chapters.filter(c => !c.optional).flatMap(c => c.steps);
    const every: readonly Step[] = chapters.flatMap(c => c.steps);
    const byId = (steps: readonly Step[], id: string): Step => {
        const step = steps.find(s => s.id === id);
        guardNotNull(step, `no step ${id}`);
        return step;
    };

    const stepOver: StoryGuide<Sign>['stepOver'] = ({ done, orDone = [] }) => {
        const ways = [...(done.length === 0 ? [] : [allOf(done.map(signSet))]), ...orDone.map(signSet)];
        return ways.length === 0 ? null : anyOf(ways);
    };
    /** A step waited for is over, or isn't of the story played. */
    const waited = (wait: NonNullable<Step['waitsFor']>[number]): Condition => {
        const { step: id, stories } = typeof wait === 'string' ? { step: wait, stories: STORY_IDS } : wait;
        const step = byId(main, id);
        const over = stepOver(step);
        guardNotNull(over, `${id} is waited for and has no mark`);
        const inPlay = step.stories.filter(s => stories.includes(s));
        return inPlay.length === STORY_IDS.length ? over : { any: [over, { not: isPlayed(inPlay) }] };
    };
    /** A story's last step, which no mark ends, is never over while it is there: with no `done` at all, a detour done late would pass it by. */
    const overIn = (step: Step): Condition => allOf([stepOver(step) ?? { not: isPlayed(step.stories) }, ...(step.waitsFor ?? []).map(waited)]);

    /** The step before `step` in one story: the one that has to be over before it is come to. */
    const before = (step: Step, story: Story): Step | undefined => (step.after ? byId(main, step.after) : main.slice(0, main.indexOf(step)).filter(s => s.stories.includes(story)).at(-1));
    /** The player has come to it, in a story that has it. */
    const reached = (step: Step): Condition => {
        const byStep = new Map<Step | undefined, Story[]>();
        for (const story of step.stories) byStep.set(before(step, story), [...(byStep.get(before(step, story)) ?? []), story]);
        return anyOf([...byStep].map(([last, stories]) => {
            const over = last && stepOver(last);
            return over ? { all: [isPlayed(stories), over] } : isPlayed(stories);
        }));
    };
    /* asked for by every thing a step names, so each step's is made once */
    const opened = new Map<Step, Condition>();
    /** Come to, or done out of turn already: a title says what is to come. */
    const openStep = (step: Step): Condition => {
        const known = opened.get(step);
        if (known) return known;
        const over = stepOver(step);
        const open: Condition = over ? { any: [reached(step), { all: [isPlayed(step.stories), over] }] } : reached(step);
        opened.set(step, open);
        return open;
    };
    /** A chapter's heading waits for the first of its steps that the story has. */
    const openChapter = ({ steps }: StoryChapter<Step>): Condition => anyOf([...new Set(STORY_IDS.flatMap(story => steps.find(s => s.stories.includes(story)) ?? []))].map(reached));

    const naming = textsNaming(every.map(s => `${s.title} ${storyStepText(s)}`));
    const shownStep = (step: Step): Walkthrough['chapters'][number]['steps'][number] => ({
        id: step.id,
        title: step.title,
        text: storyStepText(step),
        locationId: areaOf(step),
        pinId: storyStepPin(step),
        when: isPlayed(step.stories),
        revealWhen: openStep(step),
        done: overIn(step),
    });
    return {
        walkthrough: { chapters: chapters.map(chapter => ({ id: chapter.id, title: chapter.title, ...(chapter.optional ? { optional: true } : {}), revealWhen: openChapter(chapter), steps: chapter.steps.map(shownStep) })) },
        stepOver,
        cameTo: id => openStep(byId(every, id)),
        namedFrom: name => naming(name).flatMap(at => every[at] ?? []).map(openStep),
    };
}
