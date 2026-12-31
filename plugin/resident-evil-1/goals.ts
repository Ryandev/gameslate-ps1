import { re2PinPlace } from '../resident-evil-2/goals.js';
import { isPlayed, storyStepPin } from '../resident-evil-2/story-steps.js';
import type { Re3Page } from '../resident-evil-3/places.js';
import { re3StepMarks, type Re3Mark, type Re3MarkedStep, type Re3Way } from '../resident-evil-3/step-marks.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import type { Re1Step, Re1StoryId } from './notes/shape.js';
import { RE1_CHAPTERS } from './notes/walkthrough.js';
import { re1PageOf, type Re1Pin } from './pins.js';
import type { Re1Place } from './rooms-named.js';
import { re1RoomNamed } from './signs.js';
import { RE1_STORIES } from './stories.js';

/*
 * Where Next's mark goes, as in the other two: on the pin of the step's thing or door once its room is been in, and until then, and for every
 * other step, on a mark of its own (Resident Evil 3's `step-marks.ts`). A thing can be in one spot for some of the four games and in another
 * for the rest: then the step has a mark for each.
 */

const STEPS: readonly Re1Step[] = RE1_CHAPTERS.flatMap(c => c.steps);
/** Those with a mark of their own, each for the stories of the steps that share it as well. */
const MARKED: readonly Re1Step[] = STEPS.filter(s => s.sharesPin === undefined).map(step => ({ ...step, stories: [...step.stories, ...STEPS.filter(s => s.sharesPin === step.id).flatMap(s => s.stories)] }));

const isIn = ({ page }: Re1Pin, room: Re1Place): boolean => {
    const at = re1PageOf(room);
    return page.floor === at.floor && page.piece === at.piece;
};
const isOf = (pin: Re1Pin, step: Re1Step): boolean => {
    if (pin.of === null || !isIn(pin, re1RoomNamed(step.room))) return false;
    const { set, mark } = pin.of;
    if (step.door !== undefined) return set === RE1_FLAG_SETS.doors && mark === step.door;
    return set === RE1_FLAG_SETS.pickups && step.done.some(sign => sign.kind === 'pickups' && sign.mark === mark);
};
export const re1StepPinIn = (pins: readonly Re1Pin[], step: Re1Step, story: Re1StoryId): Re1Pin | undefined => pins.find(p => p.stories.includes(story) && isOf(p, step));

/** The pins, each that a step is about marked while that step is next. */
export function re1WithGoals(pins: readonly Re1Pin[]): Re1Pin[] {
    const stepOf = new Map(STEPS.flatMap(step => step.stories.flatMap(story => {
        const pin = re1StepPinIn(pins, step, story);
        return pin ? [[pin, step] as const] : [];
    })));
    return pins.map(pin => {
        const step = stepOf.get(pin);
        return step ? { ...pin, mark: { ...pin.mark, goal: { locationId: step.area, pinId: storyStepPin(step), always: true } } } : pin;
    });
}

/** The step's marks: one for every spot it has. */
function marksOf(step: Re1Step, pins: readonly Re1Pin[]): Re3MarkedStep[] {
    const spots = new Map<Re1Pin | undefined, Re1StoryId[]>();
    for (const story of step.stories) {
        const pin = re1StepPinIn(pins, step, story);
        spots.set(pin, [...(spots.get(pin) ?? []), story]);
    }
    const pinId = storyStepPin(step);
    return [...spots].map(([pin, stories], i) => ({
        id: i === 0 ? pinId : `${pinId}_${i + 1}`,
        pinId,
        label: re2PinPlace(step.place),
        area: step.area,
        room: re1RoomNamed(step.room),
        pin,
        ...(stories.length === RE1_STORIES.length ? {} : { notIn: { not: isPlayed(stories) } }),
    }));
}

export const re1StepPins = (pages: readonly Re3Page[], pins: readonly Re1Pin[], ways: readonly Re3Way[]): Re3Mark[] =>
    re3StepMarks({ pages, ways, pageOf: re1PageOf }, MARKED.flatMap(step => marksOf(step, pins)));
