import { actorLabelToSlug, type ActorFacts, type ActorNotesFile, type ActorNotesReference, type Condition } from '@mabelguide/sdk';
import { FF8_ELEMENTS, ff8HealthAt, type Ff8Fights, type Ff8Foe } from './foes.js';
import { FF8_CARDS, FF8_ITEMS, FF8_SPELLS } from './names.js';
import { FF8_MENUS_ID } from './places.js';
import { OP } from './script.js';
import type { Ff8Told } from './script-run.js';
import { FF8_STEPS } from './steps.js';
import type { Ff8WorldFight } from './world-files.js';

/* The list of enemies in Reference: each kind once, where it lives, what harms it and what it carries, off the player's discs. */
export const FF8_FOES_ASSET = 'enemies';
export const FF8_FOES_FILE = `notes/${FF8_FOES_ASSET}.json`;
export const ff8FoePicture = (card: number): string => `foe-card-${card}`;
export const FF8_FOES_REFERENCE: ActorNotesReference = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'What each enemy is weak to, what to draw from it and what it carries, from your own discs. One is named here once the story is past the place it lives in.',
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
/** The fights a field's scripts begin; one whose number isn't written down can't be told. */
export const ff8ScriptedFights = (told: readonly Ff8Told[]): number[] => [
    ...new Set(told.flatMap(({ op, stack }) => { const fight = op === OP.battle ? stack.at(-2) : null; return fight === null || fight === undefined ? [] : [fight]; })),
];

/**
 * Rooms whose fights come later than the story's first step in their town, or where it never sends anybody: by the first
 * letters of the makers' name for them. The first that fits counts, so the school's own rooms come before the school.
 */
const [SCHOOL_DIVIDED, SCHOOL_ATTACKED, FREE_TO_SAIL, FREE_TO_FLY] = [494, 862, 750, 3300];
const LATER_ROOMS: readonly { readonly from: number; readonly rooms: readonly string[] }[] = [
    { from: 17, rooms: ['bgmon'] },
    { from: SCHOOL_ATTACKED, rooms: ['bghall1a', 'bghall2a', 'bgkote_2', 'bgkote_3', 'bgkote_5', 'bgroom'] },
    { from: SCHOOL_DIVIDED, rooms: ['bg'] },
    { from: FREE_TO_SAIL, rooms: ['cr', 'cw', 'tm'] },
    { from: FREE_TO_FLY, rooms: ['dd', 'sd'] },
];
const TOWN = 2;
/** Used from the menu, so in no field. */
const LAMP = { fight: 811, place: 'In the headmaster’s lamp', seen: 205 } as const;
const AFTER_THE_LAST = 5000;

/** From when a field's enemies may be named: one in a set fight once every step there is over, those by chance once the town has first been left behind. */
function seenIn(fields: readonly Ff8FieldFights[]): (field: Ff8FieldFights, isRandom: boolean) => number {
    const townOf = new Map(fields.map(f => [f.field, f.code.slice(0, TOWN)]));
    /* in the story's order, as the steps are */
    const steps = FF8_STEPS.flatMap(({ place, until }) => (place === 'world' ? [] : [{ place, until, town: townOf.get(place) }]));
    return ({ field, code }, isRandom) => {
        const own = steps.filter(s => s.place === field).at(-1)?.until;
        if (own !== undefined && !isRandom) return own;
        const later = LATER_ROOMS.find(({ rooms }) => rooms.some(r => code.startsWith(r)))?.from;
        const near = steps.filter(s => s.town === code.slice(0, TOWN));
        return later ?? (isRandom ? near[0] : near.at(-1))?.until ?? AFTER_THE_LAST;
    };
}

interface Kind {
    readonly foe: Ff8Foe;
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
    const meet = (numbers: readonly number[], seen: number, note: (kind: Kind) => void): void => {
        const foes = [...new Set(numbers.flatMap(n => fights.enemiesIn(n)))].flatMap(enemy => fights.foe(enemy) ?? []);
        for (const foe of foes.filter(f => carries(f) && !NOBODY.includes(f.name))) {
            const kind = kinds.get(sameAs(foe)) ?? { foe, places: new Map(), regions: new Map(), seen };
            kind.seen = Math.min(kind.seen, seen);
            note(kind);
            kinds.set(sameAs(foe), kind);
        }
    };
    const add = (to: Map<string, number>, name: string, from: number): void => { to.set(name, Math.min(to.get(name) ?? from, from)); };
    const seen = seenIn(fields);
    for (const field of fields) {
        for (const isRandom of [true, false]) {
            const from = seen(field, isRandom);
            meet(isRandom ? field.random : field.scripted, from, kind => { add(kind.places, field.place, from); });
        }
    }
    for (const { region, from, numbers } of world) meet(numbers, from, kind => { add(kind.regions, region, from); });
    meet([LAMP.fight], LAMP.seen, kind => { add(kind.places, LAMP.place, LAMP.seen); });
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

function factsOf({ foe, places, regions, seen }: Kind, name: string): ActorFacts {
    const [near, countries] = [known(places, seen), known(regions, Math.max(seen, FREE_TO_SAIL))];
    const [card, draws, mugs] = [ff8CardOf(foe.name), listed(named(FF8_SPELLS, foe.draws), MOST_VALUE), listed(named(FF8_ITEMS, foe.mugs), MOST_VALUE)];
    return {
        name,
        seenWhen: { all: [NOT_ON_THE_TITLE, { counter: 'storyProgress', gte: seen }] },
        where: [...(near.length > 0 ? [listed(near, LONGEST_LINE)] : []), ...(countries.length > 0 ? [`World Map: ${listed(countries, LONGEST_LINE)}`] : [])],
        ...(card === -1 ? {} : { picture: ff8FoePicture(card) }),
        stats: [...healthOf(foe), ...(draws === '' ? [] : [{ label: 'Draw', value: draws }]), ...(mugs === '' ? [] : [{ label: 'Mug', value: mugs }])],
        ...elementsOf(foe),
        ...(foe.drops.length > 0 ? { drops: foe.drops.flatMap(n => (FF8_ITEMS[n] ? [{ item: FF8_ITEMS[n], itemId: `item_${n}` }] : [])) } : {}),
    };
}

export function ff8FoeNotes(sources: Ff8FoeSources): ActorNotesFile {
    const kinds = kindsOf(sources);
    const actors: Record<string, ActorFacts> = {};
    const met = new Map<string, number>();
    for (const kind of kinds) {
        const { name } = kind.foe;
        const nth = (met.get(name) ?? 0) + 1;
        met.set(name, nth);
        /* two of a name are told apart by the order they are met in; how many are to come isn't said. The app's own key leaves out what is in brackets */
        const title = nth === 1 ? name : `${name} ${nth}`;
        actors[actorLabelToSlug(title) || `enemy-${Object.keys(actors).length}`] = factsOf(kind, title);
    }
    return { actors };
}
