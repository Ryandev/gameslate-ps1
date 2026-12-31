import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { mgsBoxed, type MgsItemKind } from './items.js';
import { MGS_POWER_OFF, MGS_ROOM } from './marks.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { MGS_PLACES, mgsPlaceOf, mgsRoomOf, type MgsPlaceId } from './places.js';
import type { MgsBox, MgsSpot } from './world/collision.js';
import { MGS_THING, mgsNumber, mgsSpots, mgsThing, type MgsPlace } from './world/place.js';
import type { MgsValue } from './world/script.js';
import { mgsNameCode } from './world/stage-files.js';
import { mgsAll, mgsAny, mgsIsMark, mgsMark, mgsNot, mgsSetBy, mgsThere, type MgsMaybe } from './world/there.js';
import { MGS_COMMAND, mgsOption, type MgsFound, type MgsStarter, type MgsTest } from './world/walk.js';

/*
 * What a place's scripts put in it, as pins: things to take, doors with the card they ask for, where each way on leads,
 * and what watches it. All of it is read from the player's disc, so none of it is in this repository.
 */
/** Which card he holds, among the numbers the game keeps. */
export const MGS_CARD = 0x1180006c;
const AT_LEAST = 14;
const METRE = 1000;

const roundM = (mm: number): number => Math.round(mm) / METRE;
const worldOf = ([x, y, z]: MgsSpot): MapLandmark['world'] => [roundM(x), roundM(y), roundM(z)];
const nameIn = ({ step }: MgsFound): number => mgsNumber(step.values[1]) ?? 0;
const spotOf = (step: MgsFound['step']): MgsSpot | undefined => mgsSpots(mgsOption(step, 'p'))[0];

/** The card a test asks for, if it asks for one: `<card> <level> >=`, whatever else it goes on to say. */
export function mgsCardIn({ test, is }: MgsTest): number | undefined {
    if (!is || test.kind !== 'sum') return undefined;
    const { parts } = test;
    const at = parts.findIndex(part => part.kind === 'kept' && part.code === MGS_CARD);
    const [level, sign] = [parts[at + 1], parts[at + 2]];
    if (at < 0 || level?.kind !== 'number' || sign?.kind !== 'sign' || sign.sign !== AT_LEAST) return undefined;
    return level.value;
}

/** The card each door asks for, by the door's name: what a trap in front of it tests before it tells the door he is there. */
export function mgsCards(things: readonly MgsFound[]): ReadonlyMap<number, number> {
    const cards = new Map<number, number>();
    for (const { step, tests } of things) {
        const told = step.command === MGS_COMMAND.tell ? mgsNumber(step.values[0]) : undefined;
        const card = tests.map(mgsCardIn).find(level => level !== undefined);
        if (told !== undefined && card !== undefined) cards.set(told, card);
    }
    return cards;
}

type Pin = Omit<MapLandmark, 'id'>;
const MIDDLE_M = 0.5;

/** A door's own spot is where one end of it hangs. */
function doorSpot(step: MgsFound['step'], [x, y, z]: MgsSpot): MgsSpot {
    const [turn] = mgsSpots(mgsOption(step, 'd'));
    const [leaves, width] = ['t', 'w'].map(letter => mgsNumber(mgsOption(step, letter)?.[0]) ?? 0);
    const angle = ((turn?.[1] ?? 0) * 2 * Math.PI) / 4096;
    const half = (leaves ?? 1) > 1 ? 0 : (width ?? 0) * MIDDLE_M;
    return [x + half * Math.cos(angle), y, z - half * Math.sin(angle)];
}

function doorPins(place: MgsPlace): Pin[] {
    const cards = mgsCards(place.things);
    return place.things.flatMap((found): Pin[] => {
        const at = spotOf(found.step);
        const card = cards.get(nameIn(found));
        if (!DOORS.includes(mgsThing(found)) || !at || card === undefined) return [];
        return [{ label: `Level ${card} door`, world: worldOf(doorSpot(found.step, at)), kind: 'poi', category: PIN_CATEGORIES.doors, context: `It opens with an ID card of level ${card} or higher.` }];
    });
}

