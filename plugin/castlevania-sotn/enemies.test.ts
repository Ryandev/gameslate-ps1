import { ActorNotesFileSchema, actorLabelToSlug, evaluate, guardNotNull } from '@mabelguide/sdk';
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
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_ENEMY_LIST_FLAG_BYTES,
    SOTN_LIB_ENEMY_LIST_OFF,
} from './addresses.js';
import {
    enemyListEntered,
    enemyListKey,
    sotnEnemyPictureIds,
    rareDropHad,
    readSotnEnemyDefs,
    readSotnEnemyList,
    sotnActorNotes,
    type SotnEnemyDef,
} from './enemies.js';
import { SOTN_BOSSES } from './bosses.js';
import { SOTN_MILESTONES } from './items.js';
import { enemyNotesKey } from './live-enemies.js';

/*
 * A hand-made DRA.BIN: made-up enemies and items in the layout `EnemyDef` gives (sotn-decomp
 * `include/game.h`), names in the menu font (a character's code less 0x20, ended by 0xFF).
 */
/* hand row 5 and body row 2: a drop's id is the row's piece, whatever the hand-made disc calls it (SOTN-150) */
const SWORD = { item: 'Test Sword', itemId: 'piece_leather_shield' };
const RING = { item: 'Test Ring', itemId: 'piece_hide_cuirass' };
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
    /** the two drops' rates, of 256 */
    rates?: [number, number];
    flags?: number;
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
        v.setUint16(at + 0x1e, e.rates?.[0] ?? 0, true);
        v.setUint16(at + 0x20, e.rates?.[1] ?? 0, true);
        v.setUint32(at + 0x24, e.flags ?? 0, true);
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
        expect(byName(readSotnEnemyDefs(edge), 'Edge')?.drops).toEqual([{ item: 'Last Ring', itemId: 'piece_alucart_mail' }]);
        expect(() => readSotnEnemyDefs(handDra([{ id: 8, name: 'Past', rare: lastAccessory + 1 }]))).toThrow(
            /past the accessory table/,
        );
        /* a name the actor key keeps nothing of */
        expect(() => sotnActorNotes(readSotnEnemyDefs(handDra([{ id: 8, name: '!!' }])), listOf(8), caveEach)).toThrow(/no key/);
    });

    it('skips unnamed rows, unused ones and the ids below the first enemy, as the live read does', () => {
        const dra = handDra([{ id: 3, name: 'Not An Enemy' }, { id: 6, name: 'First' }, { id: 9, name: 'Unused' }]);
        /* an unused row: no name pointer at all */
        new DataView(dra.buffer).setUint32(SOTN_DRA_ENEMY_DEFS_OFF + 9 * SOTN_DRA_ENEMY_STRIDE, 0, true);
        expect(readSotnEnemyDefs(dra).map(d => d.name)).toEqual(['First']);
    });

    it('lists a drop once when the rare and the uncommon are the same item', () => {
        const dra = handDra([{ id: 50, name: 'Twice', rare: 0x80 + 5, uncommon: 0x80 + 5 }], { 5: 'Test Sword' });
        expect(byName(readSotnEnemyDefs(dra), 'Twice')?.drops).toEqual([SWORD]);
    });

    it.each<[string, Partial<HandEnemy>, string[]]>([
        /* 64 of 256, then the rate: 5 is once in 205 kills, 6 once in 171 */
        ['under once in 200', { flags: 0x400, rates: [5, 6] }, ['Test Sword, rarely', 'Test Ring']],
        ['half as often: 32 first', { flags: 0x800, rates: [10, 11] }, ['Test Sword, rarely', 'Test Ring']],
        ['a quarter as often: 16 first', { flags: 0xc00, rates: [20, 21] }, ['Test Sword, rarely', 'Test Ring']],
        ['bits beside the two are not read', { flags: 0xa8003010 | 0x400, rates: [5, 40] }, ['Test Sword, rarely', 'Test Ring']],
        ['its own code lets it drop: nothing said', { flags: 0, rates: [1, 1] }, ['Test Sword', 'Test Ring']],
    ])('SOTN-148: says a drop comes rarely by both rolls (%s)', (_name, enemy, expected) => {
        const dra = handDra([{ id: 50, name: 'Test Knight', rare: 0x80 + 5, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2, ...enemy }], { 5: 'Test Sword' }, { 2: 'Test Ring' });
        const [def] = readSotnEnemyDefs(dra);
        expect(def?.facts.drops?.map(d => d.item)).toEqual(expected);
        expect(def?.rareItem).toBe(expected[0]);
        /* the names stay the game's own */
        expect(def?.pieces).toEqual(['Test Sword', 'Test Ring']);
    });

    it.each([
        [0x7fff, undefined, 'Can’t be killed'],
        [0x7ffe, undefined, 'Can’t be killed'],
        /* the most any that can be has is a few thousand */
        [0x6fff, 0x6fff, undefined],
    ])('SOTN-151: says of the game’s mark for what can’t be hurt (%i) that it can’t be killed, never a number', (hp, shown, said) => {
        const defs = readSotnEnemyDefs(handDra([{ id: 50, name: 'Skull', hp }, { id: 51, name: 'Pair', hp }, { id: 52, name: 'Pair', hp: 30 }]));
        const { actors } = sotnActorNotes(defs, [50, 51, 52, ...listOf(50).slice(3)], caveEach);
        for (const key of ['skull', enemyListKey(0)]) {
            expect(actors[key]?.hp, key).toBe(shown);
            expect(actors[key]?.stats?.filter(s => s.label === 'HP').map(s => s.value), key).toEqual(said ? [said] : []);
        }
        /* a name of two, one that can be killed */
        expect(actors.pair?.stats?.filter(s => s.label === 'HP').map(s => s.value)).toEqual([`${said ?? shown} or 30`]);
    });

    it('SOTN-151: takes the hit points an enemy’s own code sets over its row’s, marked or not', () => {
        for (const hp of [120, 0x7fff]) {
            const [sword] = readSotnEnemyDefs(handDra([{ id: 0xe4, name: 'Sword', hp }]));
            expect(sword?.facts.hp).toBe(32);
            expect(sword?.facts.stats?.map(s => s.label)).not.toContain('HP');
        }
    });

    it('SOTN-148: names the axe, says nothing of hearts and money, and gives a finished game’s ring its stand-in', () => {
        const names = { 65: 'Test Gem', 74: 'Test Ring' };
        const dropsOf = (enemy: Partial<HandEnemy>) => readSotnEnemyDefs(handDra([{ id: 50, name: 'A', flags: 0x400, rates: [8, 16], ...enemy }], {}, names))[0];
        expect(dropsOf({ rare: 0x07, uncommon: 0x0f })?.facts.drops).toEqual([{ item: 'Axe (sub-weapon)' }]);
        expect(dropsOf({ rare: 0x07, uncommon: 0x0f })?.rareItem).toBeUndefined();
        expect(dropsOf({ rare: 0x01, uncommon: 0x07 })?.facts).not.toHaveProperty('drops');
        const varda = dropsOf({ rare: 0x173 });
        expect(varda?.facts.drops?.map(d => d.item)).toEqual(['Test Ring, once the game has been beaten', 'Test Gem, until then']);
        /* each its own piece */
        expect(varda?.facts.drops?.map(d => d.itemId)).toEqual(['piece_ring_of_varda', 'piece_turquoise']);
        /* the game records the ring's fall, not the gem's */
        expect(varda?.rareItem).toBe('Test Ring, once the game has been beaten');
        expect(varda?.pieces).toEqual(['Test Ring', 'Test Gem']);
    });

    it('SOTN-148: gives a live enemy its own row’s card where its name’s doesn’t do, and a boss who drops nothing none', () => {
        const [sword, ring] = [0x80 + 5, 0x80 + SOTN_HAND_ITEM_COUNT + 2];
        const LESSER_DEMON = 0x17;
        const defs = readSotnEnemyDefs(
            handDra(
                [
                    { id: 10, name: 'Knight', hp: 32, rare: sword },
                    { id: 11, name: 'Knight', hp: 42, rare: ring },
                    { id: 12, name: 'Bat', rare: sword },
                    /* outside the list: one with a drop its name's rows don't share, one with none */
                    { id: 13, name: 'Ark', hp: 9, rare: sword },
                    { id: 14, name: 'Ark', hp: 8, uncommon: ring },
                    { id: 15, name: 'Pillar', rare: sword },
                    { id: 16, name: 'Pillar' },
                    /* its name's listed row has other drops, so the name's card has none */
                    { id: 17, name: 'Weed', rare: sword },
                    { id: 18, name: 'Weed', rare: ring },
                    { id: LESSER_DEMON, name: 'Demon', hp: 7, rare: sword },
                ],
                { 5: 'Test Sword' },
                { 2: 'Test Ring' },
            ),
        );
        const list = [10, 11, 13, 15, LESSER_DEMON, 18, ...listOf(12).slice(6)];
        const { actors } = sotnActorNotes(defs, list, caveEach);
        expect(ActorNotesFileSchema.safeParse({ actors }).success).toBe(true);
        const own = (id: number, boss = false) => actors[enemyNotesKey(id, boss)];
        expect([own(10)?.hp, own(11)?.hp]).toEqual([32, 42]);
        expect(own(11)?.drops).toEqual([{ ...RING, hadWhen: rareDropHad(1) }]);
        expect(own(11)?.picture).toBe(enemyListKey(1));
        /* the name's card does for the Bat, so it has no second */
        expect(own(12)).toBeUndefined();
        expect(actors.ark).not.toHaveProperty('drops');
        expect(own(13)?.drops).toEqual([{ ...SWORD, hadWhen: rareDropHad(2) }]);
        expect(own(14)?.drops).toEqual([RING]);
        /* its own HP: the card is this row's, not its name's */
        expect(own(14)?.hp).toBe(8);
        /* a name with one entry: the game records any row's rare drop under it */
        expect(own(17)?.drops).toEqual([{ ...SWORD, hadWhen: rareDropHad(5) }]);
        expect(own(16)).toBeUndefined();
        /* the demon elsewhere takes its name's card; in its boss fight it drops nothing */
        expect(actors.demon?.drops).toHaveLength(1);
        expect(own(LESSER_DEMON)).toBeUndefined();
        expect(own(LESSER_DEMON, true)?.hp).toBe(7);
        expect(own(LESSER_DEMON, true)).not.toHaveProperty('drops');
        /* none has a name, so Ref lists none */
        expect(Object.entries(actors).filter(([k, a]) => k.startsWith('enemy-id-') && a.name !== undefined)).toEqual([]);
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
            listOf(10),
            caveEach,
        );
        expect(ActorNotesFileSchema.safeParse(notes).success).toBe(true);
        /* the name-keyed cards, the live dots' (the list's entries carry a name) */
        const nameKeyed = Object.entries(notes.actors).filter(([k, a]) => a.name === undefined && !k.startsWith('enemy-id-'));
        expect(nameKeyed.map(([k]) => k).sort()).toEqual([actorLabelToSlug('Spittle Bone'), 'twin_knight'].sort());
        expect(notes.actors.spittle_bone?.hp).toBe(18);
        /* two rows, two HPs: no HP rather than one row's; the weakness both give stays */
        expect(notes.actors.twin_knight).not.toHaveProperty('hp');
        expect(notes.actors.twin_knight?.weakTo).toEqual(['Fire']);
        /* a fact only one row gives isn't agreed: no row's resistance or drop on the other's card */
        expect(notes.actors.twin_knight).not.toHaveProperty('resists');
        expect(notes.actors.twin_knight).not.toHaveProperty('drops');
    });
});

