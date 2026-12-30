import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createEvaluationContext, evaluate, findPinIcon, isValidAssetOutput, referenceFound, spoilerView, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { SOTN_PEOPLE, type SotnPersonId } from './manual-text.js';
import { discFileReader, SOTN_NPCS } from './npcs.js';
import { sotnPack } from './pack.js';
import {
    readSotnPortrait,
    readSotnStageCluts,
    SOTN_PORTRAITS,
    sotnPortraitIconId,
    sotnFaceFromPortrait,
    sotnFaceIconId,
    sotnPortraitOutputs,
    type SotnPortraitSource,
} from './portraits.js';
import { castleFlagsToState } from './story.js';

/*
 * A hand-made stage overlay: its header's cluts pointer, a bulk-copy palette definition and a
 * portrait page, at made-up offsets with made-up colours, never the game's.
 */
const BASE = 0x80180000;
const CLUTS_AT = 0x100;
const DEF_AT = 0x110;
const PAL_A_AT = 0x200;
const PAL_B_AT = 0x400;
const PAGE_AT = 0x800;
const W = 48;
const H = 72;
/* the speaker's table, and the next speaker's, half a row on, as LIB's two are */
const CLUT = 0x220;
const OTHER_CLUT = 0x228;
const SOURCE: SotnPortraitSource = { path: 'ST/TEST/TEST.BIN', pageOff: PAGE_AT, clut: CLUT };

/* colour n of the speaker's table is BGR555 red n & 31, so a pixel tells which index it was */
const colourA = (n: number) => (n === 0 ? 0 : 0x8000 | (n & 0x1f) | ((n >> 5) << 5));
const colourB = (n: number) => (n === 0 ? 0 : 0x8000 | (0x1f << 10));


function stageFile({ op = 5, count = 0x100, pageIndex = (i: number) => i % 7 } = {}): Uint8Array {
    const file = new Uint8Array(PAGE_AT + W * H);
    const v = new DataView(file.buffer);
    v.setUint32(0x18, BASE + CLUTS_AT, true);
    v.setUint32(CLUTS_AT, BASE + DEF_AT, true);
    const def = [op, CLUT * 16, count, BASE + PAL_A_AT, OTHER_CLUT * 16, 0x100, BASE + PAL_B_AT, 0xffffffff];
    def.forEach((w, i) => v.setUint32(DEF_AT + i * 4, w, true));
    for (let n = 0; n < 0x100; n++) {
        v.setUint16(PAL_A_AT + n * 2, colourA(n), true);
        v.setUint16(PAL_B_AT + n * 2, colourB(n), true);
    }
    for (let i = 0; i < W * H; i++) file[PAGE_AT + i] = pageIndex(i);
    return file;
}

const rgbAt = (px: Uint8Array, i: number) => [...px.subarray(i * 4, i * 4 + 4)];
const fiveToEight = (c: number) => (c << 3) | (c >> 2);

