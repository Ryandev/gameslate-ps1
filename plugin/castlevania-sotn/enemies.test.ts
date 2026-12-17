import { ActorNotesFileSchema, actorLabelToSlug } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import {
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_DRA_ENEMY_DEFS_OFF,
    SOTN_DRA_ENEMY_STRIDE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_DRA_LOAD_ADDR,
    SOTN_BODY_ITEM_COUNT,
    SOTN_HAND_ITEM_COUNT,
} from './addresses.js';
import { readSotnEnemyDefs, sotnActorNotes, type SotnEnemyDef } from './enemies.js';

/*
 * A hand-made DRA.BIN: made-up enemies and items in the layout `EnemyDef` gives (sotn-decomp
 * `include/game.h`), names in the menu font (a character's code less 0x20, ended by 0xFF).
 */
/* past the enemy table's end (0x8900 + 400 * 0x28 = 0xc780) */
const DRA_BYTES = 0xe000;
const NAMES_AT = 0xd000;

interface HandEnemy {
    id: number;
    name: string;
    hp?: number;
    weak?: number;
    strong?: number;
    immune?: number;
    absorb?: number;
    rare?: number;
    uncommon?: number;
}

function handDra(enemies: readonly HandEnemy[], items: Record<number, string> = {}, accessories: Record<number, string> = {}) {
    const dra = new Uint8Array(DRA_BYTES);
    const v = new DataView(dra.buffer);
    let next = NAMES_AT;
    const name = (text: string): number => {
        const at = next;
        for (let i = 0; i < text.length; i++) dra[at + i] = text.charCodeAt(i) - 0x20;
        dra[at + text.length] = 0xff;
        next += 32;
        return SOTN_DRA_LOAD_ADDR + at;
    };
    const blank = name('');
    for (let id = 0; id < 400; id++)
        v.setUint32(SOTN_DRA_ENEMY_DEFS_OFF + id * SOTN_DRA_ENEMY_STRIDE, blank, true);
    for (const e of enemies) {
        const at = SOTN_DRA_ENEMY_DEFS_OFF + e.id * SOTN_DRA_ENEMY_STRIDE;
        v.setUint32(at, name(e.name), true);
        v.setInt16(at + 0x04, e.hp ?? 10, true);
        v.setInt16(at + 0x06, 7, true);
        v.setInt16(at + 0x0a, 2, true);
        v.setUint16(at + 0x0e, e.weak ?? 0, true);
        v.setUint16(at + 0x10, e.strong ?? 0, true);
        v.setUint16(at + 0x12, e.immune ?? 0, true);
        v.setUint16(at + 0x14, e.absorb ?? 0, true);
        v.setUint16(at + 0x16, 3, true);
        v.setUint16(at + 0x18, 40, true);
        v.setUint16(at + 0x1a, e.rare ?? 0, true);
        v.setUint16(at + 0x1c, e.uncommon ?? 0, true);
    }
    for (const [id, text] of Object.entries(items))
        v.setUint32(SOTN_DRA_EQUIP_DEFS_OFF + Number(id) * SOTN_DRA_EQUIP_STRIDE, name(text), true);
    for (const [id, text] of Object.entries(accessories))
        v.setUint32(SOTN_DRA_ACCESSORY_DEFS_OFF + Number(id) * SOTN_DRA_ACCESSORY_STRIDE, name(text), true);
    return dra;
}

const byName = (defs: readonly SotnEnemyDef[], name: string) => defs.find(d => d.name === name)?.facts;