/** A thing one file puts down at one spot, and when. */
interface Put {
    readonly pin: Pin;
    readonly stage: string;
    readonly when: MgsMaybe;
    /** What the game marks as it is taken. */
    readonly mark?: Condition | undefined;
}

/** Read as "not known" by anyone who hasn't the thing yet: supplies are no secret, a new weapon is. */
const IN_PLAY: Condition = { flag: 'bagRead' };
const OF_KIND: Readonly<Record<MgsItemKind, Pick<Pin, 'category' | 'revealWhen'>>> = {
    weapons: { category: PIN_CATEGORIES.weapons },
    items: { category: PIN_CATEGORIES.items },
    ammo: { category: PIN_CATEGORIES.ammo, revealWhen: IN_PLAY },
    healing: { category: PIN_CATEGORIES.healing, revealWhen: IN_PLAY },
};

/** The one file whose things are back after three comings and goings on any difficulty (its routine 0xa579). */
export const MGS_BACK_AFTER_THREE: readonly string[] = ['s05a'];

/** The mark a box leaves when it is taken: what its own step then sets, by itself or in a routine. */
function markOf({ id, things }: MgsPlace, { step }: MgsFound): Condition | undefined {
    const own = (mgsOption(step, 'x') ?? []).flatMap(value => (value.kind === 'block' ? value.steps.flatMap(one => (one.kind === 'command' ? [one] : [])) : []));
    const later = things.flatMap(({ step: one, by }) => (by?.kind === 'thing' && by.step === step ? [one] : []));
    const set = [...own, ...later].filter(({ command }) => command === MGS_COMMAND.set).flatMap(({ values: [value] }) => (value ? mgsSetBy(value) ?? [] : [])).find(mgsIsMark);
    return set && mgsMark(set.code, MGS_BACK_AFTER_THREE.includes(id));
}

function itemsPut(place: MgsPlace): Put[] {
    return place.things.flatMap((found): Put[] => {
        if (mgsThing(found) !== MGS_THING.item) return [];
        const at = spotOf(found.step);
        const [box, id] = ['b', 'i'].map(letter => mgsNumber(mgsOption(found.step, letter)?.[0]));
        const held = box === undefined || id === undefined ? undefined : mgsBoxed(box, id);
        if (!at || !held) return [];
        const mark = markOf(place, found);
        return [{ pin: { label: held.name, world: worldOf(at), kind: 'poi', ...OF_KIND[held.kind] }, stage: place.id, when: mgsThere(found.tests, mark), mark }];
    });
}

const middleOf = ({ low, high }: MgsBox): MgsSpot => [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];

function startsAt(by: MgsStarter | undefined, boxes: ReadonlyMap<number, MgsBox>): MgsSpot | undefined {
    if (by?.kind === 'thing') return spotOf(by.step);
    const box = by && boxes.get(by.name);
    return box && middleOf(box);
}

/** The one lift that carries him to a fight: he is taken there from the middle of the ride, where he can't get on. */
const RIDDEN: MgsPlaceId = 'tower_b_lift';
const DOORS: readonly (number | undefined)[] = [MGS_THING.door, MGS_THING.door2, MGS_THING.shutter];

/** The doors he gets on it at: in the part of the tower whose step takes him there, the one nearest the shaft. */
function liftDoor({ things }: MgsPlace, { parts }: MgsFound, [x, , z]: MgsSpot): MgsSpot | undefined {
    const away = (at: MgsSpot): number => Math.hypot(at[0] - x, at[2] - z);
    const doors = things.filter(found => DOORS.includes(mgsThing(found)) && found.parts.some(part => parts.includes(part)));
    return doors.flatMap(({ step }) => mgsSpots(mgsOption(step, 'p')).slice(0, 1)).sort((a, b) => away(a) - away(b))[0];
}

