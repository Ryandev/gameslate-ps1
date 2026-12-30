import type { Condition, MapLandmark } from '@gameslate/sdk';
import { RE2_FLAG_SETS } from './flag-sets.js';
import type { Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2PageOf, type Re2Page } from './pages.js';
import type { Re2Pin } from './pins.js';
import { re2BeenFlag } from './places.js';
import { re2BestOn, type Re2FloorOf } from './set-out.js';
import type { Re2Floors } from './sheets.js';
import { re2MarkOf, re2RoomOf, re2StepPin } from './steps.js';

/*
 * Where Next's mark goes. A step whose thing or door has a pin marks that pin once its room is been in; until then, and for every
 * other step, it has a mark of its own, drawn only while the step is next: on the same spot, or in the middle of its room.
 */

const STEPS: readonly Re2Step[] = RE2_CHAPTERS.flatMap(c => c.steps);

type Placed = Pick<Re2Pin, 'page' | 'mark'>;

const isOf = ({ of, room }: Re2Pin, step: Re2Step): boolean =>
    room === step.room &&
    (step.door === undefined
        ? [...step.done, ...(step.orDone ?? [])].some(sign => (sign.kind === 'pickups' || sign.kind === 'latePickups') && of.set === RE2_FLAG_SETS[sign.kind] && of.mark === re2MarkOf(sign))
        : of.set === RE2_FLAG_SETS.doors && of.mark === step.door);
const pinFor = (pins: readonly Re2Pin[], step: Re2Step, story: Re2StoryId): Re2Pin | undefined => pins.find(p => isOf(p, step) && p.stories.includes(story));

/** The pins of the disc, each that a step is about marked while that step is next. */
export function re2WithGoals(pins: readonly Re2Pin[]): Re2Pin[] {
    return pins.map(pin => {
        const step = STEPS.find(s => isOf(pin, s) && s.stories.some(story => pin.stories.includes(story)));
        return step ? { ...pin, mark: { ...pin.mark, goal: { locationId: step.area, pinId: re2StepPin(step), always: true } } } : pin;
    });
}

interface Ground {
    readonly pins: readonly Re2Pin[];
    readonly floors: Re2Floors;
    readonly floorOf: Re2FloorOf;
}
interface Spot {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    /** The pin that takes the mark over once the room is been in. */
    readonly isPinned: boolean;
}

function spotFor({ pins, floors, floorOf }: Ground, step: Re2Step, story: Re2StoryId): Spot | null {
    const pin = pinFor(pins, step, story);
    if (pin) return { page: pin.page, world: pin.mark.world, isPinned: true };
    const page = re2PageOf({ ...re2RoomOf(step.room), level: 0, isScenarioB: story.endsWith('b'), cameFrom: 0, entry: 0, hasHappened: () => false });
    const piece = floors[page.floor]?.pieces[page.piece];
    if (!piece) return null;
    const { x, y } = re2BestOn(floorOf(page), { x: piece.x + piece.width / 2, y: piece.y + piece.height / 2 });
    return { page, world: [x, 0, y], isPinned: false };
}

/** The step's place as a pin has room for it: the pin stands on its floor already, and Missions says which one that is. */
export function re2PinPlace(place: string): string {
    const short = place.replace(/^B?\d+F?(?: of [^,]+)?, /, '').replace(/^the room (?=behind|south)/, '');
    return short.charAt(0).toUpperCase() + short.slice(1);
}

/** Each step's own mark: one for every spot it has, as two stories may do the same thing in two places. */
export function re2StepPins(pins: readonly Re2Pin[], floors: Re2Floors, floorOf: Re2FloorOf): Placed[] {
    return STEPS.flatMap(step => {
        const spots = new Map<string, { readonly spot: Spot; readonly stories: Re2StoryId[] }>();
        for (const story of step.stories) {
            const spot = spotFor({ pins, floors, floorOf }, step, story);
            if (!spot) continue;
            const key = JSON.stringify(spot);
            const known = spots.get(key);
            if (known) known.stories.push(story);
            else spots.set(key, { spot, stories: [story] });
        }
        return [...spots.values()].map(({ spot: { page, world, isPinned }, stories }, i): Placed => {
            const pinId = re2StepPin(step);
            const others: Condition = { not: { any: stories.map(variant => ({ variant })) } };
            const been: Condition = { flag: re2BeenFlag(page.floor, page.piece) };
            return {
                page,
                mark: { id: i === 0 ? pinId : `${pinId}_${i + 1}`, label: re2PinPlace(step.place), world, kind: 'poi', goal: { locationId: step.area, pinId }, hiddenWhen: isPinned ? { any: [others, been] } : others },
            };
        });
    });
}
