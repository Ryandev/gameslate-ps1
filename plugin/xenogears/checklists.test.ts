import fs from 'node:fs';
import { CollectibleEntrySchema, evaluate, type CollectibleEntry, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    openXgDiscFs,
    parseXgStringTable,
    XG_DISC_DIRS,
    XG_RAM,
    XG_TITLE_FIELD_ID,
} from './addresses.js';
import {
    readXgDeathblowNames,
    XG_CHECKLISTS_FILE,
    XG_DEATHBLOW_COUNT,
    XG_DEATHBLOWS_KEY,
    XG_FIGHTERS,
    xgDeathblowRows,
} from './checklists.js';
import { XG_TRACKED } from './evidence.js';
import { xenogearsPack } from './pack.js';
import { seedXgFieldConsole } from './source.fixtures.js';
import { readXgRaw, xgState } from './source.js';
import { isXgChestItem, parseXgFieldRoom } from './walkmesh.js';

/* a made-up disc: record s's nth Deathblow is "S<s>-<n>" */
const made = Array.from({ length: 11 }, (_, s) => Array.from({ length: 14 }, (_, n) => `S${s}-${n + 1}`));
const rows = xgDeathblowRows(made);

function decode(psx: ReturnType<typeof seedXgFieldConsole>): GameState {
    const raw = readXgRaw(psx.memory);
    const state = raw && xgState(raw, 0, XG_TRACKED);
    if (!state) throw new Error('expected state');
    return state;
}
const learned = (state: GameState): string[] =>
    rows.filter(r => r.collectedBy && evaluate(r.collectedBy, state) === 'met').map(r => r.name);
const named = (row: CollectibleEntry | undefined, state: GameState) =>
    row?.revealWhen ? evaluate(row.revealWhen, state) : 'always';

