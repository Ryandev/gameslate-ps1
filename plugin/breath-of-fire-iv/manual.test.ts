import { evaluate, manualReachProblems, ReferenceSectionSchema, type Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { bof4HintGraph } from './hint-graph.js';
import { BOF4_BACKSTORY, BOF4_SO_FAR, BOF4_WHO } from './manual-text.js';
import { BOF4_MANUAL_SECTIONS } from './manual.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_CALLOUTS, bof4ScreenOutput } from './on-screen.js';
import { bof4Pack } from './pack.js';
import { BOF4_STEPS, BOF4_STORY } from './story.js';
import { storyStates } from './thing-list.js';

const THE_OTHER = BOF4_PEOPLE[6];
/** By the end of which step each has said who they are, or somebody has told of them. A name in the Manual before it would tell it. */
const NAMED_BY: Readonly<Record<string, string>> = { Ryu: 'crater', Ershin: 'guide', Scias: 'castle_gate', Ursula: 'dragons_word', Marlok: 'told', Elina: 'synesta', Deis: 'dream_talk', Yuna: 'fort_again', Rasso: 'captain', Mami: 'nursed', Abbess: 'snow', Rhun: 'general', Tarhn: 'chief_wanted', Endless: 'hall' };
const turnOf = (step: string): number => BOF4_STEPS.findIndex(({ id }) => id === `step_${step}`) + 1;
/** What is told from a step on: a step, a mission, an entry of Ref. */
interface Told {
    readonly id: string;
    readonly revealWhen?: Condition | undefined;
}
const { reference, walkthrough, missions } = bof4Pack.catalogue;
const steps = walkthrough?.chapters.flatMap(chapter => chapter.steps) ?? [];
const entries = BOF4_MANUAL_SECTIONS.flatMap(section => section.entries);
/** How many steps are over when each is first told. */
const toldAt = (entry: Told): number => storyStates().findIndex(state => !entry.revealWhen || evaluate(entry.revealWhen, state) === 'met');

describe('BOF4-29: Ref read as a manual', () => {
    it('has every list on a page', () => {
        for (const section of BOF4_MANUAL_SECTIONS) expect(() => ReferenceSectionSchema.parse(section)).not.toThrow();
        expect(manualReachProblems(bof4Pack.catalogue)).toEqual([]);
    });
    it('tells a chapter once its last step is over, and one for each but the last', () => {
        expect(Object.keys(BOF4_SO_FAR)).toEqual(BOF4_STORY.slice(0, -1).map(({ id }) => id));
        const soFar = BOF4_MANUAL_SECTIONS.find(({ id }) => id === 'so_far')?.entries ?? [];
        let over = 0;
        const ends = BOF4_STORY.slice(0, -1).map(({ steps }) => (over += steps.length));
        /* a chapter whose last step can be done early waits for the one before it as well, so it is never sooner */
        expect(soFar.map(toldAt)).toEqual(ends);
    });
    it('names nobody before the game has, and never says who the other traveller is', () => {
        /* the steps, the missions and the rest of Ref too: a name that waits somewhere may be told elsewhere only after it */
        const early = [...entries, ...(reference ?? []).flatMap(section => section.entries), ...steps, ...missions].flatMap((entry: Told) => {
            const said = JSON.stringify(entry);
            return Object.entries(NAMED_BY).filter(([name, step]) => new RegExp(`\\b${name}\\b`).test(said) && toldAt(entry) < turnOf(step)).map(([name]) => `${entry.id}: ${name}`);
        });
        expect(early).toEqual([]);
        /* a hint is told while its step is Next, so once all before it are over */
        const tooSoon = bof4HintGraph().hints.flatMap(({ id, tiers }, turn) => Object.entries(NAMED_BY).filter(([name, step]) => new RegExp(`\\b${name}\\b`).test(JSON.stringify(tiers)) && turn < turnOf(step)).map(([name]) => `${id}: ${name}`));
        expect(tooSoon).toEqual([]);
        for (const { text } of [...BOF4_BACKSTORY, ...BOF4_WHO]) expect(text).not.toContain(THE_OTHER);
        expect(Object.values(BOF4_SO_FAR).join(' ')).not.toMatch(new RegExp(`${THE_OTHER}|emperor`, 'i'));
    });
    it('has a picture of a fight, with every note on it', () => {
        const picture = bof4ScreenOutput();
        expect(picture).toMatchObject({ kind: 'image', id: 'fight_screen', width: 960, height: 720 });
        for (const { at: [x, y] } of BOF4_CALLOUTS) expect(x > 0 && x < 1 && y > 0 && y < 1).toBe(true);
    });
});