describe('SOTN-16: enemy facts from the game\'s own enemy table', () => {
    it('reads HP, the table\'s numbers and the four element masks, by the decomp\'s bits', () => {
        const defs = readSotnEnemyDefs(
            handDra([{ id: 40, name: 'Test Bat', hp: 33, weak: 0x8000 | 0x1000, strong: 0x40, immune: 0x800, absorb: 0x400 }]),
        );
        expect(defs.map(d => d.id)).toEqual([40]);
        expect(byName(defs, 'Test Bat')).toEqual({
            hp: 33,
            stats: [
                { label: 'Level', value: '3' },
                { label: 'Attack', value: '7' },
                { label: 'Defense', value: '2' },
                { label: 'EXP', value: '40' },
            ],
            weakTo: ['Holy', 'Fire'],
            resists: ['Cut'],
            immuneTo: ['Dark'],
            absorbs: ['Water'],
        });
    });

    it.each<[string, Partial<HandEnemy>, string[] | undefined]>([
        ['a hand item from 0x80', { rare: 0x80 + 5 }, ['Test Sword']],
        ['an accessory past the hand items', { uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 }, ['Test Ring']],
        ['rare then uncommon', { rare: 0x80 + 5, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 }, ['Test Sword', 'Test Ring']],
        /* below 0x80 is a prize (a heart, gold), which the game names nowhere: left out */
        ['a prize alone: no drops', { rare: 0x12 }, undefined],
        ['nothing: no drops', {}, undefined],
    ])('drops: %s', (_name, enemy, expected) => {
        const dra = handDra([{ id: 50, name: 'Test Knight', ...enemy }], { 5: 'Test Sword' }, { 2: 'Test Ring' });
        expect(byName(readSotnEnemyDefs(dra), 'Test Knight')?.drops?.map(d => d.item)).toEqual(expected);
    });

    it('throws on a read that went astray, rather than drawing it as a plausible card', () => {
        /* a negative HP: not shown as 0 */
        expect(() => readSotnEnemyDefs(handDra([{ id: 8, name: 'Sunk', hp: -1 }]))).toThrow(/-1 HP/);
        /* equipment with no name */
        expect(() => readSotnEnemyDefs(handDra([{ id: 8, name: 'Thief', rare: 0x80 + 9 }], { 9: '' }))).toThrow(
            /has no name/,
        );
        /* an accessory id past the table, at the edge and inside it */
        const lastAccessory = 0x80 + SOTN_HAND_ITEM_COUNT + SOTN_BODY_ITEM_COUNT - 1;
        const edge = handDra([{ id: 8, name: 'Edge', rare: lastAccessory }], {}, { [SOTN_BODY_ITEM_COUNT - 1]: 'Last Ring' });
        expect(byName(readSotnEnemyDefs(edge), 'Edge')?.drops).toEqual([{ item: 'Last Ring' }]);
        expect(() => readSotnEnemyDefs(handDra([{ id: 8, name: 'Past', rare: lastAccessory + 1 }]))).toThrow(
            /past the accessory table/,
        );
        /* a name the actor key keeps nothing of */
        expect(() => sotnActorNotes(readSotnEnemyDefs(handDra([{ id: 8, name: '!!' }])))).toThrow(/no key/);
    });

    it('skips unnamed rows, unused ones and the ids below the first enemy, as the live read does', () => {
        const dra = handDra([{ id: 3, name: 'Not An Enemy' }, { id: 6, name: 'First' }, { id: 9, name: 'Unused' }]);
        /* an unused row: no name pointer at all */
        new DataView(dra.buffer).setUint32(SOTN_DRA_ENEMY_DEFS_OFF + 9 * SOTN_DRA_ENEMY_STRIDE, 0, true);
        expect(readSotnEnemyDefs(dra).map(d => d.name)).toEqual(['First']);
    });

    it('lists a drop once when the rare and the uncommon are the same item', () => {
        const dra = handDra([{ id: 50, name: 'Twice', rare: 0x80 + 5, uncommon: 0x80 + 5 }], { 5: 'Test Sword' });
        expect(byName(readSotnEnemyDefs(dra), 'Twice')?.drops).toEqual([{ item: 'Test Sword' }]);
    });

    it('throws on a name pointer outside DRA.BIN and on a short file, rather than naming nothing', () => {
        const dra = handDra([{ id: 7, name: 'Lost' }]);
        new DataView(dra.buffer).setUint32(SOTN_DRA_ENEMY_DEFS_OFF + 7 * SOTN_DRA_ENEMY_STRIDE, 0x80300000, true);
        expect(() => readSotnEnemyDefs(dra)).toThrow(/outside the file/);
        expect(() => readSotnEnemyDefs(new Uint8Array(0xc000))).toThrow(/truncated/);
    });

    it('keys each enemy as its live dot is labelled, and keeps only the facts its rows agree on', () => {
        const notes = sotnActorNotes(
            readSotnEnemyDefs(
                handDra([
                    { id: 10, name: "Spittle Bone", hp: 18, weak: 0x1000 },
                    { id: 11, name: 'Twin Knight', hp: 40, weak: 0x8000, strong: 0x40, rare: 0x80 + 5 },
                    { id: 12, name: 'Twin Knight', hp: 60, weak: 0x8000 },
                ], { 5: 'Test Sword' }),
            ),
        );
        expect(ActorNotesFileSchema.safeParse(notes).success).toBe(true);
        expect(Object.keys(notes.actors).sort()).toEqual([actorLabelToSlug('Spittle Bone'), 'twin_knight'].sort());
        expect(notes.actors.spittle_bone?.hp).toBe(18);
        /* two rows, two HPs: no HP rather than one row's; the weakness both give stays */
        expect(notes.actors.twin_knight).not.toHaveProperty('hp');
        expect(notes.actors.twin_knight?.weakTo).toEqual(['Fire']);
        /* a fact only one row gives isn't agreed: no row's resistance or drop on the other's card */
        expect(notes.actors.twin_knight).not.toHaveProperty('resists');
        expect(notes.actors.twin_knight).not.toHaveProperty('drops');
    });
});
