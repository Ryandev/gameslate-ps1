/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { spyroWorld } from '../spyro/level-map.js';
import type { SpyroThing } from '../spyro/things.js';
import type { SpyroPortal } from '../spyro/world.js';
import { SPYRO1_KEY, SPYRO1_TAKEN_BYTES } from './addresses.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SPYRO1_BOSS_BEGINS, SPYRO1_BOSS_THINGS, spyro1BossKey, spyro1Count, spyro1Home, spyro1Level, SPYRO1_TAKEN, type Spyro1Level, spyro1WorldAsks } from './places.js';

/*
 * What is in a level, as pins. Where each is and what it holds is read from the player's disc; written here is only what the game's
 * numbers for kinds of things stand for (open-spyro's `actor_type.h`, CC0-1.0). The game sets a thing's own bit as what it holds is taken, and it
 * is that bit that ticks its pin.
 */
/** What a gem of each kind is worth. */
export const SPYRO1_GEMS: ReadonlyMap<number, number> = new Map([[0x53, 1], [0x54, 2], [0x55, 5], [0x56, 10], [0x57, 25]]);
/** The kinds of things, and of what they leave. */
export const SPYRO1_THING = { portalName: 1, exit: 9, life: 14, rider: 13, thief: 33, egg: 0x22, key: 173, lockedChest: 174, dragon: 250, whirlwind: 300, held: 351, ring: 340, flightChest: 299 } as const;
const T = SPYRO1_THING;
const CHESTS: readonly number[] = [194, 195, 390, T.lockedChest];
const ROCKS: readonly number[] = [312, 401];
/** They stand where they are. */
const [PLANT, BELL] = [329, 497];
/** What a flight level counts, beside its rings and chests: eight of each of four kinds. */
const TARGETS: readonly number[] = [78, 162, 163, 308, 353, 397];
const BALLOONISTS: readonly number[] = [187, 188, 189, 190, 191, 192];
/** What each world's balloonist wants before he flies on, from the first. */
/** Of the two dragons at the last home's one statue. */
const TWICE = 'gnorc_gnexus';

type Pin = Omit<MapLandmark, 'id'>;

const takenBit = ({ at }: Spyro1Level, index: number): Condition => ({ bit: { set: SPYRO1_TAKEN, index: SPYRO1_TAKEN_BYTES * at + (index >> 3), mask: 1 << (index & 7) } });
const allOf = (conditions: readonly Condition[]): Condition => {
    const [only, ...more] = conditions;
    guard(only !== undefined, 'a pin is ticked by something');
    return more.length === 0 ? only : { all: [only, ...more] };
};

/** Treasure that is carried by, or falls out with, another thing is counted with that one. */
function carriers({ id }: Spyro1Level, things: readonly SpyroThing[]): ReadonlyMap<number, SpyroThing[]> {
    const carried = new Map<number, SpyroThing[]>();
    const [boss, begins] = [SPYRO1_BOSS_THINGS.get(id), SPYRO1_BOSS_BEGINS.get(id)];
    for (const thing of things) {
        if (!SPYRO1_GEMS.has(thing.drops) && !SPYRO1_GEMS.has(thing.type)) continue;
        let by: SpyroThing | undefined = thing;
        for (let steps = 0; by?.type === T.rider; steps++) {
            guard(steps < things.length, 'things that carry one another in a ring');
            by = things[by.word(0)];
        }
        guard(by !== undefined, () => `thing ${thing.index} is carried by none`);
        const who = by.index === boss ? (begins ?? by.index) : by.index;
        carried.set(who, [...(carried.get(who) ?? []), thing]);
    }
    return carried;
}

function treasurePin(level: Spyro1Level, by: SpyroThing, held: readonly SpyroThing[]): Pin {
    const worth = held.reduce((all, { type, drops }) => all + (SPYRO1_GEMS.get(type) ?? SPYRO1_GEMS.get(drops) ?? 0), 0);
    const base = { world: spyroWorld(by), kind: 'poi', collectedBy: allOf(held.map(({ index }) => takenBit(level, index))) } as const;
    const boss = SPYRO1_BOSS_THINGS.get(level.id);
    if (held.some(({ index }) => index === boss)) return { ...base, kind: 'enemy', notes: spyro1BossKey(level), label: level.name, category: PIN_CATEGORIES.bosses, context: `He has ${worth} treasure. He moves on as he is hit, so he may not be where he starts.` };
    if (SPYRO1_GEMS.has(by.type)) return { ...base, label: `Gem worth ${worth}`, category: PIN_CATEGORIES.treasure };
    if (by.type === T.held) return { ...base, label: `Gem worth ${worth}`, category: PIN_CATEGORIES.treasure, context: 'It isn’t lying there from the start: something in this level has to give it up first.' };
    if (by.type === T.lockedChest) return { ...base, label: `Locked chest with ${worth} treasure`, category: PIN_CATEGORIES.chests, context: 'It opens with the key that is in this level.' };
    if (CHESTS.includes(by.type)) return { ...base, label: `Chest with ${worth} treasure`, category: PIN_CATEGORIES.chests };
    if (ROCKS.includes(by.type)) return { ...base, label: `Rock with ${worth} treasure`, category: PIN_CATEGORIES.chests, context: 'It has to be broken.' };
    if (by.type === PLANT) return { ...base, label: `Plant with ${worth} treasure`, category: PIN_CATEGORIES.chests, context: 'Hit it and it opens, with the treasure floating above it. It shuts again after a while.' };
    if (by.type === BELL) return { ...base, label: `Bell with ${worth} treasure`, category: PIN_CATEGORIES.chests, context: 'It gives it up when it is hit.' };
    const foe = SPYRO1_FOES.get(by.type);
    /* named for what is left to take: with the enemy's name it would read as a second enemy beside the live one */
    if (foe) return { ...base, label: `Treasure worth ${worth}`, category: PIN_CATEGORIES.carried, context: `${foe.name}. ${foe.tip} The pin is where it starts, and it may have walked off.` };
    return { ...base, label: `Something carrying ${worth} treasure`, category: PIN_CATEGORIES.carried, context: 'It runs from you with it, so it may not be where it starts.' };
}

