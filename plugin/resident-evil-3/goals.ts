import { re2PinPlace } from '../resident-evil-2/goals.js';
import type { Re2Page } from '../resident-evil-2/pages.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import type { Re3Step } from './notes/shape.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import { re3PageNumber, re3SheetOfPage } from './pages.js';
import type { Re3Pin } from './pins.js';
import { re3ShownFlag, type Re3Page } from './places.js';
import type { Re3Disc } from './rooms-disc.js';
import { re3AreaOfRoom, re3RoomNamed, type Re3NamedRoom } from './rooms-named.js';
import { re3DotOf } from './rooms-on-map.js';
import { RE3_LEAST_REACH } from './scripts.js';
import { re3StepMarks, type Re3Mark, type Re3MarkedStep, type Re3Way } from './step-marks.js';
import { re3StepPin, re3WasHad, RE3_TAKEN_BY_STEPS } from './steps.js';
import { re3ThingLabel } from './things.js';

/*
 * Where Next's mark goes, as in Resident Evil 2: on the pin of the step's thing or door once its room is been in, and until then, and for
 * every other step, on a mark of its own (`step-marks.ts`).
 */

const STEPS: readonly Re3Step[] = RE3_CHAPTERS.flatMap(c => c.steps);
/** The marks of the first two stages that the steps say the thing of. */
const SAID = new Map(STEPS.flatMap(s => s.done.flat().flatMap(sign => (sign.kind === 'pickups' && sign.item !== undefined ? [[sign.mark, sign.item] as const] : []))));

const pageOf = ({ sheet, place }: Re3NamedRoom): Re2Page => ({ floor: re3PageNumber(sheet, place), piece: place });
const isSame = (a: Re2Page, b: Re2Page): boolean => a.floor === b.floor && a.piece === b.piece;

/** A pin of the later stages is known by its thing: the steps there end by what is held or was used. */
function isOf({ of, page, mark }: Re3Pin, step: Re3Step): boolean {
    if (!isSame(page, pageOf(re3RoomNamed(step.room)))) return false;
    if (step.door !== undefined) return of.set === RE3_FLAG_SETS.doors && of.marks.includes(step.door);
    return step.done.flat().some(sign => {
        if (sign.kind === 'pickups' || sign.kind === 'latePickups') return of.set === RE3_FLAG_SETS[sign.kind] && of.marks.includes(sign.mark);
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

const FROM_OTHER_SIDE = 255;
export const re3WaysOf = (disc: Re3Disc): Re3Way[] =>
    disc.rooms.flatMap(room => room.doors.flatMap((door): Re3Way[] => {
        if (door.reach < RE3_LEAST_REACH || !door.isRun || door.lock?.key === FROM_OTHER_SIDE) return [];
        const [here, there] = [re3DotOf(disc, room, door), re3DotOf(disc, door.to, door.arrives)];
        return here && there ? [{ from: here.place, to: there.place, world: [here.dot[0], 0, here.dot[1]] }] : [];
    }));

/** Each step's own mark, and those that stand in for it, on the pages of one area. */
export const re3StepPins = (pages: readonly Re3Page[], pins: readonly Re3Pin[], ways: readonly Re3Way[]): Re3Mark[] =>
    re3StepMarks({ pages, ways, pageOf }, STEPS.map((step): Re3MarkedStep => ({
        id: re3StepPin(step),
        pinId: re3StepPin(step),
        label: re2PinPlace(step.place),
        area: re3AreaOfRoom(step.room),
        room: re3RoomNamed(step.room),
        pin: pins.find(p => isOf(p, step)),
    })));
