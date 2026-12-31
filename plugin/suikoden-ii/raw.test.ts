import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { SUIKODEN2_FIELD, SUIKODEN2_RAM, SUIKODEN2_ROOT, SUIKODEN2_SAVE, SUIKODEN2_VIEW } from './addresses.js';
import { readSuikoden2Raw } from './raw.js';

/* A console with made-up values in it. Values that could be read from two places differ between them. */
const [FIELD, VIEW] = [0x80190000, 0x80191000];
const recordAt = (who: number): number => SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.records + who * SUIKODEN2_SAVE.recordBytes;
function seed(mode = 1) {
    const psx = consolePsx('test');
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => psx.write(SUIKODEN2_SAVE.from + offset, size, value);
    psx.writeU32(SUIKODEN2_RAM.root, SUIKODEN2_ROOT);
    psx.writeU32(SUIKODEN2_RAM.mode, mode);
    psx.writeU32(SUIKODEN2_RAM.tick, 30);
    psx.writeU32(SUIKODEN2_RAM.field, FIELD);
    psx.writeBytes(FIELD, Uint8Array.from([0, 1, 4, 1]));
    psx.writeU32(FIELD + SUIKODEN2_FIELD.view, VIEW);
    psx.write(VIEW + SUIKODEN2_VIEW.x, 2, 40);
    psx.write(VIEW + SUIKODEN2_VIEW.y, 2, 22);
    /* where he came in, which isn't where he is */
    save(SUIKODEN2_SAVE.cameIn, 2, 100);
    save(SUIKODEN2_SAVE.potch, 4, 123_456);
    for (const [i, n] of [2, 3, 4].entries()) save(SUIKODEN2_SAVE.playtime + 2 * i, 2, n);
    /* the hero, nobody, and one more, whose records are told of without the gap */
    for (const [i, who] of [1, 0, 22].entries()) save(SUIKODEN2_SAVE.party + i, 1, who);
    for (const [i, who] of [1, 22].entries()) {
        psx.writeU32(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.recordsOfParty + 4 * i, recordAt(who));
        psx.write(recordAt(who), 2, 10 + who);
        psx.write(recordAt(who) + 4, 2, 300 + who);
        psx.write(recordAt(who) + 6, 2, 400 + who);
    }
    return psx;
}

describe('SUIKO2-07: one sample of the running game is whole, or there is none', () => {
    it('reads the place, the hero in it, the party, the money and the time', () => {
        expect(readSuikoden2Raw(seed().memory)).toEqual({
            mode: 1, zone: 1, area: 4, screen: 1, hero: { x: 40, y: 22 }, potch: 123_456, seconds: 2 * 3600 + 3 * 60 + 4,
            party: [{ who: 1, level: 11, hp: 301, maxHp: 401 }, null, { who: 22, level: 32, hp: 322, maxHp: 422 }, null, null, null],
        });
    });

    it('is the title while that runs, and has no spot for the hero while a place isn’t walked', () => {
        expect(readSuikoden2Raw(seed(8).memory)).toBe('title');
        expect(readSuikoden2Raw(seed(2).memory)).toMatchObject({ mode: 2, hero: null });
    });

    it('is nothing before the program has set itself up, with a party its records don’t bear out, or with none', () => {
        const without = (change: (psx: ReturnType<typeof seed>) => void) => {
            const psx = seed();
            change(psx);
            return readSuikoden2Raw(psx.memory);
        };
        expect(without(psx => psx.writeU32(SUIKODEN2_RAM.root, 0))).toBeNull();
        expect(without(psx => psx.writeU32(SUIKODEN2_RAM.field, 0))).toBeNull();
        expect(without(psx => psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party + 1, 1, 5))).toBeNull();
        expect(without(psx => psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party + 1, 1, 200))).toBeNull();
        expect(without(psx => psx.writeBytes(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party, new Uint8Array(6)))).toBeNull();
    });

    it('is nothing when any read of it fails', () => {
        const { reads, survivors } = readsThatDontAbort(seed().memory, readSuikoden2Raw);
        expect(reads).toEqual(expect.arrayContaining([SUIKODEN2_RAM.mode, SUIKODEN2_SAVE.from, FIELD, VIEW]));
        expect(survivors).toEqual([]);
    });
});
