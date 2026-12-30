/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */
import fs from 'node:fs';
import { isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { XG_DISC_DIRS, decodeXgText, decompressXgLzss, openXgDiscFs, type XgDiscFs } from './addresses.js';
import { XG_PEOPLE } from './manual-text.js';
import { XG_PERSON_CHAPTER, chapterReached } from './manual.js';
import { xenogearsPack } from './pack.js';
import { XG_DIALOGUE_FACES, XG_DIALOGUE_PORTRAITS, xgPortraitOutputs } from './portraits.js';

const SIZE = 64;

/** A hand-made 8-bit TIM of one colour, `red` of 31. */
function tim(red: number, size = SIZE): Uint8Array {
    const clut = 12 + 512;
    const bytes = new Uint8Array(8 + clut + 12 + size * size);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x10, true);
    view.setUint32(4, 9, true);
    view.setUint32(8, clut, true);
    view.setUint16(16, 256, true);
    view.setUint16(18, 1, true);
    view.setUint16(20 + 2, 0x8000 | red, true);
    view.setUint32(8 + clut, 12 + size * size, true);
    view.setUint16(8 + clut + 8, size / 2, true);
    view.setUint16(8 + clut + 10, size, true);
    bytes.fill(1, 8 + clut + 12);
    return bytes;
}

const HAND_MADE_FILES: Readonly<Record<string, number>> = { grahf: 0x6f, shakhan: 0x82, ramsus: 0x71, miang: 0x70, margie: 0x60, wiseman: 0x77 };

describe('XG-11: Characters show the game’s own pictures of them', () => {
    const people = xenogearsPack.catalogue.reference?.find(s => s.id === 'people')?.entries ?? [];

    it('XG-11: the seven who join the party show the picture their hero card shows, the six others their own', () => {
        expect(Object.fromEntries(people.map(e => [e.id, e.icon]))).toEqual({
            person_fei: 'icon_fei',
            person_citan: 'icon_citan',
            person_elly: 'icon_elly',
            person_grahf: 'portrait_grahf',
            person_bart: 'icon_bart',
            person_shakhan: 'portrait_shakhan',
            person_ramsus: 'portrait_ramsus',
            person_miang: 'portrait_miang',
            person_margie: 'portrait_margie',
            person_rico: 'icon_rico',
            person_wiseman: 'portrait_wiseman',
            person_billy: 'icon_billy',
            person_maria: 'icon_maria',
        });
        const heroIcons = new Set(xenogearsPack.catalogue.items.map(i => i.icon));
        for (const e of people.filter(p => p.icon?.startsWith('icon_'))) expect(heroIcons.has(e.icon), e.id).toBe(true);
    });

    it('XG-11: a picture waits with its entry', () => {
        for (const p of XG_PEOPLE) {
            const at = XG_PERSON_CHAPTER[p.id];
            expect(people.find(e => e.id === `person_${p.id}`)?.revealWhen, p.id).toEqual(at === undefined ? undefined : chapterReached(at));
        }
    });

    it('XG-11: reads each person’s own dialogue portrait file', () => {
        const byFile = new Map(Object.values(HAND_MADE_FILES).map((f, i) => [f, tim(i + 1)]));
        const out = xgPortraitOutputs({ readFile: (dir, file) => (dir === 4 ? (byFile.get(file) ?? null) : null) });
        expect(out.map(o => o.id)).toEqual(Object.keys(HAND_MADE_FILES).map(p => `portrait_${p}`));
        out.forEach((o, i) => {
            if (o.kind !== 'image') throw new Error(`${o.id} is no image`);
            expect([o.width, o.height, o.pixels[0]]).toEqual([128, 128, ((i + 1) << 3) | ((i + 1) >> 2)]);
        });
    });

    it('XG-11: a portrait missing or of another size fails the asset, never a wrong picture', () => {
        expect(() => xgPortraitOutputs({ readFile: () => null })).toThrow('missing from disc');
        expect(() => xgPortraitOutputs({ readFile: () => tim(1, 32) })).toThrow('32x32, not a 64x64');
    });
});