const textOf = (value: MgsValue | undefined): string => (value?.kind === 'text' ? value.value : '');

function wayPins(place: MgsPlace, own: MgsPlaceId | undefined): Pin[] {
    const boxes = new Map(place.parts.flatMap(part => part.collision.boxes.map(box => [mgsNameCode(box.name), box] as const)));
    const ways = new Map<string, { readonly at: MgsSpot; readonly to: Set<MgsPlaceId>; readonly isLift: boolean }>();
    for (const found of place.things) {
        const { step, by } = found;
        const to = step.command === MGS_COMMAND.load ? mgsPlaceOf(textOf(step.values[0])) : undefined;
        const start = startsAt(by, boxes);
        const at = start && to === RIDDEN ? liftDoor(place, found, start) : start;
        if (!to || !at || to === own) continue;
        const way = ways.get(at.join()) ?? { at, to: new Set<MgsPlaceId>(), isLift: by?.kind === 'thing' };
        way.to.add(to);
        ways.set(at.join(), way);
    }
    return [...ways.values()].map(({ at, to, isLift }): Pin => {
        const [only, ...more] = [...to];
        const names = [...to].map(id => MGS_PLACES[id].name);
        const isOne = only !== undefined && more.length === 0;
        return {
            label: isLift ? (isOne ? `Lift to ${names.join()}` : 'Lift') : `To ${names.join(' or ')}`,
            world: worldOf(at),
            kind: 'exit',
            category: PIN_CATEGORIES.ways,
            ...(isOne ? { area: only, opensPlace: only } : { context: `It goes to ${names.join(', ')}.` }),
        };
    });
}

const WATCHES: ReadonlyMap<number, Pick<Pin, 'label' | 'category'>> = new Map([
    [MGS_THING.camera, { label: 'Camera', category: PIN_CATEGORIES.cameras }],
    [MGS_THING.camera2, { label: 'Camera', category: PIN_CATEGORIES.cameras }],
    [MGS_THING.gunCamera, { label: 'Gun camera', category: PIN_CATEGORIES.cameras }],
    [MGS_THING.mine, { label: 'Claymore mine', category: PIN_CATEGORIES.mines }],
]);
const watchesPut = (place: MgsPlace): Put[] => place.things.flatMap((found): Put[] => {
    const watch = WATCHES.get(mgsThing(found) ?? 0);
    const at = spotOf(found.step);
    /* the bag has a Camera and Claymores of its own, and what is on the wall is no secret of theirs */
    return watch && at ? [{ pin: { ...watch, world: worldOf(at), kind: 'poi', revealWhen: IN_PLAY }, stage: place.id, when: mgsThere(found.tests) }] : [];
});

/** What turns the current off, which the game marks when it is broken. */
const switchPins = ({ things }: MgsPlace): Pin[] => things.flatMap((found): Pin[] => {
    const at = mgsThing(found) === MGS_THING.switchboard ? spotOf(found.step) : undefined;
    return at ? [{ label: 'Switchboard', world: worldOf(at), kind: 'poi', category: PIN_CATEGORIES.switches, collectedBy: mgsMark(MGS_POWER_OFF, false) }] : [];
});

const keyOf = ({ category, world, label }: Pin): string => `${category}_${world.join('_')}_${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '_')}`;

/**
 * Not in one of the place's other files. Only one of them is ever open, and with him elsewhere it may be any: which one
 * comes next is for the story to say. A place's files are numbered one after another, so a few in a row are one test.
 */
