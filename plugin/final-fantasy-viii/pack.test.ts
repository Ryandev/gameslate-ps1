import fs from 'node:fs';
import { checkCatalogue, guardNotNull, resolveNamedConditions, spoilerProblems, themeProblems, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_PROGRAM, FF8_RAM, FF8_SAVE } from './addresses.js';
import { seedFf8Console } from './console.fixtures.js';
import { FF8_ALL_GROUPS } from './evidence.js';
import { menuPictureBytes } from './files.fixtures.js';
import { ff8Icons } from './icons.js';
import { FF8_CARDS, FF8_COMMON_CARDS, FF8_GUARDIANS, FF8_PEOPLE } from './names.js';
import { FF8_NAMED_ANYWAY, withoutFf8SafeNames } from './pack.fixtures.js';
import { ff8Pack } from './pack.js';
import { readFf8Raw } from './raw.js';
import { ff8State } from './source.js';

function stateOf(psx = seedFf8Console()): GameState {
    const raw = readFf8Raw(psx.memory);
    const state = raw && ff8State(raw, 1, FF8_ALL_GROUPS);
    guardNotNull(state, 'the made-up console gives no state');
    return state;
}

/** A run of numbers with nothing but their brackets, commas and keys between them: the shape of a table. */
const holdsNumbers = (code: string): boolean => /(?:-?\b(?:0x[\da-f]+|\d[\d_]*)\b[\s,:[\]{}()]+){16}/i.test(code);

