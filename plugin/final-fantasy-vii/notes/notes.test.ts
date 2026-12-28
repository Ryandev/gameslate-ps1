import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from './collections.js';
import { ENEMY_SKILLS } from './enemy-skills.js';
import { HOW_TO } from './how-to.js';
import { SIDE_QUESTS } from './side-quests.js';
import { WALKTHROUGH } from './walkthrough.js';

const steps = WALKTHROUGH.flatMap(c => c.steps);
const lists = [...SIDE_QUESTS, ...COLLECTIONS, ...ENEMY_SKILLS];
const entries = lists.flatMap(l => l.entries);

/** every string held anywhere under `value` */
function stringsIn(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(stringsIn);
    return [];
}
const sentences = (text: string) => text.replace(/Mt\.|Mr\.|No\./g, 'M').match(/[.?!](?=\s|$)/g)?.length ?? 0;
const twice = (ids: readonly string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);

/*
 * What a player sees without asking. A boss's name isn't here: a fight's words are shown only once
 * the player is on the step.
 */
const shownEarly = [
    ...WALKTHROUGH.map(c => c.title),
    ...steps.flatMap(s => [s.title, s.text, s.place, ...stringsIn(s.missable)]),
    ...entries.flatMap(({ spoiler: _asked, ...shown }) => stringsIn(shown)),
    ...lists.flatMap(l => [l.title, l.intro]),
    ...stringsIn(HOW_TO),
];

/* the turns of the story, in the words that would give each away */
const TWISTS: readonly RegExp[] = [
    /Aeris\b[^.]*\b(dies|dead|death|killed|gone|lost)\b/i,
    /\b(kills|killed) Aeris/i,
    /\bplate (comes|falls|fell|is dropped)/i,
    /\bCait Sith\b[^.]*\b(spy|spies|traitor|Shinra’s)\b/i,
    /\bCloud\b[^.]*\b(missing|never in SOLDIER|returns|comes back|unable)\b/i,
    /\b(Tifa|Cid) leads\b/i,
    /\bSephiroth (kills|takes)/i,
];

describe('Final Fantasy VII guide text', () => {
    it('gives every step, entry and list an id of its own', () => {
        expect(steps.length).toBeGreaterThan(100);
        expect(twice([...WALKTHROUGH.map(c => c.id), ...steps.map(s => s.id)])).toEqual([]);
        expect(twice([...lists.map(l => l.id), ...entries.map(e => e.id)])).toEqual([]);
    });

    it('runs through the three discs in order, with something to do in every chapter', () => {
        const discs = WALKTHROUGH.map(c => c.disc);
        expect(discs).toEqual([...discs].sort());
        expect(new Set(discs)).toEqual(new Set([1, 2, 3]));
        /* an optional step can be left undone, so a chapter that ends on one would never be over */
        expect(WALKTHROUGH.filter(c => c.steps.at(-1)?.optional).map(c => c.id)).toEqual([]);
    });

    it('keeps a title to one line and a text to a few sentences', () => {
        expect(steps.filter(s => s.title.length > 52 || /[.!?]$/.test(s.title)).map(s => s.title)).toEqual([]);
        expect(steps.filter(s => sentences(s.text) < 1 || sentences(s.text) > 6).map(s => s.id)).toEqual([]);
        expect(steps.filter(s => s.doneWhen === '' || s.place === '').map(s => s.id)).toEqual([]);
    });

    it('never names a boss in a step’s title or text', () => {
        const told = steps.filter(s => s.fight && `${s.title} ${s.text}`.includes(s.fight.name));
        expect(told.map(s => s.id)).toEqual([]);
    });

    it('tells a turn of the story only where the player asks for it', () => {
        expect(shownEarly.filter(t => TWISTS.some(re => re.test(t)))).toEqual([]);
        /* and the rule can fail: the held-back texts do tell them */
        expect(steps.filter(s => s.spoiler && TWISTS.some(re => re.test(s.spoiler ?? ''))).length).toBeGreaterThan(3);
    });

    it('writes with typographic marks and no em dash', () => {
        const all = stringsIn([WALKTHROUGH, lists, HOW_TO]);
        expect(all.filter(t => /[—–"']/.test(t))).toEqual([]);
    });
});
