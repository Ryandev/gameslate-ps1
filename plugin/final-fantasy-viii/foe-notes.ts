import { actorLabelToSlug, type ActorFacts, type ActorNotesFile, type ActorNotesReference, type Condition } from '@mabelguide/sdk';
import { FF8_BOSSES, FF8_BOSS_FOES, ff8In } from './bosses.js';
import { FF8_FOE_TIPS } from './foe-tips.js';
import { FF8_ELEMENTS, FF8_ILLS, ff8HealthAt, type Ff8Fights, type Ff8Foe } from './foes.js';
import { FF8_CARDS, FF8_ITEMS, FF8_SPELLS } from './names.js';
import { FF8_MENUS_ID } from './places.js';
import { FF8_STEPS } from './steps.js';
import type { Ff8WorldFight } from './world-files.js';

/* The list of enemies in Reference: each kind once, where it lives, what harms it and what it carries, off the player's discs. */
export const FF8_FOES_ASSET = 'enemies';
export const FF8_FOES_FILE = `notes/${FF8_FOES_ASSET}.json`;
export const ff8FoePicture = (card: number): string => `foe-card-${card}`;
export const FF8_FOES_REFERENCE: ActorNotesReference = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'What each enemy is weak to, what to draw from it, what it carries and how to beat it. One is named here once the story is past the place it lives in, or, for a boss, once you are on your way to it. A boss is ticked once it is beaten, but for a few whose win the game doesn’t keep. Of the others it keeps no record at all.',
    filters: [{ id: 'kind', label: 'Kind', choices: [{ id: 'boss', label: 'Bosses' }] }],
};

export interface Ff8FieldFights {
    readonly field: number;
    /** The makers' name for the room, whose first two letters are the town's. */
    readonly code: string;
    readonly place: string;
    /** Those that come by chance as one walks, and those a script begins. */
    readonly random: readonly number[];
    readonly scripted: readonly number[];
}

/**
 * Rooms whose fights come later than the story's first step in their town, or where it never sends anybody: by the first
 * letters of the makers' name for them. The first that fits counts, so the school's own rooms come before the school.
 */
const [SCHOOL_DIVIDED, SCHOOL_ATTACKED, FREE_TO_SAIL, FREE_TO_FLY] = [494, 882, 750, 3300];
const LATER_ROOMS: readonly { readonly from: number; readonly rooms: readonly string[] }[] = [
    { from: 17, rooms: ['bgmon'] },
    { from: SCHOOL_ATTACKED, rooms: ['bghall1a', 'bghall2a', 'bgkote_2', 'bgkote_3', 'bgkote_5', 'bgroom'] },
    { from: SCHOOL_DIVIDED, rooms: ['bg'] },
    { from: FREE_TO_SAIL, rooms: ['cr', 'cw', 'tm'] },
    { from: FREE_TO_FLY, rooms: ['dd', 'sd'] },
];
/** Some of its rooms have the makers' names of the caves under it, where a dream goes long before anybody knows of it. */
const PANDORA = { place: 'Lunatic Pandora', from: 2502 } as const;
const TOWN = 2;
/** Begun by the menu or on the World Map, so in no field. */
const ELSEWHERE = [
    { fight: 811, place: 'In the headmaster’s lamp', seen: 205 },
    { fight: 712, place: 'Cactuar Island', seen: FREE_TO_FLY },
    { fight: 749, place: 'Above the Chocobo Sanctuary', seen: FREE_TO_FLY },
] as const;
/**
 * Set fights that the story comes to at another time than its step in their field, or than its last in their town: each
 * with the count it is over at. `guide.disc.test.ts` holds every set fight to what its own script says.
 */
