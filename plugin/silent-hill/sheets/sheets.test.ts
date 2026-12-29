import { guardNotNull, isValidAssetOutput, type InputFile } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../../psx-iso.js';
import { findShFile, listShFiles, readShFile } from './disc-files.js';
import { readShSheets, shMarksDrawn } from './marks.js';
import { buildShSheetPart, openShSheets, shSheetParts } from './pictures.js';
import { numberAt, readShProgram, shiftAt, shProgram, unscrambleShProgram, wideAt } from './program.js';
import { li, LISTED_FILES, lui, MADE_UP_SHEETS, madeUpDisc, madeUpFiles, ori, programBytes, scrambled, sra, word } from './sheets.fixtures.js';

const opened = (file: InputFile): PsxDisc => {
    const disc = openPsxDisc(file);
    guardNotNull(disc, 'the made-up disc opens');
    return disc;
};
const withFile = (number: number, change: object): PsxDisc =>
    opened(madeUpDisc(madeUpFiles(programBytes(MADE_UP_SHEETS)).map(f => (f.number === number ? { ...f, ...change } : f))));
const made = shProgram([{ address: 0x80024b60, bytes: programBytes(MADE_UP_SHEETS) }]);
const pixel = (output: ReturnType<typeof buildShSheetPart>[number] | undefined, x: number, y: number): number[] => {
    if (output?.kind !== 'image') throw new Error('not a picture');
    return [...output.pixels.slice((y * output.width + x) * 4, (y * output.width + x) * 4 + 4)];
};

describe("the disc's own list of files", () => {
    it('names every file, with its folder, kind, place and length', () => {
        const files = listShFiles(opened(madeUpDisc()));
        expect(files).toHaveLength(LISTED_FILES);
        const [program, sheet] = [findShFile(files, '1ST/BODYPROG.BIN'), findShFile(files, 'TIM/MP_ONE.TIM')];
        expect(program).toMatchObject({ number: 3, bytes: 0x8b000 });
        expect(sheet).toMatchObject({ number: 4, sector: program.sector + 0x8b000 / 2048, bytes: 603 * 256 });
    });

    it('reads one file, and says plainly which is missing', () => {
        const disc = opened(madeUpDisc());
        expect([...readShFile(disc, findShFile(listShFiles(disc), 'TIM/MR_ONE.TIM')).subarray(0, 8)]).toEqual([0x10, 0, 0, 0, 8, 0, 0, 0]);
        expect(() => findShFile(listShFiles(disc), 'TIM/MP_TWO.TIM')).toThrow('no TIM/MP_TWO.TIM');
    });

    it('takes the whole of a place on the disc, past the last a disc has room for', () => {
        expect(findShFile(listShFiles(withFile(4, { says: { sector: 0x7fff0 } })), 'TIM/MP_ONE.TIM').sector).toBe(0x7fff0);
    });

    it('refuses a list that points outside the disc, at nothing, or at too much', () => {
        const read = (disc: PsxDisc) => () => readShFile(disc, findShFile(listShFiles(disc), 'TIM/MP_ONE.TIM'));
        expect(read(withFile(4, { says: { sector: 0x7fff0 } }))).toThrow('runs past the end of the disc');
        expect(read(withFile(4, { says: { units: 0x1fff } }))).toThrow('runs past the end of the disc');
        expect(read(withFile(4, { says: { sector: 0 } }))).toThrow('runs past the end of the disc');
        expect(read(withFile(4, { says: { units: 0 } }))).toThrow("can't be 0 bytes long");
        expect(() => readShFile({ sectorCount: 1e9, readRange: () => new Uint8Array(0) }, { number: 0, path: 'a', sector: 1, bytes: 1e9 })).toThrow("can't be");
    });

    it('refuses a boot program too short to hold the list', () => {
        expect(() => listShFiles(opened(madeUpDisc([], 3 * 2048)))).toThrow('too short');
    });
});

describe('the main program', () => {
    it('comes back plain from under its running key', () => {
        const plain = Uint8Array.from({ length: 64 }, (_, i) => (i * 37) & 0xff);
        expect(unscrambleShProgram(scrambled(plain))).toEqual(plain);
        expect(scrambled(plain)).not.toEqual(plain);
        expect(numberAt(readShProgram(opened(madeUpDisc())), 0x80066fb0)).toBe(4);
    });

    it('is read only where it is, from one part or several', () => {
        const parts = shProgram([{ address: 0x1000, bytes: Uint8Array.of(1, 2, 3, 0xff) }, { address: 0x2000, bytes: Uint8Array.of(0xfe, 0xff) }]);
        expect([parts.u8(0x1003), parts.s8(0x1003), parts.u32(0x1000), parts.s16(0x2000)]).toEqual([255, -1, 0xff030201, -2]);
        for (const outside of [0xfff, 0x1004, 0x2002]) expect(() => parts.u8(outside)).toThrow("isn't in what was read");
        expect(() => parts.u32(0x1001)).toThrow("isn't in what was read");
        expect(() => parts.s16(0x2001)).toThrow("isn't in what was read");
    });

    it("takes a number only from an instruction that holds one, so another release's program is refused", () => {
        const at = 0x80030000;
        const holding = (...words: number[]) => shProgram([{ address: 0x80024b60, bytes: programBytes(words.map((w, i) => word(at + 4 * i, w))) }]);
        expect(numberAt(holding(li(-300)), at)).toBe(-300);
        expect(shiftAt(holding(sra(13)), at)).toBe(13);
        expect(wideAt(holding(lui(0xa00a), ori(0x00a1)), at, at + 4)).toBe(0xa00a00a1);
        expect(() => numberAt(holding(ori(5)), at)).toThrow("isn't the one Silent Hill 1.1 has there");
        expect(() => shiftAt(holding(li(5)), at)).toThrow("isn't the one");
        expect(() => wideAt(holding(ori(1), ori(1)), at, at + 4)).toThrow("isn't the one");
        expect(() => wideAt(holding(lui(1), lui(1)), at, at + 4)).toThrow("isn't the one");
    });
});

