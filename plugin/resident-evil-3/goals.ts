import type { Condition, MapLandmark } from '@mabelguide/sdk';
import { re2PinPlace } from '../resident-evil-2/goals.js';
import type { Re2Page } from '../resident-evil-2/pages.js';
import { re2BoundsOf, re2RealDots } from '../resident-evil-2/room-drawings.js';
import type { Re2PlacedPlan } from '../resident-evil-2/room-joins.js';
import { re2BestOn } from '../resident-evil-2/set-out.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import type { Re3Step } from './notes/shape.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import { re3PageNumber, re3PageNumberOf, re3SheetOfPage } from './pages.js';
import type { Re3Pin } from './pins.js';
import { re3BeenFlag, re3GoalCell, re3HereFlag, re3NearestTo, re3ShownFlag, type Re3Page } from './places.js';
import type { Re3Disc } from './rooms-disc.js';
import { re3AreaOfRoom, re3RoomNamed, type Re3NamedRoom } from './rooms-named.js';
import { re3DotOf } from './rooms-on-map.js';
import { RE3_LEAST_REACH } from './scripts.js';
import { re3StepPin, re3WasHad, RE3_TAKEN_BY_STEPS } from './steps.js';
import { re3ThingLabel } from './things.js';

/*
 * Where Next's mark goes, as in Resident Evil 2: on the pin of the step's thing or door once its room is been in, and until then, and for
 * every other step, on a mark of its own. While that room isn't drawn the mark waits on the door that leads there, when the player is next
 * to it, and otherwise in the nearest room that is drawn.
 */

const STEPS: readonly Re3Step[] = RE3_CHAPTERS.flatMap(c => c.steps);
/** The marks of the first two stages that the steps say the thing of. */
const SAID = new Map(STEPS.flatMap(s => s.done.flat().flatMap(sign => (sign.kind === 'pickups' && sign.item !== undefined ? [[sign.mark, sign.item] as const] : []))));
export interface Re3Mark {
    readonly page: Re2Page;
    readonly mark: MapLandmark;
}

const pageOf = ({ sheet, place }: Re3NamedRoom): Re2Page => ({ floor: re3PageNumber(sheet, place), piece: place });
const isSame = (a: Re2Page, b: Re2Page): boolean => a.floor === b.floor && a.piece === b.piece;

/** A pin of the later stages is known by its thing: the steps there end by what is held or was used. */
function isOf({ of, page, mark }: Re3Pin, step: Re3Step): boolean {
    if (!isSame(page, pageOf(re3RoomNamed(step.room)))) return false;
    if (step.door !== undefined) return of.set === RE3_FLAG_SETS.doors && of.marks.includes(step.door);
    return step.done.flat().some(sign => {
        if (sign.kind === 'pickups') return of.set === RE3_FLAG_SETS.pickups && of.marks.includes(sign.mark);
        return sign.kind === 'held' && of.set === RE3_FLAG_SETS.latePickups && sign.items.some(item => re3ThingLabel(item) === mark.label);
    });
}

/** What lies in either of two places is ticked by the one the player had it from as well, or the other would stay. */
function tickedBySteps(pin: Re3Pin): Re3Pin {
    const { of, mark, page } = pin;
    const isSaid = (item: string): boolean => (of.set === RE3_FLAG_SETS.latePickups ? re3ThingLabel(item) === mark.label : of.marks.some(taken => SAID.get(taken) === item));
    const had = RE3_TAKEN_BY_STEPS.filter(isSaid).flatMap(re3WasHad);
    if (mark.collectedBy === undefined) return pin;
    const taken = had.length === 0 ? mark.collectedBy : { any: [mark.collectedBy, ...had] };
    /* what can be had from elsewhere has no tick here before the room is drawn: it would stand in the empty */
    return { ...pin, mark: { ...mark, collectedBy: { all: [taken, { flag: re3ShownFlag(re3SheetOfPage(page.floor), page.piece) }] } } };
}

/** The pins of the disc, the one that each step is about marked while that step is next: a spot that holds either of two things has two. */
export function re3WithGoals(pins: readonly Re3Pin[]): Re3Pin[] {
    const stepOf = new Map(STEPS.flatMap(step => {
        const pin = pins.find(p => isOf(p, step));
        return pin ? [[pin, step] as const] : [];
    }));
    return pins.map(known => {
        const [step, pin] = [stepOf.get(known), tickedBySteps(known)];
        return step ? { ...pin, mark: { ...pin.mark, goal: { locationId: re3AreaOfRoom(step.room), pinId: re3StepPin(step), always: true } } } : pin;
    });
}

