import { actorLabelToSlug, type ActorFacts, type ActorNotesFile, type ActorNotesReference, type AssetOutput, type Condition } from '@mabelguide/sdk';
import { BOF4_BOSS_TIPS } from './boss-tips.js';
import { bof4Harms, type Bof4Foe } from './foes.js';
import { BOF4_HELD_LISTS, BOF4_NAMES } from './names.js';
import { BOF4_MENUS_ID, BOF4_PLACES } from './places.js';
import { BOF4_MIST_MARK } from './on-the-side.js';
import { bof4MarkSet, type Bof4Mark } from './marks.js';
import { BOF4_STEPS, bof4Over } from './story.js';
import { BOF4_ROAD, bof4TurnOf } from './turns.js';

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
 * The story's own fights, by their files' numbers, each with the map whose script begins it and the step that is over only once it is won:
 * the game keeps no mark of the fight itself. One that can be passed by has a mark of its own instead, or none where the scripts take it back.
 */
interface StoryFight {
    readonly file: number;
    readonly map: string;
    /** Null: nothing in the game tells it was won, so it is said to be not tracked. */
    readonly over: { readonly step: string } | { readonly mark: Bof4Mark } | null;
}
const won = (file: number, map: string, step: string): StoryFight => ({ file, map, over: { step } });
export const BOF4_BOSSES: readonly StoryFight[] = [
    won(3, 'D024', 'burning'), won(4, 'S001', 'back_to_tavern'), won(2, 'D012', 'mist'), won(1, 'D025', 'mayor'), won(7, 'M002', 'wealthy_man'),
    won(14, 'D115', 'ambush'), won(6, 'M016', 'ymechaf'), won(12, 'M006', 'camp'), won(8, 'D065', 'faeries_again'), won(5, 'E037', 'dream'),
    /* only who is seen has to fight, and the mark of a guard beaten is taken back when one is caught later */
    { file: 9, map: 'D141', over: null },
    won(18, 'D140', 'four_pillars'), won(13, 'D147', 'mountain_god'), won(15, 'D104', 'mt_yogy'), won(27, 'E031', 'no_wind'), won(23, 'D112', 'cove'),
    won(21, 'D154', 'throne'), won(22, 'D154', 'throne'), won(24, 'D166', 'throne'), won(16, 'D041', 'emperors_tomb'), won(19, 'D117', 'emperors_tomb'),
    won(20, 'M050', 'chedo'), won(30, 'D161', 'seals'),
    /* off the story's way: the mark is set as the fight begins, and only who wins it can save afterwards */
    { file: 31, map: 'D012', over: { mark: BOF4_MIST_MARK } },
];
/** The other files of a story fight on the disc, and why nobody of theirs is in the list. */
export const BOF4_BOSSES_LEFT_OUT: Readonly<Record<number, string>> = {
    10: 'it is held out, and can’t be won', 17: 'nothing brings it down', 32: 'nothing brings it down', 29: 'a scene that can’t be won',
    11: 'nobody is in it', 28: 'no script begins it, and who is in it is in 24', 25: 'the very end', 26: 'the very end',
};
/** A fight's own map that isn't told by its name, and the one told: a dream of no place is where one falls asleep, and the throne is in the
 * castle's later part, but the story comes to it first from the halls. */
export const BOF4_TOLD_AS: Readonly<Record<string, string>> = { E037: 'D065', D166: 'D154' };
/** Sepoy, Rat Pack and King Rat, by their marks: only the Cove's lists name them, and a save that hadn't come so far had beaten all three (foes.disc.test.ts). */
const MET_SOONER: ReadonlySet<number> = new Set([40, 82, 142]);
/** One with this much is there for a scene: nothing brings it down. */
const NOT_TO_BE_BEATEN = 1_000_000;
/** What the game itself writes for one it gives no name, and the makers' own stand-in, in a fight that no map has. */
const NO_NAME = /^\?*$|^Dummy$/;

/** Whether the game names it: it writes question marks for one it doesn't. */
export const bof4IsNamed = (name: string): boolean => !NO_NAME.test(name);
/** Its card, and its picture's name too, by its name and its kind's own health: two of a name are told apart in a fight as well. */
export const bof4FoeKey = (name: string, hp: number): string => `${actorLabelToSlug(name)}-${hp}`;

export interface Bof4Met {
    readonly foes: readonly Bof4Foe[];
    /** The maps it is met on by chance, by their files. */
    readonly at: readonly string[];
}
export interface Bof4StoryFight {
    readonly file: number;
    readonly foes: readonly Bof4Foe[];
}

/** Nothing is read there, and nobody is named. */
export const BOF4_NOT_ON_THE_TITLE: Condition = { not: { at: BOF4_MENUS_ID } };

interface Kind {
    readonly foe: Bof4Foe;
    /** Null when the game keeps no mark of it. */
    readonly seenWhen: Condition | null;
    readonly at: ReadonlySet<string>;
    readonly isBoss: boolean;
    readonly tip: string | undefined;
}
export const bof4IsTold = ({ name, hp }: Bof4Foe): boolean => bof4IsNamed(name) && hp < NOT_TO_BE_BEATEN;
export const bof4KindMet = (kind: number): Condition => ({ bit: { set: BOF4_KINDS_SET, index: kind >> 3, mask: 1 << (kind & 7) } });

const LAST = BOF4_STEPS.length;
const placeOf = (file: string) => BOF4_PLACES.find(p => p.files.includes(file));
/** Told in place of a name where there is none to give. */
export const [BOF4_NOT_KNOWN, BOF4_MANY_PLACES] = ['Not known', 'More than one place'] as const;
/**
 * The one place it is in, or of several the first that the story goes to: a later one isn't named, for the player may not have been there.
 * Where one of them has no turn, which is first can't be told, but for the clearings: they are no place of their own.
 */
