import { CollectibleEntrySchema, evaluate, type CollectibleEntry, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    CT_CHECKLISTS_FILE,
    CT_CHESTS_KEY,
    CT_CHESTS_SET,
    CT_DUAL_PAIRS,
    CT_TECHS_KEY,
    CT_TECHS_SET,
    CT_TECH_COUNT,
    CT_TRIPLE_TRIOS,
    ctChecklistsFile,
} from './checklists.js';
import { CT_CHARACTERS } from './items.js';
import { ctPack } from './pack.js';
import type { CtChestPinSpec } from './terrain.js';

/* a made-up disc: Tech n is "T<n>"; two rooms of one house and one of the canyon hold chests */
const chest = (mapId: number, chestIndex: number, contents: string): CtChestPinSpec => ({
    chestIndex, mapId, tileX: 1, tileY: 1, contents,
});
const chestsByMap = new Map<number, CtChestPinSpec[]>([
    [0x001, [chest(1, 0, 'Tonic')]],
    [0x002, [chest(2, 9, '300 G')]],
    [0x070, [chest(0x70, 248, 'PowerGlove')]],
]);
const names = ['', ...Array.from({ length: CT_TECH_COUNT }, (_, i) => `T${i + 1}`)];
const lists = ctChecklistsFile({ techNames: names, chestsByMap });
const techs = lists[CT_TECHS_KEY] ?? [];
const chests = lists[CT_CHESTS_KEY] ?? [];

function rowNamed(rows: readonly CollectibleEntry[], name: string): CollectibleEntry {
    const row = rows.find(r => r.name === name);
    if (!row) throw new Error(`no row ${name}`);
    return row;
}

function stateWith(sets: Record<string, Record<number, number>>, inventory: string[] = []): GameState {
    const bytes = (set: string) =>
        Array.from({ length: 37 }, (_, i) => sets[set]?.[i] ?? 0);
    return {
        phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'cronos-house',
        position: null, objectives: {}, flags: {}, counters: {}, inventory,
        flagSets: { [CT_TECHS_SET]: bytes(CT_TECHS_SET), [CT_CHESTS_SET]: bytes(CT_CHESTS_SET) },
    };
}
const collected = (row: CollectibleEntry, s: GameState) =>
    row.collectedBy ? evaluate(row.collectedBy, s) : 'untracked';
const named = (row: CollectibleEntry, s: GameState) =>
    row.revealWhen ? evaluate(row.revealWhen, s) : 'always';

