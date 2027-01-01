import { guardNotNull, type Catalogue, type Condition, type ReferenceEntry, type ReferenceSection, type Walkthrough } from '@mabelguide/sdk';
import { textsNaming } from '../texts-naming.js';
import { ff7Marked } from './find-pins.js';
import { COLLECTIONS } from './notes/collections.js';
import { ENEMY_SKILLS } from './notes/enemy-skills.js';
import { HOW_TO } from './notes/how-to.js';
import { SKILLS_DO, SUMMONS_DO } from './notes/moves.js';
import type { Fight, GuideStep, QuestEntry, QuestList } from './notes/shape.js';
import { SIDE_QUESTS } from './notes/side-quests.js';
import { FF7_PLACE_TOLD_FROM, FF7_SIDE_MISSIONS, ff7SideStatus } from './side-missions.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7FieldLocation } from './places.js';
import { FF7_STEP_GOALS, ff7GoalPin } from './step-goals.js';
import { FF7_STEP_PLACE, FF7_STEP_SHOWN, pastFf7Step, type StepShown } from './steps.js';
import { fromStory } from './story.js';

/*
 * The guide's words (`notes/`) as the app's pages, and what the save says of them. A step's
 * `doneWhen` and `spoiler` are notes that give the story away: neither goes on a page.
 */

const STEPS: readonly GuideStep[] = WALKTHROUGH.flatMap(c => c.steps);

/** The steps something shows the end of, by their place among all of them. */
const SHOWN: readonly { readonly at: number; readonly shown: StepShown }[] = STEPS.flatMap(({ id }, at) => {
    const shown = FF7_STEP_SHOWN[id];
    return shown ? [{ at, shown }] : [];
});
/** Those that a place or a mark shows before the story number moves on, each with its conditions: made once, for many steps ask for them. */
const ELSEWHERE = SHOWN.flatMap(({ at, shown: { story: _story, ...elsewhere } }) => (elsewhere.from === undefined ? [] : [{ at, from: elsewhere.from, past: pastFf7Step(elsewhere) }]));

/**
 * Everything that shows the story has gone past step `at`. The story word only rises, so the lowest value it can be over by stands for
 * every later one, and for a place told only from that value on: written out for each step, they were a third of all this plugin holds.
 */
function lowestPast(at: number): number {
    let lowest = Infinity;
    for (const { at: later, shown } of SHOWN) if (later >= at && shown.story !== undefined && shown.story < lowest) lowest = shown.story;
    return lowest;
}
function findPastFrom(at: number): Condition[] {
    const lowest = lowestPast(at);
    const past = lowest === Infinity ? [] : [fromStory(lowest)];
    for (const e of ELSEWHERE) if (e.at >= at && e.from < lowest) for (const shown of e.past) past.push(shown);
    return past;
}

/** That the story is past a step, by the step's place. Items, fights and quests ask it of the same steps, so each is made once. */
const PAST = new Map<number, Extract<Condition, { any: unknown }>>();
function pastFrom(at: number): Extract<Condition, { any: unknown }> {
    const past = PAST.get(at) ?? { any: findPastFrom(at) };
    PAST.set(at, past);
    return past;
}

/**
 * True in play. On the title screen, or at a number the game never sets, it isn't known, and neither is
 * any step. In an `any` of one, so that the sdk's `playAsNext`, which makes conditions true one by one,
 * leaves a number already read alone rather than setting it to 0.
 */
const STORY_READ: Condition = { any: [{ counter: 'storyProgress', gte: 0 }] };

/** Done by its own things, or by the story being past it. None for a step nothing read shows. */
function doneOf(step: GuideStep): Pick<Walkthrough['chapters'][number]['steps'][number], 'done'> {
    const shown = FF7_STEP_SHOWN[step.id];
    if (shown === undefined) return {};
    const over: Condition = { any: [...(shown.holds ?? []).map(has => ({ has })), ...(shown.ends ? [ff7Marked(shown.ends)] : []), ...pastFrom(stepAt(step.id)).any] };
    /* `not` keeps a step that isn't over "not tracked" too: `all` alone would call it not done */
    return { done: { any: [{ all: [STORY_READ, over] }, { not: STORY_READ }] } };
}

function placeOf(step: GuideStep): { locationId?: string; pinId?: string } {
    const place = FF7_STEP_PLACE[step.id];
    if (place === undefined) return {};
    return { locationId: typeof place === 'number' ? ff7FieldLocation(place) : place, ...(step.id in FF7_STEP_GOALS ? { pinId: ff7GoalPin(step.id) } : {}) };
}

const AT = new Map<string, number>(STEPS.map(({ id }, at) => [id, at]));
function stepAt(id: string): number {
    const at = AT.get(id);
    guardNotNull(at, () => `the walkthrough has no step ${id}`);
    return at;
}

export const ff7StepFight = (id: string): Fight | undefined => STEPS[stepAt(id)]?.fight;
export const ff7StepReached = (id: string): Condition | undefined => reached(stepAt(id)).revealWhen;
/**
 * From the first story number the step can have been reached at, and on from there wherever the player stands: `ff7StepReached` may ask
 * for a place as well, and takes the step back when the player leaves it.
 */