describe('SOTN-46: Characters show the portraits their dialogue draws', () => {
    it('SOTN-46: reads the page in the colour table the speaker is drawn in, where the palette definition copies it', () => {
        const px = readSotnPortrait(stageFile(), SOURCE);
        expect(px).toHaveLength(W * H * 4);
        /* pixel 3 is index 3: red 3 of the speaker's table, not the neighbour's blue */
        expect(rgbAt(px, 3)).toEqual([fiveToEight(3), 0, 0, 255]);
        expect(rgbAt(px, 13)).toEqual([fiveToEight(6), 0, 0, 255]);
    });

    it('SOTN-46: leaves colour 0x0000 clear, as the console draws it', () => {
        expect(rgbAt(readSotnPortrait(stageFile(), SOURCE), 0)).toEqual([0, 0, 0, 0]);
    });

    it('SOTN-46: reads another table when the cutscene names another', () => {
        expect(rgbAt(readSotnPortrait(stageFile(), { ...SOURCE, clut: OTHER_CLUT }), 3)).toEqual([0, 0, 255, 255]);
    });

    it('SOTN-46: refuses a colour past a table’s first 128, which video memory lays out of line', () => {
        expect(() => readSotnPortrait(stageFile({ pageIndex: () => 0x80 }), SOURCE)).toThrow(/past the 128/);
        expect(rgbAt(readSotnPortrait(stageFile({ pageIndex: () => 0x7f }), SOURCE), 0)).toEqual([fiveToEight(0x1f), fiveToEight(3), 0, 255]);
    });

    it('SOTN-46: fails on a colour the stage never sets, rather than guess it', () => {
        /* the definition writes 8 colours, and the page uses index 9 */
        expect(() => readSotnPortrait(stageFile({ count: 8, pageIndex: () => 9 }), SOURCE)).toThrow(/colour 9/);
        expect(readSotnStageCluts(stageFile({ count: 8 })).written[CLUT * 16 + 8]).toBe(0);
    });

    it('SOTN-46: fails on a palette definition that is no bulk copy, or a page past the file', () => {
        expect(() => readSotnPortrait(stageFile({ op: 1 }), SOURCE)).toThrow(/bulk copy/);
        expect(() => readSotnPortrait(stageFile().subarray(0, PAGE_AT + 10), SOURCE)).toThrow(/past its end/);
    });

    const word = (file: Uint8Array, at: number, w: number) => {
        new DataView(file.buffer).setUint32(at, w, true);
        return file;
    };
    it.each([
        ['a cluts pointer below the overlay', (f: Uint8Array) => word(f, 0x18, 0x80000000), /outside the stage/],
        ['a palette past the file', (f: Uint8Array) => word(f, DEF_AT + 12, BASE + 0xffff0), /outside the stage/],
        ['a palette copied past g_Clut', (f: Uint8Array) => word(f, DEF_AT + 4, 0x2ff0), /out of range/],
        ['a palette read past the file', (f: Uint8Array) => word(f, DEF_AT + 8, 0x10000), /out of range/],
        ['no end to the definition', (f: Uint8Array) => {
            /* 0x101 empty entries, each copying nothing, and no terminator */
            const big = new Uint8Array(0x8000);
            big.set(f);
            for (let n = 0; n <= 0x100; n++) word(word(word(big, DEF_AT + 4 + n * 12, 0), DEF_AT + 8 + n * 12, 0), DEF_AT + 12 + n * 12, BASE + PAL_A_AT);
            return big;
        }, /no end/],
        ['a definition running past the file', (f: Uint8Array) => f.subarray(0, DEF_AT + 8), /past the stage/],
    ])('SOTN-46: fails on %s', (_name, breakIt, message) => {
        expect(() => readSotnStageCluts(breakIt(stageFile()))).toThrow(message);
    });

    it('SOTN-46: fails on a colour table past g_Clut', () => {
        expect(() => readSotnPortrait(stageFile(), { ...SOURCE, clut: 0x2f1 })).toThrow(/past g_Clut/);
    });

    it('SOTN-46: builds one icon per person, twice the page’s size, under the id their entry names', () => {
        /* every table filled from one block past the pages: index i of any table is red i (i < 16) */
        const PALS_AT = 0x1a000;
        const reads = new Map<string, number>();
        const read = (path: string) => {
            expect(path).toMatch(/^ST\/[A-Z0-9]+\/[A-Z0-9]+\.BIN$/);
            const file = new Uint8Array(PALS_AT + 0x3000 * 2);
            const v = new DataView(file.buffer);
            v.setUint32(0x18, BASE + CLUTS_AT, true);
            v.setUint32(CLUTS_AT, BASE + DEF_AT, true);
            [5, 0, 0x3000, BASE + PALS_AT, 0xffffffff].forEach((w, i) => v.setUint32(DEF_AT + i * 4, w, true));
            for (let n = 0; n < 0x3000; n++) v.setUint16(PALS_AT + n * 2, colourA(n & 0xf), true);
            /* each person's page a colour of its own, so reading another's page shows */
            SOTN_PEOPLE.forEach(({ id }, n) => {
                const s = SOTN_PORTRAITS[id];
                if (s.path === path) file.fill(n + 1, s.pageOff, s.pageOff + W * H);
            });
            reads.set(path, (reads.get(path) ?? 0) + 1);
            return file;
        };

        const all = sotnPortraitOutputs(read);
        /* the portraits, then the faces (SOTN-48), in the people's order */
        expect(all.map(o => o.id)).toEqual([...SOTN_PEOPLE.map(p => sotnPortraitIconId(p.id)), sotnFaceIconId('maria'), sotnFaceIconId('librarian')]);
        const outs = all.filter(o => o.id.startsWith('sotn_portrait_'));
        /* each stage file read once, however many speakers it holds */
        expect([...reads.values()].every(n => n === 1)).toBe(true);
        expect(reads.size).toBe(new Set(Object.values(SOTN_PORTRAITS).map(s => s.path)).size);
        outs.forEach((o, n) => {
            if (o.kind !== 'image') throw new Error(`${o.id} is no image`);
            expect(rgbAt(o.pixels, 0), o.id).toEqual([fiveToEight(n + 1), 0, 0, 255]);
        });
        for (const o of outs) {
            expect(isValidAssetOutput(o), o.id).toBe(true);
            expect(o).toMatchObject({ kind: 'image', purpose: 'icon', width: W * 2, height: H * 2 });
        }
    });

    const people = (sotnPack.catalogue.reference ?? []).find(s => s.id === 'people')?.entries ?? [];

    it('SOTN-46: gives every Characters entry its own portrait as its icon, and no other row a portrait but a step', () => {
        expect(people.map(e => [e.id, e.icon])).toEqual(SOTN_PEOPLE.map(p => [`person_${p.id}`, sotnPortraitIconId(p.id)]));
        const elsewhere = (sotnPack.catalogue.reference ?? [])
            .filter(s => s.id !== 'people')
            .flatMap(s => s.entries.filter(e => e.icon?.startsWith('sotn_portrait_')).map(e => e.id));
        expect(elsewhere).toEqual([]);
        /* but for the walkthrough's steps, whose pictures are of people the step names (SOTN-125): never Shaft */
        const { walkthrough, ...rest } = sotnPack.catalogue;
        expect(JSON.stringify({ ...rest, reference: [] })).not.toMatch(/sotn_portrait_/);
        const steps = walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        expect(JSON.stringify(steps.map(({ shows: _shows, ...step }) => step))).not.toMatch(/sotn_portrait_/);
        const shown = steps.flatMap(st => (st.shows ?? []).flatMap(p => ('icon' in p ? [{ step: st, icon: p.icon }] : [])));
        expect(shown.length).toBeGreaterThan(0);
        for (const { step, icon } of shown) {
            const person = SOTN_PEOPLE.find(p => sotnPortraitIconId(p.id) === icon);
            expect(person, `${step.id}: ${icon}`).toBeDefined();
            expect(person?.id, step.id).not.toBe('shaft');
        }
    });

    it('SOTN-46: keeps Shaft’s portrait back with his entry, which the Ref draws as no row, then a blank row, before the second castle', () => {
        const shaft = people.find(e => e.id === 'person_shaft');
        expect(shaft?.icon).toBe(sotnPortraitIconId('shaft'));
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 1 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            counters: {},
            objectives: {},
            flags: { isRichter: false, ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)) },
        };
        const reveal = shaft?.revealWhen;
        if (!shaft || !reveal) throw new Error('Shaft has no reveal');
        const ctx = createEvaluationContext(sotnPack.catalogue, state);
        const views = (['found', 'left'] as const).map(level =>
            spoilerView(level, { found: referenceFound(shaft, state, ctx), safe: evaluate(reveal, state, ctx), kind: 'title' }),
        );
        expect(views).toEqual(['withheld', 'masked']);
    });
    /* the page's name in the decomp's asset config, per person */
    const PAGE_NAME: Readonly<Record<SotnPersonId, RegExp>> = {
        alucard: /^gfx_portrait_alucard$/,
        librarian: /^gfx_portrait_master_librarian$/,
        richter: /^gfx_portrait_richter$/,
        dracula: /^gfx_portrait_dracula$/,
        death: /^cutscene_death$/,
        maria: /^gfx_portrait_maria$/,
        lisa: /^gfx_portrait_lisa$/,
        shaft: /^gfx_portrait_shaft$/,
    };
    /*
     * Stages whose decomp names neither speaker's table (ST0's `cluts`, NO3's `D_80181A30`): which
     * is whose was settled by drawing each page in both and looking (portraits.ts), and the
     * disc test below pins the pictures looked at.
     */
    const TABLE_BY_LOOKING: readonly SotnPersonId[] = ['richter', 'dracula', 'death'];

    const decomp = process.env.SOTN_DECOMP;
    it.skipIf(!decomp)('SOTN-46: each page lies where the decomp’s asset config names it, in a table its stage’s cutscene draws', () => {
        const yaml = fs.readFileSync(path.join(decomp ?? '', 'config/assets.us.yaml'), 'utf8');
        const blocks = new Map(yaml.split(/\n\s*- target: /).slice(1).map(b => [b.slice(0, b.indexOf('\n')).trim(), b] as const));
        const named: SotnPersonId[] = [];
        for (const { id } of SOTN_PEOPLE) {
            const { path: file, pageOff, clut } = SOTN_PORTRAITS[id];
            const block = blocks.get(`disks/us/${file}`) ?? '';
            const page = new RegExp(`\\[0x${pageOff.toString(16).toUpperCase()}, rawgfx, (\\w+), 48, 72, 8`).exec(block);
            expect(page?.[1], id).toMatch(PAGE_NAME[id]);
            const dir = (file.split('/')[1] ?? '').toLowerCase();
            const st = path.join(decomp ?? '', 'src/st', dir);
            const code = fs
                .readdirSync(st)
                .filter(f => f.endsWith('.c') || f.endsWith('.h'))
                .map(f => fs.readFileSync(path.join(st, f), 'utf8'))
                .join('\n');
            /* the speaker tables CSOP_SET_PORTRAIT reads: `prim->clut = <table>[i]` */
            const tableName = /prim->clut = (\w+)\[i\]/.exec(code)?.[1] ?? '';
            const table = new RegExp(`u16 ${tableName}\\[\\] = \\{([^}]*)\\}`).exec(code)?.[1] ?? '';
            const enumName = `PAL_PORTRAIT_${id === 'librarian' ? 'MASTER_LIBRARIAN' : id.toUpperCase()}`;
            const enumValue = new RegExp(`${enumName} = (0x[0-9A-Fa-f]+)`).exec(code)?.[1];
            const values = table.split(',').map(v => v.trim()).map(v => (/^0x/i.test(v) ? Number(v) : Number(new RegExp(`${v} = (0x[0-9A-Fa-f]+)`).exec(code)?.[1])));
            expect(values, `${id}: ${dir}'s ${tableName}`).toContain(clut);
            /* where the decomp names the person's table (its header's enum, the config's palette comment), it is this one */
            const comment = new RegExp(`palette, (?:pal_)?portrait_${id === 'librarian' ? 'master_librarian' : id}, 16\\] # (0x\\w+)`).exec(block)?.[1];
            for (const n of [enumValue, comment]) if (n !== undefined) expect(Number(n), id).toBe(clut);
            if (enumValue !== undefined || comment !== undefined) named.push(id);
        }
        expect(SOTN_PEOPLE.map(p => p.id).filter(id => !named.includes(id))).toEqual(TABLE_BY_LOOKING);
    });

    /* the pictures looked at on 2026-12-22 (README Caveats): a hash of each, not the picture */
    const LOOKED_AT: Readonly<Record<SotnPersonId, string>> = {
        alucard: '63ea83ac80e82f06',
        richter: '515e0bfb71d7805a',
        maria: 'e23a6dc1a35d19cd',
        librarian: '5f3677f71beb2bbb',
        dracula: '9ba6367f1775d889',
        lisa: '6e634c96240047be',
        death: '517677f9759787e5',
        shaft: 'c4b0033124d7758b',
    };
    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'SOTN-46: from the retail disc, builds each portrait as it was looked at',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                const built = Object.fromEntries(
                    sotnPortraitOutputs(discFileReader(disc)).map(o => [
                        o.id,
                        o.kind === 'image' ? crypto.createHash('sha256').update(o.pixels).digest('hex').slice(0, 16) : '',
                    ]),
                );
                expect(built).toEqual({
                    ...Object.fromEntries(SOTN_PEOPLE.map(p => [sotnPortraitIconId(p.id), LOOKED_AT[p.id]])),
                    /* SOTN-48's faces, looked at drawn round on 2026-12-23 */
                    [sotnFaceIconId('librarian')]: 'f4216d14eccf2174',
                    [sotnFaceIconId('maria')]: 'b52e957a99ea95cd',
                });
            } finally {
                fs.closeSync(fd);
            }
        },
        /* room, not a budget: six stage files read from the disc */
        60_000,
    );
});

