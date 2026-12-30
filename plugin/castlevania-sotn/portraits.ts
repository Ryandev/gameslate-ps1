import type { AssetOutput } from '@mabelguide/sdk';
import { psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { SOTN_PEOPLE, type SotnPersonId } from './manual-text.js';
import { SOTN_NPCS } from './npcs.js';

/*
 * Ref's Characters, each with the portrait the game's own dialogue box draws of them, read from
 * the player's disc at asset-build time and never committed (data-licensing.md).
 *
 * A stage that tells a scene holds each speaker's portrait as a raw 8-bit page, 48 x 72, which its
 * cutscene code uploads (`CSOP_LOAD_PORTRAIT`: `LoadTPage(ptr, 1, 0, x, 0x100, 0x30, 0x48)`) and
 * draws in the colour table its `cluts[]` names for that speaker (`CSOP_SET_PORTRAIT`). The
 * stage's palette definition (the overlay header's `cluts`, `PAL_BULK_COPY` entries of
 * destination, count and source) copies the colours into `g_Clut`, where table `n` starts at
 * colour `n * 16` (`func_800EAD7C`'s `g_ClutIds`). Only a table's first 128 colours run on in
 * `g_Clut`: a table starting half way along a 256-colour row (0x228) takes the rest from the
 * next block's row (`func_800EA7CC`'s upload), so a page using colour 128 or more is refused
 * rather than coloured wrong. Every stage writes 128 colours a speaker, and no page uses more.
 * Colour 0x0000 is drawn as nothing.
 *
 * Where each page lies: sotn-decomp `config/assets.us.yaml` (commit 3eecb76), whose build rebuilds
 * each stage file from those pieces against `config/check.us.sha`; which colour table each
 * speaker is drawn in: the stage's `cutscene.c` (`cluts[]`, `D_us_801819C4`, `D_80181A30`).
 * Each speaker's two colour tables were drawn both ways and looked at: the other way round, stray
 * colours fleck the face. Every Characters entry has a portrait in the game.
 */

export const PORTRAITS_ASSET_ID = 'portraits';
export const SOTN_PORTRAIT_WIDTH = 48;
export const SOTN_PORTRAIT_HEIGHT = 72;
const PORTRAIT_BYTES = SOTN_PORTRAIT_WIDTH * SOTN_PORTRAIT_HEIGHT;
const CLUT_COLOURS = 0x100;
/* the colours of a table that lie in a straight run of g_Clut, whatever its place on the row */
const STRAIGHT_COLOURS = 0x80;
const COLOURS_PER_TABLE = 16;
/* g_Clut: three blocks of 0x1000 colours (stage, F_GAME, the rest), colour tables 0..0x2FF */
const G_CLUT_COLOURS = 0x3000;
const HEADER_CLUTS_OFF = 0x18;
const PAL_BULK_COPY = 5;
/* drawn twice its size, pixel for pixel, so a phone doesn't blur it */
const PORTRAIT_SCALE = 2;
const PAL_TERMINATE = 0xffffffff;
/* a palette definition longer than this is a pointer read wrong */
const MAX_BULK_ENTRIES = 0x100;

export interface SotnPortraitSource {
    /** the stage file holding the page, e.g. `ST/LIB/LIB.BIN` */
    readonly path: string;
    /** the page's offset in that file */
    readonly pageOff: number;
    /** the colour table its cutscene draws it in */
    readonly clut: number;
}

/*
 * One scene's portrait per person: the Librarian's room for Alucard and him; the prologue (`ST0`)
 * for Richter and Dracula; the Castle Entrance (`NO3`) for Death; the Royal Chapel (`DAI`) for
 * Maria; the Succubus's dream (`DRE`) for Lisa; the second castle's centre (`RCEN`) for Shaft.
 */
export const SOTN_PORTRAITS: Readonly<Record<SotnPersonId, SotnPortraitSource>> = {
    alucard: { path: 'ST/LIB/LIB.BIN', pageOff: 0xa488, clut: 0x220 },
    librarian: { path: 'ST/LIB/LIB.BIN', pageOff: 0xb208, clut: 0x228 },
    richter: { path: 'ST/ST0/ST0.BIN', pageOff: 0xf130, clut: 0x230 },
    dracula: { path: 'ST/ST0/ST0.BIN', pageOff: 0xfeb0, clut: 0x248 },
    death: { path: 'ST/NO3/NO3.BIN', pageOff: 0x12908, clut: 0x2e8 },
    maria: { path: 'ST/DAI/DAI.BIN', pageOff: 0x139e4, clut: 0x260 },
    lisa: { path: 'ST/DRE/DRE.BIN', pageOff: 0x8d8c, clut: 0x210 },
    shaft: { path: 'ST/RCEN/RCEN.BIN', pageOff: 0xf9f0, clut: 0x218 },
};

/** The icon id a person's portrait is filed under, the one their Ref entry names. */
export const sotnPortraitIconId = (person: SotnPersonId): string => `sotn_portrait_${person}`;

/**
 * The colours a stage's palette definition (`cluts[0]`) copies into `g_Clut`, and which of them it
 * writes: a colour no entry writes is left to whatever the last stage put there, so it's unknown.
 */
export function readSotnStageCluts(stage: Uint8Array): { colours: Uint16Array; written: Uint8Array } {
    const view = new DataView(stage.buffer, stage.byteOffset, stage.byteLength);
    const at = (addr: number, what: string): number => {
        const off = addr - SOTN_STAGE_OVERLAY_ADDR;
        if (off < 0 || off + 4 > stage.length) throw new RangeError(`${what} 0x${addr.toString(16)} is outside the stage`);
        return off;
    };
    const word = (off: number): number => {
        if (off + 4 > stage.length) throw new RangeError(`palette definition runs past the stage's end at 0x${off.toString(16)}`);
        return view.getUint32(off, true);
    };
    const cluts = at(word(HEADER_CLUTS_OFF), 'the header’s cluts');
    let def = at(word(cluts), 'cluts[0]');
    const op = word(def) & 0xff;
    if (op !== PAL_BULK_COPY) throw new RangeError(`cluts[0] is palette op ${op}, not a bulk copy`);
    def += 4;
    const colours = new Uint16Array(G_CLUT_COLOURS);
    const written = new Uint8Array(G_CLUT_COLOURS);
    for (let n = 0; word(def) !== PAL_TERMINATE; n++, def += 12) {
        if (n >= MAX_BULK_ENTRIES) throw new RangeError('cluts[0] has no end');
        const dst = word(def);
        const count = word(def + 4);
        const src = at(word(def + 8), 'a palette');
        if (dst + count > G_CLUT_COLOURS || src + count * 2 > stage.length)
            throw new RangeError(`palette entry ${n} (0x${dst.toString(16)}, ${count}) is out of range`);
        for (let i = 0; i < count; i++) {
            colours[dst + i] = view.getUint16(src + i * 2, true);
            written[dst + i] = 1;
        }
    }
    return { colours, written };
}

/** A person's portrait as their dialogue box draws it, 48 x 72 RGBA; throws when a colour it uses isn't the stage's. */
export function readSotnPortrait(stage: Uint8Array, source: SotnPortraitSource): Uint8Array {
    const { pageOff, clut } = source;
    if (pageOff + PORTRAIT_BYTES > stage.length) throw new RangeError(`${source.path}'s portrait at 0x${pageOff.toString(16)} runs past its end`);
    const { colours, written } = readSotnStageCluts(stage);
    const first = clut * COLOURS_PER_TABLE;
    if (first + CLUT_COLOURS > G_CLUT_COLOURS) throw new RangeError(`colour table 0x${clut.toString(16)} is past g_Clut`);
    const page = stage.subarray(pageOff, pageOff + PORTRAIT_BYTES);
    const table = new Uint8Array(CLUT_COLOURS * 2);
    const tableView = new DataView(table.buffer);
    for (let i = 0; i < CLUT_COLOURS; i++) tableView.setUint16(i * 2, colours[first + i] ?? 0, true);
    const rgba = psxBgr555ToRgba(table);
    const out = new Uint8Array(PORTRAIT_BYTES * 4);
    page.forEach((index, i) => {
        if (index >= STRAIGHT_COLOURS)
            throw new RangeError(`${source.path}'s portrait uses colour ${index}, past the 128 a speaker's table holds`);
        if (written[first + index] !== 1)
            throw new RangeError(`${source.path}'s portrait uses colour ${index} of table 0x${clut.toString(16)}, which its stage doesn't set`);
        out.set(rgba.subarray(index * 4, index * 4 + 4), i * 4);
    });
    return out;
}

/* the people the map pins (`npcs.ts`) who have a portrait */
const SOTN_FACES: ReadonlySet<SotnPersonId> = new Set(SOTN_NPCS.flatMap(n => (n.face ? [n.face] : [])));

/** The icon id of a person's face: the square of their portrait the map's round token shows (SOTN-48). */
export const sotnFaceIconId = (person: SotnPersonId): string => `sotn_face_${person}`;

/* the face's square, from the portrait's top: below the crown of the head (the Librarian's hat
 * is cut, his eyes and beard kept), chosen by looking at each portrait built from the US disc */
const FACE_TOP = 10;
const FACE_SIZE = SOTN_PORTRAIT_WIDTH;

/** The square of a 48 x 72 portrait a round map token shows: its full width, from FACE_TOP down. */
export function sotnFaceFromPortrait(portrait: Uint8Array): Uint8Array {
    if (portrait.length !== PORTRAIT_BYTES * 4) throw new RangeError(`a portrait is ${PORTRAIT_BYTES * 4} bytes, not ${portrait.length}`);
    const rowBytes = SOTN_PORTRAIT_WIDTH * 4;
    return portrait.slice(FACE_TOP * rowBytes, (FACE_TOP + FACE_SIZE) * rowBytes);
}

/** The portraits asset: one icon per person, then each pinned person's face (SOTN-48), each stage file read once. */
export function sotnPortraitOutputs(read: (path: string) => Uint8Array): AssetOutput[] {
    const stages = new Map<string, Uint8Array>();
    const stage = (path: string): Uint8Array => {
        const known = stages.get(path) ?? read(path);
        stages.set(path, known);
        return known;
    };
    const portraits = SOTN_PEOPLE.map(({ id }) => {
        const source = SOTN_PORTRAITS[id];
        return { id, rgba: readSotnPortrait(stage(source.path), source) };
    });
    return [
        ...portraits.map(({ id, rgba }) => psxIconOutput(sotnPortraitIconId(id), rgba, SOTN_PORTRAIT_WIDTH, SOTN_PORTRAIT_HEIGHT, PORTRAIT_SCALE)),
        /* SOTN-48: the face of each pinned person with a portrait, for their map token */
        ...portraits
            .filter(({ id }) => SOTN_FACES.has(id))
            .map(({ id, rgba }) => psxIconOutput(sotnFaceIconId(id), sotnFaceFromPortrait(rgba), FACE_SIZE, FACE_SIZE, PORTRAIT_SCALE)),
    ];
}