describe("Chrono Trigger's checklists (design rule 12)", () => {
    it('CT-06, CT-07: each count opens its own list from the file the extractor writes', () => {
        const opens = ctPack.catalogue.collectibles
            .filter(set => set.localSource)
            .map(set => [set.counter, set.localSource?.file, set.localSource?.key]);
        expect(opens).toEqual([
            ['techsLearned', CT_CHECKLISTS_FILE, CT_TECHS_KEY],
            ['chestsOpened', CT_CHECKLISTS_FILE, CT_CHESTS_KEY],
        ]);
        expect(techs).toHaveLength(116);
        expect(ctPack.catalogue.counters.find(c => c.id === 'techsLearned')?.max).toBe(116);
        for (const row of [...techs, ...chests])
            expect(CollectibleEntrySchema.safeParse(row).success, row.id).toBe(true);
        expect(new Set([...techs, ...chests].map(r => r.id)).size).toBe(techs.length + chests.length);
    });

    it('CT-06: every Tech has a bit of its own, all 116 inside the 37 bytes', () => {
        const bits = techs.map(r => JSON.stringify(r.collectedBy));
        expect(new Set(bits).size).toBe(116);
        const all = stateWith({
            [CT_TECHS_SET]: Object.fromEntries(
                Array.from({ length: 37 }, (_, i) => [i, i < 7 ? 0xff : i < 22 ? 0xe0 : 0x80]),
            ),
        });
        expect(techs.filter(r => collected(r, all) !== 'met')).toEqual([]);
    });

    it.each([
        /* name, byte, bit: the first and last of each kind */
        ['T1', 0, 0x80],
        ['T8', 0, 0x01],
        ['T56', 6, 0x01],
        ['T57', 7, 0x80],
        ['T59', 7, 0x20],
        ['T101', 21, 0x20],
        ['T102', 22, 0x80],
        ['T116', 36, 0x80],
    ])('CT-06: %s is byte %i, bit %i', (name, byte, mask) => {
        const row = rowNamed(techs, name);
        expect(collected(row, stateWith({ [CT_TECHS_SET]: { [byte]: mask } }))).toBe('met');
        expect(collected(row, stateWith({ [CT_TECHS_SET]: { [byte]: 0xff & ~mask } }))).toBe('unmet');
    });

    it('CT-06: names a Tech only once everyone it takes has joined, and a rock’s once it’s held', () => {
        const state = (...ids: string[]) => stateWith({}, ids);
        const single = rowNamed(techs, 'T49'); // Magus's first
        expect(named(single, state('char_crono'))).toBe('unmet');
        expect(named(single, state('char_magus'))).toBe('met');
        const dual = rowNamed(techs, 'T57'); // Crono and Marle
        expect(named(dual, state('char_crono'))).toBe('unmet');
        expect(named(dual, state('char_crono', 'char_marle'))).toBe('met');
        const rock = rowNamed(techs, 'T112'); // Marle, Lucca, Magus and the Black Rock
        expect(named(rock, state('char_marle', 'char_lucca', 'char_magus'))).toBe('unmet');
        expect(named(rock, state('char_marle', 'char_lucca', 'char_magus', 'rock_black'))).toBe('met');
        expect(rock.where).toBe(
            'Needs Marle, Lucca and Magus in the party, one of them wearing the Black Rock.',
        );
    });

    it('CT-06: a rock’s Tech takes the three the pack’s own Ref gives it', () => {
        const id = (c: number) => CT_CHARACTERS.find(h => h.charIndex === c)?.id;
        const ref = ctPack.catalogue.reference?.find(r => r.id === 'rock_triple_techs')?.entries;
        expect(ref).toHaveLength(5);
        expect(CT_TRIPLE_TRIOS.filter(t => t.rock).map(t => [t.rock, ...t.who.map(id)])).toEqual(
            ref?.map(e => e.needs),
        );
        expect(new Set(CT_DUAL_PAIRS.map(p => p.join())).size).toBe(15);
    });

    it('CT-06: each pair and trio is the one the TECH screens head that byte with', () => {
        const who = (n: number) => rowNamed(techs, `T${n}`).where?.replace(/^Needs (.*?) in the party.*$/, '$1');
        expect(Array.from({ length: 15 }, (_, p) => who(57 + p * 3))).toEqual([
            'Crono and Marle', 'Crono and Lucca', 'Crono and Robo', 'Crono and Frog', 'Crono and Ayla',
            'Marle and Lucca', 'Marle and Robo', 'Marle and Frog', 'Marle and Ayla', 'Lucca and Robo',
            'Lucca and Ayla', 'Robo and Frog', 'Robo and Ayla', 'Frog and Ayla', 'Lucca and Frog',
        ]);
        expect(Array.from({ length: 10 }, (_, t) => who(102 + t))).toEqual([
            'Crono, Marle and Lucca', 'Crono, Marle and Robo', 'Crono, Marle and Frog', 'Crono, Marle and Ayla',
            'Crono, Lucca and Robo', 'Crono, Lucca and Frog', 'Crono, Lucca and Ayla', 'Crono, Robo and Frog',
            'Crono, Robo and Ayla', 'Crono, Frog and Ayla',
        ]);
    });

    it('CT-07: lists a chest by its place, and names what it holds once it is open, not once another there is', () => {
        const tonic = rowNamed(chests, 'Tonic');
        expect(tonic).toMatchObject({ locationId: 'cronos-house' });
        const other = stateWith({ [CT_CHESTS_SET]: { 1: 0x02 } }); // chest 9, upstairs
        expect(collected(rowNamed(chests, '300 G'), other)).toBe('met');
        expect(collected(tonic, other)).toBe('unmet');
        expect(named(tonic, other)).toBe('unmet');
        expect(named(rowNamed(chests, '300 G'), other)).toBe('met');
        const canyon = rowNamed(chests, 'PowerGlove');
        expect(named(canyon, other)).toBe('unmet');
        expect(collected(canyon, stateWith({ [CT_CHESTS_SET]: { 31: 0x01 } }))).toBe('met');
        expect(ctPack.catalogue.collectibles.find(c => c.counter === 'chestsOpened')?.rows).toBe('left');
        const unnamed = new Map([[1, [{ chestIndex: 5, mapId: 1, tileX: 1, tileY: 1, contents: null }]]]);
        expect(ctChecklistsFile({ techNames: names, chestsByMap: unnamed })[CT_CHESTS_KEY]?.map(r => r.name)).toEqual(['Treasure chest']);
    });
});
