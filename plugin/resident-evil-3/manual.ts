import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { re3BitOf, re3TakenSet } from './flag-sets.js';
import { RE3_ITEMS, RE3_PAPERS } from './items.js';
import { RE3_CREATURES } from './notes/manual-creatures.js';
import { RE3_HOW_TO } from './notes/manual-how-to.js';
import { RE3_PAPER_NOTES } from './notes/manual-papers.js';
import { RE3_FIGHTS, RE3_PUZZLES } from './notes/manual-puzzles.js';
import type { Re3Creature, Re3Fight, Re3Paper, Re3Puzzle, Re3ThingNote } from './notes/manual-shape.js';
import { RE3_KEY_NOTES, RE3_SUPPLY_NOTES, RE3_WEAPON_NOTES } from './notes/manual-things.js';
import { been } from './notes/shape.js';
import { re3HaveFlag } from './places.js';
import { re3StageOf } from './rooms-named.js';
import { re3CameTo, re3NamedFrom, re3SignShown, re3WasHad } from './steps.js';
import { RE3_WITHIN_ANOTHER, re3KindOf, re3ThingLabel, re3Waits, re3WeaponsLot } from './things.js';

/*
 * The Manual: the words in `notes/manual-*`, each with what the save has to say before it is told. What a player hasn't met waits the
 * way the rest of the pack does.
 */

const KIND_OF = new Map([...RE3_ITEMS].map(([number, id]) => [id, re3KindOf(number)] as const));
const WAITING = new Set([...RE3_ITEMS].filter(([number, id]) => re3Waits(number, id)).map(([, id]) => id));

const NOTES: readonly Re3ThingNote[] = [...RE3_WEAPON_NOTES, ...RE3_SUPPLY_NOTES, ...RE3_KEY_NOTES];
const LABELS = [...new Set(RE3_ITEMS.values())].map(id => ({ id, label: re3ThingLabel(id) }));
const LABEL_OF = new Map(LABELS.map(({ id, label }) => [id, label] as const));
const labelOf = (id: string): string => LABEL_OF.get(id) ?? re3ThingLabel(id);
const idsOf = ({ item, also = [] }: Re3ThingNote): readonly string[] => [item, ...also];

/**
 * From when a thing that waits may be named: carried, put away, used up since, or named by a step the player has come to. Things that go together are
 * named together: one of three balls says there are three, and shells say what fires them. A name that is part of a longer one is told with that. The catalogue's own items wait the same way.
 */
const mayName = new Map<string, Condition>();
export function re3MayName(id: string): Condition {
    const known = mayName.get(id);
    if (known) return known;
    /* the same one for its square, its counts and its entry, so it is told once (`named-conditions.ts`) */
    const made: Condition = { any: namedBy(id) };
    mayName.set(id, made);
    return made;
}

function namedBy(id: string): Condition[] {
    const lot = re3WeaponsLot(id);
    const note = lot ? undefined : NOTES.find(n => idsOf(n).includes(id));
    const ids = lot ?? (note ? idsOf(note) : [id]);
    const own = ids.map(labelOf);
    const within = own.filter(name => RE3_WITHIN_ANOTHER.includes(name));
    const longer = within.length === 0 ? [] : LABELS.filter(l => within.some(name => l.label.includes(name)) && !ids.includes(l.id)).map(l => l.id);
    const names = [...own, ...(note?.title === undefined ? [] : [note.title])];
    return [...[...ids, ...longer].map((item): Condition => ({ flag: re3HaveFlag(item) })), ...ids.flatMap(re3WasHad), ...names.flatMap(re3NamedFrom)];
}

/** What is carried from the start or used up as it is found: there is nothing to tick. */
const isUnticked = ({ item, title }: Re3ThingNote): boolean => item === 'knife' || (KIND_OF.get(item) === 'supplies' && title === undefined);

const thingGate = ({ item }: Re3ThingNote): { revealWhen?: Condition } => (WAITING.has(item) ? { revealWhen: re3MayName(item) } : {});

