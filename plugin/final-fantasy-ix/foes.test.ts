import { ActorNotesFileSchema, createEvaluationContext, evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { join, u16 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, FF9_PART, openFf9Archive } from './archive.js';
import { buildFf9Part, Ff9Discs } from './assets.js';
import { areasBytes, ASKS_AFTER_10_000, battleBytes, boxOf, discOf, placeBytes } from './files.fixtures.js';
import { FF9_FOES_ASSET, ff9SeenFrom } from './foe-notes.js';
import { FF9_AREA_LISTS, readFf9Battle } from './foes.js';
import { FF9_ITEM_NAMES } from './names.js';
import { ff9Pack } from './pack.js';
import { FF9_MENUS_ID } from './places.js';

const POTION = FF9_ITEM_NAMES.indexOf('Potion');
const boss = { name: 'Warden', level: 12, hp: 10_500, weak: 0b1, steals: [POTION, 1, POTION], exp: 0 };

describe('FF9-17: what the disc says of an enemy', () => {
    it('is its health, its level, what it is weak to and what it carries', () => {
        expect(readFf9Battle(battleBytes([{ name: 'Moth', level: 3, hp: 68, exp: 20, drops: [POTION], weak: 0b10_0010, absorbs: 0b100 }]))).toEqual([
            { name: 'Moth', level: 3, hp: 68, gil: 0, exp: 20, drops: [POTION], steals: [], immuneTo: [], absorbs: ['Thunder'], resists: [], weakTo: ['Ice', 'Wind'], looks: { model: 0, motion: 0, hidden: 0 } },
        ]);
    });

    it('takes off the 10,000 a boss holds back for its last scene, by its own script or in a staged fight, and from no other', () => {
        const hpOf = (foe: Parameters<typeof battleBytes>[0][number], script?: readonly number[]) => readFf9Battle(battleBytes([foe], script))[0]?.hp;
        expect(hpOf(boss, ASKS_AFTER_10_000)).toBe(500);
        expect(hpOf(boss)).toBe(10_500);
        expect(hpOf({ ...boss, hp: 9_000 }, ASKS_AFTER_10_000)).toBe(9_000);
        expect(hpOf({ ...boss, level: 1, hp: 10_038 })).toBe(38);
        /* the same number of anything else is no such sign */
        expect(hpOf(boss, ASKS_AFTER_10_000.map(b => (b === 0x24 ? 0x25 : b)))).toBe(10_500);
    });

    it('is nothing for a number with no battle left, and leaves out who is named by the player', () => {
        expect(readFf9Battle(boxOf([[FF9_PART.text, [[0, new Uint8Array(4)]]]]))).toEqual([]);
        const nameless = battleBytes([boss, { ...boss, name: 'X' }]);
        const at = nameless.lastIndexOf(0x27);
        nameless[at] = 0xf9;
        expect(readFf9Battle(nameless).map(f => f.name)).toEqual(['Warden']);
        expect(() => readFf9Battle(battleBytes([boss]).subarray(0, 200))).toThrow();
    });
});

describe('FF9-17: the list of enemies', () => {
    const random = (...battles: readonly number[]) => join([0x3c, 0, 1], u16(...battles));
    const fight = (battle: number) => join([0x2a, 0, 0], u16(battle));
    const field = (name: string, orders: Uint8Array) => placeBytes({ name, things: [{ kind: 0, parts: [[0, orders]] }] });
    const program = new Uint8Array(FF9_AREA_LISTS.at + 64).fill(9, FF9_AREA_LISTS.at + 1);
    const areas = areasBytes(['Basin'], [{ battles: [30, 30, 30, 31], ground: 40, list: 0 }, { battles: [30, 30, 30, 30], ground: 1, list: 0 }], [1]);
    const discs = new Ff9Discs([openFf9Archive(discOf({
        [FF9_FOLDER.programs]: [[FF9_AREA_LISTS.program, program]],
        [FF9_FOLDER.shared]: [[10002, boxOf([[0, [[1051, areas]]]])]],
        [FF9_FOLDER.ground]: [[1021, new Uint8Array(1)]],
        [FF9_FOLDER.fields]: [[251, field('A. Castle/Trail', fight(10 | 0x8000))], [303, field('Cave/Path', random(20, 20, 20, 21))]],
        [FF9_FOLDER.battles]: [
            [10, battleBytes([boss, { name: 'Bystander', level: 1, hp: 5 }], ASKS_AFTER_10_000)],
            [20, battleBytes([{ name: 'Moth', level: 3, hp: 68, exp: 20, drops: [POTION] }])],
            [21, battleBytes([{ name: 'Moth', level: 9, hp: 200, exp: 90, drops: [POTION] }])],
            [30, battleBytes([{ name: 'Mole', level: 4, hp: 80, exp: 9, steals: [1] }])],
            [31, battleBytes([{ name: 'Kind one', level: 4, hp: 80, exp: 9, steals: [1] }])],
        ],
    }))]);
    const [built] = buildFf9Part(FF9_FOES_ASSET, discs);
    guardNotNull(built?.kind === 'notes' ? built : null, 'no list was built');
    const { actors } = ActorNotesFileSchema.parse(JSON.parse(built?.kind === 'notes' ? built.json : ''));

    it('has each kind once, two of a name by their level, where it lives and who is a boss', () => {
        expect(Object.values(actors).map(a => a.name)).toEqual(['Warden', 'Moth, level 3', 'Moth, level 9', 'Mole']);
        expect(actors.warden).toMatchObject({ hp: 500, where: ['Alexandria Castle'], weakTo: ['Fire'], stats: [{ label: 'Level', value: '12' }, { label: 'Steal', value: `Potion, ${FF9_ITEM_NAMES[1]}` }], filters: { kind: ['boss'] } });
        expect(actors.moth_level_3).toMatchObject({ where: ['Cave'], picture: 'foe-0', drops: [{ item: 'Potion', itemId: `item_${POTION}` }] });
        expect(actors.moth_level_3).not.toHaveProperty('filters');
        expect(actors.mole?.where).toEqual(['World Map: Basin', 'World Map, in forests: Basin']);
    });

    it('names one only once the place it lives in is behind the player, and none on the title', () => {
        const state = (counters: Record<string, number>, locationId = 'field-1'): GameState => ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId, position: null, objectives: {}, flags: {}, counters });
        const seen = (counters: Record<string, number>, locationId?: string) => { const s = state(counters, locationId); return actors.warden?.namedWhen && evaluate(actors.warden.namedWhen, s, createEvaluationContext(ff9Pack.catalogue, s)); };
        expect([seen({ storyProgress: 2039 }), seen({ storyProgress: 2040 }), seen({}, FF9_MENUS_ID)]).toEqual(['unmet', 'met', 'unmet']);
        /* the save keeps no list of who was met: nobody is ticked, and no boss is said to be to come */
        expect(Object.values(actors).filter(a => a.seenWhen !== undefined)).toEqual([]);
        expect(Object.values(actors).filter(a => a.absentUntilNamed).map(a => a.name)).toEqual(['Warden']);
        /* the last fights wait for the last step, though the road to them is one number block */
        expect([ff9SeenFrom(2904), ff9SeenFrom(2905), ff9SeenFrom(2928), ff9SeenFrom(1)]).toEqual([11_620, 11_670, 12_000, 1000]);
    });
});
