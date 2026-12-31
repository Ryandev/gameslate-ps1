import { createEvaluationContext, evaluate, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateAt, withMarks } from './guide.fixtures.js';
import { FF7_ITEM_GUIDE, ff7SourcesOf, ff7WordsOf } from './item-guide.js';
import { FF7_ITEM_PLACES } from './item-places.js';
import { ff7Pack } from './pack.js';
import { FF7_ITEMS } from './things.js';

const { catalogue } = ff7Pack;

function cardOf(label: string): ReferenceEntry {
    const entry = FF7_ITEM_GUIDE.find(e => e.title === label);
    if (!entry) throw new Error(`no card for ${label}`);
    return entry;
}
function markOf(pinId: string): { index: number; bit: number } {
    const [, index, bit] = /^find_f\d+_(\d+)_(\d)$/.exec(pinId) ?? [];
    if (index === undefined) throw new Error(`${pinId} has no mark`);
    return { index: Number(index), bit: Number(bit) };
}
const holds = (when: Parameters<typeof evaluate>[0] | undefined, story: number, marks: Parameters<typeof withMarks>[1][] = []): boolean => {
    const state = withMarks(stateAt(story), ...marks);
    return when === undefined || evaluate(when, state, createEvaluationContext(catalogue, state)) === 'met';
};
const rowsAt = (label: string, story: number, marks: Parameters<typeof withMarks>[1][] = []): string[] => (cardOf(label).rows ?? []).filter(row => holds(row.revealWhen, story, marks)).map(row => row.label);
const pinAt = (label: string, story: number, marks: Parameters<typeof withMarks>[1][] = []): string | undefined => cardOf(label).pins?.find(pin => holds(pin.when, story, marks))?.pinId;

describe('Final Fantasy VII: what a tap on a thing says', () => {
    it('FF7-35: every thing the game has says what it does and where it is from, but for three it never gives', () => {
        const things = FF7_ITEMS.filter(i => !i.id.startsWith('char_'));
        const told = new Set(FF7_ITEM_GUIDE.map(e => e.item));
        expect(things.filter(i => !told.has(i.id)).map(i => i.id)).toEqual(['key_14', 'key_25', 'key_26']);
        expect(FF7_ITEM_GUIDE.filter(e => !e.summary || !(e.where ?? e.droppedBy)).map(e => e.title)).toEqual([]);
        /* a card's words are of that thing: none is left for a number that has none */
        expect(FF7_ITEM_GUIDE.length).toBe(things.length - 3);
    });

    it('FF7-35: a later place stays off the card until the story is there', () => {
        expect(rowsAt('Megalixir', 335)).toEqual([]);
        expect(cardOf('Megalixir').where).toBe('To pick up in Kalm.');
        expect(rowsAt('Megalixir', 677)).toEqual(['The cave behind the Forgotten Capital', 'Gaea’s Cliff']);
        /* and goes from it once what lay there is taken */
        const caves = ff7SourcesOf('item_6').filter(s => s.place.name === 'The cave behind the Forgotten Capital').map(s => markOf(s.pinId));
        expect(rowsAt('Megalixir', 677, caves)).toEqual(['Gaea’s Cliff']);
        /* an enemy may have given it before its first place: then that waits as well */
        expect(cardOf('Edincoat').where).toBeUndefined();
        expect([rowsAt('Edincoat', 1007), rowsAt('Edincoat', 1008)]).toEqual([[], ['Rocket Town']]);
        /* one is in the first line for good, so nothing names a place in it that comes late and that an enemy's gift comes before */
        const tooSoon = FF7_ITEM_GUIDE.filter(e => e.where?.includes('Northern Cave') && !['Save Crystal'].includes(e.title)).map(e => e.title);
        expect(tooSoon.filter(title => (ff7SourcesOf(cardOf(title).item ?? '')[0]?.from ?? 0) < 1604)).toEqual([]);
    });

    it('FF7-35: Show on map leads to one that is reached and not taken, and to nothing else', () => {
        const [first] = ff7SourcesOf('item_6');
        const taken = [markOf(first?.pinId ?? '')];
        expect(pinAt('Megalixir', 334)).toBeUndefined();
        expect(pinAt('Megalixir', 335)).toBe(first?.pinId);
        expect(pinAt('Megalixir', 335, taken)).toBeUndefined();
        /* what Midgar keeps shut isn't pointed at once it is left */
        for (const { until, place } of ff7SourcesOf('item_5')) if (place.name === 'The Shinra building') expect(until).toBe(335);
    });

    it('FF7-35: a shop is pointed at only while it has the thing', () => {
        const hardedge = cardOf('Hardedge').pins ?? [];
        const junon = hardedge.find(p => p.pinId.startsWith('shop_f3'));
        expect([399, 400, 1007, 1008].map(story => holds(junon?.when, story))).toEqual([false, true, true, false]);
        const later = cardOf('Wizer Staff').pins ?? [];
        expect([1007, 1008].map(story => holds(later[0]?.when, story))).toEqual([false, true]);
    });

    it('FF7-35: a thing sold in nearly every town says so, not a list of towns', () => {
        expect(cardOf('Potion').where).toBe('Most shops for items sell it.');
        expect(cardOf('Restore').where).toBe('Most shops for materia sell it.');
        expect(cardOf('Potion').rows).toBeUndefined();
    });

    it('FF7-35: a weapon says whose it is and what sets it apart', () => {
        expect(ff7WordsOf('item_140')?.does).toBe('A sword for Cloud. Materia grows three times as fast in it.');
        expect(ff7WordsOf('item_175')?.does).toContain('A gun or a tool for Barret’s arm.');
        expect(ff7WordsOf('item_175')?.does).toContain('It hits as hard from the back row.');
        expect(ff7WordsOf('char_0')).toBeUndefined();
    });

    it('FF7-35: every place in the list has something, in the story’s order', () => {
        const used = new Set(FF7_ITEMS.flatMap(({ id }) => ff7SourcesOf(id).map(s => s.place.name)));
        expect(FF7_ITEM_PLACES.map(p => p.name).filter(name => !used.has(name))).toEqual([]);
        const fields = FF7_ITEM_PLACES.flatMap(p => p.fields.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
        expect(new Set(fields).size).toBe(fields.length);
    });
});
