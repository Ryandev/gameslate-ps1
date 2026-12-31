import { describe, expect, it } from 'vitest';
import type { PsxDisc } from '../psx-iso.js';
import { Ff7Discs } from './assets.js';
import { readFf7File } from './disc-files.js';
import { readFf7Field } from './field-file.js';
import { ff7PeopleOf, openFf7Script } from './field-script.js';
import { FF7_HUNT_ENDS } from './hunts.js';
import { COLLECTIONS } from './notes/collections.js';
import { withFf7Disc } from './player-disc.fixtures.js';
import { FF7_QUEST_SPOTS } from './quest-spots.js';

/* What the side quests and the hunts say of when, and for how much, held to the scripts of the player's own disc. */

const file = process.env.FF7_CD1_ROM;
const withDisc = (use: (disc: PsxDisc) => void): void => withFf7Disc(file ?? '', use);

/** An order that goes on only where a number of the save compares so with another written in the script. */
const COMPARE_WORDS = { first: 0x16, last: 0x19 } as const;
const HOW = ['==', '!=', '>', '<', '>=', '<='] as const;
/** The save's own words: the bank, and the place in it. */
const STORY = { bank: 2, at: 0 } as const;
const BATTLE_POINTS = { bank: 4, at: 80 } as const;

interface Asked {
    readonly at: number;
    readonly how: string | undefined;
    readonly than: number;
}

/** What one person's scripts ask of this word, in order. */
function askedOf(disc: PsxDisc, field: number, person: number, word: { readonly bank: number; readonly at: number }): Asked[] {
    const files = new Ff7Discs([disc]).fields.get(field);
    if (files === undefined) throw new Error(`no field ${field}`);
    const script = openFf7Script(readFf7Field(readFf7File(disc, files.floor)).script);
    const orders = [...new Set([...(ff7PeopleOf(script)[person]?.values() ?? [])].flat())].sort((a, b) => a - b);
    return orders.flatMap(at => {
        const order = script.bytes[at] ?? 0;
        if (order < COMPARE_WORDS.first || order > COMPARE_WORDS.last) return [];
        /* the second number is written in the script where its bank is 0 */
        if (script.bytes[at + 1] !== word.bank << 4 || script.view.getUint16(at + 2, true) !== word.at) return [];
        return [{ at, how: HOW[script.bytes[at + 6] ?? -1], than: script.view.getUint16(at + 4, true) }];
    });
}

/** Who flies the airship until the captain does, on its bridge. */
const PILOT = { field: 70, person: 17 };
const spotOf = (id: string): { field: number; person: number } => FF7_QUEST_SPOTS[id] ?? { field: -1, person: -1 };

describe.skipIf(!file)('Final Fantasy VII: side quests and hunts, on the disc', () => {
    it('FF7-43: Omnislash costs what Battle Square asks for it, before and after the price changes', () => {
        withDisc(disc => {
            const desk = spotOf('quest-special-battle');
            const [sells, changes] = askedOf(disc, desk.field, desk.person, STORY).filter(a => a.how === '<');
            expect([sells?.than, changes?.than]).toEqual([566, FF7_HUNT_ENDS['limit-cloud']?.[0]]);
            const prices = askedOf(disc, desk.field, desk.person, BATTLE_POINTS);
            const dearest = (from = 0, to = Infinity): number[] => prices.filter(p => p.at > from && p.at < to).map(p => p.than).sort((a, b) => b - a);
            const omnislash = COLLECTIONS.flatMap(list => list.entries).find(entry => entry.id === 'limit-cloud');
            /* the dearest of the first list; of the second only the materia that casts two summons costs more */
            const second = prices.findIndex((p, i) => i > 0 && p.than < (prices[i - 1]?.than ?? 0) && (prices[i - 1]?.than ?? 0) === 51_200);
            expect(omnislash?.needs).toContain(dearest(changes?.at, prices[second]?.at)[0]?.toLocaleString('en-US'));
            expect(omnislash?.later?.[0]?.how).toContain(dearest(prices[second]?.at)[1]?.toLocaleString('en-US'));
        });
    });

    it('FF7-43: Battle Square is told of again once the airship’s pilot takes off, and he won’t before', () => {
        withDisc(disc => {
            const back = COLLECTIONS.flatMap(list => list.entries).find(entry => entry.id === 'limit-cloud')?.later?.[0]?.from;
            const refuses = askedOf(disc, PILOT.field, PILOT.person, STORY).filter(a => a.how === '<').map(a => a.than);
            /* two answers that he isn't ready, then the one with the choice to go */
            expect(refuses.slice(0, 2)).toEqual([1031, back]);
        });
    });

    it('FF7-44: the weapon seller’s hut lets nobody in before his pin is there', () => {
        withDisc(disc => {
            const hut = spotOf('quest-great-gospel');
            /* the field’s own first script plays its scene and leaves */
            expect(askedOf(disc, hut.field, 0, STORY)[1]).toMatchObject({ how: '<', than: FF7_QUEST_SPOTS['quest-great-gospel']?.from });
        });
    });

    it('FF7-44: Yuffie robs the party only where the World Map still lets her, before the raid', () => {
        withDisc(disc => {
            const program = new Ff7Discs([disc]).file('WM0.EV');
            const words = Array.from({ length: program.length >> 1 }, (_, i) => (program[2 * i] ?? 0) | ((program[2 * i + 1] ?? 0) << 8));
            /* the World Map's orders: begin, a word or a bit of the save, a number, less than, not, go on only if, and enter a field */
            const [BEGIN, WORD, BIT, NUMBER, LESS, NOT, IF, ENTER] = [0x100, 0x11c, 0x114, 0x110, 0x60, 0x17, 0x201, 0x318];
            const story = [BEGIN, WORD, 0, NUMBER, 1602, LESS, IF];
            const notRobbed = [BIT, 463 * 8 + 5, NOT, IF];
            const at = (what: readonly number[], from: number): number => words.findIndex((_, i) => i >= from && what.every((w, k) => words[i + k] === w));
            const gates = words.flatMap((_, i) => (story.every((w, k) => words[i + k] === w) ? [i] : []));
            const entered = gates.flatMap(i => (at(notRobbed, i) - i < 40 ? [words.slice(at(notRobbed, i), at([ENTER], i)).slice(-4)] : []));
            /* on the road north, and at the town itself: the table's row of the field, and which of its two */
            expect(entered).toEqual([[NUMBER, 34, NUMBER, 0], [NUMBER, 23, NUMBER, 1]]);
        });
    });
});
