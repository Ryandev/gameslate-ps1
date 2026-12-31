import { actorLabelToSlug, guard, type ActorFacts, type ActorNotesFile, type ActorNotesReference, type AssetOutput, type Condition } from '@mabelguide/sdk';
import { bof4Harms, type Bof4Foe } from './foes.js';
import { BOF4_HELD_LISTS, BOF4_NAMES } from './names.js';
import { BOF4_MENUS_ID, BOF4_PLACES } from './places.js';
import { BOF4_STEPS, bof4Over } from './story.js';

/* The list of enemies in Ref: each kind once, what it is weak to, what it leaves and where it was first to be met. */
export const BOF4_FOES_ASSET = 'enemies';
export const BOF4_FOES_FILE = `notes/${BOF4_FOES_ASSET}.json`;
/** The game's own marks of the kinds of enemy that were beaten. */
export const BOF4_KINDS_SET = 'kinds';
const FILTER = { kind: 'kind', weak: 'weak' } as const;
const BOSS = 'boss';
const ELEMENTS = ['Fire', 'Wind', 'Water', 'Earth', 'Holy'] as const;
export const BOF4_FOES_REFERENCE: ActorNotesReference = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'What each enemy is weak to and what it leaves, from your own disc. One is named here once you have beaten it.',
    filters: [
        { id: FILTER.weak, label: 'Weak to', choices: ELEMENTS.map(label => ({ id: label.toLowerCase(), label })) },
        { id: FILTER.kind, label: 'Kind', choices: [{ id: BOSS, label: 'Bosses' }] },
    ],
};

/**
 * The story's own fights, by their files' numbers, and the step that is over once each is won: the game keeps no mark of them.
 * Left out are those that can't be won (17, 29, 32), two that hold nobody new (11, 28), and the two at the very end (25, 26).
 */
export const BOF4_BOSSES: readonly { readonly file: number; readonly step: string }[] = [
    { file: 3, step: 'burning' }, { file: 4, step: 'back_to_tavern' }, { file: 2, step: 'mist' }, { file: 1, step: 'mayor' }, { file: 7, step: 'wealthy_man' },
    { file: 14, step: 'ambush' }, { file: 6, step: 'ymechaf' }, { file: 12, step: 'smith' }, { file: 8, step: 'faeries_again' }, { file: 5, step: 'dream' },
    { file: 9, step: 'night_escape' }, { file: 10, step: 'tower' }, { file: 18, step: 'four_pillars' }, { file: 13, step: 'mountain_god' }, { file: 15, step: 'mt_yogy' },
    { file: 27, step: 'no_wind' }, { file: 23, step: 'cove' }, { file: 24, step: 'throne' }, { file: 16, step: 'emperors_tomb' }, { file: 19, step: 'emperors_tomb' },
    { file: 20, step: 'chedo' }, { file: 21, step: 'seals' }, { file: 22, step: 'seals' }, { file: 30, step: 'seals' },
];
/** One with this much is there for a scene: nothing brings it down. */
const NOT_TO_BE_BEATEN = 1_000_000;
/** What the game itself writes for one it gives no name. */
const NO_NAME = /^\??$|^\?+$/;

export interface Bof4Met {
    readonly foes: readonly Bof4Foe[];
    /** The places it is met in by chance, by their ids. */
    readonly at: readonly string[];
}
export interface Bof4StoryFight {
    readonly file: number;
    readonly foes: readonly Bof4Foe[];
}

/** Nothing is read there, and nobody is named. */
const NOT_ON_THE_TITLE: Condition = { not: { at: BOF4_MENUS_ID } };

interface Kind {
    readonly foe: Bof4Foe;
    readonly seenWhen: Condition;
    readonly at: ReadonlySet<string>;
    readonly isBoss: boolean;
}
const isTold = ({ name, hp }: Bof4Foe): boolean => !NO_NAME.test(name) && hp < NOT_TO_BE_BEATEN;
export const bof4KindMet = (kind: number): Condition => ({ bit: { set: BOF4_KINDS_SET, index: kind >> 3, mask: 1 << (kind & 7) } });

