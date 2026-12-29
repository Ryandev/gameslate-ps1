import { createEvaluationContext, evaluate, guardNotNull, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { CT_DISC_OFFSETS } from './addresses.js';
import { CT_BOSS_KINDS } from './battle.js';
import { ctEnemyNotes, readCtFoeKinds, type CtFoeKind } from './enemies.js';
import { CT_ENEMY_TIPS } from './foe-tips.js';
import { CT_FOE_PLACES, CT_FOE_RECORDS, ctFoeKey } from './foes.js';
import { ctPack } from './pack.js';
import { CT_SCRIPT_FLAGS_SET } from './pickups.js';
import { CT_FIELD_LOCATIONS } from './places.js';
import { findCtFoeKinds } from './scripts.js';

const LAVOS = 0xec;
const YAKRA = 0x90;
const [CATHEDRAL_ROOM, LAST_CLIMB] = [0x0c6, 0x145];

/** A room's script with one object, which loads each of `kinds` and ends. */
function scriptLoading(...kinds: number[]): Uint8Array {
    const code = kinds.flatMap(k => [0x83, k, 0]);
    const entries = Array.from({ length: 16 }, () => [32, 0]).flat();
    return Uint8Array.from([1, ...entries, ...code, 0x00]);
}

const foe = (kind: number, name: string, over: Partial<CtFoeKind> = {}): CtFoeKind => ({ kind, name, hp: 10, level: 3, elements: [4, 4, 4, 4], ...over });

const state = (storyline: number, flags: number[] = []): GameState => {
    const bytes = Array.from({ length: 512 }, () => 0);
    for (const f of flags) bytes[f >>> 3] = (bytes[f >>> 3] ?? 0) | (1 << (f & 7));
    return { counters: { storyline }, flagSets: { [CT_SCRIPT_FLAGS_SET]: bytes } } as unknown as GameState;
};

describe('CT-28: the enemies’ cards', () => {
    it('reads health, level and the four elements from a record, and names one after another', () => {
        const table = new Uint8Array(CT_DISC_OFFSETS.romFoeCount * CT_DISC_OFFSETS.romFoeBytes);
        table.set([0x2c, 0x01, 7], CT_DISC_OFFSETS.romFoeBytes);
        table.set([2, 0, 0x84, 8], CT_DISC_OFFSETS.romFoeBytes + 16);
        /* "Ab", then "C&d", as the disc spells them */
        const names = Uint8Array.from([0x80, 0x9b, 0, 0x82, 0xc4, 0x9d, 0]);
        const [first, second, third] = readCtFoeKinds(table, names);
        expect([first?.name, second?.name, third?.name]).toEqual(['Ab', 'C-d', '']);
        expect(second).toMatchObject({ kind: 1, hp: 300, level: 7, elements: [2, 0, 0x84, 8] });
        guardNotNull(second, 'no second');
        const kinds = [foe(0, ''), second];
        const { actors } = ctEnemyNotes(kinds, m => (m === CATHEDRAL_ROOM ? scriptLoading(0, 1) : new Uint8Array()));
        expect(Object.keys(actors)).toEqual([ctFoeKey(1)]);
        expect(actors[ctFoeKey(1)]).toMatchObject({ hp: 300, weakTo: ['Lightning'], immuneTo: ['Shadow'], absorbs: ['Water'], resists: ['Fire'] });
    });

    it('finds every kind a room loads', () => {
        expect(findCtFoeKinds(scriptLoading(3, 9, 3))).toEqual([3, 9]);
        expect(findCtFoeKinds(new Uint8Array())).toEqual([]);
    });

    it('lists a foe once, under the first place it lives in, and tells two of a name apart', () => {
        const kinds = [foe(0, 'Imp', { level: 2 }), foe(1, 'Imp', { level: 9 })];
        const { actors } = ctEnemyNotes(kinds, m => (m === CATHEDRAL_ROOM ? scriptLoading(0) : m === LAST_CLIMB ? scriptLoading(0, 1) : new Uint8Array()));
        expect(Object.values(actors).map(a => [a.name, a.where])).toEqual([
            ['Imp, level 2', ['Manoria Cathedral']],
            ['Imp, level 9', ['The Black Omen']],
        ]);
    });
});

describe('CT-29: when an enemy is named', () => {
    const met = (kind: number, s: GameState) => {
        const record = CT_FOE_RECORDS.get(kind);
        guardNotNull(record, `no record of ${kind}`);
        return evaluate(record, s, createEvaluationContext(ctPack.catalogue, s));
    };

    it('has a record of its own for every boss but the last', () => {
        expect([...CT_BOSS_KINDS].filter(k => !CT_FOE_RECORDS.has(k))).toEqual([LAVOS]);
    });

    it('names a boss only from the moment its fight is won', () => {
        expect(met(YAKRA, state(0x1a))).toBe('unmet');
        expect(met(YAKRA, state(0x1b))).toBe('met');
        const [MOTHER_BRAIN, HER_FLAG] = [0xbe, 315 * 8 + 4];
        expect(met(MOTHER_BRAIN, state(0xd4))).toBe('unmet');
        expect(met(MOTHER_BRAIN, state(0xd4, [HER_FLAG]))).toBe('met');
    });

    it('starts with nobody named, and has a place that exists for every row', () => {
        const all = [...CT_FOE_RECORDS.values(), ...CT_FOE_PLACES.map(p => p.doneWhen)];
        expect(all.filter(c => evaluate(c, state(0), createEvaluationContext(ctPack.catalogue, state(0))) !== 'unmet')).toEqual([]);
        for (const p of CT_FOE_PLACES) expect(CT_FIELD_LOCATIONS.some(l => l.id === p.placeId), p.placeId).toBe(true);
    });
});

describe('CT-30: how to beat the bosses', () => {
    it('is told of the ones who need telling, and fits a card', () => {
        for (const [kind, { name, tip }] of CT_ENEMY_TIPS) {
            expect(CT_FOE_RECORDS.has(kind), name).toBe(true);
            expect(tip.length, name).toBeLessThan(150);
            expect(tip, name).not.toMatch(/\d|\bHP\b/);
        }
    });

    it('names nothing still ahead: the card is open during the fight', () => {
        for (const { name, tip } of CT_ENEMY_TIPS.values())
            expect(tip, name).not.toMatch(/Lavos|Zeal|Janus|Schala|prophet|Robo|Ayla|Frog|Glenn|Epoch|Black Omen|Reptite|Ocean Palace/i);
    });
});
