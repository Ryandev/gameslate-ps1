import { describe, expect, it } from 'vitest';
import { createPsxCpu } from '../psx-cpu.js';
import { FFIV_BUILD, FFIV_FIGHT, FFIV_LINE, FFIV_MEMBER, FFIV_PROGRAM, ffivRam, FFIV_RUNNING, FFIV_SAVE } from './addresses.js';
import { openRom, ROM } from './disc.fixtures.js';

/*
 * The addresses held to the disc's own program: its helpers are run, on memory of our own, with the older console's
 * numbers, and must come to where the reader looks.
 */
const STACK = 0x801ff000;
const FIRST_BANK = 0;
const [WORK, WORK_TOO] = [0x7e, 0x7f];

function program() {
    const disc = openRom();
    const file = disc.findFile('SLUS_013.60');
    if (!file) throw new Error('no program on this disc');
    const cpu = createPsxCpu({ stackTop: STACK, hooks: new Map() });
    cpu.u8.set(disc.readRange(file.lba, file.size).subarray(FFIV_PROGRAM.header), cpu.at(FFIV_PROGRAM.base));
    return { disc, cpu };
}

describe('FF4-02: where the reader looks is where the game’s own program does', () => {
    it.runIf(ROM)('comes to the same address by the program’s own helper, in each bank', () => {
        const { disc, cpu } = program();
        expect(disc.buildId).toBe(FFIV_BUILD);
        const where = (bank: number, offset: number): number => {
            cpu.u8[cpu.at(FFIV_PROGRAM.bank)] = bank;
            return cpu.call(FFIV_PROGRAM.helper, [offset]) >>> 0;
        };
        const low = [...Object.values(FFIV_SAVE).filter(a => a >= FFIV_SAVE.from), FFIV_RUNNING.at, 0, 0x1fff];
        expect(low.length).toBeGreaterThan(12);
        for (const address of low) expect([address, where(FIRST_BANK, address)]).toEqual([address, ffivRam(address)]);
        for (const address of [0, FFIV_SAVE.party, FFIV_FIGHT.from, 0xffff]) expect(where(WORK, address)).toBe(ffivRam(address));
        for (const address of [0, 0x5c71, 0xffff]) expect(where(WORK_TOO, address)).toBe(ffivRam(0x10000 + address));
    });

    it.runIf(ROM)('says which part runs by what the parts themselves write', () => {
        const { disc } = program();
        const wordsOf = (path: string): Uint32Array => {
            const file = disc.findFile(path);
            if (!file) throw new Error(`no ${path}`);
            const bytes = disc.readRange(file.lba, file.size);
            return new Uint32Array(bytes.slice(0, bytes.length & ~3).buffer);
        };
        /* `li a0,n`: the bank is taken up a call or two before the place it is put in, and is a byte */
        const li = (n: number): number => 0x24040000 | n;
        const banks = (words: Uint32Array): number[] => [...words].flatMap((word, i) => (word === li(FFIV_RUNNING.at) ? [...words.subarray(i - 4, i)].filter(w => w >>> 16 === 0x2404).map(w => w & 0xffff).filter(n => n <= 0xff) : []));
        expect(banks(wordsOf('BATTLE.BIN'))).toEqual([FFIV_RUNNING.fight]);
        expect(banks(wordsOf('SLUS_013.60'))).toEqual([FFIV_RUNNING.scene]);
    });

    it.runIf(ROM)('has the menu’s order of the five as the program has it', () => {
        const file = openRom().findFile('BATTLE.BIN');
        if (!file) throw new Error('no BATTLE.BIN');
        const bytes = Buffer.from(openRom().readRange(file.lba, file.size));
        /* the table stands alone, between zeroes */
        expect(bytes.includes(Buffer.from([0, 0, ...FFIV_LINE, 0, 0]))).toBe(true);
        expect([...FFIV_LINE].sort()).toEqual([0, 1, 2, 3, 4]);
    });

    it('has the five side by side, each as wide as the game’s step', () => {
        expect(FFIV_SAVE.party + FFIV_MEMBER.count * FFIV_MEMBER.bytes).toBeLessThanOrEqual(FFIV_SAVE.events);
    });
});
