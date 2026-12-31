import { createEvaluationContext, evaluate, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { heldBack, stateAt } from './guide.fixtures.js';
import { ff7Pack } from './pack.js';
import { FF7_STORY_POINTS } from './story.js';
import { FF7_PEOPLE } from './things.js';

const { catalogue } = ff7Pack;
const POINTS = [...FF7_STORY_POINTS].sort((a, b) => a - b);
const entriesOf = (id: string): readonly ReferenceEntry[] => {
    const found = catalogue.reference.find(section => section.id === id);
    if (!found) throw new Error(`no section ${id}`);
    return found.entries;
};
type Seen = readonly [GameState, ReturnType<typeof createEvaluationContext>];
const seenAt = (state: GameState): Seen => [state, createEvaluationContext(catalogue, state)];
const isOpen = ({ revealWhen }: ReferenceEntry, [state, context]: Seen): boolean => revealWhen === undefined || evaluate(revealWhen, state, context) === 'met';
const MOMENTS = POINTS.map(story => ({ story, seen: seenAt(stateAt(story)) }));
const openFrom = (entry: ReferenceEntry): number => MOMENTS.find(({ seen }) => isOpen(entry, seen))?.story ?? Infinity;

describe('Final Fantasy VII: the Manual', () => {
    it('FF7-41: tells the story as far as the player is, a part more as each is over', () => {
        const from = entriesOf('story-so-far').map(openFrom);
        expect(from).toEqual([...from].sort((a, b) => a - b));
        expect(from[0]).toBe(POINTS[0]);
        expect(new Set(from).size).toBe(from.length);
        expect(from.at(-1)).toBeLessThan(Infinity);
        /* on the title screen nothing past the first is told */
        const { storyProgress: _, ...counters } = stateAt(1).counters ?? {};
        const title = { ...stateAt(1), counters };
        expect(entriesOf('story-so-far').filter(entry => isOpen(entry, seenAt(title))).map(e => e.id)).toEqual(['story_job']);
    });

    it('FF7-41: names nobody in the story, the backstory or another’s lines before that person’s own have opened', () => {
        for (const page of ['backstory', 'story-so-far', 'people']) expect(entriesOf(page).length, page).toBeGreaterThan(5);
        const people = entriesOf('people').map(entry => ({ entry, from: openFrom(entry), names: entry.title.split(/, | and |^The /).filter(name => name.length > 0) }));
        const early = [...entriesOf('backstory'), ...entriesOf('story-so-far'), ...entriesOf('people')].flatMap(entry => {
            const from = openFrom(entry);
            return people.filter(p => p.entry !== entry && p.from > from).flatMap(p => p.names.filter(name => new RegExp(`\\b${name}\\b`).test(`${entry.title} ${entry.summary}`)).map(name => `${entry.id}: ${name}`));
        });
        expect(early).toEqual([]);
        expect(people.filter(p => p.from === Infinity)).toEqual([]);
    });

    it('FF7-41: names nobody in a page’s opening words, which everyone sees from the start', () => {
        const intros = catalogue.reference.map(({ intro = '' }) => intro);
        expect(intros.filter(Boolean).length).toBeGreaterThan(0);
        expect(FF7_PEOPLE.filter(name => name !== 'Cloud' && intros.some(intro => new RegExp(`\\b${name}\\b`).test(intro)))).toEqual([]);
    });

    it('FF7-41: has a picture of a fight’s display with a number at each thing it tells of', () => {
        const [page] = (catalogue.manual?.sections ?? []).flatMap(s => (s.kind === 'onScreen' ? [s] : []));
        expect(page?.callouts.filter(c => c.at)).toHaveLength(8);
    });

    it('FF7-41: keeps no step’s own words back by a title of the Manual’s', () => {
        expect(heldBack()).toEqual([]);
    });
});