/** Its picture, and the tick of having it. Several things have no one square to be ticked by; one thing under another name has. A key that was
 * used up is ticked by what came of it. */
function pictureOf(note: Re3ThingNote): Pick<ReferenceEntry, 'item' | 'icon' | 'done'> {
    const had = KIND_OF.get(note.item) === 'keys' ? idsOf(note).flatMap(re3WasHad) : [];
    if (note.title !== undefined || isUnticked(note)) return { icon: note.item, ...(had.length === 0 ? {} : { done: { any: had } }) };
    return { item: note.item, done: { any: [...idsOf(note).map((item): Condition => ({ flag: re3HaveFlag(item) })), ...had] } };
}

const thingEntry = (note: Re3ThingNote): ReferenceEntry => ({
    id: `thing_${note.item}`,
    title: note.title ?? re3ThingLabel(note.item),
    ...pictureOf(note),
    summary: note.summary,
    ...(note.notes ? { notes: [...note.notes] } : {}),
    ...thingGate(note),
});

const beenIn = (room: string): Condition => re3SignShown(been(room));

const creatureEntry = ({ id, title, summary, notes, metIn }: Re3Creature): ReferenceEntry => ({
    id: `creature_${id}`,
    title,
    summary,
    notes: [...notes],
    ...(metIn.length === 0 ? {} : { revealWhen: { any: metIn.map(beenIn) } }),
});

const puzzleEntry = ({ id, title, summary, from, notes }: Re3Puzzle): ReferenceEntry => ({ id: `puzzle_${id}`, title, summary, notes: [...notes], revealWhen: re3CameTo(from) });
const fightEntry = ({ id, title, summary, room, from, notes }: Re3Fight): ReferenceEntry => ({
    id: `fight_${id}`,
    title,
    summary,
    notes: [...notes],
    revealWhen: from === undefined ? beenIn(room) : { all: [beenIn(room), re3CameTo(from)] },
});

function paperEntry({ number, place, room, taken, use }: Re3Paper): ReferenceEntry {
    const has = re3BitOf(re3TakenSet(re3StageOf(room)), taken);
    return {
        id: `paper_${number}`,
        title: RE3_PAPERS.get(number) ?? 'File',
        summary: place,
        notes: [use],
        done: has,
        revealWhen: { any: [has, beenIn(room)] },
    };
}

const section = (id: string, title: string, intro: string, entries: ReferenceEntry[]): ReferenceSection => ({ id, title, intro, badge: '', defaultOpen: false, entries });

export const RE3_MANUAL: ReferenceSection[] = [
    {
        id: 'how_to_play',
        title: 'How to Play',
        pad: 'ps',
        defaultOpen: false,
        entries: RE3_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(r => ({ ...r })) } : {}) })),
    },
    section('weapons', 'Weapons', 'What each is good for. One is named when you have it, or something that is only for it.', RE3_WEAPON_NOTES.map(thingEntry)),
    section('supplies', 'Supplies', 'What loads, heals and saves.', RE3_SUPPLY_NOTES.map(thingEntry)),
    section('keys', 'Keys and other things', 'What each is for. One is named when you have it, or when Missions first speaks of it.', RE3_KEY_NOTES.map(thingEntry)),
    section('creatures', 'Creatures', 'Each is named once you have been where it is.', RE3_CREATURES.map(creatureEntry)),
    section('fights', 'Fights', 'Each is named by where it is, once you have come to it. Open one for how to come through it.', RE3_FIGHTS.map(fightEntry)),
    section('puzzles', 'Puzzles', 'Each is named when you come to it. Open one for a nudge, then the answer.', RE3_PUZZLES.map(puzzleEntry)),
    section('papers', 'Papers', 'Each is named once you have been in its room, and ticked once you have it. Open one for what use it is.', RE3_PAPER_NOTES.map(paperEntry)),
];
