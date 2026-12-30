import fs from 'node:fs';
import { isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { LOM_PEOPLE } from './manual-text.js';
import { lomPack } from './pack.js';
import { LOM_PAGES, lomPagePath, lomPagePicture, lomPortraitIcon, lomPortraitOutputs } from './portraits.js';

const h = (...n: number[]): number[] => n.flatMap(x => [x & 0xff, (x >> 8) & 0xff]);
const w = (...n: number[]): number[] => n.flatMap(x => [...h(x), ...h(x >>> 16)]);

/** A page whose picture, 4 wide and 3 high, is in the pieces given: left, top, u, v, width, height. */
function page(...pieces: number[][]): Uint8Array {
    const placed = [...w(pieces.length), ...pieces.flatMap(p => h(...p, 0, 0))];
    const tim = [
        ...w(0x10, 9), ...w(524), ...h(0, 480, 256, 1), ...h(0, 31, 31 << 5, 31 << 10), ...Array<number>(504).fill(0),
        ...w(24), ...h(0, 0, 2, 3), 1, 1, 2, 2, 1, 1, 2, 2, 3, 0, 0, 0,
    ];
    const text = 0x14 + placed.length;
    return new Uint8Array([...w(4, 0x14, text, text, text + tim.length), ...placed, ...tim]);
}
const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const CLEAR = [0, 0, 0, 0];

describe('LOM-06: Characters show each person', () => {
    it('LOM-06: every person names a picture of their own, and it is their entry’s icon', () => {
        const people = lomPack.catalogue.reference?.find(s => s.id === 'people')?.entries ?? [];
        expect(people.map(e => e.icon)).toEqual(LOM_PEOPLE.map(p => lomPortraitIcon(p.id)));
        expect(new Set(Object.values(LOM_PAGES)).size).toBe(LOM_PEOPLE.length);
        expect(lomPagePath(352)).toBe('ANA/ZUKAN_P/Z03/JT0352.DAT');
        expect(lomPagePath(9)).toBe('ANA/ZUKAN_P/Z00/JT0009.DAT');
    });

    it('LOM-06: puts a picture’s pieces where the page puts them', () => {
        const whole = lomPagePicture(page([50, 60, 0, 0, 4, 2]));
        expect([whole.width, whole.height, ...whole.pixels.subarray(4, 12)]).toEqual([4, 2, ...RED, ...GREEN]);
        /* the sheet's last row goes to the right of the rest, a row down */
        const split = lomPagePicture(page([50, 60, 0, 0, 4, 2], [54, 61, 0, 2, 1, 1]));
        expect([split.width, split.height]).toEqual([5, 2]);
        expect([...split.pixels.subarray(16, 20)]).toEqual(CLEAR);
        expect([...split.pixels.subarray(36, 40)]).toEqual(BLUE);
    });

    it('LOM-06: refuses a page without a picture, a piece off its picture, and a missing page', () => {
        expect(() => lomPagePicture(page())).toThrow('no picture');
        expect(() => lomPagePicture(page([0, 0, 2, 0, 4, 2]))).toThrow('off its picture');
        expect(() => lomPortraitOutputs({ findFile: () => null, readRange: () => new Uint8Array() })).toThrow('missing on Legend of Mana disc');
    });
});

const rom = process.env.LOM_ROM;
describe.skipIf(!rom)('LOM-06: the disc bears the pictures out', () => {
    it('LOM-06: each page is titled with its person’s name, and all ten are built', () => {
        const fd = fs.openSync(rom ?? '', 'r');
        const file: InputFile = {
            name: 'disc.bin',
            size: fs.fstatSync(fd).size,
            read: (offset, length) => {
                const out = new Uint8Array(length);
                return out.subarray(0, fs.readSync(fd, out, 0, length, offset));
            },
        };
        try {
            const disc = openPsxDisc(file);
            if (!disc) throw new Error('not a PlayStation disc');
            for (const person of LOM_PEOPLE) {
                const entry = disc.findFile(lomPagePath(LOM_PAGES[person.id]));
                if (!entry) throw new Error(`${person.id} has no page`);
                const page = disc.readRange(entry.lba, entry.size);
                const view = new DataView(page.buffer, page.byteOffset);
                /* the text opens with where each of its lines starts, the title's first */
                const text = view.getUint32(8, true);
                const line = page.subarray(text + view.getUint16(text, true), text + view.getUint16(text + 2, true));
                /* 0x80 indents a title whose picture is on its left */
                const title = Buffer.from(line.filter(c => c !== 0x80 && c !== 0)).toString('latin1');
                expect(title).toBe(person.title.replace('’', "'").toUpperCase());
            }
            const out = lomPortraitOutputs(disc);
            expect(out.map(o => o.id)).toEqual(LOM_PEOPLE.map(p => lomPortraitIcon(p.id)));
            expect(out.every(o => isValidAssetOutput(o))).toBe(true);
            const larc = out.find(o => o.id === lomPortraitIcon('larc'));
            /* his page puts a second piece beside the first */
            expect(larc?.kind === 'image' && larc.width > 128).toBe(true);
        } finally {
            fs.closeSync(fd);
        }
    });
});