describe('Final Fantasy VIII’s pages', () => {
    it('fit together', () => {
        expect(checkCatalogue(ff8Pack.catalogue)).toEqual([]);
        expect(themeProblems(ff8Pack.theme ?? {})).toEqual([]);
        /* as written here, and with its conditions put back as the app reads it */
        for (const catalogue of [ff8Pack.catalogue, resolveNamedConditions(ff8Pack.catalogue)]) {
            const checked = withoutFf8SafeNames(catalogue);
            expect(spoilerProblems(checked, { allowedNames: FF8_NAMED_ANYWAY })).toEqual([]);
            /* what waits still waits: the Guardian Forces and the rare cards */
            expect(checked.items.filter(i => i.revealWhen !== undefined)).toHaveLength(FF8_GUARDIANS.length + FF8_CARDS.length - FF8_COMMON_CARDS);
        }
    });

    it('FF8-10: a side quest that names a thing is told only from the day the quest can be done', () => {
        const { missions, items } = ff8Pack.catalogue;
        const things = items.filter(i => i.id.startsWith('item_')).map(i => i.label.toLowerCase());
        const naming = missions.filter(m => [m.needsText, m.detail, m.where].some(t => things.some(n => t?.toString().toLowerCase().includes(n))));
        expect(naming.map(m => m.id)).toContain('side_doomtrain');
        expect(naming.filter(m => m.revealWhen === undefined).map(m => m.id)).toEqual([]);
    });

    it('FF8-10: every number the decoder gives has a word for it', () => {
        const known = new Set(ff8Pack.catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given.length).toBeGreaterThan(12);
        expect(given.filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(ff8Pack.catalogue.flagSets);
        const items = new Set(ff8Pack.catalogue.items.map(i => i.id));
        expect(stateOf().inventory?.filter(id => !items.has(id))).toEqual([]);
    });

    it('FF8-18: shows only what is held, each kind under the game’s own numbers, with a face, a Guardian Force or a card by it', () => {
        const { inventoryLayouts = [], items, counters = [] } = ff8Pack.catalogue;
        const grids = inventoryLayouts.flatMap(l => (l.kind === 'slotGrid' ? [l] : []));
        expect(grids.map(g => g.title)).toEqual(['Guardian Forces', 'Items', 'For Guardian Forces', 'Ammo', 'Materials', 'Special things', 'Magazines', 'Rare cards', 'Common cards']);
        const slots = grids.flatMap(g => g.slots).flatMap(s => (typeof s === 'object' && 'id' in s ? [s] : []));
        expect(slots.filter(s => JSON.stringify(s.when) !== JSON.stringify({ has: s.id }))).toEqual([]);
        expect(slots.map(s => s.id).sort()).toEqual(items.map(i => i.id).sort());
        expect(items.find(i => i.label === 'Weapons Mon 1st')?.category).toBe('Magazines');
        const icons = new Set(ff8Icons(menuPictureBytes()).map(o => o.id));
        const asked = [...items, ...counters].flatMap(i => (i.icon === undefined ? [] : [i.icon]));
        expect(asked.length).toBeGreaterThan(150);
        expect(asked.filter(i => !icons.has(i))).toEqual([]);
    });

    it('FF8-10: holds each Guardian Force’s name back until it has joined', () => {
        const guardians = ff8Pack.catalogue.items.filter(i => i.id.startsWith('guardian_'));
        expect(guardians).toHaveLength(16);
        expect(guardians.map(i => i.revealWhen)).toEqual(guardians.map(i => ({ has: i.id })));
    });

    it('FF8-11: has a name and a card for each who may walk with the player', () => {
        const labels = new Map(ff8Pack.catalogue.counters?.map(c => [c.id, c.label]));
        expect(FF8_PEOPLE).toHaveLength(FF8_SAVE.party.all);
        FF8_PEOPLE.forEach((name, who) => { expect([0, 1, 2].map(place => labels.get(`place${place}_person${who}_hp`))).toEqual(Array(3).fill(`${name} HP`)); });
        expect(ff8Pack.catalogue.counters?.find(c => c.id === 'who')?.display).toEqual(Object.fromEntries(FF8_PEOPLE.map((name, who) => [String(who), name])));
    });

    it('FF8-18: has a block for each in the party, in the menu’s order', () => {
        const { inventoryLayouts = [] } = ff8Pack.catalogue;
        const given = stateOf().counters ?? {};
        const shown = inventoryLayouts.filter(l => l.kind === 'counters' && l.id.startsWith('place_') && l.counters.some(id => id in given));
        expect(shown.map(l => l.title)).toEqual(['Quistis', 'Squall']);
    });

    it('FF8-14: no file here holds a list of numbers off the disc', () => {
        const files = fs.readdirSync(import.meta.dirname).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));
        expect(files.length).toBeGreaterThan(15);
        expect(files.filter(f => holdsNumbers(fs.readFileSync(`${import.meta.dirname}/${f}`, 'utf8')))).toEqual([]);
        expect(holdsNumbers('const REWARDS = [\n[1, 200], [2, 300],\n[3, 400], [4, 500], [5, 600],\n[6, 700], [7, 800], [8, 900], [9, 50]];')).toBe(true);
        expect(holdsNumbers(`const AT = {${Array.from({ length: 20 }, (_, i) => `${i}: ${i * 7}`).join(', ')}};`)).toBe(true);
    });

    it('says where the player is and how they are, and nothing at the title', () => {
        const strip = ff8Pack.ui?.statusStrip;
        guardNotNull(strip, 'no status strip');
        expect(strip(stateOf())).toMatchObject({ label: 'Field 232', detail: 'Quistis 303 HP · 123456 gil', detailShort: 'Quistis 303 HP' });
        expect(strip(stateOf(seedFf8Console(FF8_PROGRAM.world)))?.label).toBe('World Map');
        const title = seedFf8Console();
        title.write(FF8_RAM.field, 2, 0);
        expect(strip(stateOf(title))).toBeNull();
        expect(ff8Pack.describeState?.(stateOf(title))).toEqual([]);
        expect(ff8Pack.describeState?.(stateOf(seedFf8Console(FF8_PROGRAM.battle)))).toEqual(['at Field 232', 'in battle', '123456 gil']);
    });
});
