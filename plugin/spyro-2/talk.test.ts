import { describe, expect, it } from 'vitest';
import { SPYRO_SECOND } from '../spyro/formats.js';
import { madeThings, type MadeTalk } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import { spyro2Talk } from './talk.js';

function talkOf(says: MadeTalk, change: (file: Uint8Array, told: number) => void = () => undefined) {
    const file = madeThings([0, 0, 0], [{ type: 300, at: [0, 0, 0], says }], 'second');
    const [thing] = spyroThings(file, SPYRO_SECOND).things;
    if (!thing) throw new Error('nothing');
    change(file, thing.told);
    return spyro2Talk(file, thing);
}
const PAGES = [[0x23, 1, 1], [2, 113, 0x25, 9, 113, 7, 0, 5, 113], [0x2a, 0x2b, 0x26, 1, 200], [2, 113, 0x25, 0, 0, 0xff, 0]];

describe('Spyro 2: who talks', () => {
    it('SPYRO2-11: reads who he is and what he gives from the orders of every page, each as long as it is', () => {
        expect(talkOf({ name: 'Brother Ned', pages: PAGES })).toEqual({ name: 'Brother Ned', hasTalisman: true, orbs: [0, 3], tolls: [6] });
        expect(talkOf({ name: 'Elora', pages: [[]] })).toEqual({ name: 'Elora', hasTalisman: false, orbs: [], tolls: [] });
    });

    it('SPYRO2-11: a thing that isn’t told of so says nothing', () => {
        const told = { name: 'Elora', pages: [[2, 113]] };
        expect(talkOf({ ...told, name: 'sparkle' })).toBeUndefined();
        /* a page that ends in the middle of an order, one that lies elsewhere, and no name */
        expect(talkOf({ ...told, pages: [[2]] })).toBeUndefined();
        expect(talkOf(told, (file, at) => { new DataView(file.buffer).setUint32(at + 16, 40, true); })).toBeUndefined();
        expect(talkOf(told, (file, at) => { new DataView(file.buffer).setUint32(at + 12, 0, true); })).toBeUndefined();
        expect(talkOf(told, (file, at) => { new DataView(file.buffer).setUint32(at + 12, 0x7fffffff, true); })).toBeUndefined();
        expect(talkOf(told, (file, at) => { file[at + 3] = 200; })).toBeUndefined();
    });
});
