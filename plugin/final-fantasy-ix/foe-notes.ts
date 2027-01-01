import { actorLabelToSlug, type ActorFacts, type ActorNotesFile, type ActorNotesReference, type AssetOutput, type Condition } from '@mabelguide/sdk';
import type { Ff9Foe, Ff9WorldFights } from './foes.js';
import { FF9_ITEM_NAMES } from './names.js';
import { FF9_MENUS_ID } from './places.js';
import { FF9_ORDER, type Ff9Script } from './script.js';
import { FF9_STEPS } from './steps.js';

/* The list of enemies in Reference: each kind once, where it lives, what it is weak to and what it carries. */
export const FF9_FOES_ASSET = 'enemies';
export const ff9FoePicture = (model: number): string => `foe-${model}`;
export const FF9_FOES_FILE = `notes/${FF9_FOES_ASSET}.json`;
const KIND_FILTER = 'kind';
const BOSS = 'boss';
export const FF9_FOES_REFERENCE: ActorNotesReference = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'What each enemy is weak to and what it carries, from your own discs. One is named here once the place it lives in is behind you.',
    filters: [{ id: KIND_FILTER, label: 'Kind', choices: [{ id: BOSS, label: 'Bosses' }] }],
};

/** The top bit of a battle's number says something else about it. */
const BATTLE_NUMBER = 0x7fff;

export interface Ff9FieldFights {
    readonly field: number;
    /** As the disc names it, up to the part of it. */
    readonly place: string;
    readonly battles: readonly number[];
    /** Whether they come by chance as one walks. */
    readonly isRandom: boolean;
}
export function ff9FieldFights(field: number, place: string, script: Ff9Script): Ff9FieldFights[] {
    const orders = script.things.flatMap(t => t.parts.flatMap(p => p.orders));
    const numbers = (list: readonly (number | null | undefined)[]): number[] => [...new Set(list.flatMap(n => (n == null ? [] : [n & BATTLE_NUMBER])))];
    const set = numbers(orders.flatMap(o => (o.order === FF9_ORDER.fight || o.order === FF9_ORDER.groupFight ? [o.given.at(-1)] : [])));
    const random = numbers(orders.flatMap(o => (o.order === FF9_ORDER.randomFights ? o.given.slice(1) : [])));
    return [{ isRandom: false, battles: set }, { isRandom: true, battles: random }].filter(f => f.battles.length > 0).map(f => ({ field, place, ...f }));
}

/* the World Map's areas run by continent: the first two of them are where the story goes first */
const CONTINENTS = [{ upTo: 26, seen: 4400 }, { upTo: 39, seen: 6890 }, { upTo: 63, seen: 10_100 }] as const;
const BLOCK = 50;
/** The story's count once the step done in this field is over, or the next one by; the fields are numbered as the story goes. */
export function ff9SeenFrom(field: number): number {
    const blockOf = (n: number): number => Math.floor(n / BLOCK);
    const placed = FF9_STEPS.flatMap(s => (s.place === 'world' ? [] : [{ place: s.place, until: s.until }]));
    const near = placed.filter(s => blockOf(s.place) === blockOf(field)).sort((a, b) => a.place - b.place || a.until - b.until);
    const step = near.find(s => s.place >= field) ?? near.at(-1) ?? placed.find(s => s.place > field);
    return step?.until ?? FF9_STEPS.at(-1)?.until ?? 0;
}

interface Kind {
    readonly foe: Ff9Foe;
    readonly places: Set<string>;
    readonly areas: Set<string>;
    readonly forests: Set<string>;
    seen: number;
    isMetByChance: boolean;
}
const sameAs = ({ name, level, hp }: Ff9Foe): string => `${name}|${level}|${hp}`;
/** Somebody with nothing to win is part of a scene. */
export const ff9Carries = ({ drops, steals }: Ff9Foe): boolean => drops.length + steals.length > 0;

export interface Ff9Fights {
    readonly foesOf: (battle: number) => readonly Ff9Foe[];
    readonly fields: readonly Ff9FieldFights[];
    readonly world: Ff9WorldFights;
}

