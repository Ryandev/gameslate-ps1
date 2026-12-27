import { describe, expect, it } from 'vitest';
import { SOTN_LIB_PATH, SOTN_MONSTER_PATH } from './addresses.js';
import { openSotnDiscFiles } from './disc.fixtures.js';
import { readSotnEnemyList } from './enemies.js';
import { SOTN_FIGURES, sotnEnemyFigure } from './enemy-figure.js';
import { readSotnEnemyPicture, sotnEnemyPictureOutputs, type SotnPicture } from './pictures.js';

/* made-up colours: an enemy's (two of them, to tell parts apart), and a near-black glow's */
const COLOURS: Record<string, readonly number[]> = {
    '.': [0, 0, 0, 0],
    E: [200, 120, 40, 255],
    t: [90, 90, 240, 255],
    g: [33, 0, 0, 255],
};

function drawn(rows: readonly string[]): SotnPicture {
    const cells = rows.flatMap(row => [...row]);
    return { width: rows[0]?.length ?? 0, height: rows.length, pixels: Uint8Array.from(cells.flatMap(c => COLOURS[c] ?? [])) };
}

const letters = ({ width, pixels }: SotnPicture): string[] => {
    const cells = Array.from({ length: pixels.length / 4 }, (_, i) => {
        if (pixels[i * 4 + 3] === 0) return '.';
        const at = String([...pixels.subarray(i * 4, i * 4 + 4)]);
        return Object.keys(COLOURS).find(c => String(COLOURS[c]) === at) ?? '?';
    }).join('');
    return cells.match(new RegExp(`.{${width}}`, 'g')) ?? [];
};

/* a body six wide and tall, with `beside` drawn on its first rows after a clear gap */
const BODY = 6;
const withPart = (gap: number, beside: readonly string[]): string[] =>
    Array.from({ length: BODY }, (_, y) => 'E'.repeat(BODY) + '.'.repeat(gap) + (beside[y] ?? '.'.repeat(beside[0]?.length ?? 0)));

describe("SOTN-152: an enemy's picture is its own body", () => {
    const body = withPart(0, ['']);

    it('leaves out a thrown thing apart from it, and keeps the same thing near it', () => {
        expect(letters(sotnEnemyFigure(drawn(withPart(4, ['tt', 'tt']))))).toEqual(body);
        const flail = withPart(3, ['tt', 'tt']);
        expect(letters(sotnEnemyFigure(drawn(flail)))).toEqual(flail);
    });

    it('keeps a part near one that is near it, as a loose head on loose neck bones', () => {
        const neck = withPart(3, ['t...tt']);
        expect(letters(sotnEnemyFigure(drawn(neck)))).toEqual(neck);
    });

    it('keeps a second body however far, from a quarter of the first', () => {
        const two = withPart(9, ['ttt', 'ttt', 'ttt']);
        expect(letters(sotnEnemyFigure(drawn(two)))).toEqual(two);
        expect(letters(sotnEnemyFigure(drawn(withPart(9, ['ttt', 'ttt', 'tt.']))))).toEqual(body);
    });

    it('keeps a thrown thing where the enemy would be drawn no larger without it, but never a stray dot', () => {
        /* 6 wide, 12 tall: something beside it leaves the longer side as it was */
        const tall = (beside: string) =>
            Array.from({ length: BODY * 2 }, (_, y) => `${'E'.repeat(BODY)}....${y === 0 ? beside : '..'}`);
        expect(letters(sotnEnemyFigure(drawn(tall('tt'))))).toEqual(tall('tt'));
        expect(letters(sotnEnemyFigure(drawn(tall('t.'))))).toEqual([...body, ...body]);
        /* the dot goes from a picture that keeps the thrown thing */
        const both = tall('tt').map((row, y) => (y === 11 ? `${row}....t` : `${row}.....`));
        expect(letters(sotnEnemyFigure(drawn(both)))).toEqual(tall('tt'));
    });

    it('draws an enemy the rule does not fit as its entry says', () => {
        const shards = withPart(1, ['tttt', 'tttt', 'tttt']);
        expect(letters(sotnEnemyFigure(drawn(shards)))).toEqual(shards);
        expect(letters(sotnEnemyFigure(drawn(shards), 'body'))).toEqual(body);
        const floating = withPart(5, ['tt']);
        expect(letters(sotnEnemyFigure(drawn(floating), 'every-part'))).toEqual(floating);
        const lit = ['ggggggg..t', 'ggEEEgg...', 'ggEgEgg...', 'ggEEEgg...', 'ggggggg...'];
        expect(letters(sotnEnemyFigure(drawn(lit), 'body-without-glow'))).toEqual(['EEE', 'EgE', 'EEE']);
        expect(() => sotnEnemyFigure(drawn(['gg']), 'body-without-glow')).toThrow(/all glow/);
        expect(() => sotnEnemyFigure(drawn(['..']))).toThrow(/shows nothing/);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'from the retail disc: every listed enemy is in the Enemy List, no picture is larger, and none loses its body',
        () => {
            const read = openSotnDiscFiles(romPath ?? '');
            const monster = read(SOTN_MONSTER_PATH);
            const list = readSotnEnemyList(read(SOTN_LIB_PATH));
            expect([...SOTN_FIGURES.keys()].filter(id => !list.includes(id))).toEqual([]);
            const opaque = ({ pixels }: SotnPicture) => pixels.filter((a, i) => i % 4 === 3 && a !== 0).length;
            const longer = ({ width, height }: SotnPicture) => Math.max(width, height);
            const pages = list.map((enemyId, index) => {
                const page = readSotnEnemyPicture(monster, index);
                const figure = SOTN_FIGURES.get(enemyId);
                return { enemyId, figure, page, cut: sotnEnemyFigure(page, figure) };
            });
            expect(pages.filter(({ page, cut }) => longer(cut) > longer(page))).toEqual([]);
            /* by the rule alone, what goes is small beside what stays */
            const ruled = pages.filter(p => p.figure === undefined);
            expect(ruled.filter(({ page, cut }) => opaque(cut) < opaque(page) * 0.7).map(p => p.enemyId)).toEqual([]);
            /* and every entry of the table draws something the rule wouldn't */
            const listed = pages.filter(p => p.figure !== undefined);
            const asRuled = listed.filter(({ page, cut }) => opaque(sotnEnemyFigure(page)) === opaque(cut));
            expect(asRuled.map(p => p.enemyId)).toEqual([]);
            /* the asset draws them so */
            const outputs = sotnEnemyPictureOutputs(
                monster,
                list.map((_, i) => String(i)),
                undefined,
                new Map(pages.flatMap(({ figure }, i) => (figure === undefined ? [] : [[i, figure] as const]))),
            );
            const sizes = outputs.map(o => (o.kind === 'image' ? [o.width, o.height] : []));
            expect(sizes).toEqual(pages.map(({ cut }) => [cut.width, cut.height]));
        },
        60_000,
    );
});
