import { evaluate, resolveNamedConditions, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_GUARDIAN_WORDS, FF8_ITEM_GUIDE } from './item-guide.js';
import { FF8_ITEM_WORDS, FF8_NO_ENEMY_HAS, FF8_ONLY_MUGGED } from './item-words.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { ff8Pack } from './pack.js';
import { stateWith } from './pack.fixtures.js';
import { ff8ShopName, ff8ShopWords } from './shops.js';
import { FF8_STEPS } from './steps.js';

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
    it('sends nobody looking for an enemy where none has the thing', () => {
        expect(['Antidote', 'Shaman Stone', 'Pet Pals Vol.1'].map(t => page(t).droppedBy)).toEqual([undefined, undefined, undefined]);
        expect(page('Potion').droppedBy).toBe('No enemy you have met yet.');
        expect(page('Power Generator').droppedBy).toBe('Nobody, but Mug takes it from some enemies.');
        /* each on the lists is a thing of the game's */
        const names = new Set(FF8_ITEMS);
        expect([...FF8_NO_ENEMY_HAS, ...FF8_ONLY_MUGGED].filter(n => !names.has(n))).toEqual([]);
    });
    /* every step in which the player is shut in, on the way or far from any town, in our own list: the shops' own is another */
    const SHUT_IN = [
        ['step_dollet_square', 'step_dollet_run'], ['step_ball', 'step_new_room'], ['step_wood', 'step_hotel_room'], ['step_reception', 'step_reception'], ['step_places', 'step_home'], ['step_wings', 'step_fh_deck'],
        ['step_battle_orders', 'step_auditorium'], ['step_canyon', 'step_canyon'], ['step_bridge_walk', 'step_palace'], ['step_board', 'step_landing'], ['step_pandora_first', 'step_castle_top'],
    ] as const;
    const at = (id: string): number => FF8_STEPS.findIndex(s => s.id === id);
    const stepsShutIn = SHUT_IN.flatMap(([first, last]) => FF8_STEPS.slice(at(first), at(last) + 1).map(s => s.id));
    it.each(['Potion', 'Amnesia Greens', 'Pet Pals Vol.5', 'Dark Ammo', 'X-Potion', 'Combat King 004'])('points at no shop for a %s while the player can’t get to one', title => {
        expect(stepsShutIn.length).toBeGreaterThan(50);
        const shown = FF8_STEPS.flatMap(({ id, until }, i) => [FF8_STEPS[i - 1]?.until ?? 0, until - 1].map(story => ({ id, pin: pinAt(title, story) })));
        expect(shown.filter(s => s.pin !== undefined && stepsShutIn.includes(s.id))).toEqual([]);
        expect(shown.filter(s => s.pin !== undefined).length).toBeGreaterThan(5);
    });
    it('points at the shop of the town the player is in or can reach', () => {
        expect([0, 100, 140, 275, 352, 425, 460, 640, 780, 1000, 2100, 2540, 3000, 3200, 3900].map(story => pinAt('Potion', story))).toEqual([
            undefined, undefined, 'shop_f127_other_12_1', 'shop_f922_line_1_3', 'shop_f742_line_1_4', undefined, undefined, 'shop_f615_other_6_6', undefined, 'shop_f615_other_6_6', 'shop_f431_line_4_19', undefined, undefined, 'shop_f431_line_4_19', undefined,
        ]);
        expect([2100, 352].map(story => pinAt('Fuel', story))).toEqual(['shop_f431_line_4_8', 'shop_f742_line_1_4']);
        expect([275, 2100].map(story => pinAt('Magic Scroll', story))).toEqual(['shop_f919_line_1_0', undefined]);
        expect([275, 1700, 2100].map(story => pinAt('Amnesia Greens', story))).toEqual(['shop_f919_line_1_0', undefined, 'shop_f431_line_4_17']);
        expect(['Dark Ammo', 'Demolition Ammo', 'X-Potion', 'Combat King 004', 'Giant’s Ring'].map(title => pinAt(title, 2100))).toEqual([8, 8, 19, 18, 17].map(shop => `shop_f431_line_4_${shop}`));
        expect(pinAt('Dark Ammo', 300)).toBeUndefined();
    });
    it('points at a shop wherever its page begins with one', () => {
        const named = FF8_ITEM_GUIDE.filter(e => /^(?:The|A) [^,.]*shop\b/.test(e.where ?? ''));
        expect(named.length).toBeGreaterThan(40);
        expect(named.filter(e => !e.pins?.some(p => p.pinId.startsWith('shop_'))).map(e => `${e.title}: ${e.where}`)).toEqual([]);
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
    it('says what is sold there, and what only Familiar shows', () => {
        expect(ff8ShopWords(1, [{ item: 1, isFamiliar: false }, { item: 7, isFamiliar: false }])).toEqual({ label: 'Shop', context: 'Potion, Phoenix Down.' });
        expect(ff8ShopWords(0, [{ item: 34, isFamiliar: false }, { item: 42, isFamiliar: true }])).toEqual({ label: 'Pet shop', context: 'Pet House. With Familiar: HP-J Scroll.' });
        expect(ff8ShopWords(39, [])).toEqual({ label: 'Junk shop', context: 'Makes better weapons out of parts you find.' });
        expect([18, 32, 5].map(ff8ShopName)).toEqual(['Book shop', 'Junk shop', 'Shop']);
    });
    it('is never cut: a list too long for a card stops the build', () => {
        expect(() => ff8ShopWords(1, Array.from({ length: 80 }, () => ({ item: 7, isFamiliar: false })))).toThrow(/more than a card shows/);
    });
});
