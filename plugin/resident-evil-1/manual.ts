import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { re3HaveFlag } from '../resident-evil-3/places.js';
import { RE1_ITEMS, RE1_PAPERS } from './items.js';
import { RE1_CREATURES, RE1_FIGHTS } from './notes/manual-creatures.js';
import { RE1_HOW_TO } from './notes/manual-how-to.js';
import { RE1_PAPER_NOTES } from './notes/manual-papers.js';
import { RE1_PUZZLES } from './notes/manual-puzzles.js';
import type { Re1Creature, Re1Fight, Re1Paper, Re1Puzzle, Re1Taken, Re1ThingNote } from './notes/manual-shape.js';
import { RE1_KEY_NOTES, RE1_SUPPLY_NOTES, RE1_WEAPON_NOTES } from './notes/manual-things.js';
import { ALL, been, took } from './notes/shape.js';
import { re1IsPlayed, re1SignSet } from './signs.js';
import { re1NamedFrom } from './steps.js';
import { RE1_NEVER_IN_A_SQUARE, re1NamedBy, re1ThingLabel, re1Waits } from './things.js';

/* The Manual: the words in `notes/manual-*`, each with what the save has to say before it is told. */

const NOTES: readonly Re1ThingNote[] = [...RE1_WEAPON_NOTES, ...RE1_SUPPLY_NOTES, ...RE1_KEY_NOTES];
const WAITING = new Set([...RE1_ITEMS].filter(([number, id]) => re1Waits(number, id)).map(([, id]) => id));
const idsOf = ({ item, also = [] }: Re1ThingNote): readonly string[] => [item, ...also];

const wasTaken = ({ stories, ...sign }: Re1Taken): Condition => (stories ? { all: [re1IsPlayed(stories), re1SignSet(sign)] } : re1SignSet(sign));
const isHad = (id: string): Condition => ({ flag: re3HaveFlag(id) });

/* asked for by its square, by both its counts and by its entries: made once, so it is told once (`named-conditions.ts`) */
const MAY_NAME = new Map<string, Condition>();

/** From when a thing that waits may be named: it is had, was taken once, or is named by a step come to. What one entry is for is named together. */
export function re1MayName(id: string): Condition {
    const note = NOTES.find(n => idsOf(n).includes(id));
    const isOfSeveral = note?.title !== undefined;
    const key = isOfSeveral ? note.item : id;
    const known = MAY_NAME.get(key);
    if (known) return known;
    const ids = isOfSeveral ? idsOf(note).filter(other => WAITING.has(other)) : [id];
    const may: Condition = { any: [...[...new Set(ids.flatMap(re1NamedBy))].map(isHad), ...(note?.taken ?? []).map(wasTaken), ...ids.flatMap(other => re1NamedFrom(re1ThingLabel(other)))] };
    MAY_NAME.set(key, may);
    return may;
}

const playedIn = ({ stories }: Pick<Re1ThingNote, 'stories'>): { when?: Condition } => (stories ? { when: re1IsPlayed(stories) } : {});

function pictureOf({ item, title }: Re1ThingNote): Pick<ReferenceEntry, 'item' | 'icon'> {
    if (RE1_NEVER_IN_A_SQUARE.includes(item)) return {};
    return title === undefined ? { item } : { icon: item };
}

const thingEntry = (note: Re1ThingNote): ReferenceEntry => ({
    id: `thing_${note.item}`,
    title: note.title ?? re1ThingLabel(note.item),
    ...pictureOf(note),
    summary: note.summary,
    ...(note.notes ? { notes: [...note.notes] } : {}),
    ...playedIn(note),
    ...(WAITING.has(note.item) ? { revealWhen: re1MayName(note.item) } : {}),
});

/** An entry for several things is on each one's own square as well, under its own name. */
export const RE1_ITEM_GUIDE: ReferenceEntry[] = NOTES.filter(n => n.title !== undefined).flatMap(note =>
    idsOf(note).map((id): ReferenceEntry => ({
        id: `square_${id}`,
        title: re1ThingLabel(id),
        item: id,
        summary: note.summary,
        ...(note.notes ? { notes: [...note.notes] } : {}),
        ...playedIn(note),
        ...(WAITING.has(id) ? { revealWhen: re1MayName(id) } : {}),
    })));

const beenInAny = (rooms: readonly string[]): Condition => ({ any: rooms.map(room => re1SignSet(been(room))) });

const creatureEntry = ({ id, title, summary, notes, metIn, passedBy = [] }: Re1Creature): ReferenceEntry => ({
    id: `creature_${id}`,
    title,
    summary,
    notes: [...notes],
    revealWhen: beenInAny([...metIn, ...passedBy]),
});
const fightEntry = ({ id, title, summary, notes, from, stories }: Re1Fight): ReferenceEntry => ({
    id: `fight_${id}`,
    title,
    summary,
    notes: [...notes],
    revealWhen: { all: from.map(re1SignSet) },
    ...(stories.length === ALL.length ? {} : { when: re1IsPlayed(stories) }),
});
const puzzleEntry = ({ id, title, summary, notes, rooms }: Re1Puzzle): ReferenceEntry => ({ id: `puzzle_${id}`, title, summary, notes: [...notes], revealWhen: beenInAny(rooms) });

function paperEntry({ number, place, room, taken, use }: Re1Paper): ReferenceEntry {
    const isRead = re1SignSet(took(taken));
    return { id: `paper_${number}`, title: RE1_PAPERS.get(number) ?? 'File', summary: place, notes: [use], done: isRead, revealWhen: { any: [isRead, beenInAny([room])] } };
}

const section = (id: string, title: string, intro: string, entries: ReferenceEntry[]): ReferenceSection => ({ id, title, intro, badge: '', defaultOpen: false, entries });

export const RE1_MANUAL: ReferenceSection[] = [
    {
        id: 'how_to_play',
        title: 'How to Play',
        pad: 'ps',
        defaultOpen: false,
        entries: RE1_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(r => ({ ...r })) } : {}) })),
    },
    section('weapons', 'Weapons', 'What each is good for. One is named once you have had it.', RE1_WEAPON_NOTES.map(thingEntry)),
    section('supplies', 'Herbs and supplies', 'What heals, loads and saves.', RE1_SUPPLY_NOTES.map(thingEntry)),
    section('keys', 'Keys and other things', 'What each is for. One is named once you have had it.', RE1_KEY_NOTES.map(thingEntry)),
    section('creatures', 'Creatures', 'Each is named once you have been where it is.', RE1_CREATURES.map(creatureEntry)),
    section('fights', 'Fights', 'Each is named by where it is, once you have come to it. Open one for how to come through it.', RE1_FIGHTS.map(fightEntry)),
    section('puzzles', 'Puzzles', 'Each is named once you have been in its room. Open one for a nudge, then the answer.', RE1_PUZZLES.map(puzzleEntry)),
    section('papers', 'Papers', 'Each is named once you have been in its room, and ticked once you have read it. Open one for what use it is.', RE1_PAPER_NOTES.map(paperEntry)),
];