function mayBeIn(own: ReadonlySet<string>, stages: readonly string[]): MgsMaybe {
    const others = stages.filter(stage => !own.has(stage)).map(mgsRoomOf).sort((a, b) => a - b);
    const runs: { gte: number; lte: number }[] = [];
    for (const room of others) {
        const last = runs[runs.length - 1];
        if (last?.lte === room - 1) last.lte = room;
        else runs.push({ gte: room, lte: room });
    }
    return mgsNot(mgsAny(runs.map(run => ({ counter: MGS_ROOM, ...run }))));
}

/** One thing at one spot, in whichever files put it there: hidden while the game has it nowhere, ticked by its mark. */
function pinOf(puts: readonly Put[], stages: readonly string[]): Pin[] {
    const [first] = puts;
    if (!first) return [];
    const by = new Map<string, { readonly when: MgsMaybe; readonly stages: Set<string> }>();
    for (const stage of new Set(puts.map(put => put.stage))) {
        const when = mgsAny(puts.filter(put => put.stage === stage).map(put => put.when));
        const same = by.get(JSON.stringify(when)) ?? { when, stages: new Set<string>() };
        same.stages.add(stage);
        by.set(JSON.stringify(when), same);
    }
    const there = mgsAny([...by.values()].map(one => mgsAll([one.when, mayBeIn(one.stages, stages)])));
    if (there === false) return [];
    const marks = new Map(puts.flatMap(({ mark }) => (mark ? [[JSON.stringify(mark), mark] as const] : [])));
    const taken = mgsAll([mgsNot(there), mgsAny([...marks.values()])]);
    const isHidden = mgsAll([mgsNot(there), mgsNot(mgsAny([...marks.values()]))]);
    return [{ ...first.pin, ...(typeof taken === 'boolean' ? {} : { collectedBy: taken }), ...(typeof isHidden === 'boolean' ? {} : { hiddenWhen: isHidden }) }];
}

const SLUG = /[^a-z0-9]+/g;
/**
 * Named by what they are and numbered from the far side to the near one, so that a step of the walkthrough can name one
 * without this repository holding where it is.
 */
function named(pins: readonly Pin[], own: MgsPlaceId): MapLandmark[] {
    const nthOf = new Map<string, number>();
    const ids = new Map<Pin, string>();
    for (const pin of [...pins].sort((a, b) => (a.world[2] ?? 0) - (b.world[2] ?? 0) || a.world[0] - b.world[0] || (a.world[1] ?? 0) - (b.world[1] ?? 0))) {
        const name = `${own}_${pin.label.toLowerCase().replaceAll(SLUG, '_')}`;
        const nth = (nthOf.get(name) ?? 0) + 1;
        nthOf.set(name, nth);
        ids.set(pin, nth === 1 ? name : `${name}_${nth}`);
    }
    return pins.map(pin => {
        const id = ids.get(pin);
        guardNotNull(id, 'every pin was named');
        return { id, ...pin };
    });
}

/** The pins of one place in all the files it has, each once. */
export function mgsPins(places: readonly MgsPlace[], own: MgsPlaceId): MapLandmark[] {
    const pins = new Map<string, Pin>();
    for (const pin of places.flatMap(place => [...doorPins(place), ...wayPins(place, own), ...switchPins(place)])) {
        const key = `${pin.category}_${pin.world.join('_')}`;
        const had = pins.get(key);
        /* the first file is the one he comes to first, or the one that is drawn */
        if (!had) pins.set(key, pin);
        else if (had.label !== pin.label && !had.context?.includes(pin.label)) pins.set(key, { ...had, context: `${had.context ?? 'At other times:'} ${pin.label}.` });
    }
    const put = new Map<string, Put[]>();
    for (const one of places.flatMap(place => [...itemsPut(place), ...watchesPut(place)])) put.set(keyOf(one.pin), [...(put.get(keyOf(one.pin)) ?? []), one]);
    const stages = places.map(({ id }) => id);
    for (const [key, puts] of put) for (const pin of pinOf(puts, stages)) pins.set(key, pin);
    return named([...pins.values()], own);
}
