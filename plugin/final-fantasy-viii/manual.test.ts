import { evaluate, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_BACKSTORY, FF8_DUEL, FF8_MOVES, FF8_PEOPLE_WORDS, FF8_SPELL_WORDS, FF8_STORY } from './manual-text.js';
import { FF8_ITEM_WORDS } from './item-words.js';
import { FF8_ITEMS, FF8_PEOPLE, FF8_SPELLS } from './names.js';
import { ff8Pack } from './pack.js';
import { stateWith } from './pack.fixtures.js';
import { FF8_CHAPTERS, FF8_STEPS } from './steps.js';

const section = (id: string) => {
    const found = ff8Pack.catalogue.reference.find(s => s.id === id);
    guardNotNull(found, `no page ${id}`);
    return found;
};
const shownAt = (id: string, story: number): string[] => section(id).entries.filter(e => e.revealWhen === undefined || evaluate(e.revealWhen, stateWith(story)) === 'met').map(e => e.id);

describe('FF8-28: the story so far, who is who and what came before', () => {
    it('tells each part only once a step that ends its chapter is over, one part a chapter', () => {
        /* two open before their chapter ends: all they tell has happened by then */
        const EARLIER: Readonly<Record<string, number>> = { dollet: 180, castle: 4020 };
        expect(FF8_STORY.map(p => p.from)).toEqual(FF8_CHAPTERS.map((c, i) => EARLIER[FF8_STORY[i]?.id ?? ''] ?? c.steps.at(-1)?.until));
        const steps = new Set(FF8_STEPS.map(s => s.until));
        expect(FF8_STORY.filter(p => p.from === undefined || !steps.has(p.from)).map(p => p.id)).toEqual([]);
        const inOrder = FF8_STORY.map(p => p.from ?? 0);
        expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
    });
    it('begins with nothing but what everybody knows, and is whole before the last castle', () => {
        expect(shownAt('story_so_far', 0)).toEqual([]);
        expect(shownAt('people', 0)).toEqual(['person_squall', 'person_seifer', 'person_quistis']);
        expect(shownAt('backstory', 0)).toHaveLength(4);
        expect(shownAt('story_so_far', 290)).toEqual(['story_garden', 'story_dollet', 'story_timber']);
        expect(shownAt('story_so_far', 4020)).toHaveLength(FF8_STORY.length);
    });
    it('has everybody who joins the party, and says who somebody turns out to be only later', () => {
        expect(FF8_PEOPLE.filter((name, face) => !FF8_PEOPLE_WORDS.some(p => p.face === face && p.name.includes(name)))).toEqual([]);
        expect(shownAt('people', 379)).toContain('person_edea');
        expect(shownAt('people', 379)).not.toContain('person_edea_later');
        /* she says who she is in her own house, and he tells of the coffin on his ship */
        expect([1103, 1104].map(story => shownAt('people', story).includes('person_edea_later'))).toEqual([false, true]);
        expect(shownAt('people', 3605)).toContain('person_adel');
        expect(shownAt('people', 3605)).not.toContain('person_adel_later');
        expect(FF8_PEOPLE_WORDS.filter(p => p.later && p.later.from <= (p.from ?? 0))).toEqual([]);
    });
    it('names nobody whose own page is still closed when it opens', () => {
        /* the dream in the village tells of the small girl before the party meets her grown up */
        const TOLD_FIRST = ['story_prison: Ellone', 'person_raine: Ellone'];
        const parts = [...FF8_BACKSTORY.map(p => ({ ...p, id: `backstory_${p.id}` })), ...FF8_STORY.map(p => ({ ...p, id: `story_${p.id}` }))].map(p => ({ id: p.id, from: p.from ?? 0, words: [p.title, p.summary, ...p.notes].join(' ') }));
        const people = FF8_PEOPLE_WORDS.flatMap(p => [{ id: `person_${p.id}`, from: p.from ?? 0, words: p.summary }, ...(p.later ? [{ id: `person_${p.id}_later`, from: p.later.from, words: p.later.note }] : [])]);
        const called = ({ name, face }: (typeof FF8_PEOPLE_WORDS)[number]): string => (face === undefined ? name.split(' ').at(-1) : FF8_PEOPLE[face]) ?? name;
        const moves = FF8_MOVES.map(m => ({ id: `moves_${m.id}`, from: m.from ?? 0, words: [m.title, m.summary, ...m.lines.flat()].join(' ') }));
        const early = [...parts, ...people, ...moves].flatMap(({ id, from, words }) => FF8_PEOPLE_WORDS.filter(p => id !== `person_${p.id}` && (p.from ?? 0) > from && new RegExp(`\\b${called(p)}\\b(?! City)`).test(words)).map(p => `${id}: ${p.name}`));
        expect(early.sort()).toEqual(TOLD_FIRST.sort());
    });
    it('hides no group in Inventory: none has the name of a page that is still closed', () => {
        const closed = section('people').entries.filter(e => e.revealWhen !== undefined).map(e => e.title);
        expect((ff8Pack.catalogue.inventoryLayouts ?? []).filter(l => closed.some(name => l.title?.includes(name))).map(l => l.id)).toEqual([]);
    });
    it('says on the first page nothing of who ruled in the war', () => {
        expect(JSON.stringify(section('backstory'))).not.toMatch(/Adel|Edea|Laguna|Ultimecia/);
    });
});