describe('SOTN-48: a person met is drawn on the map as their face', () => {
    const NO_STATE: GameState = { phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'castle-entrance', position: null, inventory: [], counters: {}, objectives: {}, flags: {} };
    it('cuts the face as the portrait’s full width, a square from row 10 down', () => {
        /* each row's red is its row number, so the rows taken show */
        const portrait = new Uint8Array(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) portrait.set([y, 0, 0, 255], (y * W + x) * 4);
        const face = sotnFaceFromPortrait(portrait);
        expect(face.length).toBe(W * W * 4);
        expect([face[0], face[(W * W - 1) * 4]]).toEqual([10, 10 + W - 1]);
        expect(() => sotnFaceFromPortrait(new Uint8Array(W * W * 4))).toThrow(/a portrait is/);
    });

    it('gives each pinned person with a portrait a pin rule to their face, and no one else', () => {
        const rules = sotnPack.catalogue.pinRules ?? [];
        expect(rules.map(r => [r.match.kind, r.match.label, r.icon])).toEqual([
            ['npc', 'Librarian', sotnFaceIconId('librarian')],
            ['npc', 'Maria', sotnFaceIconId('maria')],
        ]);
        const icon = (label: string) => findPinIcon({ id: 'p', kind: 'npc', label }, rules, NO_STATE);
        expect([icon('Librarian'), icon('Maria'), icon('Ferryman')]).toEqual([sotnFaceIconId('librarian'), sotnFaceIconId('maria'), undefined]);
        /* a pin kept back is drawn as "?" (the core's SPOILERS-12): no rule gives it a face */
        expect(findPinIcon({ id: 'p', kind: 'npc', label: '?' }, rules, NO_STATE)).toBeUndefined();
        /* not an enemy or a place that shares a name */
        expect(findPinIcon({ id: 'p', kind: 'poi', label: 'Maria' }, rules, NO_STATE)).toBeUndefined();
    });

    it('gives every pin of one person the same face: the map draws by name', () => {
        const byLabel = new Map<string, Set<string | undefined>>();
        for (const n of SOTN_NPCS) byLabel.set(n.label, (byLabel.get(n.label) ?? new Set()).add(n.face));
        expect([...byLabel].map(([label, faces]) => [label, [...faces]])).toEqual([
            ['Death', [undefined]],
            ['Librarian', ['librarian']],
            ['Ferryman', [undefined]],
            ['Maria', ['maria']],
        ]);
    });

    it('builds a face for each of them, from their own portrait, under their face id', () => {
        /* as SOTN-46's test: every table's index i is red i, each person's page a colour of its own */
        const PALS_AT = 0x1a000;
        const read = (p: string) => {
            const file = new Uint8Array(PALS_AT + 0x3000 * 2);
            const v = new DataView(file.buffer);
            v.setUint32(0x18, BASE + CLUTS_AT, true);
            v.setUint32(CLUTS_AT, BASE + DEF_AT, true);
            [5, 0, 0x3000, BASE + PALS_AT, 0xffffffff].forEach((w, i) => v.setUint32(DEF_AT + i * 4, w, true));
            for (let n = 0; n < 0x3000; n++) v.setUint16(PALS_AT + n * 2, colourA(n & 0xf), true);
            SOTN_PEOPLE.forEach(({ id }, n) => {
                const src = SOTN_PORTRAITS[id];
                if (src.path === p) file.fill(n + 1, src.pageOff, src.pageOff + W * H);
            });
            return file;
        };
        const outs = sotnPortraitOutputs(read).filter(o => o.id.startsWith('sotn_face_'));
        expect(outs.map(o => o.id)).toEqual([sotnFaceIconId('maria'), sotnFaceIconId('librarian')]);
        for (const o of outs) {
            expect(isValidAssetOutput(o), o.id).toBe(true);
            const person = o.id === sotnFaceIconId('maria') ? 'maria' : 'librarian';
            const portrait = readSotnPortrait(read(SOTN_PORTRAITS[person].path), SOTN_PORTRAITS[person]);
            /* the face is that person's own page: its first pixel is their colour, not another's */
            expect(o.kind === 'image' ? [o.width, o.height] : []).toEqual([W * 2, W * 2]);
            expect(o.kind === 'image' ? [...o.pixels.subarray(0, 4)] : []).toEqual([...portrait.subarray(0, 4)]);
        }
    });

});