/* a whole Enemy List naming one enemy each entry */
/* every entry under one area */
const caveEach = Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, () => ({ area: ['cave'] }));

const listOf = (id: number): number[] => new Array<number>(SOTN_ENEMY_LIST_ENTRIES).fill(id);

/* a LIB.BIN whose Enemy List table holds these ids */
function handLib(ids: readonly number[]): Uint8Array {
    const lib = new Uint8Array(SOTN_LIB_ENEMY_LIST_OFF + SOTN_ENEMY_LIST_ENTRIES * 2);
    const v = new DataView(lib.buffer);
    ids.forEach((id, i) => v.setUint16(SOTN_LIB_ENEMY_LIST_OFF + i * 2, id, true));
    return lib;
}

describe("SOTN-23: Ref's Enemies, the game's own Enemy List", () => {
    it.each([
        [0, 0, 0b1],
        [7, 0, 0b1000_0000],
        [8, 1, 0b1],
        [145, 18, 0b10],
    ])('entry %i is bit %i/%i of the list flags, low bit first', (index, byte, mask) => {
        expect(enemyListEntered(index)).toEqual({ bit: { set: 'enemyList', index: byte, mask } });
    });

    it('refuses an entry past the list', () => {
        expect(() => enemyListEntered(SOTN_ENEMY_LIST_ENTRIES)).toThrow(/outside/);
        expect(() => enemyListEntered(-1)).toThrow(/outside/);
    });

    it("reads the list's enemy ids in its order, and throws on a short file", () => {
        expect(readSotnEnemyList(handLib([0x40, 0x6e])).slice(0, 3)).toEqual([0x40, 0x6e, 0]);
        expect(readSotnEnemyList(handLib([]))).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
        const end = SOTN_LIB_ENEMY_LIST_OFF + SOTN_ENEMY_LIST_ENTRIES * 2;
        expect(() => readSotnEnemyList(new Uint8Array(end - 1))).toThrow(/truncated/);
        expect(readSotnEnemyList(new Uint8Array(end))).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
    });

    it('gives each list entry its own name, numbers and bit, in the list order, two of a name apart', () => {
        const defs = readSotnEnemyDefs(
            handDra([
                { id: 10, name: 'Merman', hp: 10 },
                { id: 11, name: 'Merman', hp: 20 },
                { id: 12, name: 'Bat', hp: 1 },
            ]),
        );
        const list = [12, 11, 10, ...listOf(12).slice(3)];
        const notes = sotnActorNotes(defs, list, caveEach);
        expect(ActorNotesFileSchema.safeParse(notes).success).toBe(true);
        const listed = Object.entries(notes.actors).filter(([, a]) => a.name !== undefined);
        expect(listed).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
        expect(listed.slice(0, 3).map(([key, a]) => [key, a.name, a.hp])).toEqual([
            [enemyListKey(0), 'Bat', 1],
            [enemyListKey(1), 'Merman', 20],
            [enemyListKey(2), 'Merman', 10],
        ]);
        expect(notes.actors[enemyListKey(1)]?.seenWhen).toEqual(enemyListEntered(1));
        /* the live dots' cards keep their name keys, with no name, so Ref lists each entry once */
        expect(notes.actors.bat?.hp).toBe(1);
        expect(notes.actors.bat?.name).toBeUndefined();
        expect(enemyListKey(0)).toBe('enemy-list-001');
    });

    it('SOTN-163: the Dracula who opens the game is ticked by the win over him, the last one and everybody else only by the list', () => {
        const [first, last] = [169, 379];
        /* both are the disc's own rows for the two fights, and the win is the one Missions reads */
        expect(SOTN_BOSSES.find(b => b.zoneId === 'prologue-bloodlines')).toMatchObject({ eventIndex: 0, fought: [{ enemyId: first }] });
        expect(SOTN_MILESTONES.find(m => m.eventIndex === 0)).toMatchObject({ flagId: 'ta_0', locationId: 'prologue-bloodlines' });
        const defs = readSotnEnemyDefs(handDra([{ id: first, name: 'Dracula' }, { id: last, name: 'Dracula' }, { id: 12, name: 'Bat' }]));
        const { actors } = sotnActorNotes(defs, [first, last, ...listOf(12).slice(2)], caveEach);
        const met = (index: number, won: boolean, entered: number[]) => {
            const seenWhen = actors[enemyListKey(index)]?.seenWhen;
            guardNotNull(seenWhen, `entry ${index} is never ticked`);
            const bits = Array.from({ length: SOTN_ENEMY_LIST_FLAG_BYTES }, (_, b) => entered.reduce((v, i) => (i >> 3 === b ? v | (1 << (i & 7)) : v), 0));
            return evaluate(seenWhen, { phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'castle-entrance', position: null, inventory: [], objectives: {}, counters: {}, flags: { ta_0: won }, flagSets: { enemyList: bits } });
        };
        expect([0, 1, 2].map(i => met(i, true, []))).toEqual(['met', 'unmet', 'unmet']);
        expect([0, 1, 2].map(i => met(i, false, []))).toEqual(['unmet', 'unmet', 'unmet']);
        expect([0, 1, 2].map(i => met(i, false, [i]))).toEqual(['met', 'met', 'met']);
    });

    it("SOTN-73, SOTN-74: puts each entry, and no name's card, under its own filters, one for every entry", () => {
        const defs = readSotnEnemyDefs(handDra([{ id: 10, name: 'Merman' }, { id: 11, name: 'Merman' }]));
        const list = [11, ...listOf(10).slice(1)];
        const filters = caveEach.map((f, i) => (i === 0 ? { kind: ['boss'], area: ['outer-wall'] } : f));
        const { actors } = sotnActorNotes(defs, list, filters);
        expect(actors[enemyListKey(0)]?.filters).toEqual({ kind: ['boss'], area: ['outer-wall'] });
        expect(actors[enemyListKey(1)]?.filters).toEqual({ area: ['cave'] });
        expect(actors.merman).toBeDefined();
        expect(actors.merman).not.toHaveProperty('filters');
        expect(() => sotnActorNotes(defs, list, filters.slice(1))).toThrow(/145 entries' filters/);
    });

    it("SOTN-37: ticks an entry's rare drop by its own bit, the uncommon one by none, and a one-entry name's dots alike", () => {
        const defs = readSotnEnemyDefs(
            handDra(
                [
                    { id: 10, name: 'Merman', rare: 0x80 + 5, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 },
                    { id: 11, name: 'Merman', rare: 0x80 + 5, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 },
                    { id: 12, name: 'Bat', rare: 0x80 + 5, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 },
                    /* a prize as its rare drop: listed nowhere, so nothing to tick */
                    { id: 13, name: 'Ghost', rare: 0x12, uncommon: 0x80 + SOTN_HAND_ITEM_COUNT + 2 },
                    /* rare and uncommon the same piece: the uncommon one is recorded nowhere, so no tick */
                    { id: 14, name: 'Twin', rare: 0x80 + 5, uncommon: 0x80 + 5 },
                ],
                { 5: 'Test Sword' },
                { 2: 'Test Ring' },
            ),
        );
        /* entries 0 and 1 the Mermen, 2 the Bat, 3 the Twin, the rest Ghosts */
        const notes = sotnActorNotes(defs, [10, 11, 12, 14, ...listOf(13).slice(4)], caveEach);
        expect(ActorNotesFileSchema.safeParse(notes).success).toBe(true);
        const drops = (key: string) => notes.actors[key]?.drops;
        expect(drops(enemyListKey(1))).toEqual([
            { ...SWORD, hadWhen: rareDropHad(1) },
            RING,
        ]);
        expect(drops(enemyListKey(2))?.[0]?.hadWhen).toEqual(rareDropHad(2));
        expect(drops(enemyListKey(3))).toEqual([SWORD]);
        expect(drops(enemyListKey(4))).toEqual([RING]);
        /* the Bat is one entry: its dots' card ticks by that entry's bit; two Mermen, no one bit */
        expect(drops('bat')?.[0]?.hadWhen).toEqual(rareDropHad(2));
        expect(drops('merman')).toEqual([SWORD, RING]);
        expect(rareDropHad(9)).toEqual({ bit: { set: 'rareDrops', index: 1, mask: 2 } });
        expect(() => rareDropHad(SOTN_ENEMY_LIST_ENTRIES)).toThrow(/outside/);
        expect(() => rareDropHad(-1)).toThrow(/outside/);
    });

    it("SOTN-24, SOTN-38: names each entry's own picture, the first of a name under the name's actor key, which the map's dots take", () => {
        const defs = readSotnEnemyDefs(
            handDra([
                { id: 10, name: 'Merman', hp: 10 },
                { id: 11, name: 'Merman', hp: 20 },
                { id: 12, name: 'Bat', hp: 1 },
                /* a boss's part: in the table, in no list entry */
                { id: 13, name: 'Claw', hp: 5 },
                { id: 14, name: "Slogra's Spear", hp: 2 },
            ]),
        );
        const list = [12, 11, 10, 14, ...listOf(12).slice(4)];
        const notes = sotnActorNotes(defs, list, caveEach);
        expect(ActorNotesFileSchema.safeParse(notes).success).toBe(true);
        /* the first Merman and the Bat file under their names' keys, the second Merman under its own */
        expect([0, 1, 2, 3].map(i => notes.actors[enemyListKey(i)]?.picture)).toEqual([
            'bat',
            'merman',
            enemyListKey(2),
            'slogras_spear',
        ]);
        const ids = sotnEnemyPictureIds(defs, list);
        expect(ids.slice(0, 4)).toEqual(['bat', 'merman', enemyListKey(2), 'slogras_spear']);
        /* the rest of the list repeats the Bat: each keeps its own page under its list key */
        expect(ids[4]).toBe(enemyListKey(4));
        expect(new Set(ids).size).toBe(ids.length);
        /* a live dot labelled with the enemy's name finds its token under the key the core takes */
        expect(ids).toContain(actorLabelToSlug("Slogra's Spear"));
        /* the Mermen's rows disagree on HP: the name's card leaves it out, and takes the first's picture */
        expect(notes.actors.merman?.hp).toBeUndefined();
        /* SOTN-113: a live dot says only the name, so its card gives both, in the list's order */
        expect(notes.actors.merman?.stats?.[0]).toEqual({ label: 'HP', value: '20 or 10' });
        expect(notes.actors.bat?.stats?.some(st => st.value.includes(' or '))).toBe(false);
        /* the list's two entries agree and a row outside it doesn't: the number is still there, once */
        const odd = readSotnEnemyDefs(handDra([{ id: 10, name: 'Merman', hp: 10 }, { id: 11, name: 'Merman', hp: 10 }, { id: 12, name: 'Merman', hp: 30 }, { id: 13, name: 'Bat', hp: 1 }]));
        const oddMerman = sotnActorNotes(odd, [10, 11, ...listOf(13).slice(2)], caveEach).actors.merman;
        const three = readSotnEnemyDefs(handDra([{ id: 10, name: 'Merman', hp: 10 }, { id: 11, name: 'Merman', hp: 20 }, { id: 12, name: 'Merman', hp: 30 }]));
        expect(sotnActorNotes(three, [10, 11, ...listOf(12).slice(2)], caveEach).actors.merman?.stats?.[0]?.value).toBe('10, 20 or 30');
        expect(oddMerman?.hp).toBeUndefined();
        expect(oddMerman?.stats?.[0]).toEqual({ label: 'HP', value: '10' });
        expect(notes.actors.merman?.picture).toBe('merman');
        expect(notes.actors.bat?.picture).toBe('bat');
        expect(notes.actors.claw?.hp).toBe(5);
        expect(notes.actors.claw?.picture).toBeUndefined();
        expect(ids).not.toContain('claw');
    });

    it('SOTN-38: picture ids throw on a list entry naming an enemy the table has no name for', () => {
        const defs = readSotnEnemyDefs(handDra([{ id: 10, name: 'Bat' }]));
        expect(() => sotnEnemyPictureIds(defs, [10, 99])).toThrow(/entry 1 names enemy 99/);
    });

    it("throws on a list entry naming an enemy the table has no name for, an empty slot among them", () => {
        const defs = readSotnEnemyDefs(handDra([{ id: 10, name: 'Bat' }]));
        expect(() => sotnActorNotes(defs, [99, ...listOf(10).slice(1)], caveEach)).toThrow(/entry 0 names enemy 99/);
        expect(() => sotnActorNotes(defs, [...listOf(10).slice(1), 0xffff], caveEach)).toThrow(/entry 145 names enemy 65535/);
    });

    it('throws on a list that is not the whole list', () => {
        const defs = readSotnEnemyDefs(handDra([{ id: 10, name: 'Bat' }]));
        expect(() => sotnActorNotes(defs, [], caveEach)).toThrow(/0 entries, not 146/);
        expect(() => sotnActorNotes(defs, listOf(10).slice(1), caveEach)).toThrow(/145 entries/);
    });
});