describe('FF8-29: the limit breaks and the magic', () => {
    it('say what each spell in the game does, once', () => {
        const told = FF8_SPELL_WORDS.flatMap(s => s.lines.flatMap(([name]) => name.split(', ')));
        expect([...told].sort()).toEqual(FF8_SPELLS.filter(s => s !== '').sort());
    });
    it('name for each of Quistis’s moves the thing whose own page teaches it', () => {
        const lines = FF8_MOVES.find(m => m.id === 'quistis')?.lines ?? [];
        const taught = FF8_ITEM_WORDS.flatMap(w => { const move = /Teaches Quistis (.*?), for/.exec(w.does)?.[1]; return move === undefined ? [] : [`${move}: ${w.name}`]; });
        expect(lines.slice(1).map(([name, does]) => `${name}: ${does.split('; ').at(-1)}`)).toEqual(taught);
        expect(taught.every(t => FF8_ITEMS.includes(t.split(': ')[1] ?? ''))).toBe(true);
    });
    it('open with whoever they are of: at the start there are only those already met', () => {
        expect(shownAt('moves', 0)).toEqual(['moves_squall', 'moves_zell', 'moves_quistis']);
        expect([95, 245, 345].map(story => shownAt('moves', story).at(-1))).toEqual(['moves_selphie', 'moves_guests', 'moves_guests']);
        for (const [who, from] of [['selphie', 95], ['rinoa', 245], ['irvine', 345]] as const) expect([from - 1, from].map(story => shownAt('moves', story).includes(`moves_${who}`)), who).toEqual([false, true]);
    });
    it('hold back what a sorceress’s power gives until she has it', () => {
        expect(shownAt('moves', 3100)).not.toContain('moves_rinoa_later');
        expect(shownAt('moves', 3167)).toContain('moves_rinoa_later');
        expect(FF8_DUEL).toHaveLength(10);
    });
    it('names the buttons of each move that has some of its own, and how the others are chosen', () => {
        const { intro, entries } = section('moves');
        expect(intro).toMatch(/Right beside Attack.*then Cross.*the rest you choose with Cross/);
        const naming = entries.filter(e => /\bR1\b/.test(e.summary ?? '') || (e.rows ?? []).every(r => /^(Circle|Cross|Square|Triangle|Up|Down|Left|Right|[LR]1)\b.*:/.test(r.detail ?? '')));
        expect(naming.map(e => e.id)).toEqual(['moves_squall', 'moves_zell', 'moves_irvine']);
    });
});

describe('FF8-37: what the game’s own screen shows', () => {
    it('says what each part of the fight, the Scan page, the prizes, the World Map and the menu means, and gives nothing away', () => {
        const { entries } = section('on_screen');
        expect(entries.map(e => [e.id, e.rows?.length])).toEqual([['screen_battle', 6], ['screen_scan', 2], ['screen_won', 2], ['screen_world', 3]]);
        expect(entries.filter(e => e.revealWhen !== undefined)).toEqual([]);
        expect(FF8_PEOPLE.filter(name => JSON.stringify(entries).includes(name))).toEqual([]);
    });
});
