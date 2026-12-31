import { evaluate, resolveNamedConditions, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_GUARDIAN_WORDS, FF8_ITEM_GUIDE } from './item-guide.js';
import { FF8_ITEM_WORDS } from './item-words.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { ff8Pack } from './pack.js';
import { stateWith } from './pack.fixtures.js';
import { ff8ShopName, ff8ShopWords } from './shops.js';

const page = (title: string): ReferenceEntry => {
    const found = FF8_ITEM_GUIDE.find(e => e.title === title);
    if (!found) throw new Error(`no page for ${title}`);
    return found;
};
const pages = resolveNamedConditions(ff8Pack.catalogue).itemGuide ?? [];
const pinAt = (title: string, story: number): string | undefined => pages.find(e => e.title === title)?.pins?.find(p => p.when === undefined || evaluate(p.when, stateWith(story)) === 'met')?.pinId;

describe('FF8-26: a tap on a thing in Items', () => {
    it('tells of every thing, Guardian Force and card there is, each by its own name', () => {
        expect(FF8_ITEM_WORDS.map(w => w.name)).toEqual(FF8_ITEMS.slice(1));
        expect(Object.keys(FF8_GUARDIAN_WORDS)).toEqual([...FF8_GUARDIANS]);
        expect(new Set(FF8_ITEM_GUIDE.map(e => e.item))).toEqual(new Set(ff8Pack.catalogue.items.map(i => i.id)));
        expect(FF8_ITEM_GUIDE).toHaveLength(FF8_ITEMS.length - 1 + FF8_GUARDIANS.length + FF8_CARDS.length);
        expect(FF8_ITEM_GUIDE.filter(e => (e.summary ?? '').length < 10).map(e => e.title)).toEqual([]);
    });
    it('says where more of it is had, for eight in ten at the least, and who drops it for the rest', () => {
        expect(FF8_ITEM_GUIDE.filter(e => e.where !== undefined).length / FF8_ITEM_GUIDE.length).toBeGreaterThan(0.8);
        expect(FF8_ITEM_GUIDE.filter(e => e.where === undefined && e.droppedBy === undefined).map(e => e.title)).toEqual([]);
    });
    it('points at a shop that is open at that time of the story, and at none once the towns are shut', () => {
        expect([0, 100, 300, 500, 700, 2100, 3900].map(story => pinAt('Potion', story))).toEqual([undefined, 'shop_f127_other_12', 'shop_f922_line_1', undefined, 'shop_f615_other_6', 'shop_f431_line_4', undefined]);
        expect(pinAt('Amnesia Greens', 300)).toBe('shop_f919_line_1');
        expect(pinAt('Dark Ammo', 300)).toBeUndefined();
    });
    it('points at what lies in a place, by the side quest that tells of it', () => {
        expect(pinAt('Combat King 001', 430)).toBe('find_f965_other_8_0');
        expect(page('Shiva Card').where).toBe('Timber, the editors’ office');
        expect([page('Ifrit Card').where, page('Geezard Card').where, page('Gerogero Card').where]).toEqual([
            'Left by the one it shows, once beaten.', 'Weaken the enemy itself and use Card on it, or win it from a player.', 'Win it from a player who holds cards of its level.',
        ]);
    });
    it('names no place of the last disc’s towns, nor who is fought there', () => {
        const said = FF8_ITEM_WORDS.map(w => [w.does, w.where, ...(w.uses ?? [])].join(' ')).join(' ');
        expect(said).not.toMatch(/Esthar|Ultimecia|Adel|Lunar|Edea(?! Card)|Seifer(?! Card)|Laguna(?! Card)/);
    });
});

describe('FF8-27: a shop on the Map', () => {
    const sold = [[{ item: 34, isFamiliar: false }, { item: 42, isFamiliar: true }], [{ item: 1, isFamiliar: false }, { item: 7, isFamiliar: false }]];
    it('says what is sold there, and what only Familiar shows', () => {
        expect(ff8ShopWords([1], sold)).toEqual({ label: 'Shop', context: 'Potion, Phoenix Down.' });
        expect(ff8ShopWords([0], sold)).toEqual({ label: 'Pet shop', context: 'Pet House. With Familiar: HP-J Scroll.' });
    });
    it('is one mark for a counter with several shops, each named', () => {
        expect(ff8ShopWords([1, 0, 39, 1], sold)).toEqual({ label: 'Shops', context: 'Shop: Potion, Phoenix Down. Pet shop: Pet House. With Familiar: HP-J Scroll. Junk shop: Makes better weapons out of parts you find.' });
        expect([18, 32, 5].map(ff8ShopName)).toEqual(['Book shop', 'Junk shop', 'Shop']);
    });
});
