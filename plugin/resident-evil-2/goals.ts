import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { RE2_FLAG_SETS } from './flag-sets.js';
import type { Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2NearMarks, type Re2Way } from './near-marks.js';
import { re2PageOf, type Re2Page } from './pages.js';
import type { Re2Pin } from './pins.js';
import { re2BeenFlag, re2GoalCell } from './places.js';
import { re2BestOn, type Re2FloorOf } from './set-out.js';
import { re2MiddleOf, type Re2Floors } from './sheets.js';
import { re2MarkOf, re2RoomOf, re2StepPin } from './steps.js';

/*
 * Where Next's mark goes. A step whose thing or door has a pin marks that pin once its room is been in; until then, and for every
 * other step, it has a mark of its own, drawn only while the step is next: on the same spot, or in the middle of its room. While that
 * room isn't drawn, others stand in for it (`near-marks.ts`), and the Map leaves the step's own out by its cell. It isn't hidden then: Missions
 * asks for it by its name, and one that is hidden can't be shown on the Map.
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
    readonly middleOn: (page: Re2Page) => MapLandmark['world'];
}
interface Spot {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    /** The pin that takes the mark over once the room is been in. */
    readonly isPinned: boolean;
}

/** The middle of a room, on its floor. Each room's is looked for once. */
function middlesOn(floors: Re2Floors, floorOf: Re2FloorOf): (page: Re2Page) => MapLandmark['world'] {
    const known = new Map<string, MapLandmark['world']>();
    return page => {
        const key = `${page.floor}-${page.piece}`;
        const before = known.get(key);
        if (before) return before;
        const piece = floors[page.floor]?.pieces[page.piece];
        guardNotNull(piece, `no piece ${key}`);
        const { x, y } = re2BestOn(floorOf(page), re2MiddleOf(piece));
        const world: MapLandmark['world'] = [x, 0, y];
        known.set(key, world);
        return world;
    };
}

function spotFor({ pins, floors, middleOn }: Ground, step: Re2Step, story: Re2StoryId): Spot | null {
    const pin = pinFor(pins, step, story);
    if (pin) return { page: pin.page, world: pin.mark.world, isPinned: true };
    const page = re2PageOf({ ...re2RoomOf(step.room), level: 0, isScenarioB: story.endsWith('b'), cameFrom: 0, entry: 0, hasHappened: () => false });
    return floors[page.floor]?.pieces[page.piece] ? { page, world: middleOn(page), isPinned: false } : null;
}

/** The step's place as a pin has room for it: the pin stands on its floor already, and Missions says which one that is. */
export function re2PinPlace(place: string): string {
    const short = place.replace(/^B?\d+F?(?: of [^,]+)?, /, '').replace(/^the room (?=behind|south)/, '');
    return short.charAt(0).toUpperCase() + short.slice(1);
}

/** Each step's own mark: one for every spot it has, as two stories may do the same thing in two places. */
export function re2StepPins(pins: readonly Re2Pin[], ways: readonly Re2Way[], floors: Re2Floors, floorOf: Re2FloorOf): Placed[] {
    const middleOn = middlesOn(floors, floorOf);
    return STEPS.flatMap(step => {
        const spots = new Map<string, { readonly spot: Spot; readonly stories: Re2StoryId[] }>();
        for (const story of step.stories) {
            const spot = spotFor({ pins, floors, middleOn }, step, story);
            if (!spot) continue;
            const key = JSON.stringify(spot);
            const known = spots.get(key);
            if (known) known.stories.push(story);
            else spots.set(key, { spot, stories: [story] });
        }
        return [...spots.values()].flatMap(({ spot: { page, world, isPinned }, stories }, i): Placed[] => {
            const pinId = re2StepPin(step);
            const others: Condition = { not: { any: stories.map(variant => ({ variant })) } };
            const been: Condition = { flag: re2BeenFlag(page.floor, page.piece) };
            const id = i === 0 ? pinId : `${pinId}_${i + 1}`;
            const told = { label: re2PinPlace(step.place), kind: 'poi', goal: { locationId: step.area, pinId } } as const;
            const near = re2NearMarks({ page, room: step.room, stories }, ways, floors, middleOn);
            return [
                { page, mark: { ...told, id, world, cell: re2GoalCell(page.piece), hiddenWhen: { any: [others, ...(isPinned ? [been] : [])] } } },
                ...near.map((n, j): Placed => ({ page: n.page, mark: { ...told, id: `${id}_near_${j + 1}`, world: n.world, hiddenWhen: { any: [others, { not: n.showWhen }] } } })),
            ];
        });
    });
}
