import { describe, expect, it } from 'vitest';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { SOTN_SUBWEAPONS } from './items.js';
import { sotnPack } from './pack.js';

/* `SubweaponDef` (sotn-decomp `include/game.h`): the table before the weapons' in the US `DRA.BIN` */
const SUBWPN_DEFS_OFF = 0x04a00;
const SUBWPN_DEF_STRIDE = 0x14;
const ATTACK = 0x00;
const HEART_COST = 0x02;

const row = (label: string) => {
    const e = sotnPack.catalogue.reference?.find(s => s.id === 'how_to_play')?.entries.find(x => x.id === 'how_sub_weapons');
    return e?.rows?.find(r => r.label === label)?.detail;
};

describe('SOTN-103: what each sub-weapon does', () => {
    it('Ref lists all nine from the start, in the item cards’ words, and none tells of Richter’s Item Crash', () => {
        expect(SOTN_SUBWEAPONS).toHaveLength(9);
        for (const s of SOTN_SUBWEAPONS) {
            expect(row(s.label), s.id).toBe(s.summary);
            expect(s.summary, s.id).not.toMatch(/Item Crash|boomerang/i);
        }
    });

    /* the card shows for whoever holds the sub-weapon, and Richter's costs and throws differ */
    it('a card says whose throw it tells where Richter’s differs', () =>
        expect(SOTN_SUBWEAPONS.filter(s => /\b(Alucard|Richter)\b/.test(s.summary)).map(s => s.label)).toEqual(['Holy Water', 'Cross', 'Stopwatch', 'Agunea']));

    it.skipIf(!SOTN_ROM_PATH)('calls cheap and dear what the player’s disc does', () => {
        const dra = openSotnDiscFiles(SOTN_ROM_PATH ?? '')('DRA.BIN');
        const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
        const field = (id: number, at: number) => view.getInt16(SUBWPN_DEFS_OFF + id * SUBWPN_DEF_STRIDE + at, true);
        const byCost = [...SOTN_SUBWEAPONS].sort((a, b) => field(a.subWeaponId, HEART_COST) - field(b.subWeaponId, HEART_COST));
        const said = (words: RegExp) => SOTN_SUBWEAPONS.filter(s => words.test(s.summary)).map(s => s.label);
        expect(said(/cheapest/)).toEqual([byCost[0]?.label]);
        expect(said(/far more hearts than any other/)).toEqual([byCost.at(-1)?.label]);
        expect(said(/only the Cross costs more/)).toEqual([byCost.at(-2)?.label]);
        const [dagger, axe] = SOTN_SUBWEAPONS;
        expect(field(dagger?.subWeaponId ?? 0, ATTACK)).toBeLessThan(field(axe?.subWeaponId ?? 0, ATTACK));
    });
});
