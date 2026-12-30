import { padProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SH_GUIDE } from '../guide.js';
import { AFTER } from './after.js';
import { HOW_TO } from './how-to.js';
import { PUZZLES } from './puzzles.js';
import { WALKTHROUGH } from './walkthrough.js';

const steps = WALKTHROUGH.flatMap(c => c.steps);

/** every string held anywhere under `value` */
function stringsIn(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(stringsIn);
    return [];
}
const sentences = (text: string) => text.replace(/K\./g, 'K').match(/[.?!](?=\s|$)/g)?.length ?? 0;
const twice = (ids: readonly string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);

/* What a player reads on the step they are at, without asking for more. */
const shownUnasked = [
    ...WALKTHROUGH.map(c => c.title),
    ...steps.flatMap(s => [s.title, s.text, s.place, ...stringsIn(s.missable)]),
    ...PUZZLES.flatMap(p => [p.title, p.summary]),
    ...AFTER.map(a => a.title),
    ...stringsIn(HOW_TO),
];

/* who and what the story keeps for its scenes, and the words that would give an ending away */
const TWISTS: readonly RegExp[] = [
    /\b(Cybil|Dahlia|Alessa|Lisa|Kaufmann|Cheryl)\b(?! Key)/i,
    /\b(Incubus|Incubator|Aglaophotis|Samael|Split Head|Twinfeeler|Floatstinger)\b/i,
    /\b(ending|endings|UFO|possessed|other world|otherworld|nightmare)\b/i,
];

describe('Silent Hill’s guide text', () => {
    it('gives every chapter, step and entry an id of its own', () => {
        expect(steps.length).toBeGreaterThan(60);
        expect(twice([...WALKTHROUGH.map(c => c.id), ...steps.map(s => s.id)])).toEqual([]);
        expect(twice([...PUZZLES, ...AFTER, ...HOW_TO].map(e => e.id))).toEqual([]);
    });

    it('ends every chapter on something that has to be done', () => {
        expect(WALKTHROUGH.filter(c => c.steps.at(-1)?.optional).map(c => c.id)).toEqual([]);
    });

    it('keeps a title to one line and a text to a few sentences', () => {
        expect(steps.filter(s => s.title.length > 52 || /[.!?]$/.test(s.title)).map(s => s.title)).toEqual([]);
        expect(steps.filter(s => sentences(s.text) < 1 || sentences(s.text) > 6).map(s => s.id)).toEqual([]);
        expect(steps.filter(s => s.doneWhen === '' || s.place === '').map(s => s.id)).toEqual([]);
    });

    it('SH1-10: tells who is met and how it can end only where the player asks for it', () => {
        expect(shownUnasked.filter(t => TWISTS.some(re => re.test(t)))).toEqual([]);
        /* and the rule can fail: the held-back notes do tell them */
        expect(steps.filter(s => TWISTS.some(re => re.test(`${s.spoiler ?? ''} ${s.fight?.name ?? ''}`))).length).toBeGreaterThan(8);
    });

    it('SH1-12: gives no puzzle’s answer in a step, and has a nudge before each answer', () => {
        for (const { id, notes } of PUZZLES) {
            expect(notes[0], id).toMatch(/^A nudge: /);
            expect(notes[1], id).toMatch(/^The answer/);
        }
        const answers = ['0473', '0886', 'ALERT', '6, 4, 8', 'wheel left, twice', 'second white', 'top right'];
        const said = [...steps.flatMap(s => [s.title, s.text]), ...PUZZLES.flatMap(p => [p.title, p.summary])].join('\n');
        expect(answers.filter(a => said.includes(a))).toEqual([]);
        const opened = stringsIn(PUZZLES.map(p => p.notes)).join('\n');
        expect(answers.filter(a => !opened.includes(a))).toEqual([]);
    });

    it('SH1-15: draws each row of How to Play on the buttons its words name', () => {
        const howTo = SH_GUIDE.reference.filter(s => s.pad !== undefined);
        expect(howTo).toHaveLength(1);
        expect(padProblems(howTo)).toEqual([]);
        const words: Readonly<Record<string, string>> = { dpad: 'D-pad', start: 'Start', select: 'Select' };
        const rows = HOW_TO.flatMap(t => t.rows ?? []);
        expect(rows.length).toBeGreaterThan(10);
        for (const { label, detail, buttons = [], with: held = [] } of rows) {
            const named = detail.match(/D-pad|Start|Select|Cross|Circle|Square|Triangle|[LR][12]/g) ?? [];
            expect(named, label).toEqual([...buttons, ...held].map(b => words[b] ?? b));
        }
    });

    it('writes with typographic marks and no em dash', () => {
        const all = stringsIn([WALKTHROUGH, PUZZLES, AFTER, HOW_TO]);
        expect(all.filter(t => /[—–"']/.test(t))).toEqual([]);
    });
});
