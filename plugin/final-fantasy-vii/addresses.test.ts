import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import { FF7_ALL_BANKS, FF7_ENTITY, FF7_MARKS, FF7_RAM, FF7_SAVE } from './addresses.js';
import { CONSTANTS, OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';

const SPEC = path.resolve(import.meta.dirname, '../../tools/ff7-addresses.json');
const decomp = process.env.FF7_DECOMP;
const clangInclude = process.env.CLANG_INCLUDE;

const specFor = (vars: { FF7_DECOMP: string; CLANG_INCLUDE: string }) =>
    AddressSpecSchema.parse(expandEnv(JSON.parse(fs.readFileSync(SPEC, 'utf8')), vars));

/** Placeholder names in a symbol list (`D_800F83A4`) that don't lie at the address they name. */
export function movedPlaceholders(symbols: string): string[] {
    return [...symbols.matchAll(/^(?:D|func)_([0-9A-F]{8})\s*=\s*0x([0-9A-Fa-f]{8})/gm)]
        .filter(([, named, address]) => named?.toUpperCase() !== address?.toUpperCase())
        .map(m => m[0]);
}

describe('Final Fantasy VII addresses', () => {
    it('gives every value the decoder needs a place in the save block, clear of the others', () => {
        const spans = [
            [FF7_SAVE.characters, FF7_SAVE.characterCount * FF7_SAVE.characterBytes],
            [FF7_SAVE.party, FF7_SAVE.partySlots],
            [FF7_SAVE.items, 2 * FF7_SAVE.itemSlots],
            [FF7_SAVE.materia, 4 * FF7_SAVE.materiaSlots],
            [FF7_SAVE.gil, 4],
            [FF7_SAVE.seconds, 4],
            [FF7_RAM.frameTick - FF7_RAM.save, 4],
            [FF7_SAVE.story, 2],
            [FF7_SAVE.keyItems, FF7_SAVE.keyItemBytes],
            [FF7_ALL_BANKS.from + FF7_MARKS.planeGone.index, 1],
            [FF7_SAVE.disc, 1],
            [FF7_SAVE.ground, 1],
            [FF7_SAVE.joined, 2],
        ].map(([from = NaN, bytes = NaN]) => ({ from, to: from + bytes }));
        for (const [i, span] of spans.entries()) {
            expect(span.from).toBeGreaterThanOrEqual(0);
            expect(span.to).toBeLessThanOrEqual(spans[i + 1]?.from ?? FF7_SAVE.bytes);
        }
    });

    it('reads no more people than lie before the next thing the game keeps', () => {
        expect(FF7_RAM.fieldEntities + FF7_ENTITY.most * FF7_ENTITY.bytes).toBeLessThanOrEqual(0x80075e24);
    });

    it('tells a symbol list from another build by its placeholders', () => {
        expect(movedPlaceholders('D_800F394C = 0x800F394C;\ng_X = 0x80000000;')).toEqual([]);
        expect(movedPlaceholders('D_800F394C = 0x800F3950;')).toEqual(['D_800F394C = 0x800F3950']);
    });

    it.runIf(decomp !== undefined && clangInclude !== undefined)(
        "is what the decomp's own headers and symbol lists give today",
        () => {
            const root = decomp ?? '';
            const spec = specFor({ FF7_DECOMP: root, CLANG_INCLUDE: clangInclude ?? '' });
            const read = (file: string): string => fs.readFileSync(path.join(root, file), 'utf8');
            const table = buildAddressTable(spec, {
                read,
                compile: source => {
                    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff7-probe-'));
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