/** A door the player can go through, but for a key, and where it is on its page. */
export interface Re3Way {
    readonly from: Re3NamedRoom;
    readonly to: Re3NamedRoom;
    readonly world: MapLandmark['world'];
}
const FROM_OTHER_SIDE = 255;
export const re3WaysOf = (disc: Re3Disc): Re3Way[] =>
    disc.rooms.flatMap(room => room.doors.flatMap((door): Re3Way[] => {
        if (door.reach < RE3_LEAST_REACH || !door.isRun || door.lock?.key === FROM_OTHER_SIDE) return [];
        const [here, there] = [re3DotOf(disc, room, door), re3DotOf(disc, door.to, door.arrives)];
        return here && there ? [{ from: here.place, to: there.place, world: [here.dot[0], 0, here.dot[1]] }] : [];
    }));

const isPlace = (a: Re3NamedRoom, b: Re3NamedRoom): boolean => a.sheet === b.sheet && a.place === b.place;

function middleOf({ plan }: Re2PlacedPlan): MapLandmark['world'] {
    const { x, y, width, height } = re2BoundsOf(plan);
    const best = re2BestOn(re2RealDots(plan), { x: x + width / 2, y: y + height / 2 });
    return [best.x, 0, best.y];
}

interface Ground {
    readonly page: Re3Page;
    readonly pages: readonly Re3Page[];
    readonly ways: readonly Re3Way[];
    readonly middles: ReadonlyMap<string, MapLandmark['world']>;
}
const placeKey = ({ sheet, place }: Re3NamedRoom): string => `${sheet} ${place}`;

interface Near {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    readonly showWhen: Condition;
}
/** The marks that stand in for one in a room that isn't drawn: one on a door of each room beside it, and one in each room of its page. */
function nearMarks({ page, pages, ways, middles }: Ground, goal: Re3NamedRoom): Near[] {
    const isDrawn = ({ sheet, place }: Re3NamedRoom): boolean => pages.some(p => p.sheet === sheet && p.plans.some(({ piece }) => piece === place));
    const isGone: Condition = { not: { flag: re3ShownFlag(goal.sheet, goal.place) } };
    const beside = ways.filter(way => isPlace(way.to, goal) && !isPlace(way.from, goal) && isDrawn(way.from));
    /* a room with two doors there has the mark on one of them */
    const doors = beside.filter((way, i) => beside.findIndex(other => isPlace(other.from, way.from)) === i)
        .map(({ from, world }) => ({ page: pageOf(from), world, isHere: { flag: re3HereFlag(from.sheet, from.place) } satisfies Condition }));
    const others = re3NearestTo(page, goal.place).map(place => ({ sheet: goal.sheet, place }));
    return [
        ...doors.map((door): Near => ({ page: door.page, world: door.world, showWhen: { all: [isGone, door.isHere] } })),
        ...others.flatMap((other, i): Near[] => {
            const world = middles.get(placeKey(other));
            const shown = (at: Re3NamedRoom): Condition => ({ flag: re3ShownFlag(at.sheet, at.place) });
            return world ? [{ page: pageOf(other), world, showWhen: { all: [isGone, shown(other), ...[...others.slice(0, i).map(shown), ...doors.map(d => d.isHere)].map(not => ({ not }))] } }] : [];
        }),
    ];
}

/** Each step's own mark, and those that stand in for it, on the pages of one area. */
export function re3StepPins(pages: readonly Re3Page[], pins: readonly Re3Pin[], ways: readonly Re3Way[]): Re3Mark[] {
    const middles = new Map(pages.flatMap(({ sheet, plans }) => plans.map((plan): [string, MapLandmark['world']] => [placeKey({ sheet, place: plan.piece }), middleOf(plan)])));
    return STEPS.flatMap((step): Re3Mark[] => {
        const goal = re3RoomNamed(step.room);
        const at = pageOf(goal);
        const page = pages.find(p => re3PageNumberOf(p) === at.floor);
        const pin = pins.find(p => isOf(p, step));
        const world = pin?.mark.world ?? middles.get(placeKey(goal));
        if (!page || !world) return [];
        const pinId = re3StepPin(step);
        const told = { label: re2PinPlace(step.place), kind: 'poi', goal: { locationId: re3AreaOfRoom(step.room), pinId } } as const;
        return [
            { page: at, mark: { ...told, id: pinId, world, cell: re3GoalCell(goal.place), ...(pin ? { hiddenWhen: { flag: re3BeenFlag(goal.sheet, goal.place) } } : {}) } },
            ...nearMarks({ page, pages, ways, middles }, goal).map((n, i): Re3Mark => ({ page: n.page, mark: { ...told, id: `${pinId}_near_${i + 1}`, world: n.world, hiddenWhen: { not: n.showWhen } } })),
        ];
    });
}
