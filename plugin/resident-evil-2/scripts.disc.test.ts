import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import { RE2_ROOM_HEADER_BYTES, re2ScriptParts, re2ScriptsIn } from './scripts.js';

const END = 0x01;

describe.runIf(DISCS.length > 0)("Resident Evil 2: the scripts of the player's own discs", () => {
    it('RE2-16: every script ends exactly where the next one begins, with the step that ends it', () => {
        const wrong: string[] = [];
        let read = 0;
        for (const at of DISCS) {
            const disc = openPsxDisc(fileAt(at));
            if (!disc) throw new Error('not a disc');
            const files = ['PL0/RDT', 'PL1/RDT'].flatMap(folder => disc.listDir(folder)).filter(f => /^ROOM.*\.RDT/i.test(f.name));
            expect(files.length).toBeGreaterThan(0);
            for (const { name, lba, size } of files) {
                const parts = re2ScriptParts(new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES)), size);
                parts.forEach(({ from, to }, k) => {
                    const scripts = re2ScriptsIn(new Bytes(disc.readRange(lba, to - from, from)));
                    scripts.forEach(({ end, lastStep }, i) => {
                        read++;
                        const next = scripts[i + 1]?.from ?? end;
                        if (end !== next || lastStep !== END) wrong.push(`${name} part ${k} script ${i}: ends at ${end} on ${lastStep}, the next begins at ${next}`);
                    });
                });
            }
        }
        expect(wrong).toEqual([]);
        expect(read).toBeGreaterThan(DISCS.length);
    });
});
