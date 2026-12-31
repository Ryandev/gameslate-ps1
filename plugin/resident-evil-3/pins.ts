import type { MapLandmark } from '@mabelguide/sdk';
import { re2MayBe, type Re2Test } from '../resident-evil-2/branches.js';
import type { Re2Page } from '../resident-evil-2/pages.js';
import type { Re2SetPin } from '../resident-evil-2/set-out.js';
import { RE3_BANK, RE3_LATE_STAGE, RE3_LOCK_NOT_KEPT } from './addresses.js';
import { RE3_FLAG_SETS, re3BitOf, re3TakenSet } from './flag-sets.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { re3PageNumber } from './pages.js';
import { re3BeenFlag, re3DoorsCell, re3RoomCell, re3ShownFlag } from './places.js';
import type { Re3Disc } from './rooms-disc.js';
import { re3DotOf, re3NameOf } from './rooms-on-map.js';
import { RE3_LEAST_REACH, RE3_NO_THING, type Re3Door, type Re3Thing } from './scripts.js';
import { re3ItemLabel, re3PinCategoryOf, type Re3PinCategory } from './things.js';

/*
 * What there is to pick up and which doors are locked, as pins: from the scripts of the rooms on the player's disc, so none of it is in this
 * repository. A room that changes in the story has a file for each time, and what is in both is one pin.
 */

const EVERY = ['all'];

export interface Re3Pin extends Re2SetPin {
    /** The rooms whose files have it, by their numbers. */
    readonly rooms: readonly string[];
    /** The marks of taking it, one for each thing of the pin, or a lock's. */
    readonly of: { readonly set: string; readonly marks: readonly number[] };
}

interface Lying extends Re3Thing {
    readonly room: string;
    readonly world: MapLandmark['world'];
}
interface Lot {
    readonly page: Re2Page;
    readonly stage: number;
    readonly mark: number;
    readonly things: Lying[];
}

/** What lies at each place, by the mark of taking it: the same mark in two places is one thing the game puts in one of them. */
function lotsOf(disc: Re3Disc): Lot[] {
    const lots = new Map<string, Lot>();
    for (const room of disc.rooms)
        for (const thing of room.things) {
            const at = thing.reach < RE3_LEAST_REACH ? null : re3DotOf(disc, room, thing);
            if (!at) continue;
            const { sheet, place } = at.place;
            const key = `${room.stage >= RE3_LATE_STAGE} ${sheet} ${place} ${thing.mark}`;
            const lot = lots.get(key) ?? { page: { floor: re3PageNumber(sheet, place), piece: place }, stage: room.stage, mark: thing.mark, things: [] };
            lot.things.push({ ...thing, room: re3NameOf(room), world: [at.dot[0], 0, at.dot[1]] });
            lots.set(key, lot);
        }
    return [...lots.values()];
}

/** The mark of Easy Mode. */
const EASY = 23;
const keyOf = ({ bank, mark }: Pick<Re2Test, 'bank' | 'mark'>): string => `${bank}.${mark}`;
/** Settled as the story begins, and the same to its end. */
const isSettled = ({ bank, mark }: Re2Test): boolean => bank === RE3_BANK.chances || (bank === RE3_BANK.system && mark === EASY);

type Marks = ReadonlyMap<string, number>;
/** Every way some marks can be, each on or off. */
const everyWay = (asked: readonly Re2Test[]): Marks[] =>
    [...new Set(asked.map(keyOf))].reduce<Marks[]>((ways, key) => ways.flatMap(way => [new Map([...way, [key, 0]]), new Map([...way, [key, 1]])]), [new Map()]);

interface Told {
    readonly label: string;
    readonly kind: Re3PinCategory;
    readonly context?: string;
    readonly mayBe?: true;
}
const KIND_WORDS: Readonly<Record<Re3PinCategory, string>> = { weapons: 'weapon', supplies: 'supplies', keys: 'thing', files: 'paper', healing: 'something to heal with' };
/** Two pins for the two things that are taken as one, and one for two of a name. */
const eachOf = (items: readonly number[], context?: string): Told[] =>
    [...new Map(items.map(item => [re3ItemLabel(item), item] as const))].map(([label, item]) => ({ label, kind: re3PinCategoryOf(item), ...(context === undefined ? {} : { context }) }));