const FIGHT_OVER_AT: ReadonlyMap<number, number> = new Map([
    [28, 135], [79, 542], [147, 387], [363, 4050], [795, 3855], [796, 4000], [810, 3802],
    ...[309, 310, 311].map((fight): [number, number] => [fight, 1900]),
    ...[833, 834, 835, 836, 837, 838, 839, 840, 841].map((fight): [number, number] => [fight, 498]),
]);
const AFTER_THE_LAST = 5000;
/** A boss is named from where its mark on the Map is. */
const BOSS_FROM: ReadonlyMap<number, number> = new Map(FF8_BOSSES.filter(b => b.foes.length > 0).map(({ fight, since }) => [fight, since]));

type Room = Pick<Ff8FieldFights, 'field' | 'code' | 'place'>;
/** From when a field's enemies may be named: those of a set fight once it is over, or for a boss from the step it is met in, or else once every step there is; those by chance once the town has first been left behind. */
export function ff8SeenIn(fields: readonly Room[]): (room: Room, setFight: number | null) => number {
    const townOf = new Map(fields.map(f => [f.field, f.code.slice(0, TOWN)]));
    /* in the story's order, as the steps are */
    const steps = FF8_STEPS.flatMap(({ place, until }) => (place === 'world' ? [] : [{ place, until, town: townOf.get(place) }]));
    return ({ field, code, place }, setFight) => {
        const over = setFight === null ? undefined : (BOSS_FROM.get(setFight) ?? FIGHT_OVER_AT.get(setFight));
        if (over !== undefined) return over;
        const isRandom = setFight === null;
        const own = steps.filter(s => s.place === field).at(-1)?.until;
        if (own !== undefined && !isRandom) return own;
        if (place === PANDORA.place && isRandom) return PANDORA.from;
        const later = LATER_ROOMS.find(({ rooms }) => rooms.some(r => code.startsWith(r)))?.from;
        const near = steps.filter(s => s.town === code.slice(0, TOWN));
        return later ?? (isRandom ? near[0] : near.at(-1))?.until ?? AFTER_THE_LAST;
    };
}

interface Kind {
    readonly foe: Ff8Foe;
    /** Its numbers on the disc: the same thing can have several. */
    readonly enemies: Map<number, Ff8Foe>;
    /** Where it is, each with the count from which one may know it. */
    readonly places: Map<string, number>;
    readonly regions: Map<string, number>;
    seen: number;
}
/** Somebody with nothing to give is part of a scene. */
const carries = ({ drops, mugs, draws }: Ff8Foe): boolean => drops.length + mugs.length + draws.length > 0;
/** The one its makers tried things with, and a sword that a scene has fight. */
const NOBODY: readonly string[] = ['Dummy', 'Gunblade'];
const sameAs = ({ name, health, elements }: Ff8Foe): string => JSON.stringify([name, health, elements]);

export interface Ff8FoeSources {
    readonly fights: Ff8Fights;
    readonly fields: readonly Ff8FieldFights[];
    readonly world: readonly Ff8WorldFight[];
}
function kindsOf({ fights, fields, world }: Ff8FoeSources): Kind[] {
    const kinds = new Map<string, Kind>();
    const meet = (enemies: readonly number[], seen: number, note: (kind: Kind) => void): void => {
        for (const enemy of new Set(enemies)) {
            const foe = fights.foe(enemy);
            if (foe === null || !carries(foe) || NOBODY.includes(foe.name)) continue;
            const kind = kinds.get(sameAs(foe)) ?? { foe, enemies: new Map(), places: new Map(), regions: new Map(), seen };
            kind.enemies.set(enemy, foe);
            kind.seen = Math.min(kind.seen, seen);
            note(kind);
            kinds.set(sameAs(foe), kind);
        }
    };
    const add = (to: Map<string, number>, name: string, from: number): void => { to.set(name, Math.min(to.get(name) ?? from, from)); };
    const seen = ff8SeenIn(fields);
    /* on the World Map the places that nobody begins in hold leftovers */
    const everyone = (fight: number): number[] => [...fights.enemiesIn(fight), ...fights.laterIn(fight)];
    for (const field of fields) {
        const here = (numbers: readonly number[], from: number): void => { meet(numbers.flatMap(everyone), from, kind => { add(kind.places, field.place, from); }); };
        here(field.random, seen(field, null));
        for (const fight of field.scripted) here([fight], seen(field, fight));
    }
    for (const { region, from, numbers } of world) meet(numbers.flatMap(fights.enemiesIn), from, kind => { add(kind.regions, region, from); });
    for (const { fight, place, seen: from } of ELSEWHERE) meet(fights.enemiesIn(fight), from, kind => { add(kind.places, place, from); });
    return [...kinds.values()].sort((a, b) => a.seen - b.seen);
}

