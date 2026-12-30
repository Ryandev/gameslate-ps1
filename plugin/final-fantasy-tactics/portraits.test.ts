import fs from 'node:fs';
import { isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { fftExtractor } from './assets.js';
import { FFT_JOB_ENTRIES } from './checklists.js';
import { FFT_GENERIC_JOBS } from './items.js';
import { FFT_PEOPLE, type FftPersonId } from './manual-text.js';
import { FFT_PERSON_GATE, storyReached } from './manual.js';
import { fftPack } from './pack.js';
import { FFT_JOB_FACES, FFT_PORTRAITS, FFT_PORTRAITS_ASSET_ID, FFT_PORTRAIT_HEIGHT, FFT_PORTRAIT_WIDTH, fftJobIconId, fftPortraitIconId, readFftPortrait } from './portraits.js';
import { decodeFftText } from './terrain.js';

const PAGE = 0x8000;
const ROW = 128;
const TABLES = 240 * ROW;

/*
 * A hand-made face file: portrait n is filled with colour (n % 15) + 1 but for one pixel, 3 across
 * and 5 down, of colour 0, and its table's colour c is red c with the portrait's page in green.
 */
function faceFile(): Uint8Array {
    const file = new Uint8Array(4 * PAGE);
    const view = new DataView(file.buffer);
    for (let n = 0; n < 160; n++) {
        const page = Math.floor(n / 40) * PAGE;
        const slot = n % 40;
        const colour = (n % 15) + 1;
        for (let y = 0; y < 48; y++) {
            for (let x = 0; x < 16; x++) file[page + (Math.floor(slot / 8) * 48 + y) * ROW + (slot % 8) * 16 + x] = colour | (colour << 4);
        }
        /* pixel 3 is the high half of byte 1 */
        file[page + (Math.floor(slot / 8) * 48 + 5) * ROW + (slot % 8) * 16 + 1] = colour;
        for (let c = 0; c < 16; c++) view.setUint16(page + TABLES + slot * 32 + c * 2, 0x8000 | c | (Math.floor(n / 40) << 5) | (slot % 32) << 10, true);
    }
    return file;
}

const five = (v: number) => (v << 3) | (v >> 2);

describe('FFT-16: Characters show the portraits the game draws', () => {
    it.each([0, 9, 39, 40, 137, 159])('FFT-16: reads portrait %i from its own place, in its own colours', n => {
        const px = readFftPortrait(faceFile(), n);
        expect(px).toHaveLength(FFT_PORTRAIT_WIDTH * FFT_PORTRAIT_HEIGHT * 4);
        const want = [five((n % 15) + 1), five(Math.floor(n / 40)), five((n % 40) % 32), 255];
        const others = new Set<string>();
        for (let i = 0; i < px.length; i += 4) if (i !== (5 * 32 + 3) * 4) others.add([...px.subarray(i, i + 4)].join());
        expect([...others]).toEqual([want.join()]);
        /* the backdrop's colour is clear, though its table gives it one */
        expect([...px.subarray((5 * 32 + 3) * 4, (5 * 32 + 4) * 4)]).toEqual([0, 0, 0, 0]);
    });

    it('FFT-16: refuses a portrait the file hasn’t got, and a file cut short', () => {
        expect(() => readFftPortrait(faceFile(), 160)).toThrow('no portrait 160');
        expect(() => readFftPortrait(faceFile().subarray(0, 4 * PAGE - 1), 0)).toThrow('bytes, not');
    });

    it('FFT-16: every person names their own picture, shown only where their entry is', () => {
        const people = fftPack.catalogue.reference?.find(s => s.id === 'people')?.entries ?? [];
        expect(people.map(e => [e.id, e.icon])).toEqual(FFT_PEOPLE.map(p => [`person_${p.id}`, `fft_portrait_${p.id}`]));
        expect(people).toHaveLength(22);
        expect(new Set(Object.values(FFT_PORTRAITS)).size).toBe(22);
        for (const [id, gate] of Object.entries(FFT_PERSON_GATE)) {
            expect(people.find(e => e.id === `person_${id}`)?.revealWhen, id).toEqual(storyReached(gate));
        }
    });

    it('FFT-31: every job has a picture of its own, the same in Ref’s tree and in Ramza’s checklist', () => {
        const tree = fftPack.catalogue.reference?.find(s => s.id === 'job_unlock_tree')?.entries ?? [];
        expect(tree.map(e => [e.title, e.icon])).toEqual(FFT_GENERIC_JOBS.map(j => [j.name, fftJobIconId(j.careerSlot)]));
        const inTree = new Map(tree.map(e => [e.title, e.icon]));
        expect(FFT_JOB_ENTRIES.map(e => e.icon)).toEqual(FFT_JOB_ENTRIES.map(e => inTree.get(e.name)));
        expect(Object.keys(FFT_JOB_FACES)).toEqual(FFT_GENERIC_JOBS.map(j => j.name));
        const faces = [...Object.values(FFT_JOB_FACES), ...Object.values(FFT_PORTRAITS)];
        expect(new Set(faces).size).toBe(faces.length);
    });

    it('FFT-16: shows no one’s later face: a later chapter’s Ramza and Delita, Wiegraf as he comes back, Zalbag at the end', () => {
        expect([FFT_PORTRAITS.ramza, FFT_PORTRAITS.delita, FFT_PORTRAITS.wiegraf, FFT_PORTRAITS.zalbag]).toEqual([0, 3, 133, 122]);
    });
});

/* the number the disc gives each person (its name list and its sprite table share it), and the name there */
const DISC_PEOPLE: Readonly<Record<Exclude<FftPersonId, 'miluda'>, readonly [number, string]>> = {
    ramza: [1, 'Ramza'],
    delita: [4, 'Delita'],
    algus: [7, 'Algus'],
    zalbag: [8, 'Zalbag'],
    dycedarg: [9, 'Dycedarg'],
    larg: [10, 'Larg'],
    goltana: [11, 'Goltana'],
    ovelia: [12, 'Ovelia'],
    simon: [19, 'Simon'],
    alma: [20, 'Alma'],
    olan: [21, 'Olan'],
    gafgarion: [23, 'Gafgarion'],
    draclau: [24, 'Draclau'],
    malak: [26, 'Malak'],
    elmdor: [27, 'Elmdor'],
    teta: [28, 'Teta'],
    wiegraf: [32, 'Wiegraf'],
    mustadio: [34, 'Mustadio'],
    izlude: [38, 'Izlude'],
    rafa: [41, 'Rafa'],
    agrias: [52, 'Agrias'],
};
const MILUDA_NAME = 75;
/* the sprite table's row for a job's sheet: men and women in turn, from Squire (74) at row 96 */
const manSheet = (jobId: number): number => 96 + (jobId - 74) * 2;
const LADY_KNIGHT_SHEET = manSheet(76) + 1;
/* no woman is a Bard and no man a Dancer, so each has one sheet and the Mime's come one earlier */
const BARD_SHEET = manSheet(91);
const LAST_SHEETS: Readonly<Record<string, number>> = { Bard: BARD_SHEET, Dancer: BARD_SHEET + 1, Mime: BARD_SHEET + 2 };

const romPath = process.env.FFT_ROM;
describe.skipIf(!romPath)('FFT-16: against the retail disc', () => {
    const openRom = (): { input: InputFile; disc: PsxDisc; close: () => void } => {
        const fd = fs.openSync(romPath ?? '', 'r');
        const input: InputFile = {
            name: 'fft.bin',
            size: fs.fstatSync(fd).size,
            read: (o, l) => {
                const b = new Uint8Array(l);
                fs.readSync(fd, b, 0, l, o);
                return b;
            },
        };
        const disc = openPsxDisc(input);
        if (!disc) throw new Error('FFT_ROM is not a PlayStation disc');
        return { input, disc, close: () => fs.closeSync(fd) };
    };
    const file = (disc: PsxDisc, path: string): Uint8Array => {
        const e = disc.findFile(path);
        if (!e) throw new Error(`${path} missing`);
        return disc.readRange(e.lba, e.size);
    };

    /* sprite table: 8 bytes a sheet, its place on the disc and its size, from number 1 */
    const SPRITE_TABLE = 0x2dcdc;
    const SHEET_TABLES_BYTES = 512;
    /** The 4-bit portrait on its side at (80, 256) of a person's battle sheet, stood upright. */
    const sheetPortrait = (disc: PsxDisc, number: number): number[] => {
        const table = file(disc, 'BATTLE.BIN');
        const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
        const at = SPRITE_TABLE + (number - 1) * 8;
        const sheet = disc.readRange(view.getUint32(at, true), view.getUint32(at + 4, true));
        const out: number[] = [];
        for (let y = 0; y < 48; y++) {
            for (let x = 0; x < 32; x++) {
                const sx = 80 + 47 - y;
                const b = sheet[SHEET_TABLES_BYTES + (256 + x) * ROW + (sx >> 1)] ?? 0;
                out.push(sx & 1 ? b >> 4 : b & 15);
            }
        }
        return out;
    };
    const faceIndices = (faces: Uint8Array, n: number): number[] => {
        const out: number[] = [];
        for (let y = 0; y < 48; y++) {
            for (let x = 0; x < 32; x++) {
                const sx = ((n % 40) % 8) * 32 + x;
                const b = faces[Math.floor(n / 40) * PAGE + (Math.floor((n % 40) / 8) * 48 + y) * ROW + (sx >> 1)] ?? 0;
                out.push(sx & 1 ? b >> 4 : b & 15);
            }
        }
        return out;
    };

    it('FFT-16: each person’s portrait is the one on the battle sheet of the number the disc names after them', () => {
        const { disc, close } = openRom();
        try {
            const text = file(disc, 'EVENT/WORLD.LZW');
            /* the name list opens with Ramza's three */
            const ramza = [0x1b, 0x24, 0x30, 0x3d, 0x24, 0xfe];
            const start = text.findIndex((_, i) => [...ramza, ...ramza, ...ramza].every((b, k) => text[i + k] === b));
            expect(start).toBeGreaterThan(0);
            const names: string[] = ['', ...splitNames(text.subarray(start), MILUDA_NAME)];
            const faces = file(disc, 'EVENT/WLDFACE.BIN');
            for (const { id } of FFT_PEOPLE) {
                if (id === 'miluda') continue;
                const [number, name] = DISC_PEOPLE[id];
                expect(names[number], id).toBe(name);
                expect(faceIndices(faces, FFT_PORTRAITS[id]), id).toEqual(sheetPortrait(disc, number));
            }
            /* Miluda: every unit of her name is a woman (0x81) of job 76, the Knight */
            expect(names[MILUDA_NAME]).toBe('Miluda');
            const units = [1, 2, 3, 4].flatMap(n => {
                const entd = file(disc, `BATTLE/ENTD${n}.ENT`);
                return Array.from({ length: entd.length / 40 }, (_, i) => entd.subarray(i * 40, i * 40 + 40)).filter(u => u[0] === 0x81 && u[2] === MILUDA_NAME);
            });
            expect(units.length).toBeGreaterThan(0);
            expect(new Set(units.map(u => u[10]))).toEqual(new Set([76]));
            expect(faceIndices(faces, FFT_PORTRAITS.miluda)).toEqual(sheetPortrait(disc, LADY_KNIGHT_SHEET));
        } finally {
            close();
        }
    });

    it('FFT-31: each job’s portrait is the one on its own battle sheet, a man’s but for the Dancer', () => {
        const { disc, close } = openRom();
        try {
            const faces = file(disc, 'EVENT/WLDFACE.BIN');
            for (const { jobId, name } of FFT_GENERIC_JOBS)
                expect(faceIndices(faces, FFT_JOB_FACES[name] ?? -1), name).toEqual(sheetPortrait(disc, LAST_SHEETS[name] ?? manSheet(jobId)));
        } finally {
            close();
        }
    });

    it('FFT-16, FFT-31: builds one picture a person and a job, each its own', () => {
        const { input, close } = openRom();
        try {
            const out = fftExtractor().buildAsset(FFT_PORTRAITS_ASSET_ID, [input]);
            expect(out.map(o => o.id)).toEqual([...FFT_PEOPLE.map(p => fftPortraitIconId(p.id)), ...FFT_GENERIC_JOBS.map(j => fftJobIconId(j.careerSlot))]);
            expect(out.every(o => isValidAssetOutput(o))).toBe(true);
            const pixels = out.map(o => (o.kind === 'image' ? Buffer.from(o.pixels).toString('base64') : ''));
            expect(new Set(pixels).size).toBe(out.length);
        } finally {
            close();
        }
    });
});

function splitNames(bytes: Uint8Array, count: number): string[] {
    const out: string[] = [];
    let at = 0;
    while (out.length < count) {
        const end = bytes.indexOf(0xfe, at);
        if (end < 0) throw new Error('name list ends early');
        out.push(decodeFftText(bytes.subarray(at, end + 1)));
        at = end + 1;
    }
    return out;
}
