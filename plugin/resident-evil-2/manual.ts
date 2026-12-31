import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { RE2_ITEMS, RE2_PAPERS } from './items.js';
import { RE2_CREATURES, RE2_FIGHTS, RE2_PUZZLES } from './notes/manual-creatures.js';
import { RE2_HOW_TO } from './notes/manual-how-to.js';
import { RE2_PAPER_NOTES } from './notes/manual-papers.js';
import type { Re2AtStep, Re2Creature, Re2Paper, Re2Taken, Re2ThingNote } from './notes/manual-shape.js';
import { RE2_CUSTOM_NOTES, RE2_KEY_NOTES, RE2_SUPPLY_NOTES, RE2_WEAPON_NOTES } from './notes/manual-things.js';
import { been } from './notes/shape.js';
import { re2CameTo, re2IsPlayed, re2NamedFrom, re2PlayedIn, re2SignSet } from './steps.js';
import { RE2_BOX, re2HaveFlag, re2KindOf, re2ThingLabel, re2Waits, re2WeaponsLot } from './things.js';

/*
 * The Manual: the words in `notes/manual-*`, each with what the save has to say before it is told. What a player hasn't met waits the
 * way the rest of the pack does, and what only the other character has isn't there at all.
 */

const KIND_OF = new Map([...RE2_ITEMS].map(([number, id]) => [id, re2KindOf(number)] as const));
const WAITING = new Set([...RE2_ITEMS].filter(([number, id]) => re2Waits(number, id)).map(([, id]) => id));

const NOTES: readonly Re2ThingNote[] = [...RE2_WEAPON_NOTES, ...RE2_SUPPLY_NOTES, ...RE2_KEY_NOTES];
const idsOf = ({ item, also = [] }: Re2ThingNote): readonly string[] => [item, ...also];

const wasTaken = ({ stories, ...sign }: Re2Taken): Condition => (stories ? { all: [re2IsPlayed(stories), re2SignSet(sign)] } : re2SignSet(sign));

/* asked for by its square, by both its counts and by its entry: made once, so it is told once (`named-conditions.ts`) */
const MAY_NAME = new Map<string, Condition>();

/**
 * From when a thing that waits may be named: held, had once, or named by a step the player has come to. Things that go together are
 * named together: one of four plugs says there are four, and shells say what fires them. The catalogue's own items wait the same way.
 */
export function re2MayName(id: string): Condition {
    const known = MAY_NAME.get(id);
    if (known) return known;
    const may: Condition = { any: waysToName(id) };
    MAY_NAME.set(id, may);
    return may;
}

function waysToName(id: string): Condition[] {
    const lot = re2WeaponsLot(id);
    const note = lot ? undefined : NOTES.find(n => idsOf(n).includes(id));
    const ids = lot ?? (note ? idsOf(note) : [id]);
    const names = [...ids.map(re2ThingLabel), ...(note?.title === undefined ? [] : [note.title])];
    return [...ids.flatMap((id): Condition[] => [{ has: id }, { counter: RE2_BOX + id, gte: 0 }]), ...names.flatMap(re2NamedFrom), ...(note?.taken ?? []).map(wasTaken)];
}

/** What is carried from the start or used up as it is found: there is nothing to tick. */
const isUnticked = ({ item, title }: Re2ThingNote): boolean => item === 'knife' || (KIND_OF.get(item) === 'supplies' && title === undefined);

const thingGate = ({ item }: Re2ThingNote): { revealWhen?: Condition } => (WAITING.has(item) ? { revealWhen: re2MayName(item) } : {});

/** Its picture, and the tick of having it or having had it: a key is used up, and what is in the box isn't carried. Several things have no one square to be ticked by; one thing in another make has. */
function pictureOf(note: Re2ThingNote): Pick<ReferenceEntry, 'item' | 'icon' | 'done'> {
    if (note.title !== undefined || isUnticked(note)) return { icon: note.item };
    return { item: note.item, done: { any: [...idsOf(note).map((id): Condition => ({ flag: re2HaveFlag(id) })), ...(note.taken ?? []).map(wasTaken)] } };
}

const thingEntry = (note: Re2ThingNote): ReferenceEntry => ({
    id: `thing_${note.item}`,
    title: note.title ?? re2ThingLabel(note.item),
    ...pictureOf(note),
    summary: note.summary,
    ...(note.notes ? { notes: [...note.notes] } : {}),
    ...re2PlayedIn(note.stories),
    ...thingGate(note),
});

const creatureEntry = ({ id, title, summary, notes, metIn, stories }: Re2Creature): ReferenceEntry => ({
    id: `creature_${id}`,
    title,
    summary,
    notes: [...notes],
    ...re2PlayedIn(stories),
    ...(metIn.length === 0 ? {} : { revealWhen: { any: metIn.map(room => re2SignSet(been(room))) } }),
});

const stepEntry = (kind: 'fight' | 'puzzle') => ({ id, title, summary, from, stories, notes }: Re2AtStep): ReferenceEntry => ({
    id: `${kind}_${id}`,
    title,
    summary,
    notes: [...notes],
    ...re2PlayedIn(stories),
    revealWhen: { any: from.map(re2CameTo) },
});

function paperEntry({ number, place, room, taken, stories, use }: Re2Paper): ReferenceEntry {
    const has: Condition = { any: taken.map(re2SignSet) };
    return {
        id: `paper_${number}`,
        title: RE2_PAPERS.get(number) ?? 'File',
        summary: place,
        notes: [use],
        done: has,
        ...re2PlayedIn(stories),
        revealWhen: { any: [has, re2SignSet(been(room))] },
    };
}

/** What a weapon with its parts on is like: told on its own square, as its name would give away the plain one's on a page. */
export const RE2_ITEM_GUIDE: ReferenceEntry[] = RE2_CUSTOM_NOTES.map(thingEntry);

const section = (id: string, title: string, intro: string, entries: ReferenceEntry[]): ReferenceSection => ({ id, title, intro, badge: '', defaultOpen: false, entries });

export const RE2_MANUAL: ReferenceSection[] = [
    {
        id: 'how_to_play',
        title: 'How to Play',
        pad: 'ps',
        defaultOpen: false,
        entries: RE2_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(r => ({ ...r })) } : {}) })),
    },
    section('weapons', 'Weapons', 'What each is good for. One is named when you have it, or something that is only for it.', RE2_WEAPON_NOTES.map(thingEntry)),
    section('supplies', 'Supplies', 'What loads, heals and saves.', RE2_SUPPLY_NOTES.map(thingEntry)),
    section('keys', 'Keys and other things', 'What each is for. One is named when you have it, or when Missions first speaks of it.', RE2_KEY_NOTES.map(thingEntry)),
    section('creatures', 'Creatures', 'Each is named once you have been where it is.', RE2_CREATURES.map(creatureEntry)),
    section('fights', 'Fights', 'Each is named by where it is, once you come to it. Open one for what it is, and how to come through it.', RE2_FIGHTS.map(stepEntry('fight'))),
    section('puzzles', 'Puzzles', 'Each is named when you come to it. Open one for a nudge, then the answer.', RE2_PUZZLES.map(stepEntry('puzzle'))),
    section('papers', 'Papers', 'Each is named once you have been in its room, and is ticked once you have it. Open one for what use it is.', RE2_PAPER_NOTES.map(paperEntry)),
];
