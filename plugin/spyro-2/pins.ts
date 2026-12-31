/*! Derived from TheMobyCollective/spyro-2 (CC0-1.0) and Uroogla/S2AP (MIT) */
import { guard, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { spyroWorld } from '../spyro/level-map.js';
import type { SpyroThing } from '../spyro/things.js';
import type { SpyroPortal } from '../spyro/world.js';
import { SPYRO2_TAKEN_BYTES } from './addresses.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { spyro2Count, spyro2Level, SPYRO2_ORBS, SPYRO2_PAID, SPYRO2_PLACES, SPYRO2_TAKEN, SPYRO2_TOLL_LIST, spyro2Visited, type Spyro2Level } from './places.js';
import { SPYRO2_ORB, type Spyro2Talker } from './talk.js';

/*
 * What is in a level, as pins. Where each is, what a gem is worth, who somebody is and what he gives are read from the player's disc;
 * written here is only what the game's numbers for kinds of things stand for. The game sets a thing's own bit as it is taken, and
 * it is that bit that ticks its pin.
 */
export const SPYRO2_THING = { gem: 1, flyingGem: 128, bottle: 563, orb: SPYRO2_ORB, rock: 682, whirlwind: 1024, wayHome: 426, wayOut: 1034 } as const;
const T = SPYRO2_THING;
/** What the game remembers for good once it is taken. */
const KEPT = 0x7d;
const WORTHS: readonly number[] = [1, 2, 5, 10, 25];
/** Which of an orb's own numbers says its bit: the upper half of its fifth word. */
const [ORB_WORD, ORB_SHIFT] = [4, 16];

/** A thing as the pins need it: with what it says, where it talks. */
export interface Spyro2Thing extends SpyroThing {
    readonly talk?: Spyro2Talker;
}
type Pin = Omit<MapLandmark, 'id'>;
/** She saves the game and heals, and is all over; and the spots she does it at, that say a few things of their own. */
const [HELPER, SAVE_POINT] = ['Zoe', 272];
const isHelper = ({ type, talk }: Spyro2Thing): boolean => type === SAVE_POINT || talk?.name === HELPER;
/** The game has some people twice, a step apart, and shows the one or the other. */
const SAME_SPOT = 1500;

const bitOf = (set: string, index: number, bit: number): Condition => ({ bit: { set, index, mask: 1 << bit } });
const takenBit = ({ at }: Spyro2Level, index: number): Condition => bitOf(SPYRO2_TAKEN, SPYRO2_TAKEN_BYTES * at + (index >> 3), index & 7);
const allOf = (conditions: readonly Condition[]): Condition => {
    const [only, ...more] = conditions;
    guard(only !== undefined, 'a pin is ticked by something');
    return more.length === 0 ? only : { all: [only, ...more] };
};
const orbBits = ({ at }: Spyro2Level, orbs: readonly number[]): Condition => allOf(orbs.map(orb => bitOf(SPYRO2_ORBS, at, orb)));

export const spyro2Worth = ({ kept, worth }: SpyroThing): number => (kept === KEPT && WORTHS.includes(worth) ? worth : 0);
/** Why a whirlwind may stand still: the third of its own words says what starts it, and 2 is something else in the level. */
const [STARTED_BY, BY_SOMETHING] = [2, 2];
/** Gems that fly out of one box to where they will lie are counted with the box. */
const opener = (things: readonly Spyro2Thing[], thing: Spyro2Thing): Spyro2Thing => {
    if (thing.type !== T.flyingGem) return thing;
    const by = things[thing.word(0)];
    guard(by !== undefined, () => `gem ${thing.index} comes out of no box`);
    return by;
};

function gemPins(level: Spyro2Level, things: readonly Spyro2Thing[]): MapLandmark[] {
    const held = new Map<Spyro2Thing, Spyro2Thing[]>();
    for (const thing of things) {
        if (spyro2Worth(thing) === 0) continue;
        const by = opener(things, thing);
        held.set(by, [...(held.get(by) ?? []), thing]);
    }
    return [...held].map(([by, gems]): MapLandmark => {
        const worth = gems.reduce((all, gem) => all + spyro2Worth(gem), 0);
        const base = { id: `thing_${by.index}`, world: spyroWorld(by), kind: 'poi', collectedBy: allOf(gems.map(({ index }) => takenBit(level, index))) } as const;
        if (by.type === T.gem) return { ...base, label: `Gem worth ${worth}`, category: PIN_CATEGORIES.gems };
        if (gems.length > 1) return { ...base, label: `Box of ${gems.length} gems, worth ${worth}`, category: PIN_CATEGORIES.containers, context: 'Its gems fly out as it opens, and lie round about.' };
        return { ...base, label: `Something holding a gem worth ${worth}`, category: PIN_CATEGORIES.containers, context: 'It has to be opened or broken first.' };
    });
}

const times = (count: number, one: string): string => (count === 1 ? one : `${count} ${one.toLowerCase()}s`);

/** The ways on that the game has as things: whirlwinds, the way home at a level's end, and in a home the ways to a boss and to another home. */
function wayPin(level: Spyro2Level, thing: Spyro2Thing): MapLandmark | undefined {
    const base = { id: `thing_${thing.index}`, world: spyroWorld(thing) } as const;
    if (thing.type === T.whirlwind) {
        const context = thing.word(STARTED_BY) === BY_SOMETHING ? 'It carries you up, once something in this level has started it.' : 'It carries you up.';
        return { ...base, kind: 'poi', label: 'Whirlwind', category: PIN_CATEGORIES.whirlwinds, context };
    }
    if (thing.type === T.wayHome) {
        const context = level.hasTalisman ? 'It opens once this level’s talisman is yours.' : 'It opens once what this level is about is done.';
        return { ...base, kind: 'exit', label: 'Way home', category: PIN_CATEGORIES.portals, context };
    }
    if (thing.type !== T.wayOut) return undefined;
    const to = SPYRO2_PLACES[thing.word(0) & 0xff];
    guard(to !== undefined, () => `${level.id}: a way leads to ${thing.word(0)}`);
    /* the levels' own are in the list of portals */
    if (to === level || (to.kind !== 'boss' && to.kind !== 'home')) return undefined;
    return { ...base, id: to.kind === 'boss' ? `portal_${to.id}` : base.id, kind: 'exit', label: to.name, category: PIN_CATEGORIES.portals, area: to.id, opensPlace: to.id, ...(to.kind === 'home' ? { revealWhen: { flag: spyro2Visited(to) } } : {}) };
}

/** Someone who talks: one who gives an orb or the talisman stands for that, and Moneybags for what he sells. */
function talkerPin(level: Spyro2Level, thing: Spyro2Thing, { name, hasTalisman, orbs, tolls }: Spyro2Talker, isGiven: (orb: number) => boolean): Pin | undefined {
    const base = { world: spyroWorld(thing), kind: 'npc' } as const;
    const his = orbs.filter(orb => orb < level.orbs && !isGiven(orb));
    if (hasTalisman && level.hasTalisman) return { ...base, label: `Talisman from ${name}`, category: PIN_CATEGORIES.talismans, collectedBy: { counter: spyro2Count('talisman', level), gte: 1 } };
    if (his.length > 0) return { ...base, label: `${times(his.length, 'Orb')} from ${name}`, category: PIN_CATEGORIES.orbs, collectedBy: orbBits(level, his), context: 'For something you do here. You may meet in more than one spot.' };
    const [toll] = tolls;
    if (toll !== undefined) {
        const sells = SPYRO2_TOLL_LIST.get(toll);
        guard(sells !== undefined, () => `${level.id}: someone is paid for ${toll}`);
        return { ...base, label: name, category: PIN_CATEGORIES.moneybags, collectedBy: bitOf(SPYRO2_PAID, toll, 0), context: `Wants ${sells.gems.toLocaleString('en-US')} gems for ${sells.what}.` };
    }
    /* one whose orb is pinned where he stands first is no other person */
    return orbs.length > 0 || isHelper(thing) ? undefined : { ...base, label: name, category: PIN_CATEGORIES.people };
}

function otherPins(level: Spyro2Level, things: readonly Spyro2Thing[]): MapLandmark[] {
    const given = new Set<number>();
    const met = new Map<string, SpyroThing[]>();
    const isMet = (name: string, { x, y }: SpyroThing): boolean => (met.get(name) ?? []).some(other => Math.hypot(other.x - x, other.y - y) < SAME_SPOT);
    return things.flatMap((thing): MapLandmark[] => {
        const way = wayPin(level, thing);
        if (way) return [way];
        const base = { id: `thing_${thing.index}`, world: spyroWorld(thing), kind: 'poi' } as const;
        if (thing.type === T.orb || (thing.type === T.rock && thing.kept === KEPT)) {
            const isInside = thing.type === T.rock;
            /* the one in the rock is the home's last */
            const orb = isInside ? level.orbs - 1 : thing.word(ORB_WORD) >> ORB_SHIFT;
            return [{ ...base, label: 'Orb', category: PIN_CATEGORIES.orbs, collectedBy: orbBits(level, [orb]), ...(isInside ? { context: 'It is inside a rock that has to be smashed.' } : {}) }];
        }
        if (thing.type === T.bottle && thing.kept === KEPT) return [{ ...base, label: 'Life bottle', category: PIN_CATEGORIES.bottles, collectedBy: takenBit(level, thing.index) }];
        const pin = thing.talk && talkerPin(level, thing, thing.talk, orb => given.has(orb));
        if (!pin || (pin.category === PIN_CATEGORIES.people && isMet(pin.label, thing))) return [];
        if (thing.talk) met.set(thing.talk.name, [...(met.get(thing.talk.name) ?? []), thing]);
        for (const orb of thing.talk?.orbs ?? []) given.add(orb);
        return [{ id: base.id, ...pin }];
    });
}

/** Where Spyro is known to get to: at what is there for him. */
export const spyro2Stands = (things: readonly Spyro2Thing[]): Spyro2Thing[] =>
    things.filter(thing => (spyro2Worth(thing) > 0 && thing.type !== T.flyingGem) || thing.type === T.orb || ((thing.type === T.bottle || thing.type === T.rock) && thing.kept === KEPT) || (thing.talk !== undefined && !isHelper(thing)));

/** A pin's id is the game's own number for the thing, which says nothing of where it is. */
export function spyro2Pins(level: Spyro2Level, things: readonly Spyro2Thing[], portals: readonly SpyroPortal[]): MapLandmark[] {
    const ways = portals.filter(portal => portal.level !== level.number).map((portal): MapLandmark => {
        const to = spyro2Level(portal.level);
        guard(to !== undefined, () => `a portal leads to level ${portal.level}`);
        return { id: `portal_${to.id}`, label: to.name, world: spyroWorld(portal), kind: 'exit', category: PIN_CATEGORIES.portals, area: to.id, opensPlace: to.id };
    });
    return [...gemPins(level, things), ...otherPins(level, things), ...ways];
}