const [LONGEST_LINE, MOST_VALUE] = [400, 80];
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
const named = (names: readonly string[], numbers: readonly number[]): string[] => numbers.flatMap(n => names[n] || []);
/** What is told of its health: it grows with the party's level, but for a few that have always the same. */
const [EARLY, LATE] = [20, 100];
function healthOf(foe: Ff8Foe): { label: string; value: string }[] {
    if (foe.isHpHidden) return [];
    const [early, late] = [ff8HealthAt(foe, EARLY), ff8HealthAt(foe, LATE)];
    return early === late ? [{ label: 'HP', value: `${early}` }] : [{ label: `HP at level ${EARLY}`, value: `${early}` }, { label: `HP at level ${LATE}`, value: `${late}` }];
}

const WHOLE = 100;
function elementsOf({ elements }: Ff8Foe): Pick<ActorFacts, 'weakTo' | 'resists' | 'immuneTo' | 'absorbs'> {
    const those = (is: (harm: number) => boolean): string[] => FF8_ELEMENTS.filter((_, i) => is(elements[i] ?? WHOLE));
    const words = { weakTo: those(h => h > WHOLE), resists: those(h => h > 0 && h < WHOLE), immuneTo: those(h => h === 0), absorbs: those(h => h < 0) };
    return Object.fromEntries(Object.entries(words).filter(([, list]) => list.length > 0));
}

/* the title reads no save, and the app names an enemy it can't judge */
const NOT_ON_THE_TITLE: Condition = { not: { at: FF8_MENUS_ID } };
/** The card that shows it: two of them show a pair. */
export const ff8CardOf = (name: string): number => FF8_CARDS.findIndex(c => c === name || c.split(', ').includes(name));

/** A line can't be held back by itself, so a place the story has yet to name when the enemy is first named is left out. The countries one can sail to are no secret. */
const known = (names: ReadonlyMap<string, number>, by: number): string[] => [...names].filter(([, from]) => from <= by).map(([name]) => name);

/** Harder to bring about than this and it isn't worth a turn. */
const HOLDS_OUT = 60;
/** The most useful first, as a line holds only so many. */
const BY_USE: readonly string[] = ['Sleep', 'Stop', 'Blind', 'Silence', 'Slow', 'Confuse', 'Berserk', 'Petrify', 'Death', 'Doom', 'Zombie', 'Poison'];
function illsOf({ ills, isUndead }: Ff8Foe): { label: string; value: string }[] {
    const taken = FF8_ILLS.flatMap((ill, i) => (ill !== null && (ills[i] ?? WHOLE) <= HOLDS_OUT ? [ill] : [])).sort((a, b) => BY_USE.indexOf(a) - BY_USE.indexOf(b));
    return [...(taken.length > 0 ? [{ label: 'Can be hit by', value: listed(taken, MOST_VALUE) }] : []), ...(isUndead ? [{ label: 'Undead', value: 'Healing magic and Phoenix Downs harm it' }] : [])];
}

/** Four that the game calls by one name, told apart by their colour alone: two lists of fights, made apart from each other, name the colour of each. */
const COLOURS: Readonly<Record<number, string>> = { 89: 'Purple', 97: 'Green', 98: 'Yellow', 111: 'Red' };