function whereMet(at: ReadonlySet<string>): string {
    const places = new Map<string, { name: string; turn: number | undefined }>();
    for (const file of [...at].sort((a, b) => (bof4TurnOf(a) ?? LAST) - (bof4TurnOf(b) ?? LAST))) {
        const place = placeOf(file);
        if (place && !places.has(place.id)) places.set(place.id, { name: place.name, turn: bof4TurnOf(file) });
    }
    const all = [...places.values()];
    const [first] = all;
    if (first === undefined) return BOF4_NOT_KNOWN;
    if (all.length === 1) return first.name;
    const sure = [...places].every(([id, { turn }]) => id === BOF4_ROAD || turn !== undefined);
    return sure ? `${first.name}, and elsewhere` : BOF4_MANY_PLACES;
}
const turnOf = ({ at }: Kind): number => [...at].reduce((least, file) => Math.min(least, bof4TurnOf(file) ?? LAST), LAST);

/** One of a name and a health is one enemy, whatever its numbers: the same one in two fights, or two heads of one beast. */
function kindsOf(met: readonly Bof4Met[], story: readonly Bof4StoryFight[]): Kind[] {
    const byName = new Map<string, { foe: Bof4Foe; at: Set<string>; seen: Map<string, Condition>; isBoss: boolean; tip: string | undefined }>();
    const add = (foe: Bof4Foe, at: readonly string[], seen: Condition | null, fight?: number): void => {
        if (!bof4IsTold(foe)) return;
        const id = `${foe.name} ${foe.hp}`;
        const kind = byName.get(id) ?? { foe, at: new Set<string>(), seen: new Map<string, Condition>(), isBoss: false, tip: undefined };
        at.forEach(file => kind.at.add(file));
        if (seen !== null) kind.seen.set(JSON.stringify(seen), seen);
        byName.set(id, { ...kind, isBoss: kind.isBoss || fight !== undefined, tip: kind.tip ?? (fight === undefined ? undefined : BOF4_BOSS_TIPS[fight]) });
    };
    for (const { foes, at } of met) for (const foe of foes) add(foe, at, bof4KindMet(foe.kind));
    for (const { file, map, over } of BOF4_BOSSES) {
        const seen = over === null ? null : 'mark' in over ? bof4MarkSet(over.mark) : bof4Over(over.step);
        for (const foe of story.find(f => f.file === file)?.foes ?? []) add(foe, [BOF4_TOLD_AS[map] ?? map], seen, file);
    }
    return [...byName.values()].map(({ seen, ...kind }): Kind => {
        const [first, ...more] = seen.values();
        if (first === undefined) return { ...kind, seenWhen: null };
        return { ...kind, seenWhen: { all: [BOF4_NOT_ON_THE_TITLE, more.length === 0 ? first : { any: [first, ...more] }] } };
    }).sort((a, b) => turnOf(a) - turnOf(b) || a.foe.hp - b.foe.hp);
}

const ODDS = 256;
function factsOf({ foe, at, seenWhen, isBoss, tip }: Kind, name: string, thing: (list: number, item: number) => string | null): ActorFacts {
    const harms = Object.fromEntries(Object.entries(bof4Harms(foe)).filter(([, list]) => list.length > 0));
    const weak = ELEMENTS.filter(element => bof4Harms(foe).weakTo.includes(element)).map(element => element.toLowerCase());
    const drops = foe.drops.flatMap(({ list, item, of256 }) => {
        const [called, own] = [thing(list, item), BOF4_HELD_LISTS[list]];
        if (called === null) return [];
        return [{ item: called, chance: of256 / ODDS, ...(own !== undefined && (BOF4_NAMES[own][item] ?? '') !== '' ? { itemId: `${own}_${item}` } : {}) }];
    });
    const pays = [{ label: 'Zenny', value: foe.zenny }, { label: 'Experience', value: foe.experience }].filter(({ value }) => value > 0);
    return {
        name, ...(foe.look === null ? {} : { picture: bof4FoeKey(foe.name, foe.hp) }), ...(seenWhen === null ? {} : { seenWhen }), hp: foe.hp, ...harms, where: [!isBoss && MET_SOONER.has(foe.kind) ? BOF4_MANY_PLACES : whereMet(at)],
        ...(pays.length > 0 ? { stats: pays.map(({ label, value }) => ({ label, value: String(value) })) } : {}),
        ...(drops.length > 0 ? { drops } : {}),
        ...(tip === undefined ? {} : { tip }),
        ...(isBoss || weak.length > 0 ? { filters: { ...(weak.length > 0 ? { [FILTER.weak]: weak } : {}), ...(isBoss ? { [FILTER.kind]: [BOSS] } : {}) } } : {}),
    };
}

export function bof4FoeNotes(met: readonly Bof4Met[], story: readonly Bof4StoryFight[], thing: (list: number, item: number) => string | null): ActorNotesFile {
    const kinds = kindsOf(met, story);
    return { actors: Object.fromEntries(kinds.map((kind, nth) => {
        const { name, hp } = kind.foe;
        /* the first of a name has it alone: its health beside it would tell that there is another */
        const title = kinds.findIndex(k => k.foe.name === name) === nth ? name : `${name}, ${hp} HP`;
        return [bof4FoeKey(name, hp), factsOf(kind, title, thing)];
    })) };
}
export const bof4FoeCards = (notes: ActorNotesFile): AssetOutput[] => [{ kind: 'notes', id: BOF4_FOES_ASSET, json: JSON.stringify(notes) }];