const DISCS = ['XG_CD1_ROM', 'XG_CD2_ROM'].map(v => process.env[v] ?? '').filter(p => p !== '');

function openDisc(path: string): { fs: XgDiscFs; close: () => void } {
    const fd = fs.openSync(path, 'r');
    const input: InputFile = {
        name: 'xg.bin',
        size: fs.fstatSync(fd).size,
        read: (o, l) => {
            const b = new Uint8Array(l);
            fs.readSync(fd, b, 0, l, o);
            return b;
        },
    };
    const disc = openPsxDisc(input);
    if (!disc) throw new Error('not a PlayStation disc');
    return { fs: openXgDiscFs(disc), close: () => fs.closeSync(fd) };
}

const FIELD_COUNT = 730;
const SET_PORTRAIT = [0xfe, 0x0d];
const SAY = new Set([0xd2, 0xd4, 0xf5]);
/* a line this far on from the portrait's opcode is taken as that speaker's */
const REACH_BYTES = 120;
/* the number the scripts use for each person: Noah's `portraitMapping` turns it into the file */
const SCRIPT_NUMBER: Readonly<Record<(typeof XG_DIALOGUE_FACES)[number], number>> = {
    margie: 18,
    grahf: 24,
    ramsus: 26,
    miang: 28,
    wiseman: 58,
    shakhan: 64,
};

/** How often each name opens a line said soon after the scripts set each portrait number. */
function speakersByPortrait(xg: XgDiscFs, into: Map<number, Map<string, number>>): void {
    for (let field = 0; field < FIELD_COUNT; field++) {
        const bundle = xg.readFile(XG_DISC_DIRS.field, 184 + field * 2);
        if (!bundle || bundle.length < 0x190) continue;
        const head = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
        const script = decompressXgLzss(bundle.subarray(head.getUint32(0x144, true)));
        const lines = decompressXgLzss(bundle.subarray(head.getUint32(0x14c, true)));
        if (script.length < 0x88 || lines.length < 8) continue;
        const word = (b: Uint8Array, at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
        let portrait = -1;
        let setAt = 0;
        for (let i = 0x84; i + 4 < script.length; i++) {
            if (script[i] === SET_PORTRAIT[0] && script[i + 1] === SET_PORTRAIT[1] && script[i + 3] === 0x80) {
                portrait = script[i + 2] ?? -1;
                setAt = i;
            }
            const line = word(script, i + 1);
            if (portrait < 0 || i - setAt >= REACH_BYTES || !SAY.has(script[i] ?? 0) || line > word(lines, 0)) continue;
            const name = /^[A-Z][A-Za-z.-]+/.exec(decodeXgText(lines, word(lines, 4 + line * 2), 24))?.[0];
            if (name === undefined) continue;
            const counts = into.get(portrait) ?? new Map<string, number>();
            counts.set(name, (counts.get(name) ?? 0) + 1);
            into.set(portrait, counts);
        }
    }
}

describe.skipIf(DISCS.length === 0)('XG-11: against the retail discs', () => {
    it(
        'XG-11: the lines said under each portrait open with that person’s name, and each builds',
        { timeout: 120_000 },
        () => {
            const speakers = new Map<number, Map<string, number>>();
            for (const path of DISCS) {
                const { fs: xg, close } = openDisc(path);
                try {
                    speakersByPortrait(xg, speakers);
                    const out = xgPortraitOutputs(xg);
                    expect(out).toHaveLength(XG_DIALOGUE_FACES.length);
                    expect(out.every(o => isValidAssetOutput(o))).toBe(true);
                } finally {
                    close();
                }
            }
            for (const person of XG_DIALOGUE_FACES) {
                const counts = [...(speakers.get(SCRIPT_NUMBER[person]) ?? [])].sort((a, b) => b[1] - a[1]);
                expect(counts[0]?.[0].toLowerCase(), person).toBe(person);
            }
            /* the file Noah's `portraitMapping` gives for each of those numbers */
            expect(XG_DIALOGUE_PORTRAITS).toEqual({ grahf: 41, shakhan: 60, ramsus: 43, miang: 42, margie: 26, wiseman: 49 });
        },
    );
});