function otherPin(level: Spyro1Level, thing: SpyroThing): Pin | undefined {
    const { index, type, drops } = thing;
    const base = { world: spyroWorld(thing), kind: 'poi' } as const;
    if (type === T.dragon) {
        const isTwo = level.id === TWICE;
        return {
            ...base,
            label: 'Dragon',
            category: PIN_CATEGORIES.dragons,
            collectedBy: isTwo ? { counter: spyro1Count('dragons', level), gte: 2 } : takenBit(level, index),
            ...(isTwo ? { context: 'Two are freed here, the second one later.' } : {}),
        };
    }
    if (type === T.thief && drops === T.egg) return { ...base, label: 'Egg thief', category: PIN_CATEGORIES.eggs, collectedBy: takenBit(level, index), context: 'He runs off with a dragon egg, so he may not be where he starts.' };
    if (drops === T.life || type === T.life) return { ...base, label: 'Extra life', category: PIN_CATEGORIES.lives, collectedBy: takenBit(level, index) };
    if (type === T.key) return { ...base, label: 'Key', category: PIN_CATEGORIES.keys, collectedBy: { all: [{ at: level.id }, { counter: 'key', gte: SPYRO1_KEY.held }] }, context: 'It opens the locked chest of this level, and is lost on leaving.' };
    if (type === T.whirlwind) return { ...base, label: 'Whirlwind', category: PIN_CATEGORIES.whirlwinds, context: 'It carries you up. Some start only once something near them is taken.' };
    if (BALLOONISTS.includes(type)) {
        const asks = spyro1WorldAsks(Math.floor(level.at / 6))?.words;
        return { ...base, kind: 'npc', label: 'Balloonist', category: PIN_CATEGORIES.people, ...(asks ? { context: `He takes you to the next world for ${asks}, and back to any you have been to.` } : {}) };
    }
    if (type === T.exit) {
        const home = spyro1Home(level.number);
        return { ...base, kind: 'exit', label: `Way back to ${home?.name ?? 'the home world'}`, category: PIN_CATEGORIES.portals, ...(home ? { opensPlace: home.id } : {}) };
    }
    if (type === T.ring) return { ...base, label: 'Ring', category: PIN_CATEGORIES.targets };
    if (type === T.flightChest) return { ...base, label: 'Chest', category: PIN_CATEGORIES.targets };
    return TARGETS.includes(type) ? { ...base, label: 'Target', category: PIN_CATEGORIES.targets } : undefined;
}

const PIN_KINDS: readonly number[] = [T.dragon, T.thief, T.life, T.key, T.whirlwind, T.exit, T.ring, T.flightChest, ...TARGETS, ...BALLOONISTS];

/** Where Spyro is known to get to: at what is there for him. */
export const spyro1Stands = (things: readonly SpyroThing[]): SpyroThing[] => things.filter(({ type, drops }) => type !== T.held && (SPYRO1_GEMS.has(type) || SPYRO1_GEMS.has(drops) || [T.dragon, T.thief, T.key, T.lockedChest].some(kind => kind === type)));
/** What gets a pin of its own for what it is. */
export const spyro1Pinned = (things: readonly SpyroThing[]): SpyroThing[] => things.filter(({ type }) => PIN_KINDS.includes(type));

/** A pin's id is the game's own number for the thing, which says nothing of where it is. */
export function spyro1Pins(level: Spyro1Level, things: readonly SpyroThing[], portals: readonly SpyroPortal[]): MapLandmark[] {
    const held = carriers(level, things);
    const pins = things.flatMap((thing): MapLandmark[] => {
        const own = held.get(thing.index);
        const pin = own ? treasurePin(level, thing, own) : thing.drops === T.life || PIN_KINDS.includes(thing.type) ? otherPin(level, thing) : undefined;
        return pin ? [{ id: `thing_${thing.index}`, ...pin }] : [];
    });
    const ways = portals.map((portal): MapLandmark => {
        const to = spyro1Level(portal.level);
        guard(to !== undefined, () => `a portal leads to level ${portal.level}`);
        return { id: `portal_${to.id}`, label: to.name, world: spyroWorld(portal), kind: 'exit', category: PIN_CATEGORIES.portals, area: to.id, opensPlace: to.id };
    });
    return [...pins, ...ways];
}