/** What says in the save that one of these was beaten, each once: only a fight with a mark on the Map leaves something. */
function wonWhen(enemies: readonly number[]): Condition[] {
    const won = FF8_BOSSES.flatMap(b => (b.beaten !== undefined && ff8In(b).some(f => enemies.includes(f)) ? [b.beaten] : []));
    return [...new Map(won.map(beaten => [JSON.stringify(beaten), beaten])).values()];
}

function factsOf({ foe, enemies, places, regions, seen }: Kind, name: string): ActorFacts {
    const drops = [...new Set([...enemies.values()].flatMap(e => e.drops))];
    const colours = [...enemies].sort(([a], [b]) => a - b).flatMap(([enemy, one]) => (COLOURS[enemy] === undefined ? [] : [{ label: `${COLOURS[enemy]} one leaves`, value: listed(named(FF8_ITEMS, one.drops), MOST_VALUE) }]));
    const [near, countries] = [known(places, seen), known(regions, Math.max(seen, FREE_TO_SAIL))];
    const [card, draws, mugs] = [ff8CardOf(foe.name), listed(named(FF8_SPELLS, foe.draws), MOST_VALUE), listed(named(FF8_ITEMS, foe.mugs), MOST_VALUE)];
    const how = FF8_FOE_TIPS.find(t => enemies.has(t.enemy))?.tip;
    const won = wonWhen([...enemies.keys()]);
    return {
        name,
        namedWhen: { all: [NOT_ON_THE_TITLE, { counter: 'story', gte: seen }] },
        ...(won.length === 0 ? {} : { seenWhen: { all: [NOT_ON_THE_TITLE, ...(won.length === 1 ? won : [{ any: won }])] } }),
        where: [...(near.length > 0 ? [listed(near, LONGEST_LINE)] : []), ...(countries.length > 0 ? [`World Map: ${listed(countries, LONGEST_LINE)}`] : [])],
        ...(card === -1 ? {} : { picture: ff8FoePicture(card) }),
        stats: [...healthOf(foe), ...(draws === '' ? [] : [{ label: 'Draw', value: draws }]), ...(mugs === '' ? [] : [{ label: 'Mug', value: mugs }]), ...colours, ...illsOf(foe)],
        ...elementsOf(foe),
        ...(drops.length > 0 ? { drops: drops.flatMap(n => (FF8_ITEMS[n] ? [{ item: FF8_ITEMS[n], itemId: `item_${n}` }] : [])) } : {}),
        ...([...enemies.keys()].some(e => FF8_BOSS_FOES.has(e)) ? { absentUntilNamed: true, filters: { kind: ['boss'] } } : {}),
        ...(how === undefined ? {} : { tip: how }),
    };
}

/** An enemy's own page: what a pin that is about it has to name. */
export interface Ff8FoePage {
    readonly key: string;
    readonly name: string;
}
export interface Ff8FoeBook {
    readonly notes: ActorNotesFile;
    readonly pageOf: (enemy: number) => Ff8FoePage | undefined;
    /** Everybody in it, by the first of its numbers. */
    readonly enemies: readonly number[];
}
export function ff8FoeBook(sources: Ff8FoeSources): Ff8FoeBook {
    const kinds = kindsOf(sources);
    const actors: Record<string, ActorFacts> = {};
    const pages = new Map<number, Ff8FoePage>();
    const met = new Map<string, number>();
    for (const kind of kinds) {
        const { name } = kind.foe;
        const nth = (met.get(name) ?? 0) + 1;
        met.set(name, nth);
        /* two of a name are told apart by the order they are met in; how many are to come isn't said. The app's own key leaves out what is in brackets */
        const title = nth === 1 ? name : `${name} ${nth}`;
        const key = actorLabelToSlug(title) || `enemy-${Object.keys(actors).length}`;
        actors[key] = factsOf(kind, title);
        for (const enemy of kind.enemies.keys()) pages.set(enemy, { key, name: title });
    }
    return { notes: { actors }, pageOf: enemy => pages.get(enemy), enemies: kinds.flatMap(k => [...k.enemies.keys()].slice(0, 1)) };
}
