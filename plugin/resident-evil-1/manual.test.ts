import { checkCatalogue, createEvaluationContext, evaluate, referenceNow, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { momentOf, type Moment } from './guide.fixtures.js';
import { RE1_ITEMS } from './items.js';
import { RE1_KEY_NOTES, RE1_SUPPLY_NOTES, RE1_WEAPON_NOTES } from './notes/manual-things.js';
import { ALL, told, took, type Re1StoryId } from './notes/shape.js';
import { re1Pack } from './pack.js';
import { RE1_NEVER_IN_A_SQUARE, re1Waits } from './things.js';

/* The Manual as the app draws it, over the made-up console. */

const { catalogue } = re1Pack;
const NOTES = [...RE1_WEAPON_NOTES, ...RE1_SUPPLY_NOTES, ...RE1_KEY_NOTES];
const everyEntry = (catalogue.reference ?? []).flatMap(s => s.entries).concat(catalogue.itemGuide ?? []);
const isMet = (condition: ReferenceEntry['when'], state: GameState): boolean => condition === undefined || evaluate(condition, state, createEvaluationContext(catalogue, state)) === 'met';
/** What a tap on a thing's square says, as the app looks for it: its own entry, in the game played, once it may be told. */
const onSquare = (id: string, state: GameState): ReferenceEntry[] => everyEntry.filter(e => e.item === id && isMet(e.when, state) && isMet(e.revealWhen, state));
const drawnAt = (state: GameState): ReferenceEntry[] => referenceNow(catalogue.reference ?? [], state, createEvaluationContext(catalogue, state)).flatMap(s => s.entries);
const toldAt = (moment: Moment): string[] => {
    const state = momentOf(moment);
    return drawnAt(state).filter(e => isMet(e.revealWhen, state)).map(e => e.id);
};
const holdersOf = (id: string): readonly Re1StoryId[] => NOTES.find(n => [n.item, ...(n.also ?? [])].includes(id))?.stories ?? ALL;

describe('Resident Evil: what a thing carried is for', () => {
    it('RE1-22: a tap on anything carried says what it is for, and on a key which doors it opens', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        for (const id of catalogue.items.map(i => i.id).filter(i => !RE1_NEVER_IN_A_SQUARE.includes(i))) for (const story of holdersOf(id)) {
            const entries = onSquare(id, momentOf({ story, bag: [[id, 1]] }));
            expect(entries.map(e => e.item), `${id} ${story}`).toEqual([id]);
            expect(entries[0]?.summary?.length ?? 0, id).toBeGreaterThan(10);
        }
        const [shield] = onSquare('shield-key', momentOf({ story: 'chris', bag: [['shield-key', 0]] }));
        expect(shield?.summary).toMatch(/^Opens .*attic/);
    });

    it('RE1-22: a key, a weapon and what is only for one are told once had, and a key once used up is told still', () => {
        const waiting = NOTES.filter(n => [...RE1_ITEMS].some(([number, id]) => id === n.item && re1Waits(number, id)));
        expect(waiting.length).toBeGreaterThan(30);
        for (const { item, stories = ALL, taken = [] } of waiting) for (const story of stories) {
            expect(toldAt({ story }), item).not.toContain(`thing_${item}`);
            expect(toldAt({ story, bag: [[item, 1]] }), item).toContain(`thing_${item}`);
            const theirs = taken.filter(t => t.stories?.includes(story) ?? true);
            for (const sign of theirs) expect(toldAt({ story, signs: [sign] }), item).toContain(`thing_${item}`);
        }
        expect(toldAt({ story: 'chris', bag: [['eagle-medal', 1]] })).toContain('thing_doom-book-1');
        expect(toldAt({ story: 'jill', signs: [{ kind: 'pickups', mark: 22 }] })).not.toContain('thing_sword-key');
    });

    it('RE1-22: what only the other one has isn’t there', () => {
        const [chris, jill] = [toldAt({ story: 'chris', bag: [['sword-key', 1]] }), toldAt({ story: 'jill', bag: [['bazooka', 6]] })];
        expect([chris.includes('thing_sword-key'), jill.includes('thing_bazooka')]).toEqual([true, true]);
        expect(drawnAt(momentOf({ story: 'jill' })).map(e => e.id)).not.toContain('thing_sword-key');
        expect(drawnAt(momentOf({ story: 'chris' })).map(e => e.id)).not.toContain('thing_bazooka');
    });

    it('RE1-21: a gun with nothing in it reads Empty in the item box, and the knife, which has nothing to load, one', () => {
        const box = new Map(catalogue.counters.map(c => [c.id, c]));
        const guns = ['beretta', 'shotgun', 'colt-python', 'flamethrower', 'bazooka', 'rocket-launcher'];
        expect(guns.map(id => box.get(`box-${id}`)?.display?.['0'])).toEqual(guns.map(() => 'Empty'));
        expect(['combat-knife', 'clip', 'shield-key'].map(id => box.get(`box-${id}`)?.display)).toEqual([undefined, undefined, undefined]);
        expect(momentOf({ story: 'chris', bag: [['combat-knife', 0], ['beretta', 0]] }).counters).toMatchObject({ 'combat-knife': 1, beretta: 0 });
    });

    it('RE1-20: everything carried and everything in the item box has its picture', () => {
        const pictured = new Set(RE1_ITEMS.values());
        expect(catalogue.items.filter(i => i.icon !== i.id || !pictured.has(i.id)).map(i => [i.id, i.icon])).toEqual([['lockpick', undefined], ['com-radio', undefined]]);
        expect(catalogue.counters.filter(c => c.id.startsWith('box-')).map(c => c.icon)).toEqual(catalogue.items.map(i => i.icon));
    });

    it('RE1-22: what is had without a square of its own is told by the mark of having it', () => {
        expect(['chris', 'jill'].map(story => toldAt({ story: story === 'jill' ? 'jill' : 'chris', signs: [took(story === 'jill' ? 85 : 59)] }).includes('thing_com-radio'))).toEqual([true, true]);
        expect(toldAt({ story: 'jill', signs: [told(124)] })).toContain('thing_lockpick');
        expect(toldAt({ story: 'jill' }).filter(id => /lockpick|com-radio/.test(id))).toEqual([]);
    });
});
