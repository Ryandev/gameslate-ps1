import { createEvaluationContext, evaluate, referenceNow, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { momentOf } from './guide.fixtures.js';
import { RE1_PAPERS } from './items.js';
import { RE1_CREATURES, RE1_FIGHTS } from './notes/manual-creatures.js';
import { RE1_HOW_TO } from './notes/manual-how-to.js';
import { RE1_PAPER_NOTES } from './notes/manual-papers.js';
import { RE1_PUZZLES } from './notes/manual-puzzles.js';
import { ALL, been, took, type Re1Sign, type Re1StoryId } from './notes/shape.js';
import { re1Pack } from './pack.js';

/* The Manual's pages of what is met, worked out and read, over the made-up console. */

const { catalogue } = re1Pack;
const told = (state: GameState, section: string): ReferenceEntry[] => {
    const ctx = createEvaluationContext(catalogue, state);
    const entries = referenceNow(catalogue.reference, state, ctx).find(s => s.id === section)?.entries ?? [];
    return entries.filter(e => e.revealWhen === undefined || evaluate(e.revealWhen, state, ctx) === 'met');
};
const idsAt = (section: string, signs: readonly Re1Sign[], story: Re1StoryId = 'jill'): string[] => told(momentOf({ story, signs }), section).map(e => e.id);
const saidBy = ({ title, summary, notes }: { readonly title: string; readonly summary: string; readonly notes: readonly string[] }): string => [title, summary, ...notes].join(' ');

/** Who is met and what becomes of them, on every page of the Manual. */
const PEOPLE = /\b(Barry|Rebecca|Wesker|Enrico|Richard|Forest|Kenneth|Brad|traitor|betray\w*|self-destruct)\b/i;

describe('Resident Evil: creatures, puzzles and papers', () => {
    it('RE1-27: a new game names nothing that is met, worked out or read', () => {
        for (const story of ALL) expect(['creatures', 'fights', 'puzzles', 'papers'].flatMap(section => idsAt(section, [], story))).toEqual([]);
    });

    it('RE1-27: a creature is told from any room it always is in, and the ones of the way back not from the rooms they come to later', () => {
        for (const { id, metIn, passedBy = [] } of RE1_CREATURES) for (const room of [...metIn, ...passedBy]) expect(idsAt('creatures', [been(room)]), room).toContain(`creature_${id}`);
        expect(idsAt('creatures', ['101', '103', '104', '201', '202'].map(been))).toEqual(['creature_zombies']);
    });

    it('RE1-27: a fight is named by where it is, once come to, and told for the one who is played', () => {
        for (const { id, from, stories } of RE1_FIGHTS) for (const story of ALL) expect(idsAt('fights', from, story).includes(`fight_${id}`), `${id} ${story}`).toBe(stories.includes(story));
        /* so it is told before it is won, from its own room on; the last one isn't told by the room alone, which can be entered before */
        const elsewhere = RE1_FIGHTS.filter(({ room, from }) => JSON.stringify(from) !== JSON.stringify([been(room)])).map(f => f.id);
        expect(elsewhere).toEqual(['heliport']);
        expect(idsAt('fights', [been('303')])).toEqual([]);
        expect(RE1_FIGHTS.map(f => f.title).filter(title => /snake|spider|shark|tyrant|yawn|plant 42/i.test(title))).toEqual([]);
    });

    it('RE1-28: a puzzle is a nudge first, once its room has been in', () => {
        for (const { id, rooms } of RE1_PUZZLES) for (const room of rooms) expect(idsAt('puzzles', [been(room)])).toContain(`puzzle_${id}`);
        expect(RE1_PUZZLES.filter(p => p.notes.length === 0 || /MOLE|JOHN|ADA|UMB/.test(`${p.title} ${p.summary}`))).toEqual([]);
    });

    it('RE1-29: a paper is named once its room has been in or it was read, and ticked by the reading', () => {
        for (const { number, room, taken } of RE1_PAPER_NOTES) {
            const id = `paper_${number}`;
            const doneAt = (signs: readonly Re1Sign[]): string | undefined => {
                const state = momentOf({ story: 'chris', signs });
                const done = told(state, 'papers').find(e => e.id === id)?.done;
                return done && evaluate(done, state, createEvaluationContext(catalogue, state));
            };
            expect([doneAt([]), doneAt([been(room)]), doneAt([took(taken)])], id).toEqual([undefined, 'unmet', 'met']);
        }
    });

    it('RE1-29: what a paper is about by its title is named from that paper’s room on, and from the room it is mixed in', () => {
        const mix = catalogue.items.find(i => i.id === 'v-jolt');
        const isNamed = (signs: readonly Re1Sign[]): string | undefined => {
            const state = momentOf({ story: 'jill', signs });
            return mix?.revealWhen && evaluate(mix.revealWhen, state, createEvaluationContext(catalogue, state));
        };
        expect([isNamed([]), isNamed([been('40a')]), isNamed([been('409')])]).toEqual(['unmet', 'met', 'met']);
    });

    it('RE1-29: every paper of the game is there but those the steps are about, a picture of somebody and the torn half of one', () => {
        const left = [...RE1_PAPERS.keys()].filter(n => !RE1_PAPER_NOTES.some(p => p.number === n));
        expect(left).toEqual([96, 99, 106, 107, 108, 109]);
    });

    it('RE1-27: nobody is named, nor what becomes of them, on any page of the Manual', () => {
        const texts = [...RE1_CREATURES, ...RE1_FIGHTS, ...RE1_PUZZLES].map(saidBy).concat(RE1_PAPER_NOTES.flatMap(p => [p.place, p.use]), RE1_HOW_TO.flatMap(t => [t.title, ...(t.lines ?? [])]));
        expect(texts.filter(text => PEOPLE.test(text))).toEqual([]);
    });
});
