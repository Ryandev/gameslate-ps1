import { CollectibleEntrySchema, evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { join, u16 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, openFf9Archive } from './archive.js';
import { buildFf9Part, Ff9Discs } from './assets.js';
import { seedFf9Console } from './console.fixtures.js';
import { FF9_ALL_GROUPS } from './evidence.js';
import { discOf, letters } from './files.fixtures.js';
import { FF9_ABILITY_NAMES, FF9_GEAR_ASSET, FF9_GEAR_COUNTER } from './gear.js';
import { FF9_ITEM_NAMES } from './names.js';
import { readFf9Raw } from './raw.js';
import { ff9State } from './source.js';

const ZIDANE = 1 << 11;
const EVERYBODY = 0xfff;
const row = (wearers: number, ...teaches: readonly number[]): Uint8Array => join(u16(0, 0, 0, wearers), new Uint8Array(4), [0, 1, 2].map(i => teaches[i] ?? 0), new Uint8Array(3));
const boot = (rows: Readonly<Record<number, Uint8Array>>): Uint8Array => join(new Uint8Array(12), [0xfd, 0xe3, 0, 0x60, 0xff, 0xff, 0xc0, 0x60], ...Array.from({ length: 256 }, (_, i) => rows[i] ?? row(0)));
/* 191 to use, two bytes to the next whole word, 64 that work by themselves */
const names = (from: number, count: number): Uint8Array => join(...Array.from({ length: count }, (_, i) => [...letters(`Trick ${from + i}`), 0xff]));
const abilities = join(new Uint8Array(FF9_ABILITY_NAMES.at), names(1, 191), [0, 0], names(192, 64), new Uint8Array(4));
const listFrom = (rows: Readonly<Record<number, Uint8Array>>, program = abilities) => {
    const discs = new Ff9Discs([openFf9Archive(discOf({ [FF9_FOLDER.programs]: [[FF9_ABILITY_NAMES.program, program]] }))], () => boot(rows));
    const [built] = buildFf9Part(FF9_GEAR_ASSET, discs);
    return CollectibleEntrySchema.array().parse(JSON.parse(built?.kind === 'notes' ? built.json : '{}').gear);
};

describe('FF9-18: gear, who wears it and what it teaches', () => {
    it('is read from the disc’s own table, the abilities by the names the disc has', () => {
        const wrist = FF9_ITEM_NAMES.indexOf('Wrist');
        const potion = FF9_ITEM_NAMES.indexOf('Potion');
        expect(listFrom({ 1: row(ZIDANE, 101, 254), [wrist]: row(EVERYBODY, 192), [potion]: row(EVERYBODY, 1) })).toEqual([
            { id: 'item_1', name: 'Dagger', icon: 'item_1', locationName: 'Weapons', collectedBy: { has: 'item_1' }, needs: [['Zidane']], reward: 'Teaches Trick 101, Trick 254' },
            { id: `item_${wrist}`, name: 'Wrist', icon: `item_${wrist}`, locationName: 'Arms', collectedBy: { has: `item_${wrist}` }, reward: 'Teaches Trick 192' },
        ]);
    });

    it('fails with a reason where the names aren’t where they are kept', () => {
        expect(() => listFrom({}, new Uint8Array(FF9_ABILITY_NAMES.at + 10))).toThrow(/ability 1 has no name/);
    });

    it('counts the kinds of gear held, not what is used up', () => {
        const raw = readFf9Raw(seedFf9Console().memory);
        const state = raw && ff9State({ ...raw, people: [], items: new Map([[1, 3], [FF9_ITEM_NAMES.indexOf('Wrist'), 1], [FF9_ITEM_NAMES.indexOf('Potion'), 9]]) }, 1, FF9_ALL_GROUPS);
        expect(state?.counters?.[FF9_GEAR_COUNTER]).toBe(2);
        expect(state && evaluate({ has: 'item_1' }, state)).toBe('met');
    });
});
