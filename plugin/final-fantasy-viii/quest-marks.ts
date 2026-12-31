import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { FF8_BOSSES } from './bosses.js';
import { ff8StandsAt, type Ff8Finds, type Ff8Spot } from './finds.js';
import { FF8_CARDS } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ff8FieldLocation, ff8WayInPinId } from './places.js';
import { ff8DoneOf, ff8PlacedMarks, ff8QuestPinId, ff8StaysOf, ff8WhoPinId, FF8_SIDES, FF8_SIDE_SECTIONS, type Ff8Mark, type Ff8Side, type Ff8Stay } from './side-quests.js';
import { FF8_STEPS, type Ff8Step } from './steps.js';

/*
 * The marks that stand for what our own pages tell of: who plays for a rare card, where a side quest is done, and where the
 * story's next step is. Each is found in the player's disc by what the scripts there do, never by a number of ours.
 */
/** As a game begins the rare card N is with whoever has this number and N; the script that begins a game of cards says it. */
const FIRST_HOLDER = 123;
export const ff8HolderOf = (card: string): number => FF8_CARDS.indexOf(card) + FIRST_HOLDER;
export const ff8BitOf = ({ variable, bit }: Pick<Ff8Mark, 'variable' | 'bit'>): number => 8 * variable + Math.log2(bit);

interface Ff8Shown {
    readonly from: number;
    readonly until?: number;
}
type Pin = Omit<MapLandmark, 'world'>;
export interface Ff8QuestMark {
    readonly field: number;
    readonly isHere: (spot: Ff8Spot) => boolean;
    /** The story's counts it is there from and until: the first says where it stands. */
    readonly stays: readonly Ff8Shown[];
    readonly pin: Pin;
}
const story = (gte: number): Condition => ({ counter: 'story', gte });
const told = (words: string, from: Condition): Pick<Pin, 'context' | 'contextRevealWhen' | 'revealWhen'> => ({ context: words, contextRevealWhen: from, revealWhen: from });

/** Gone between one stay and the next, and after the last. */
function goneAfter(stays: readonly Ff8Shown[]): Pick<Pin, 'hiddenWhen'> {
    const gone = stays.flatMap(({ until }, i): Condition[] => {
        const back = stays[i + 1]?.from;
        if (until === undefined) return [];
        return [back === undefined ? story(until) : { all: [story(until), { not: story(back) }] }];
    });
    const [only] = gone;
    return only === undefined ? {} : { hiddenWhen: gone.length === 1 ? only : { any: gone } };
}
const shown = ({ from, until }: Partial<Ff8Stay>, line: Ff8Shown): Ff8Shown => { const end = until ?? line.until; return { from: from ?? line.from, ...(end === undefined ? {} : { until: end }) }; };

/** A person has one mark a place, a line of ours that takes another's place from a later count on included. */
function peopleOf(side: Ff8Side): Ff8QuestMark[] {
    const { id, reward = '', later, lostFrom } = side;
    const until = (count: number | undefined): Partial<Ff8Shown> => (count === undefined ? {} : { until: count });
    /* the later line has a place of its own, or none: never the first one's */
    const lines = [{ ...side, id, line: { from: side.from, ...until(later?.from ?? lostFrom) } }, ...(later === undefined ? [] : [{ ...later, id: `${id}_later`, line: { from: later.from, ...until(lostFrom) } }])];
    return lines.flatMap(({ id: own, who, title, detail, line }) => [...new Set(ff8StaysOf(who).map(s => s.field))].map((field): Ff8QuestMark => {
        const stays = ff8StaysOf(who).filter(s => s.field === field).map(s => shown(s, line));
        return {
            field, stays, isHere: spot => spot.players.includes(ff8HolderOf(reward.replace(/ Card$/, ''))),
            pin: {
                id: ff8WhoPinId(own, field), label: who?.name ?? '', kind: 'npc', category: PIN_CATEGORIES.people, collectedBy: ff8DoneOf(side),
                ...told([`${title}, for the ${reward}.`, ...(detail === undefined ? [] : [detail])].join(' '), story(stays[0]?.from ?? line.from)), ...goneAfter(stays),
            },
        };
    }));
}
/** What its list says of all of them, for one with nothing more to say. */
function noteOf(side: Ff8Side): string {
    const section = FF8_SIDE_SECTIONS.find(s => s.sides.includes(side));
    guardNotNull(section, `${side.id} is in no list`);
    return section.note;
}
/** What the script gives, or remembers, is where it is done; what has a find's mark or a boss's already has no second one. */
function questsOf(side: Ff8Side): Ff8QuestMark[] {
    const { id, title, detail, from, lostFrom, find, boss, who } = side;
    if (find !== undefined || boss !== undefined || who !== undefined) return [];
    return ff8PlacedMarks(side).map((mark): Ff8QuestMark => {
        const stays = (mark.stays ?? [{}]).map(s => shown(s, { from, ...(lostFrom === undefined ? {} : { until: lostFrom }) }));
        return {
            field: mark.field, stays, isHere: spot => spot.marks.includes(ff8BitOf(mark)),
            pin: {
                id: ff8QuestPinId(id, mark.field), label: title, kind: 'poi', category: PIN_CATEGORIES.quests, collectedBy: ff8DoneOf(side),
                ...told(detail ?? noteOf(side), story(from)), ...goneAfter(stays),
            },
        };
    });
}
export const FF8_QUEST_MARKS: readonly Ff8QuestMark[] = FF8_SIDES.flatMap(side => [...peopleOf(side), ...questsOf(side)]);
export const ff8QuestPins = (field: number, { spots }: Ff8Finds): { readonly at: Ff8Spot['at']; readonly pin: Pin }[] =>
    FF8_QUEST_MARKS.filter(m => m.field === field).flatMap(({ isHere, stays, pin }) => { const spot = spots.find(isHere); return spot === undefined ? [] : [{ at: ff8StandsAt(spot, stays[0]?.from ?? 0), pin }]; });

const beganAt = (step: Ff8Step): number => FF8_STEPS[FF8_STEPS.indexOf(step) - 1]?.until ?? 0;
/** The mark Next is shown by: the boss's own where the step is the fight, or one of the step's. A step out on the World Map has the way in it goes to, if any. */
export function ff8StepPinId(step: Ff8Step): string | undefined {
    if (step.place === 'world') return step.way === undefined ? undefined : ff8WayInPinId(step.way);
    const boss = FF8_BOSSES.find(b => b.field === step.place && b.since === beganAt(step));
    return boss === undefined ? `next_${step.id}` : `boss_${boss.id}`;
}
/** Where a script that somebody sets off ends the step, or else the middle of the place, for there it goes on by itself. */
export function ff8NextPins(field: number, { spots }: Ff8Finds, middle: Ff8Spot['at'] | null): { readonly at: Ff8Spot['at']; readonly pin: Pin }[] {
    return FF8_STEPS.flatMap(step => {
        const id = ff8StepPinId(step);
        if (step.place !== field || id !== `next_${step.id}`) return [];
        const spot = spots.find(s => s.counts.includes(step.until));
        const at = spot === undefined ? middle : ff8StandsAt(spot, beganAt(step));
        const context = spot === undefined ? 'The story goes on in this place.' : 'The story goes on here.';
        return at === null ? [] : [{ at, pin: { id, label: step.title, kind: 'poi', context, goal: { locationId: ff8FieldLocation(field), pinId: id } } }];
    });
}
