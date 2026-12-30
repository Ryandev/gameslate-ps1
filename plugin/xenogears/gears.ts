/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { HOME, placeIn, placePoint, renderFigures, type ModelFace, type Placement, type Vec3 } from '../model-render.js';
import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import { psxIconOutput } from '../psx-tim.js';
import { XG_DISC_DIRS, splitXgArchive, type XgDiscFs } from './addresses.js';
import { XG_GEARS } from './items.js';
import { readModel, turnXg, type XgCorner, type XgFace } from './mesh.js';

/*
 * A picture of each Gear, drawn from the model the battle loads for it, read from the player's disc
 * at asset-build time and never committed (data-licensing.md).
 *
 * Which model is whose is the game's own answer: the battle's program holds a table by Gear slot,
 * the same slots the hangar keeps, of the file each Gear's model starts at (Noah's
 * `createGearLoadingFileRequests`). The file after it holds the textures, the model's parts and the
 * joints they hang on; the next one the movements, whose first pose is the Gear standing
 * (`mechaSetPoseFromKeyframe`).
 */

export const XG_GEARS_ASSET_ID = 'gears';
export const XG_GEAR_PICTURE_SIZE = 128;

/** The battle's program, and where in it the table is: two bytes a Gear slot, the file its own start at first. */
export const XG_GEAR_TABLE = { file: 12, at: 0xc5a4, slots: 19 } as const;

/** The icon id a Gear's picture is filed under. */
export const xgGearIconId = (gearId: string): string => `icon_${gearId}`;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const NONE = -1;
/* the pose that turns and places every joint; the ones after it change some of them only */
const STANDING = 0;
/* Brigandier's and El-Andvari's whips are ten joints with the same link on each, long enough to leave the Gear small in
 * its picture: a part on this many joints is left out. No other Gear has one on more than four */
const WHIP_LINKS = 8;

/** The number each Gear slot's files start after. */
export function readXgGearFiles(battle: Uint8Array): number[] {
    const { at, slots } = XG_GEAR_TABLE;
    guard(battle.length >= at + slots * 2, 'the battle’s program is too short to hold the table of Gears');
    const files = Array.from({ length: slots }, (_, slot) => battle[at + slot * 2] ?? 0);
    guard(files.every((n, slot) => n > (files[slot - 1] ?? 0)), 'the table of Gears isn’t where the US discs have it');
    return files;
}

/* a picture in the texture part: what it is, the page it belongs to, its place there, its size, then its colours */
const PICTURE_HEADER = 0x10;

/** The textures and their colour tables where the model's own pages look for them. */
export function readXgGearVram(textures: Uint8Array): PsxVram {
    const view = viewOf(textures);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const count = view.getUint8(0);
    let at = 4 + count * 4;
    for (let i = 0; i < count; i++) {
        const word = (n: number): number => view.getUint16(at + n, true);
        const [x, y, wide, high] = [word(4) + word(8), word(6) + word(10), word(12), word(14)];
        guard(x + wide <= VRAM_W && y + high <= VRAM_H, 'a Gear’s texture lies outside the video memory');
        for (let row = 0; row < high; row++) {
            for (let column = 0; column < wide; column++) {
                vram[(y + row) * VRAM_W + x + column] = view.getUint16(at + PICTURE_HEADER + (row * wide + column) * 2, true);
            }
        }
        at += PICTURE_HEADER + wide * high * 2;
    }
    return vram;
}

const VECTOR_BYTES = 6;
const POSE_HEADER = 0x18;

/** Every joint turned and placed as the Gear stands. */
function standingJoints(movements: Uint8Array, count: number): Placement[] {
    /* the movements' last part but one, its first part, then a pose each */
    const poses = splitXgArchive(splitXgArchive(splitXgArchive(movements).at(-2) ?? new Uint8Array(0))[0] ?? new Uint8Array(0));
    const pose = poses[STANDING];
    guardNotNull(pose, 'a Gear has no standing pose');
    const view = viewOf(pose);
    const [flags, plain, turns, places] = [view.getUint16(4, true), view.getUint16(6, true), view.getUint16(0xc, true), view.getUint16(0xe, true)];
    const [turned, moved] = [(flags & 1) === 0 ? turns : 0, (flags & 2) === 0 ? places : 0];
    let at = POSE_HEADER + (plain === 0 ? (turns + 1) * VECTOR_BYTES : 0);
    const next = (): Vec3 => {
        const vector: Vec3 = [view.getInt16(at, true), view.getInt16(at + 2, true), view.getInt16(at + 4, true)];
        at += VECTOR_BYTES;
        return vector;
    };
    return Array.from({ length: count }, (_, j) => ({ turn: j < turned ? turnXg(next()) : HOME.turn, at: j < moved ? next() : HOME.at }));
}

