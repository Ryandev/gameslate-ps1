import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { ff8FaceIcon } from './icons.js';
import { FF8_PEOPLE } from './names.js';
import { FF8_BACKSTORY, FF8_DUEL, FF8_MOVES, FF8_PEOPLE_WORDS, FF8_SCREEN, FF8_SPELL_WORDS, FF8_STORY, type Ff8Part } from './manual-text.js';

/* The Manual's pages from its words: each part waits until the story's count is past all that it tells. */
const wait = (from: number | undefined): { revealWhen?: Condition } => (from === undefined ? {} : { revealWhen: { counter: 'story', gte: from } });
const partOf = (prefix: string) => ({ id, title, summary, notes, from }: Ff8Part): ReferenceEntry => ({ id: `${prefix}_${id}`, title, summary, notes: [...notes], ...wait(from) });
const rowsOf = (lines: readonly (readonly [string, string])[]): NonNullable<ReferenceEntry['rows']> => lines.map(([label, detail]) => ({ label, detail }));

/** Somebody who turns out to be more has a second page for it, below the first. */
const people = FF8_PEOPLE_WORDS.flatMap(({ id, name, summary, face, from, later }): ReferenceEntry[] => {
    const icon = face === undefined ? {} : { icon: ff8FaceIcon(face) };
    return [
        { id: `person_${id}`, title: name, summary, ...icon, ...wait(from) },
        ...(later === undefined ? [] : [{ id: `person_${id}_later`, title: `${face === undefined ? name : FF8_PEOPLE[face]}, as you know now`, summary: later.note, ...icon, ...wait(later.from) }]),
    ];
});

const duel: ReferenceEntry = {
    id: 'moves_zell', title: 'Zell: Duel', summary: 'Press the buttons of any move that is on the screen, one move after another, until the time is up. Combat King magazines teach the harder ones.',
    rows: FF8_DUEL.map(({ name, buttons, does }) => ({ label: name, detail: `${buttons.join(', ')}: ${does}` })),
};
const moves: ReferenceEntry[] = FF8_MOVES.map(({ id, title, summary, lines, from }) => ({ id: `moves_${id}`, title, summary, rows: rowsOf(lines), ...wait(from) }));

export const FF8_MANUAL: ReferenceSection[] = [
    { id: 'story_so_far', title: 'The Story So Far', intro: 'Each part opens once all that it tells has happened.', defaultOpen: false, entries: FF8_STORY.map(partOf('story')) },
    { id: 'people', title: 'People', intro: 'Each, once you have met them.', defaultOpen: false, entries: people },
    { id: 'backstory', title: 'Backstory', intro: 'What everybody knows as the story begins.', defaultOpen: false, entries: FF8_BACKSTORY.map(partOf('backstory')) },
    { id: 'moves', title: 'Limit Breaks', intro: 'They come up when somebody has little HP left, or under Aura: press Right beside Attack when an arrow is there, then Cross. A move with buttons of its own names them; the rest you choose with Cross.', defaultOpen: false, entries: [moves[0], duel, ...moves.slice(1)].filter(e => e !== undefined) },
    { id: 'on_screen', title: 'On the Screen', defaultOpen: false, entries: FF8_SCREEN.map(({ id, title, lines }) => ({ id: `screen_${id}`, title, rows: rowsOf(lines) })) },
    { id: 'magic', title: 'Magic', defaultOpen: false, entries: FF8_SPELL_WORDS.map(({ id, title, summary, lines }) => ({ id: `magic_${id}`, title, summary, rows: rowsOf(lines) })) },
];
