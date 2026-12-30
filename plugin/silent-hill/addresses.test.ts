import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import { SH_CHARACTER, SH_RAM, SH_SAVE, SH_WORK } from './addresses.js';
import { CONSTANTS, OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';

const SPEC = path.resolve(import.meta.dirname, '../../tools/silent-hill-addresses.json');
const decomp = process.env.SH_DECOMP;
const clangInclude = process.env.CLANG_INCLUDE;

const specFor = (vars: { SH_DECOMP: string; CLANG_INCLUDE: string }) =>
    AddressSpecSchema.parse(expandEnv(JSON.parse(fs.readFileSync(SPEC, 'utf8')), vars));

/** Placeholder names in a symbol list (`D_800F83A4`) that don't lie at the address they name. */
export function movedPlaceholders(symbols: string): string[] {
    return [...symbols.matchAll(/^(?:D|func)_([0-9A-F]{8})\s*=\s*0x([0-9A-Fa-f]{8})/gm)]
        .filter(([, named, address]) => named?.toUpperCase() !== address?.toUpperCase())
        .map(m => m[0]);
}

describe('Silent Hill addresses', () => {
    it('reads the save block in play, never the copy the game keeps for a restart', () => {
        expect(SH_RAM.save).toBe(0x800bca34);
        expect(SH_RAM.save).toBeGreaterThanOrEqual(SH_RAM.gameWork + OFFSETS['s_GameWork.autosave'] + SH_SAVE.bytes);
    });

    it('SH1-08: reads no event the decomp has no name for but the one the spec lists', () => {
        expect(Object.keys(CONSTANTS).filter(name => /^EventFlag_\d+$/.test(name))).toEqual(['EventFlag_530']);
    });

    it('gives every value the decoder needs a place in the save block, clear of the others', () => {
        const spans = [
            [SH_SAVE.items, SH_SAVE.itemSlots * SH_SAVE.itemBytes],
            [SH_SAVE.map, 1],
            [SH_SAVE.room, 1],
            [SH_SAVE.sheet, 1],
            [SH_SAVE.weapon, 1],
            [SH_SAVE.toggles, 4],
            [SH_SAVE.sheets, 4],
            [SH_SAVE.eventFlags, 4 * SH_SAVE.eventFlagWords],
            [SH_SAVE.health, 4],
            [SH_SAVE.timesFinished, 1],
            [SH_SAVE.time, 4],
            [SH_SAVE.difficulty, 4],
        ].map(([from = NaN, bytes = NaN]) => ({ from, to: from + bytes }));
        for (const [i, span] of spans.entries()) {
            expect(span.from).toBeGreaterThanOrEqual(0);
            expect(span.to).toBeLessThanOrEqual(spans[i + 1]?.from ?? SH_SAVE.bytes);
        }
    });

    it('has room in the save for every story flag it reads', () => {
        const most = Math.max(...Object.entries(CONSTANTS).flatMap(([name, n]) => (name.startsWith('EventFlag_') ? [n] : [])));
        expect(most).toBeLessThan(32 * SH_SAVE.eventFlagWords);
    });

    it('reads the player and the six others in one piece, one behind the other', () => {
        expect(SH_WORK.player + SH_CHARACTER.bytes).toBeLessThanOrEqual(SH_WORK.others);
        expect(SH_WORK.others + SH_WORK.otherCount * SH_CHARACTER.bytes).toBe(SH_WORK.bytesRead);
    });

    it('tells a symbol list from another build by its placeholders', () => {
        expect(movedPlaceholders('D_800F394C = 0x800F394C;\ng_X = 0x80000000;')).toEqual([]);
        expect(movedPlaceholders('D_800F394C = 0x800F3950;')).toEqual(['D_800F394C = 0x800F3950']);
    });

    it.runIf(decomp !== undefined && clangInclude !== undefined)(
        "is what the decomp's own headers and symbol lists give today",
        () => {
            const root = decomp ?? '';
            const spec = specFor({ SH_DECOMP: root, CLANG_INCLUDE: clangInclude ?? '' });
            const read = (file: string): string => fs.readFileSync(path.join(root, file), 'utf8');
            const table = buildAddressTable(spec, {
                read,
                compile: source => {
                    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-probe-'));
                    try {
                        const probe = path.join(dir, 'probe.c');
                        fs.writeFileSync(probe, source);
                        return execFileSync(spec.clang.binary, [...spec.clang.args, '-S', '-o', '-', probe], { cwd: root, encoding: 'utf8' });
                    } finally {
                        fs.rmSync(dir, { recursive: true, force: true });
                    }
                },
            });
            expect(table.symbols).toEqual(SYMBOLS);
            expect(table.offsets).toEqual(OFFSETS);
            expect(table.sizes).toEqual(SIZES);
            expect(table.constants).toEqual(CONSTANTS);
            for (const file of spec.symbolFiles) expect(movedPlaceholders(read(file)), file).toEqual([]);
        },
    );
});