/** The model as it stands, its faces with their textures' colours. */
export function readXgGear(model: Uint8Array, movements: Uint8Array): ModelFace[] {
    const [textures, parts, tree] = splitXgArchive(model);
    if (!textures || !parts || !tree) throw new Error('a Gear’s model file lacks a part');
    const vram = readXgGearVram(textures);
    const from = viewOf(parts);
    const count = from.getUint32(0, true);
    const links = viewOf(tree);
    const hung: { part: number; parent: number }[] = [];
    for (let at = 0; at + 4 <= tree.length; at += 4) {
        const part = links.getInt16(at, true);
        /* a part no model has ends the list */
        if (part < NONE || part >= count) break;
        hung.push({ part, parent: links.getInt16(at + 2, true) });
    }
    const joints = standingJoints(movements, hung.length);
    const isWhip = (part: number): boolean => hung.filter(h => h.part === part).length >= WHIP_LINKS;
    const placed: Placement[] = [];
    const faces: XgFace[] = [];
    hung.forEach(({ part, parent }, j) => {
        const above = parent === NONE ? HOME : placed[parent];
        guardNotNull(above, () => `joint ${j} hangs on joint ${parent}, which isn’t placed yet`);
        const here = placeIn(above, joints[j] ?? HOME);
        placed.push(here);
        if (part !== NONE && !isWhip(part)) readModel(from, 0, { part, place: (x, y, z) => [...placePoint(here, [x, y, z])] }, faces);
    });
    return faces.flatMap(face => trianglesOf(face, vram));
}

/* 15 bits of colour as the console has it, in the picture's 0xAABBGGRR */
const OPAQUE = 0xff000000;
const wider = (five: number): number => (five << 3) | (five >> 2);
const colourOf = (c: number): number => (OPAQUE | (wider((c >> 10) & 31) << 16) | (wider((c >> 5) & 31) << 8) | wider(c & 31)) >>> 0;

function texelOf({ page, clut, colour }: XgFace, vram: PsxVram): (u: number, v: number) => number {
    if (colour) return () => (OPAQUE | (colour[2] << 16) | (colour[1] << 8) | colour[0]) >>> 0;
    const pageAt = ((page & 16) << 4) * VRAM_W + (page & 15) * 64;
    const clutAt = (clut >> 6) * VRAM_W + (clut & 63) * 16;
    /* 4 or 8 bits a texel, the place in the colour table */
    const bits = ((page >> 7) & 3) === 0 ? 4 : 8;
    const each = 16 / bits;
    return (u, v) => {
        const word = vram[pageAt + (v & 255) * VRAM_W + Math.floor((u & 255) / each)] ?? 0;
        const texel = vram[clutAt + ((word >> ((u % each) * bits)) & ((1 << bits) - 1))] ?? 0;
        return texel === 0 ? 0 : colourOf(texel);
    };
}

function trianglesOf(face: XgFace, vram: PsxVram): ModelFace[] {
    const texel = texelOf(face, vram);
    const [a, b, c, d] = face.corners.map(({ at, u, v }: XgCorner) => ({ point: at, u, v }));
    if (!a || !b || !c) throw new Error('a Gear’s face with fewer than three corners');
    return d ? [{ corners: [a, b, c], texel }, { corners: [c, b, d], texel }] : [{ corners: [a, b, c], texel }];
}

/* a little to one side, so it reads as a figure */
const TURNED = 340;

/** The Gears asset: one picture a Gear. */
export function xgGearOutputs(fs: Pick<XgDiscFs, 'readFile'>): AssetOutput[] {
    const read = (dir: number, file: number): Uint8Array => {
        const bytes = fs.readFile(dir, file);
        guardNotNull(bytes, () => `Xenogears Dir ${dir} File ${file} (a Gear’s) missing from disc`);
        return bytes;
    };
    const files = readXgGearFiles(read(XG_DISC_DIRS.menuUi, XG_GEAR_TABLE.file));
    return XG_GEARS.map(({ id, gearSlots: [slot = NONE] }) => {
        const start = files[slot];
        guardNotNull(start, () => `${id} has no place in the table of Gears`);
        const faces = readXgGear(read(XG_DISC_DIRS.gears, start + 1), read(XG_DISC_DIRS.gears, start + 2));
        const { width, height, pixels } = renderFigures([faces], { size: XG_GEAR_PICTURE_SIZE, columns: 1, turned: TURNED });
        return psxIconOutput(xgGearIconId(id), pixels, width, height);
    });
}