describe("Xenogears' Deathblows checklist (design rule 12)", () => {
    it('XG-06: Deathblows Learned opens every Deathblow, from the file the extractor writes', () => {
        const set = xenogearsPack.catalogue.collectibles.find(c => c.counter === 'deathblowsLearned');
        expect(set?.localSource).toEqual({ file: XG_CHECKLISTS_FILE, key: XG_DEATHBLOWS_KEY });
        const counter = xenogearsPack.catalogue.counters.find(c => c.id === 'deathblowsLearned');
        expect(counter?.max).toBe(rows.length);
        expect(rows).toHaveLength(76);
        for (const row of rows) expect(CollectibleEntrySchema.safeParse(row).success, row.id).toBe(true);
        expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
        expect(new Set(rows.map(r => JSON.stringify(r.collectedBy))).size).toBe(rows.length);
    });

    it('XG-06: ticks the first Deathblow by the top bit and the last by the lowest one used', () => {
        const psx = seedXgFieldConsole();
        const fei = (mask: number) => {
            psx.write(XG_RAM.deathblowsBase, 2, mask);
            psx.write(XG_RAM.deathblowsBase + 9 * XG_RAM.deathblowStride, 2, 0);
            return learned(decode(psx));
        };
        expect(fei(0x8000)).toEqual(['S0-1']);
        expect(fei(0x0100)).toEqual(['S0-8']);
        expect(fei(0x0080)).toEqual(['S0-9']);
        expect(fei(0x0008)).toEqual(['S0-13']);
        /* the three bits past his thirteenth are nobody's */
        expect(fei(0x0007)).toEqual([]);
        expect(decode(psx).counters?.['deathblowsLearned']).toBe(0);
    });

    it('XG-06: reads a fighter from the record that has joined, and counts what it ticks', () => {
        const psx = seedXgFieldConsole(); // Citan's later record and Emeralda's
        psx.write(XG_RAM.deathblowsBase + 2 * XG_RAM.deathblowStride, 2, 0xffff);
        psx.write(XG_RAM.deathblowsBase + 10 * XG_RAM.deathblowStride, 2, 0x8000);
        psx.write(XG_RAM.deathblowsBase + 5 * XG_RAM.deathblowStride, 2, 0xffff); // Rico, not met
        const later = decode(psx);
        expect(learned(later).filter(n => n.startsWith('S2-'))).toHaveLength(6);
        expect(learned(later).filter(n => n.startsWith('S6-'))).toEqual(['S6-1']);
        expect(learned(later).filter(n => n.startsWith('S5-'))).toEqual([]);
        expect(later.counters?.['deathblowsLearned']).toBe(learned(later).length);

        const bits = (1 << 0) | (1 << 2);
        psx.write(XG_RAM.partyMemberBits, 2, bits);
        psx.write(XG_RAM.currentParty + 1, 1, 2);
        psx.write(XG_RAM.currentParty + 2, 1, 0xff);
        expect(learned(decode(psx)).filter(n => n.startsWith('S2-'))).toHaveLength(11);
    });

    it('XG-06: with both of a fighter’s records joined, reads the later one', () => {
        const psx = seedXgFieldConsole();
        psx.write(XG_RAM.partyMemberBits, 2, (1 << 0) | (1 << 2) | (1 << 9));
        psx.write(XG_RAM.deathblowsBase + 2 * XG_RAM.deathblowStride, 2, 0x8000);
        psx.write(XG_RAM.deathblowsBase + 9 * XG_RAM.deathblowStride, 2, 0xe000);
        expect(learned(decode(psx)).filter(n => n.startsWith('S2-'))).toEqual(['S2-1', 'S2-2', 'S2-3']);
    });

    it('XG-06: names a fighter’s Deathblows only once they have joined', () => {
        const psx = seedXgFieldConsole();
        const state = decode(psx);
        const row = (who: string) => rows.find(r => r.locationName === who);
        expect(named(row('Fei'), state)).toBe('met');
        expect(named(row('Emeralda'), state)).toBe('met');
        expect(named(row('Rico'), state)).toBe('unmet');
    });

    it('XG-06: throws rather than list a Deathblow the disc gives no name', () => {
        const short = made.map(n => n.slice(0, 9));
        expect(() => xgDeathblowRows(short)).toThrow(/Fei’s Deathblow 10/);
    });

    it('reads a string table whose header is its last index, the last name too', () => {
        /* three entries, header 2; the game's text: each byte is a character code */
        const table = new Uint8Array([2, 0, 0, 0, 10, 0, 12, 0, 14, 0, 0x26, 0, 0x27, 0, 0x28, 0]);
        expect(parseXgStringTable(table)).toHaveLength(3);
    });

    it('XG-08: an actor that gives no kind of item is no chest', () => {
        expect(isXgChestItem(0x0001)).toBe(true);
        expect(isXgChestItem(0x0463)).toBe(true);
        expect(isXgChestItem(0x7700)).toBe(false);
    });

    const cd1 = process.env['XG_CD1_ROM'] ?? '';
    it.skipIf(!cd1)('XG-06: the disc names every one, each fighter’s list ending where theirs does', () => {
        const fd = fs.openSync(cd1, 'r');
        try {
            const disc = openPsxDisc({
                name: cd1,
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const b = new Uint8Array(length);
                    return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
                },
            });
            if (!disc) throw new Error('failed to open XG_CD1_ROM');
            const xgFs = openXgDiscFs(disc);
            const names = readXgDeathblowNames(xgFs);
            expect(xgDeathblowRows(names)).toHaveLength(XG_DEATHBLOW_COUNT);
            for (const f of XG_FIGHTERS)
                for (const slot of f.slots) {
                    const real = (names[slot] ?? []).filter(n => n !== '' && n !== 'null');
                    expect(real, `${f.name} (${slot})`).toHaveLength(f.deathblows);
                }
            /* XG-08: the light-blue cubes leave no chest in any room */
            const items: number[] = [];
            for (let field = 0; field < 730; field++) {
                const bytes = field === XG_TITLE_FIELD_ID ? null : xgFs.readFile(XG_DISC_DIRS.field, 184 + field * 2);
                for (const c of (bytes && parseXgFieldRoom(field, bytes)?.chests) ?? [])
                    if (c.itemCode !== null) items.push(c.itemCode);
            }
            expect(items.length).toBeGreaterThan(100);
            expect(items.filter(i => i >= 0x500)).toEqual([]);
        } finally {
            fs.closeSync(fd);
        }
        /* not a budget: it reads every room of the disc */
    }, 300_000);
});