/** What can be said of a lot before the game has shown it: by name only when it is one thing however the game chose. */
function toldOf({ things, mark, stage }: Lot): Told[] {
    const own = keyOf({ bank: stage >= RE3_LATE_STAGE ? RE3_BANK.latePickups : RE3_BANK.pickups, mark });
    const asked = things.flatMap(t => t.when.flatMap(w => w.tests.flatMap(test => (test === null ? [] : [test]))));
    const [settled, later] = [everyWay(asked.filter(isSettled)), everyWay(asked.filter(t => !isSettled(t)))];
    /* the pin is there while the thing hasn't been taken */
    const itemsWhen = (chosen: Marks, told: Marks): number[] =>
        things.filter(t => re2MayBe(t.when, (bank, asks) => (keyOf({ bank, mark: asks }) === own ? 0 : (chosen.get(keyOf({ bank, mark: asks })) ?? told.get(keyOf({ bank, mark: asks })))))).map(t => t.item);
    const found = settled.map(chosen => ({ isEasy: chosen.get(keyOf({ bank: RE3_BANK.system, mark: EASY })) === 1, items: [...new Set(later.flatMap(told => itemsWhen(chosen, told)))] }));
    const all = [...new Set(found.flatMap(f => f.items))];
    const kinds = [...new Set(all.map(re3PinCategoryOf))];
    const [kind] = kinds;
    if (kind === undefined) return [];
    if (found.some(f => f.items.length === 0)) {
        if (found.every(f => f.isEasy === (f.items.length === 0))) return eachOf(all, 'Not in Easy Mode.');
        return [{ label: 'Something may be here', kind, mayBe: true, context: 'The game chooses, as the story begins, whether there is anything in this spot.' }];
    }
    const names = (items: readonly number[]): string => [...new Set(items.map(re3ItemLabel))].sort().join();
    if (new Set(found.map(f => names(f.items))).size > 1) {
        const words = kinds.map(k => KIND_WORDS[k]).join(' or ');
        return [{ label: words.charAt(0).toUpperCase() + words.slice(1), kind, context: 'The game chooses which one you find.' }];
    }
    const isAlways = settled.every(chosen => later.every(told => itemsWhen(chosen, told).length > 0));
    return eachOf(all, isAlways ? undefined : 'It isn’t here at every point of the story.');
}

/** The same as in Resident Evil 2: a door yellow, what there is to take orange, green or grey. */
const KIND_OF_PIN = {
    doors: { category: PIN_CATEGORIES.doors, tint: 'yellow' },
    keys: { category: PIN_CATEGORIES.keys, tint: 'orange' },
    weapons: { category: PIN_CATEGORIES.weapons, tint: 'orange' },
    healing: { category: PIN_CATEGORIES.healing, tint: 'green' },
    supplies: { category: PIN_CATEGORIES.supplies, tint: 'grey' },
    files: { category: PIN_CATEGORIES.files, tint: 'grey' },
} as const;

function thingPins(lot: Lot): Re3Pin[] {
    const [first] = lot.things;
    if (!first) return [];
    const { page, mark, stage } = lot;
    const set = re3TakenSet(stage);
    return toldOf(lot).map(({ label, kind, context, mayBe }, i): Re3Pin => ({
        page,
        stories: EVERY,
        rooms: [...new Set(lot.things.map(t => t.room))],
        of: { set, marks: [mark] },
        mark: {
            id: `thing_${first.room}_${mark}${i === 0 ? '' : `_${i + 1}`}`,
            label,
            world: first.world,
            ...KIND_OF_PIN[kind],
            ...(mayBe ? { category: PIN_CATEGORIES.chances } : {}),
            cell: re3RoomCell(page.piece),
            collectedBy: re3BitOf(set, mark),
            ...(context === undefined ? {} : { context }),
        },
    }));
}

