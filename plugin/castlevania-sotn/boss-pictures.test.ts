import { describe, expect, it } from 'vitest';
import { SOTN_LIB_PATH, SOTN_MONSTER_PATH } from './addresses.js';
import { handDouble } from './boss-pictures.fixtures.js';
import { readSotnStandingDouble, SOTN_DOUBLE_PATH, withoutAfterImages } from './boss-pictures.js';
import { openSotnDiscFiles } from './disc.fixtures.js';
import { readSotnEnemyList } from './enemies.js';
import { SOTN_BOSSES } from './live-enemies.js';
import { readSotnEnemyPicture, sotnEnemyPictureOutputs, type SotnPicture } from './pictures.js';

/* made-up colours: his cloth, an after-image's violet, and a dark both have */
const COLOURS: Record<string, readonly number[]> = {
    '.': [0, 0, 0, 0],
    C: [120, 80, 130, 255],
    v: [66, 24, 165, 255],
    d: [8, 0, 24, 255],
};

function drawn(...rows: string[]): SotnPicture {
    const cells = rows.flatMap(row => [...row]);
    return { width: rows[0]?.length ?? 0, height: rows.length, pixels: Uint8Array.from(cells.flatMap(c => COLOURS[c] ?? [])) };
}

const letters = ({ width, pixels }: SotnPicture): string[] => {
    const cells = Array.from({ length: pixels.length / 4 }, (_, i) => {
        const at = String([...pixels.subarray(i * 4, i * 4 + 4)]);
        return Object.keys(COLOURS).find(c => String(COLOURS[c]) === at) ?? '?';
    }).join('');
    return cells.match(new RegExp(`.{${width}}`, 'g')) ?? [];
};

describe('SOTN-24: the two bosses drawn so they can be told small', () => {
    it("draws the Doppleganger standing, from his fight's own sprite and colours", () => {
        const { width, height, pixels } = readSotnStandingDouble(handDouble());
        expect([width, height]).toEqual([4, 2]);
        const reds = Array.from({ length: 8 }, (_, i) => Math.round(((pixels[i * 4] ?? 0) * 31) / 255));
        expect(reds).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect([pixels[3], pixels[7]]).toEqual([0, 0xff]);
    });

    it('stops on a pointer out of the file and on an empty sprite', () => {
        const lost = handDouble();
        lost.set([0, 0, 0, 0], 0x30a78 + 0x13 * 4);
        expect(() => readSotnStandingDouble(lost)).toThrow(/pointer out of the file/);
        const empty = handDouble();
        empty.set([0, 0], 0x200);
        expect(() => readSotnStandingDouble(empty)).toThrow(/sprite is empty/);
    });

    it("takes the after-images away and keeps the dark inside the figure, not the dark behind it", () => {
        const page = drawn(
            'vd.vdCCv',
            'dvdvCdCv',
            'vdvdCddC',
            'vv.v.dd.',
            'vd.vvCC.',
            'C.......',
        );
        expect(letters(withoutAfterImages(page))).toEqual(['.CC.', 'CdC.', 'CddC', '.dd.', '.CC.']);
        expect(() => withoutAfterImages(drawn('vd', 'dv'))).toThrow(/all after-images/);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'from the retail disc: he stands taller than wide, Olrox is one figure, and no other page is touched',
        () => {
            const read = openSotnDiscFiles(romPath ?? '');
            const double = readSotnStandingDouble(read(SOTN_DOUBLE_PATH));
            expect(double.height).toBeGreaterThan(double.width * 1.5);
            const monster = read(SOTN_MONSTER_PATH);
            const list = readSotnEnemyList(read(SOTN_LIB_PATH));
            const page = readSotnEnemyPicture(monster, list.indexOf(SOTN_BOSSES.ENEMY_OLROX?.enemyId ?? -1));
            const olrox = withoutAfterImages(page);
            expect(page.width).toBeGreaterThan(page.height);
            /* his full height, from his head to his shoes, and less than half the row's width */
            expect(olrox.height).toBe(page.height);
            expect(olrox.width).toBeLessThan(page.width / 2);
            const ids = list.map((_, i) => String(i));
            const [plain, apart] = [new Map(), new Map([[0, double]])].map(m => sotnEnemyPictureOutputs(monster, ids, m));
            expect(apart?.slice(1)).toEqual(plain?.slice(1));
        },
        60_000,
    );
});
