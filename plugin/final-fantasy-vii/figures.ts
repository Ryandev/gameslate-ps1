import { guard, guardNotNull } from '@mabelguide/sdk';
import { HOME, multiplyTurns, PLAIN, placeIn, placePoint, turnXyz, type ModelCorner, type ModelFace, type Placement, type Vec3 } from '../model-render.js';
import { emptyVram, loadVramBlock, VRAM } from '../psx-vram.js';

/*
 * An enemy as it stands in its fight, built from the file of its shape on the player's disc: its bones and faces, turned
 * by the first frame of the way it waits, with its own pictures (README, "Where it's from").
 */
const BONE = { bytes: 8, length: 2, part: 4 } as const;
const CORNER_BYTES = 8;
const MOTION = { key: 4, bits: 5, root: 16, turn: 12 } as const;
/** A part's faces come in four lists, one after the other: three corners and four with a picture, and the same with a colour at each corner. */
const PICTURED = [{ corners: 3, bytes: 16 }, { corners: 4, bytes: 20 }] as const;
const COLOURED = [{ corners: 3, bytes: 20 }, { corners: 4, bytes: 24 }] as const;
const LIST_HEAD = 4;
const FACE = { colours: 10, uvs: [8, 12, 14, 16], lights: 8 } as const;
/** Where in video memory an enemy's picture goes: four dots a word. */
const PICTURE_LEFT = 320;
const TIM_HEAD = 8;

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Whole numbers with a sign, any number of bits long, the highest bit first. */
function bitsFrom(file: Uint8Array, start: number): (count: number) => number {
    let bit = start * 8;
    return count => {
        guard(bit + count <= file.length * 8, 'the way an enemy waits goes on past the end of its file');
        let value = 0;
        for (let i = 0; i < count; i++, bit++) value = (value << 1) | (((file[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1);
        const unused = 32 - count;
        return (value << unused) >> unused;
    };
}

/** How each bone is turned in the first frame of a motion, the whole figure's own turn before them. */
function turnsIn(file: Uint8Array, motion: number, count: number): Vec3[] {
    const key = file[motion + MOTION.key] ?? 0;
    const next = bitsFrom(file, motion + MOTION.bits);
    /* where the figure stands, which a picture of it alone doesn't need */
    for (let axis = 0; axis < 3; axis++) next(MOTION.root);
    const angle = (): number => next(MOTION.turn - key) << key;
    return Array.from({ length: count }, (): Vec3 => [angle(), angle(), angle()]);
}

/** The console turns these about Z first, then X, then Y. */
const turnOf = ([x, y, z]: Vec3): number[] => multiplyTurns(turnXyz([0, y, 0]), multiplyTurns(turnXyz([x, 0, 0]), turnXyz([0, 0, z])));

const eightBits = (five: number): number => (five << 3) | (five >> 2);
function texelOf(video: Uint16Array, colours: number): ModelFace['texel'] {
    const row = (colours >> 6) * VRAM.width + (colours & 63) * 16;
    return (u, v) => {
        const word = video[v * VRAM.width + PICTURE_LEFT + (u >> 2)] ?? 0;
        const colour = video[row + ((word >> (4 * (u & 3))) & 15)] ?? 0;
        return colour === 0 ? 0 : ((255 << 24) | (eightBits((colour >> 10) & 31) << 16) | (eightBits((colour >> 5) & 31) << 8) | eightBits(colour & 31)) >>> 0;
    };
}
const PLAIN_TEXEL = ((255 << 24) | (PLAIN << 16) | (PLAIN << 8) | PLAIN) >>> 0;

/** A face of three corners, or the two that one of four is. */
function facesOf(corners: number, cornerAt: (i: number) => ModelCorner, texel: ModelFace['texel']): ModelFace[] {
    const [a, b, c] = [cornerAt(0), cornerAt(1), cornerAt(2)];
    return corners === 3 ? [{ corners: [a, b, c], texel }] : [{ corners: [a, b, c], texel }, { corners: [b, cornerAt(3), c], texel }];
}

/** What hangs on one bone. */
function partAt(view: DataView, at: number, bone: Placement, video: Uint16Array): ModelFace[] {
    const bytes = view.getUint32(at, true);
    const first = at + 4;
    const pointAt = (ref: number): Vec3 => {
        const corner = view.getUint16(ref, true);
        guard(corner % CORNER_BYTES === 0 && corner < bytes, 'a face has a corner its part hasn’t');
        return placePoint(bone, [view.getInt16(first + corner, true), view.getInt16(first + corner + 2, true), view.getInt16(first + corner + 4, true)]);
    };
    let list = first + bytes;
    const each = ({ corners, bytes: size }: { readonly corners: number; readonly bytes: number }, faceAt: (face: number, corners: number) => ModelFace[]): ModelFace[] => {
        const [from, count] = [list + LIST_HEAD, view.getUint16(list, true)];
        list = from + size * count;
        return Array.from({ length: count }, (_, i) => faceAt(from + size * i, corners)).flat();
    };
    const pictured = PICTURED.flatMap(kind => each(kind, (face, corners) => facesOf(corners, (i): ModelCorner => {
        const uv = face + (FACE.uvs[i] ?? 0);
        return { point: pointAt(face + 2 * i), u: view.getUint8(uv), v: view.getUint8(uv + 1) };
    }, texelOf(video, view.getUint16(face + FACE.colours, true)))));
    const coloured = COLOURED.flatMap(kind => each(kind, (face, corners) => facesOf(corners, (i): ModelCorner => {
        const light = face + FACE.lights + 4 * i;
        return { point: pointAt(face + 2 * i), u: 0, v: 0, light: [view.getUint8(light), view.getUint8(light + 1), view.getUint8(light + 2)] };
    }, () => PLAIN_TEXEL)));
    return [...pictured, ...coloured];
}

/** The picture at the end of the file, and its rows of colours before it, as video memory holds them. */
function videoOf(file: Uint8Array, at: number): Uint16Array {
    const video = emptyVram();
    const colours = loadVramBlock(video, file, at + TIM_HEAD);
    /* one that has colours alone has no picture to load */
    if (viewOf(file).getUint16(colours.end + 8, true) > 0) loadVramBlock(video, file, colours.end);
    return video;
}

/** The faces of an enemy, from its own file, unpacked. One that is never seen has none. */
export function ff7Figure(file: Uint8Array): ModelFace[] {
    const view = viewOf(file);
    const count = view.getUint32(0, true);
    guard(count >= 4 && 4 * count < file.length, 'the file is no enemy’s shape');
    const [bonesAt, , motion] = Array.from({ length: 3 }, (_, i) => view.getUint32(4 + 4 * i, true));
    guardNotNull(bonesAt, 'an enemy’s shape has no bones');
    guardNotNull(motion, 'an enemy’s shape has no way to stand');
    const video = videoOf(file, view.getUint32(4 * count, true));
    const turns = turnsIn(file, motion, view.getUint32(bonesAt, true) + 1);
    const placed: { readonly bone: Placement; readonly length: number }[] = [];
    return turns.flatMap((turn, i) => {
        const row = bonesAt + 4 + BONE.bytes * i;
        const parent = i === 0 ? { bone: HOME, length: 0 } : placed[view.getUint16(row, true)];
        guardNotNull(parent, `bone ${i} hangs from one that comes after it`);
        const bone = placeIn(parent.bone, { turn: turnOf(turn), at: [0, 0, parent.length] });
        placed.push({ bone, length: view.getInt16(row + BONE.length, true) });
        const part = view.getUint32(row + BONE.part, true);
        return part === 0 ? [] : partAt(view, bonesAt + part, bone, video);
    });
}