/** The other side of a door with a bar on it, and the side with the bar. */
const FROM_OTHER_SIDE = 255;
const FROM_THIS_SIDE = 254;
function wayIn(key: number): string {
    if (key === FROM_OTHER_SIDE) return 'It opens from the other side.';
    return RE3_NO_THING.includes(key) ? 'No key fits it. Something else opens it.' : `Needs the ${re3ItemLabel(key)}.`;
}

function doorPin(disc: Re3Disc, room: Re3Disc['rooms'][number], { lock, reach, isRun, ...door }: Re3Door): Re3Pin[] {
    if (lock === null || lock.key === FROM_THIS_SIDE || reach < RE3_LEAST_REACH || !isRun) return [];
    const at = re3DotOf(disc, room, door);
    if (!at) return [];
    const { sheet, place } = at.place;
    const beyond = lock.mark === RE3_LOCK_NOT_KEPT ? re3DotOf(disc, door.to, door.arrives)?.place : undefined;
    const undone = re3BitOf(RE3_FLAG_SETS.doors, lock.mark);
    return [{
        page: { floor: re3PageNumber(sheet, place), piece: place },
        stories: EVERY,
        rooms: [re3NameOf(room)],
        of: { set: RE3_FLAG_SETS.doors, marks: [lock.mark] },
        mark: {
            id: `door_${re3NameOf(room)}_${lock.mark}`,
            label: lock.key === FROM_OTHER_SIDE ? 'Door locked from the other side' : 'Locked door',
            world: [at.dot[0], 0, at.dot[1]],
            ...KIND_OF_PIN.doors,
            cell: re3DoorsCell(place),
            /* a lock can be undone from beyond it: its pin on this side waits for the room, or it stands ticked in the empty */
            collectedBy: { all: [beyond ? { any: [undone, { flag: re3BeenFlag(beyond.sheet, beyond.place) }] } : undone, { flag: re3ShownFlag(sheet, place) }] },
            context: wayIn(lock.key),
            revealWhen: { flag: re3ShownFlag(sheet, place) },
            contextRevealWhen: { flag: re3BeenFlag(sheet, place) },
        },
    }];
}

/** Things closer than this, in dots, are one spot: herbs in a row, or two bottles on a shelf. */
const ONE_SPOT = 4;
const isOneSpot = (a: Re3Pin, b: Re3Pin): boolean =>
    a.page.floor === b.page.floor && a.page.piece === b.page.piece && a.mark.label === b.mark.label && a.mark.category === b.mark.category && a.mark.tint === b.mark.tint && a.mark.context === b.mark.context &&
    Math.hypot(a.mark.world[0] - b.mark.world[0], a.mark.world[2] - b.mark.world[2]) < ONE_SPOT;

/** Several of one thing on one spot are one pin, there until the last is taken. */
function together(pins: readonly Re3Pin[]): Re3Pin[] {
    const spots: Re3Pin[] = [];
    for (const pin of pins) {
        const at = spots.findIndex(other => isOneSpot(other, pin));
        const known = spots[at];
        if (known) spots[at] = { ...known, of: { ...known.of, marks: [...known.of.marks, ...pin.of.marks] } };
        else spots.push(pin);
    }
    return spots.map(pin => {
        const { of: { set, marks }, mark } = pin;
        if (marks.length === 1) return pin;
        const context = mark.category === PIN_CATEGORIES.chances ? mark.context : [`${marks.length} of them.`, mark.context].filter(part => part !== undefined).join(' ');
        return { ...pin, mark: { ...mark, ...(context === undefined ? {} : { context }), collectedBy: { all: marks.map(m => re3BitOf(set, m)) } } };
    });
}

/** Every thing and every locked door of the disc, a door once for each side that needs something. */
export function re3PinsOf(disc: Re3Disc): Re3Pin[] {
    const doors = new Map<string, Re3Pin>();
    for (const pin of disc.rooms.flatMap(room => room.doors.flatMap(door => doorPin(disc, room, door)))) {
        const key = `${pin.page.floor} ${pin.page.piece} ${pin.of.marks.join()}`;
        const known = doors.get(key);
        doors.set(key, known ? { ...known, rooms: [...new Set([...known.rooms, ...pin.rooms])] } : pin);
    }
    return [...doors.values(), ...together(lotsOf(disc).flatMap(thingPins))];
}