export function ff7StepMayBeReached(id: string): Condition | undefined {
    const before = lastShownBefore(stepAt(id));
    return before === undefined ? undefined : fromStory(ELSEWHERE.reduce((least, e) => (e.at >= before ? Math.min(least, e.from) : least), lowestPast(before)));
}
/** The step's own end; none for one nothing read shows. */
export function ff7StepDone(id: string): Condition | undefined {
    const step = STEPS[stepAt(id)];
    return step && doneOf(step).done;
}

const textOf = (step: GuideStep): string =>
    [`${step.place}. ${step.text}`, ...(step.missable ?? []).map(m => `Can be lost: ${m.what.replace(/\.$/, '')}, until ${m.until}`)].join(' ');

const walkthrough: Walkthrough = {
    chapters: WALKTHROUGH.map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        steps: chapter.steps.map(step => ({ id: step.id, title: step.title, text: textOf(step), ...placeOf(step), ...doneOf(step) })),
    })),
};

const laterRows = ({ later = [] }: QuestEntry): NonNullable<ReferenceEntry['rows']> => later.map(({ label, how, from }) => ({ label, detail: how, revealWhen: fromStory(from) }));

/** Its name and what it does, and from `told` on where it is and how to get it. */
function namedEntry(entry: QuestEntry, told: number): ReferenceEntry {
    const does = SKILLS_DO[entry.id] ?? SUMMONS_DO[entry.id];
    const needs = entry.needs === undefined ? '' : ` Needs: ${entry.needs}.`.replace('..', '.');
    return {
        id: entry.id,
        title: entry.name,
        ...(entry.missable ? { badge: 'Can be lost' } : {}),
        ...(does === undefined ? {} : { summary: does }),
        rows: [{ label: entry.where, detail: `${entry.when} ${entry.how}${needs}`, revealWhen: fromStory(told) }, ...laterRows(entry)],
    };
}

function questEntry(entry: QuestEntry): ReferenceEntry {
    const told = FF7_PLACE_TOLD_FROM[entry.id];
    if (told !== undefined) return namedEntry(entry, told);
    return {
        id: entry.id,
        title: entry.name,
        ...(entry.missable ? { badge: 'Can be lost' } : {}),
        summary: entry.when,
        where: entry.where,
        ...(entry.needs === undefined ? {} : { needsText: entry.needs }),
        ...(entry.reward === undefined ? {} : { reward: entry.reward }),
        notes: [entry.how],
        ...ff7SideStatus(entry.id),
    };
}

const questSection = (list: QuestList): ReferenceSection => ({
    id: list.id,
    title: list.title,
    intro: list.intro,
    defaultOpen: false,
    entries: list.entries.map(questEntry),
});

/** The lists that stand on another's page, before or after its own lines: the Manual has room for so many. */
const JOINED: Readonly<Record<string, readonly string[]>> = {
    'side-quests': ['optional-party', 'side-quests'],
    'chocobo-breeding': ['chocobo-breeding', 'materia-caves'],
    'enemy-skills': ['enemy-skill-materia', 'enemy-skills'],
};
const LISTS = [...SIDE_QUESTS, ...COLLECTIONS, ...ENEMY_SKILLS];
const lists = LISTS.filter(({ id }) => id in JOINED || !Object.values(JOINED).flat().includes(id)).map(list => {
    const joined = (JOINED[list.id] ?? [list.id]).flatMap(id => LISTS.filter(other => other.id === id));
    return questSection({ ...list, intro: joined.map(({ intro }) => intro).join(' '), entries: joined.flatMap(({ entries }) => entries) });
});

/** The player has come to step `at`: the last one before it that anything shows is over. Always so for the first. */
function lastShownBefore(at: number): number | undefined {
    let before: number | undefined;
    for (const shown of SHOWN) if (shown.at < at) before = shown.at;
    return before;
}
function reached(at: number): Pick<ReferenceEntry, 'revealWhen'> {
    const before = lastShownBefore(at);
    return before === undefined ? {} : { revealWhen: pastFrom(before) };
}

const stepsNaming = textsNaming(STEPS.map(step => `${step.title} ${textOf(step)}`));

/** From when a thing may be named: once the player has come to the first step that names it. None for one no step names. */
export function ff7NamedFromStep(name: string): Pick<ReferenceEntry, 'revealWhen'> {
    const [at] = stepsNaming(name);
    return at === undefined ? {} : reached(at);
}

/**
 * The story's fights. Who it is can tell, so a line names the place, and the name comes when the player
 * opens it. The place can tell too, so it waits until the player has come to the step. "Fight:" is there
 * for the app, which holds back every title that names a gated entry: "Fly to Mideel" is not to be one.
 */
const fights: ReferenceSection = {
    id: 'story-fights',
    title: 'The story’s fights',
    intro: 'In the order you meet them, by where they are.',
    defaultOpen: false,
    entries: STEPS.flatMap((step, at) =>
        step.fight
            ? [{ id: `fight_${step.id}`, title: `Fight: ${step.place}`, summary: 'Who is there, and how to win.', ...reached(at), notes: [`${step.fight.name}. ${step.fight.tip}`] }]
            : [],
    ),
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

export const FF7_GUIDE: Pick<Catalogue, 'missions' | 'missionSections' | 'walkthrough' | 'reference'> = {
    ...FF7_SIDE_MISSIONS,
    walkthrough,
    reference: [howTo, ...lists, fights],
};