describe('the marks', () => {
    const [sheet, ...others] = readShSheets(made).filter(s => s.marks.length > 0);
    guardNotNull(sheet, 'the made-up sheet');

    it('are read with their places, pieces and flags; a form without a piece is no form', () => {
        expect(others).toEqual([]);
        expect(sheet).toMatchObject({ number: 9, pictureFile: 4 });
        const [one, two] = [
            { id: 'mark-5-1', file: 5, left: 3, top: 2, width: 4, height: 2 },
            { id: 'mark-5-2', file: 5, left: 0, top: 0, width: 5, height: 6 },
        ];
        expect(sheet.marks).toEqual([
            { number: 1, x: 360, y: 200, forms: [{ flag: 502, piece: one, width: 8, height: 2 }, { flag: 503, piece: two, width: 10, height: 6 }] },
            { number: 2, x: 200, y: 320, forms: [{ flag: 505, piece: one, width: 8, height: 2 }] },
        ]);
    });

    it('are drawn while their own flag is on; one that is off or was not read draws nothing', () => {
        const drawn = (on: ReadonlyMap<number, boolean>) => shMarksDrawn(sheet, flag => on.get(flag)).map(({ x, flag }) => [x, flag]);
        expect(drawn(new Map())).toEqual([]);
        expect(drawn(new Map([[502, false], [503, true]]))).toEqual([[360, 503]]);
        expect(drawn(new Map([[501, true], [504, true], [505, true], [506, true]]))).toEqual([[200, 505]]);
    });

    it('refuses flags the save has no room for, and a list outside the program', () => {
        const entry = 0x800aedbc + 12 * 9;
        const broken = (address: number, value: number) => () => readShSheets(shProgram([{ address: 0x80024b60, bytes: programBytes([...MADE_UP_SHEETS, word(address, value)]) }]));
        expect(broken(entry + 8, 501 | (0x7fff << 16))).toThrow("can't have the flags");
        expect(broken(entry + 8, 501 | (400 << 16))).toThrow("can't have the flags");
        expect(broken(entry + 4, 0x80200000)).toThrow("isn't in what was read");
        expect(broken(entry, 0)).toThrow("isn't in what was read");
    });
});

describe('the pictures', () => {
    const disc = openShSheets(opened(madeUpDisc()));

    it('has a part for every sheet and one for the marks, each an output the core takes', () => {
        const parts = shSheetParts();
        expect(parts).toHaveLength(24);
        const outputs = parts.flatMap(({ id }) => buildShSheetPart(id, disc));
        expect(outputs.map(o => o.id)).toEqual([...parts.slice(0, -1).map(p => p.id), 'mark-5-1', 'mark-5-2']);
        for (const output of outputs) expect(isValidAssetOutput(output)).toBe(true);
        expect(() => buildShSheetPart('sheet-0', disc)).toThrow('unknown Silent Hill part');
    });

    it('draws a sheet four by three, each pixel twice as wide, nothing see-through', () => {
        const [sheet] = buildShSheetPart('sheet-1', disc);
        expect(sheet).toMatchObject({ width: 640, height: 480, purpose: 'map' });
        expect([9, 10, 11, 12].map(x => pixel(sheet, x, 7))).toEqual([[255, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [255, 0, 0, 255]]);
    });

    it('cuts a mark from its picture as red ink, as thick as what it takes from the paper', () => {
        const [first] = buildShSheetPart('sheet-marks', disc);
        expect(first).toMatchObject({ id: 'mark-5-1', width: 8, height: 2, purpose: 'icon' });
        /* the one dot, (4, 3) of the whole picture, is (1, 1) of the piece */
        expect([1, 2, 3, 4].map(x => pixel(first, x, 1))).toEqual([[0, 0, 0, 0], [255, 0, 0, 132], [255, 0, 0, 132], [0, 0, 0, 0]]);
        expect(pixel(first, 2, 0)).toEqual([0, 0, 0, 0]);
    });

    it("fails on a file that isn't the picture it should be", () => {
        const swapped = openShSheets(withFile(4, { name: 'MR_TWO' }));
        expect(() => buildShSheetPart('sheet-1', swapped)).toThrow('file 4 is TIM/MR_TWO.TIM');
        const short = openShSheets(withFile(4, { says: { units: 2 } }));
        expect(() => buildShSheetPart('sheet-1', short)).toThrow('TIM');
    });
});
