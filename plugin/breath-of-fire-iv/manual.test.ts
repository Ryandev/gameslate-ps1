import { evaluate, guardNotNull, manualReachProblems, referenceNow, ReferenceSectionSchema, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_SAVE } from './addresses.js';
import { bof4HintGraph } from './hint-graph.js';
import { BOF4_BACKSTORY, BOF4_SO_FAR, BOF4_WHO } from './manual-text.js';
import { BOF4_MANUAL_SECTIONS } from './manual.js';
import { BOF4_MARKS_SET } from './marks.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_CALLOUTS, bof4ScreenOutput } from './on-screen.js';
import { bof4Pack } from './pack.js';
import { BOF4_MENUS_ID } from './places.js';
import { BOF4_STEPS, BOF4_STORY } from './story.js';
import { BOF4_ALONG_BY, storyStates } from './thing-list.js';
import { namedEarly, textsIn } from './told.fixtures.js';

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
        /* the core holds no note of a picture back, so each is told from the first minute */
        const callouts = BOF4_CALLOUTS.map((note, i) => ({ id: `note ${i + 1}`, ...note }));
        const early = [...entries, ...callouts, ...(reference ?? []).flatMap(section => section.entries), ...steps, ...missions].flatMap((entry: Told) => {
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
    it('says of nobody that they are one of the party before they have come along, nor afterwards that they aren’t', () => {
        const JOINED = /\b(comes? along|came along|goes too|at their side|agreed to help|went through the mist with)\b/;
        const by = Object.fromEntries(BOF4_PEOPLE.map((who, i) => [who, BOF4_ALONG_BY[i]]));
        const told = entries.flatMap(entry => (entry.summary ?? '').split(/(?<=[.:!?])\s/).filter(said => JOINED.test(said)).flatMap(said => Object.entries(by).filter(([who]) => new RegExp(`\\b${who}\\b`).test(said)).map(([who, step]) => ({ entry, who, step }))));
        expect(new Set(told.map(({ who }) => who))).toEqual(new Set(['Cray', 'Ryu', 'Ershin', 'Scias', 'Ursula', 'Nina']));
        expect(told.filter(({ entry, step }) => step && toldAt(entry) < turnOf(step)).map(({ entry, who }) => `${entry.id}: ${who}`)).toEqual([]);
        /* the one page that changes: a captain who hunts them, until the talk in Chek, and one or the other at any time */
        const pages = entries.filter(({ title }) => title === 'Ursula');
        const shownIn = (state: GameState) => pages.filter(({ when }) => !when || evaluate(when, state) === 'met').map(({ id }) => id);
        const joins = turnOf('chek_again');
        expect(storyStates().map(shownIn)).toEqual(storyStates().map((_, over) => [over < joins ? 'who_ursula' : 'who_ursula_later']));
        expect(pages[0]?.summary).not.toMatch(JOINED);
    });
    it('names one of the party before they have come along only where that tells nobody that they will', () => {
        /* read one by one: whom the game begins beside, whom a step is spent with, and a page that says what each is, not that they come */
        expect(namedEarly(textsIn(bof4Pack.catalogue, 'the pack'))).toEqual(['Cray: step_wreck', 'Ershin: step_mist', 'Cray: who_cray', 'Ryu: who_ryu', 'Ershin: who_ershin', 'Ursula: who_ursula']);
        expect(namedEarly(textsIn(BOF4_CALLOUTS, 'the screen'))).toEqual([]);
        const hints = bof4HintGraph().hints.flatMap(({ id, tiers }, at) => textsIn(tiers, id).map(({ text }) => ({ from: id, text, at })));
        expect(hints.length).toBeGreaterThan(BOF4_STEPS.length);
        expect(namedEarly(hints)).toEqual(['Cray: hint_wreck', 'Ershin: hint_mist']);
    });
    it('has one page of each person on the title, where no mark is read', () => {
        const [state] = storyStates();
        guardNotNull(state, 'no story');
        const title: GameState = { ...state, locationId: BOF4_MENUS_ID, phase: 'title', flagSets: undefined };
        const people = referenceNow([...BOF4_MANUAL_SECTIONS], title, {}).find(({ id }) => id === 'who')?.entries.map(entry => entry.title);
        expect(people).toEqual(BOF4_WHO.map(({ title: name }) => name));
    });
    it('tells a chapter whose last step was done early only once the step before it is over', () => {
        const isTold = (chapter: string, over: readonly string[]): boolean => {
            const marks = Array<number>(BOF4_SAVE.markWords * 4).fill(0);
            for (const { mark: [part, bit] } of BOF4_STEPS.filter(s => over.includes(s.id.slice(5)))) marks[part * 4 + (bit >> 3)] = (marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
            const [state] = storyStates();
            const when = entries.find(e => e.id === `so_far_${chapter}`)?.revealWhen;
            return state !== undefined && when !== undefined && evaluate(when, { ...state, flagSets: { [BOF4_MARKS_SET]: marks } }) === 'met';
        };
        expect([isTold('ludia', ['smith']), isTold('ludia', ['smith', 'camp'])]).toEqual([false, true]);
        expect([isTold('pabpab', ['tide']), isTold('pabpab', ['tide', 'dance'])]).toEqual([false, true]);
    });
    it('has a picture of a fight, with every note on it', () => {
        const picture = bof4ScreenOutput();
        expect(picture).toMatchObject({ kind: 'image', id: 'fight_screen', width: 960, height: 720 });
        for (const { at: [x, y] } of BOF4_CALLOUTS) expect(x > 0 && x < 1 && y > 0 && y < 1).toBe(true);
    });
});