/** The clearings beside the road lie in every part of the world: they say nothing of when one is there. */
const ROAD = 'road';
const LAST = BOF4_STEPS.length;
/** When the story first goes to a place; after all else when it never does. */
const turnAt = (id: string): number => {
    const turn = id === ROAD ? -1 : BOF4_STEPS.findIndex(s => s.at === id);
    return turn < 0 ? LAST : turn;
};
const inTurn = (at: ReadonlySet<string>): string[] => [...at].sort((a, b) => turnAt(a) - turnAt(b));
/** The one place it is in, or of several the first that the story goes to: a later one isn't named, for the player may not have been there. */
function whereMet(at: ReadonlySet<string>): string | null {
    const [first] = inTurn(at);
    if (first === undefined || (at.size > 1 && turnAt(first) === LAST)) return null;
    const name = BOF4_PLACES.find(p => p.id === first)?.name;
    return name === undefined ? null : at.size === 1 ? name : `${name}, and elsewhere`;
}
const turnOf = ({ at }: Kind): number => inTurn(at).map(turnAt)[0] ?? LAST;

/** One of a name and a health is one enemy, whatever its numbers: the same one in two fights, or two heads of one beast. */
function kindsOf(met: readonly Bof4Met[], story: readonly Bof4StoryFight[]): Kind[] {
    const byName = new Map<string, { foe: Bof4Foe; at: Set<string>; seen: Map<string, Condition>; isBoss: boolean }>();
    const add = (foe: Bof4Foe, at: readonly string[], seen: Condition, isBoss: boolean): void => {
        if (!isTold(foe)) return;
        const id = `${foe.name} ${foe.hp}`;
        const kind = byName.get(id) ?? { foe, at: new Set<string>(), seen: new Map<string, Condition>(), isBoss: false };
        at.forEach(place => kind.at.add(place));
        kind.seen.set(JSON.stringify(seen), seen);
        byName.set(id, { ...kind, isBoss: kind.isBoss || isBoss });
    };
    for (const { foes, at } of met) for (const foe of foes) add(foe, at, bof4KindMet(foe.kind), false);
    for (const { file, step } of BOF4_BOSSES) {
        const place = BOF4_STEPS.find(s => s.id === `step_${step}`)?.at;
        for (const foe of story.find(f => f.file === file)?.foes ?? []) add(foe, place === undefined ? [] : [place], bof4Over(step), true);
    }
    return [...byName.values()].map(({ seen, ...kind }): Kind => {
        const [first, ...more] = seen.values();
        guard(first !== undefined, 'an enemy nobody could beat');
        return { ...kind, seenWhen: { all: [NOT_ON_THE_TITLE, more.length === 0 ? first : { any: [first, ...more] }] } };
    }).sort((a, b) => turnOf(a) - turnOf(b) || a.foe.hp - b.foe.hp);
}

const ODDS = 256;
function factsOf({ foe, at, seenWhen, isBoss }: Kind, name: string, thing: (list: number, item: number) => string | null): ActorFacts {
    const place = whereMet(at);
    const harms = Object.fromEntries(Object.entries(bof4Harms(foe)).filter(([, list]) => list.length > 0));
    const weak = ELEMENTS.filter(element => bof4Harms(foe).weakTo.includes(element)).map(element => element.toLowerCase());
    const drops = foe.drops.flatMap(({ list, item, of256 }) => {
        const [called, own] = [thing(list, item), BOF4_HELD_LISTS[list]];
        if (called === null) return [];
        return [{ item: called, chance: of256 / ODDS, ...(own !== undefined && (BOF4_NAMES[own][item] ?? '') !== '' ? { itemId: `${own}_${item}` } : {}) }];
    });
    const pays = [{ label: 'Zenny', value: foe.zenny }, { label: 'Experience', value: foe.experience }].filter(({ value }) => value > 0);
    return {
        name, seenWhen, hp: foe.hp, ...harms,
        ...(place === null ? {} : { where: [place] }),
        ...(pays.length > 0 ? { stats: pays.map(({ label, value }) => ({ label, value: String(value) })) } : {}),
        ...(drops.length > 0 ? { drops } : {}),
        ...(isBoss || weak.length > 0 ? { filters: { ...(weak.length > 0 ? { [FILTER.weak]: weak } : {}), ...(isBoss ? { [FILTER.kind]: [BOSS] } : {}) } } : {}),
    };
}

export function bof4FoeNotes(met: readonly Bof4Met[], story: readonly Bof4StoryFight[], thing: (list: number, item: number) => string | null): ActorNotesFile {
    const kinds = kindsOf(met, story);
    return { actors: Object.fromEntries(kinds.map(kind => {
        const { name, hp } = kind.foe;
        const title = kinds.filter(k => k.foe.name === name).length < 2 ? name : `${name}, ${hp} HP`;
        return [actorLabelToSlug(title), factsOf(kind, title, thing)];
    })) };
}
export const bof4FoeCards = (notes: ActorNotesFile): AssetOutput[] => [{ kind: 'notes', id: BOF4_FOES_ASSET, json: JSON.stringify(notes) }];
