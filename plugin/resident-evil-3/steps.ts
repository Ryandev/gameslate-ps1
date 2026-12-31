import { guardNotNull, type Condition, type Walkthrough } from '@mabelguide/sdk';
import { textsNaming } from '../texts-naming.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import type { Re3Chapter, Re3Sign, Re3Step } from './notes/shape.js';
import { RE3_CHAPTERS, RE3_USED_ON_THE_WAY } from './notes/walkthrough.js';
import { re3BeenFlag, re3HaveFlag } from './places.js';
import { re3AreaOfRoom, re3RoomNamed } from './rooms-named.js';
import { RE3_MENUS_ID } from './source.js';

/*
 * The walkthrough: when each step is over, and from when it may be read. There is one story, and what the player chooses in it changes only
 * the order and the place of some things, so a step ends by whichever sign of it comes.
 */

/** None of it is there on the title screen. */
const IN_PLAY: Condition = { not: { at: RE3_MENUS_ID } };
const any = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { any: [...conditions] });
const all = (conditions: readonly Condition[]): Condition => (conditions.length === 1 && conditions[0] ? conditions[0] : { all: [...conditions] });

const beenIn = (room: string): Condition => {
    const { sheet, place } = re3RoomNamed(room);
    return { flag: re3BeenFlag(sheet, place) };
};
export function re3SignShown(sign: Re3Sign): Condition {
    if (sign.kind === 'been') return beenIn(sign.room);
    if (sign.kind === 'held') return any(sign.items.map(item => ({ flag: re3HaveFlag(item) })));
    return { bit: { set: RE3_FLAG_SETS[sign.kind], index: sign.mark >> 3, mask: 1 << (sign.mark & 7) } };
}

interface Placed {
    readonly step: Re3Step;
    readonly chapter: Re3Chapter;
}
const PLACED: readonly Placed[] = RE3_CHAPTERS.flatMap(chapter => chapter.steps.map(step => ({ step, chapter })));
const BY_ID: ReadonlyMap<string, Placed> = new Map(PLACED.map(placed => [placed.step.id, placed] as const));
const MAIN = PLACED.filter(({ chapter }) => !chapter.optional);
const placedOf = (id: string): Placed => {
    const placed = BY_ID.get(id);
    guardNotNull(placed, `no step ${id}`);
    return placed;
};

const over = new Map<Re3Step['id'], Condition>();
/** Nothing in the game ends the last step: it says so, for with no word on it Next would pass it by for one who did every detour. */
const NEVER: Condition = { all: [IN_PLAY, { not: IN_PLAY }] };
export function re3StepOver({ step, chapter }: Placed): Condition {
    const known = over.get(step.id);
    if (known) return known;
    const made = overBy(step, chapter);
    over.set(step.id, made);
    return made;
}
function overBy(step: Re3Step, chapter: Re3Chapter): Condition {
    if (step.done.length === 0) return NEVER;
    const ways = [all(step.done.map(signs => any(signs.map(re3SignShown)))), ...(chapter.past ?? []).map(beenIn)];
    return any(ways);
}

/** Its tick: it waits for the steps that a later chapter needs too. What comes after it is come to all the same. */
const tickOf = (placed: Placed): Condition => all([re3StepOver(placed), ...(placed.step.waitsFor ?? []).map(id => re3StepOver(placedOf(id)))]);

/** The step that has to be over before this one is come to. */
function before({ step, chapter }: Placed): Placed | undefined {
    if (step.after !== undefined) return placedOf(step.after);
    return chapter.optional ? undefined : MAIN[MAIN.findIndex(m => m.step === step) - 1];
}

/* asked for by every thing a step names, so each step's is made once */
const opened = new Map<Re3Step['id'], Condition>();

/** Come to, or done out of turn already: a title says what is to come. */
export function re3CameTo(id: Re3Step['id']): Condition {
    const known = opened.get(id);
    if (known) return known;
    const placed = placedOf(id);
    const last = before(placed);
    const open = last ? any([re3StepOver(last), re3StepOver(placed)]) : IN_PLAY;
    opened.set(id, open);
    return open;
}

const firstOf = ({ steps, id }: Re3Chapter): Re3Step => {
    const [first] = steps;
    guardNotNull(first, `${id} has no steps`);
    return first;
};
/** A chapter's heading waits for its first step; that of the detours for any of them. */
const openChapter = (chapter: Re3Chapter): Condition => (chapter.optional ? any(chapter.steps.map(s => re3CameTo(s.id))) : re3CameTo(firstOf(chapter).id));

export const re3StepText = ({ place, text }: Re3Step): string => `${place}. ${text}`;
/** The step's own pin on its area's map (`goals.ts`). */
export const re3StepPin = ({ id }: Pick<Re3Step, 'id'>): string => `goal_${id}`;

function stepOf(placed: Placed): Walkthrough['chapters'][number]['steps'][number] {
    const { step } = placed;
    return {
        id: step.id,
        title: step.title,
        text: re3StepText(step),
        locationId: re3AreaOfRoom(step.room),
        pinId: re3StepPin(step),
        when: IN_PLAY,
        revealWhen: re3CameTo(step.id),
        done: tickOf(placed),
    };
}

export const RE3_WALKTHROUGH: Walkthrough = {
    chapters: RE3_CHAPTERS.map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        ...(chapter.optional ? { optional: true } : {}),
        revealWhen: openChapter(chapter),
        steps: chapter.steps.map(step => stepOf({ step, chapter })),
    })),
};

/** The thing that a sign is of, by the first of the names it goes on to have. */
const thingOf = (sign: Re3Sign | undefined): string | undefined => (sign?.kind === 'held' ? sign.items[0] : sign?.kind === 'pickups' || sign?.kind === 'latePickups' ? sign.item : undefined);
/**
 * What says that a thing was taken though it isn't carried any more: its own signs, and the rooms and locks that stand in for the first of
 * a step's, which come after it. Another thing isn't one: who holds what tells who is played, and one of those is so from the start.
 */
const WAS_HAD = new Map<string, Condition[]>();
for (const { step, chapter } of PLACED)
    for (const signs of step.done) {
        const first = thingOf(signs[0]);
        for (const sign of signs) {
            const item = thingOf(sign) ?? first;
            if (item !== undefined) WAS_HAD.set(item, [...(WAS_HAD.get(item) ?? []), re3SignShown(sign)]);
        }
        if (first !== undefined) WAS_HAD.set(first, [...(WAS_HAD.get(first) ?? []), ...(chapter.past ?? []).map(beenIn)]);
    }
for (const [item, signs] of RE3_USED_ON_THE_WAY) WAS_HAD.set(item, signs.map(re3SignShown));
export const re3WasHad = (item: string): readonly Condition[] => WAS_HAD.get(item) ?? [];
/** Everything that some sign says the player took. */
export const RE3_TAKEN_BY_STEPS: readonly string[] = [...WAS_HAD.keys()];

const stepsNaming = textsNaming(PLACED.map(({ step }) => `${step.title} ${re3StepText(step)}`));
/** The steps that name a thing: once one is come to, the thing may be named. */
export const re3NamedFrom = (name: string): Condition[] => stepsNaming(name).flatMap(at => PLACED[at] ?? []).map(({ step }) => re3CameTo(step.id));