function kindsOf({ foesOf, fields, world }: Ff9Fights): Kind[] {
    const kinds = new Map<string, Kind>();
    const meet = (battles: readonly number[], seen: number, isRandom: boolean, note: (kind: Kind) => void): void => {
        for (const battle of battles) {
            if (world.friendly.has(battle)) continue;
            for (const foe of foesOf(battle).filter(ff9Carries)) {
                const key = sameAs(foe);
                const kind = kinds.get(key) ?? { foe, places: new Set(), areas: new Set(), forests: new Set(), seen, isMetByChance: false };
                kind.seen = Math.min(kind.seen, seen);
                kind.isMetByChance ||= isRandom;
                note(kind);
                kinds.set(key, kind);
            }
        }
    };
    for (const { field, place, battles, isRandom } of fields) meet(battles, ff9SeenFrom(field), isRandom, kind => kind.places.add(place));
    for (const { area, number, isForest, battles } of world.areas) meet(battles, CONTINENTS.find(c => number <= c.upTo)?.seen ?? 0, true, kind => (isForest ? kind.forests : kind.areas).add(area));
    return [...kinds.values()].sort((a, b) => a.seen - b.seen || a.foe.level - b.foe.level);
}

const LONGEST_LINE = 400;
const MOST_VALUE = 80;
/** As many as fit, whole. */
function listed(names: readonly string[], most: number): string {
    let line = '';
    for (const name of names) {
        const next = line === '' ? name : `${line}, ${name}`;
        if (next.length > most) break;
        line = next;
    }
    return line;
}
const itemName = (n: number): string => FF9_ITEM_NAMES[n] ?? `Item ${n}`;
/* the title reads no save, and the app names an enemy it can't judge */
const NOT_ON_THE_TITLE: Condition = { not: { at: FF9_MENUS_ID } };

function factsOf({ foe, places, areas, forests, seen, isMetByChance }: Kind, name: string): ActorFacts {
    const lines = [
        ...(places.size > 0 ? [listed([...places], LONGEST_LINE)] : []),
        ...(areas.size > 0 ? [`World Map: ${listed([...areas], LONGEST_LINE - 20)}`] : []),
        ...(forests.size > 0 ? [`World Map, in forests: ${listed([...forests], LONGEST_LINE - 30)}`] : []),
    ];
    const words = { weakTo: foe.weakTo, resists: foe.resists, immuneTo: foe.immuneTo, absorbs: foe.absorbs };
    const steals = foe.steals.map(itemName);
    /* what falls to a set fight that gives no EXP is what the game does with its bosses alone */
    const isBoss = foe.exp === 0 && !isMetByChance && steals.length > 0;
    return {
        name,
        /* the save keeps no list of who was met, so nobody is ticked */
        namedWhen: { all: [NOT_ON_THE_TITLE, { counter: 'storyProgress', gte: seen }] },
        where: lines,
        picture: ff9FoePicture(foe.looks.model),
        hp: foe.hp,
        stats: [{ label: 'Level', value: String(foe.level) }, ...(steals.length > 0 ? [{ label: 'Steal', value: listed(steals, MOST_VALUE) }] : [])],
        ...Object.fromEntries(Object.entries(words).filter(([, list]) => list.length > 0).map(([key, list]) => [key, [...list]])),
        ...(foe.drops.length > 0 ? { drops: foe.drops.map(n => ({ item: itemName(n), ...(FF9_ITEM_NAMES[n] === undefined ? {} : { itemId: `item_${n}` }) })) } : {}),
        ...(isBoss ? { absentUntilNamed: true, filters: { [KIND_FILTER]: [BOSS] } } : {}),
    };
}

export function ff9FoeNotes(fights: Ff9Fights): ActorNotesFile {
    const kinds = kindsOf(fights);
    const named = (name: string, level?: number): number => kinds.filter(k => k.foe.name === name && (level === undefined || k.foe.level === level)).length;
    return {
        actors: Object.fromEntries(
            kinds.map((kind, i) => {
                const { name, level, hp } = kind.foe;
                /* two of a name are told apart by their level, or else by their health */
                const title = named(name) < 2 ? name : named(name, level) < 2 ? `${name}, level ${level}` : `${name}, level ${level}, ${hp} HP`;
                return [actorLabelToSlug(title) || `enemy-${i}`, factsOf(kind, title)];
            }),
        ),
    };
}
export const ff9FoeCards = (fights: Ff9Fights): AssetOutput[] => [{ kind: 'notes', id: FF9_FOES_ASSET, json: JSON.stringify(ff9FoeNotes(fights)) }];
