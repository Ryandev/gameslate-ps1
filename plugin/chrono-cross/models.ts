import { append } from '@mabelguide/sdk';
import type { CcDiscFs } from './disc-fs.js';
import { HOME, placeIn, placePoint, turnXyz, type ModelCorner, type ModelFace, type Placement, type Vec3 } from '../model-render.js';

/*
 * Chrono Cross's battle models, read from the player's disc. A model is three records in a row: its
 * texture, its model file and its effects. The model file's parts are the shape (points tied to one
 * bone or shared by two, then faces that name a point or reuse one of the last few), the bones, a
 * table of places on the body, and the movements. The faces' layout is the one the US disc's own
 * drawing routines read (SLUS_010.41 0x8009D0EC triangles, 0x8009D63C quads); the rest was worked
 * out from the disc's files.
 */

const BONE_BYTES = 20;
const POSE_BYTES = 12;
const POINT_BYTES = 8;
const ONE = 4096;
/* the kinds of face, by the PlayStation's own drawing codes: plain-coloured, then textured */
const PLAIN_TRIANGLE = 0x20;
const TRIANGLE = 0x24;
const PLAIN_QUAD = 0x28;
const QUAD = 0x2c;
/* the drawing routine keeps the last eight faces' points, 32 bytes a face */
const RING_MASK = 0xf8;
const RING_STEP = 32;

/** The colour (0xAABBGGRR, 0 clear) at a texel of a page, in one of the texture's rows of colours. */
export type CcTexel = (u: number, v: number, row: number, page: number) => number;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** The model file's parts: a count, their offsets, then the file's end. */
export function ccModelParts(file: Uint8Array): Uint8Array[] {
    const view = viewOf(file);
    const count = view.getUint32(0, true);
    if (count < 2 || count > 64) throw new Error(`a Chrono Cross model of ${count} parts`);
    return Array.from({ length: count }, (_, i) => {
        const [from, to] = [view.getUint32(4 + i * 4, true), view.getUint32(8 + i * 4, true)];
        return to > from ? file.subarray(from, to) : new Uint8Array(0);
    });
}

const IMAGE_HEADER_BYTES = 16;
const PAGE_TEXELS = 128;
const ROW_COLOURS = 256;

/** The texture file: its rows of 256 colours, then one or more 8-bit images beside or below each other. */
export function ccTexture(file: Uint8Array): CcTexel {
    const view = viewOf(file);
    const parts = Array.from({ length: view.getUint32(0, true) }, (_, i) => view.getUint32(4 + i * 4, true));
    const [coloursAt, ...images] = parts;
    if (coloursAt === undefined || images.length === 0) throw new Error('a Chrono Cross texture with no image');
    /* each image's place in the texture is in its header, after the texture's own in video memory */
    const pages = images.map(at => ({
        left: view.getUint16(at + 8, true) * 2,
        top: view.getUint16(at + 10, true),
        width: view.getUint16(at + 12, true) * 2,
        height: view.getUint16(at + 14, true),
        at: at + IMAGE_HEADER_BYTES,
    }));
    return (u, v, row, page) => {
        const x = u + page * PAGE_TEXELS;
        const image = pages.find(p => x >= p.left && x < p.left + p.width && v >= p.top && v < p.top + p.height);
        if (!image) return 0;
        const index = view.getUint8(image.at + (v - image.top) * image.width + x - image.left);
        return colourOf(view.getUint16(coloursAt + IMAGE_HEADER_BYTES + (row * ROW_COLOURS + index) * 2, true));
    };
}

/** The console's 15-bit colour; an all-zero one is clear. */
function colourOf(bgr555: number): number {
    if (bgr555 === 0) return 0;
    const wide = (five: number): number => (five << 3) | (five >> 2);
    return ((0xff << 24) | (wide((bgr555 >> 10) & 31) << 16) | (wide((bgr555 >> 5) & 31) << 8) | wide(bgr555 & 31)) >>> 0;
}

export function ccBonePlacements(part: Uint8Array, pose?: DataView): Placement[] {
    const view = viewOf(part);
    const out: Placement[] = [];
    const n = view.getUint32(0, true);
    for (let i = 0; i < n; i++) {
        /* a pose adds a turn, then a move, to each bone's own */
        const add = (k: number): number => pose?.getInt16(i * POSE_BYTES + k * 2, true) ?? 0;
        const at = 4 + i * BONE_BYTES;
        const s = (k: number): number => view.getInt16(at + 4 + k * 2, true);
        const parent = view.getInt32(at, true);
        const own: Placement = { turn: turnXyz([s(0) + add(0), s(1) + add(1), s(2) + add(2)]), at: [s(3) + add(3), s(4) + add(4), s(5) + add(5)] };
        out.push(parent < 0 ? own : placeIn(out[parent] ?? HOME, own));
    }
    return out;
}

/** The first frame of one of the model's movements: every bone’s turn and move. */
export function ccPose(part: Uint8Array, movement: number, bones: number): DataView {
    const view = viewOf(part);
    if (movement >= view.getUint32(0, true)) throw new Error(`no movement ${movement}`);
    const from = view.getUint32(4 + movement * 4, true);
    /* the number of frames, two bits a bone in whole words, then each frame's offset */
    const frames = from + 4 + Math.ceil((bones * 2) / 32) * 4;
    const at = from + view.getUint32(frames, true);
    return new DataView(part.buffer, part.byteOffset + at, bones * POSE_BYTES);
}

/** Every object's faces, its points placed by the bones they're tied to. */
export function ccModelFaces(shape: Uint8Array, bones: readonly Placement[], texel: CcTexel): ModelFace[] {
    const view = viewOf(shape);
    /* the objects share one run of points: a later one's faces go on counting from the last */
    const points: Vec3[] = [];
    return Array.from({ length: view.getUint32(0, true) }, (_, k) => objectFaces(shape, view.getUint32(4 + k * 4, true), { bones, points, texel })).flat();
}

interface ObjectContext {
    readonly bones: readonly Placement[];
    readonly points: Vec3[];
    readonly texel: CcTexel;
}

function objectFaces(shape: Uint8Array, start: number, { bones, points, texel }: ObjectContext): ModelFace[] {
    const view = viewOf(shape);
    const u32 = (at: number): number => view.getUint32(at, true);
    const [facesAt, pointsAt] = [u32(start), u32(start + 4)];
    const bone = (n: number): Placement => {
        const found = bones[n];
        if (!found) throw new Error(`a point is tied to bone ${n} of ${bones.length}`);
        return found;
    };
    const point = (n: number): Vec3 => {
        const at = pointsAt + n * POINT_BYTES;
        return [view.getInt16(at, true), view.getInt16(at + 2, true), view.getInt16(at + 4, true)];
    };
    let at = start + 12;
    let next = 0;
    const single = u32(at);
    at += 8;
    for (let g = 0; g < single; g++, at += 4) {
        const placement = bone(view.getUint16(at + 2, true));
        for (let i = view.getUint16(at, true); i > 0; i--) points.push(placePoint(placement, point(next++)));
    }
    const shared = u32(at);
    if (shared > 0 && u32(at + 4) !== next * POINT_BYTES) throw new Error('shared points don’t follow the single ones');
    at += 8;
    for (let g = 0; g < shared; g++, at += 12) {
        const a = bone(view.getUint16(at + 4, true));
        const b = bone(view.getUint16(at + 8, true));
        const [ka, kb] = [view.getUint16(at + 6, true) / ONE, view.getUint16(at + 10, true) / ONE];
        for (let i = u32(at); i > 0; i--) {
            /* the second bone's copy comes first: that way round the two meet at the joint */
            const [q, p] = [placePoint(b, point(next)), placePoint(a, point(next + 1))];
            next += 2;
            points.push([p[0] * ka + q[0] * kb, p[1] * ka + q[1] * kb, p[2] * ka + q[2] * kb]);
        }
    }
    const lists = u32(at);
    at += 4;
    const out: ModelFace[] = [];
    for (let l = 0; l < lists; l++, at += 8) {
        const [code, count, offset] = [view.getUint16(at, true), view.getUint16(at + 2, true), u32(at + 4)];
        const list = { at: facesAt + offset, count, points };
        if (code === TRIANGLE || code === QUAD) append(out, readFaces(view, { ...list, quad: code === QUAD, texel }));
        else if (code === PLAIN_TRIANGLE || code === PLAIN_QUAD) append(out, readPlainFaces(view, { ...list, quad: code === PLAIN_QUAD }));
        else throw new Error(`unknown kind of face ${code}`);
    }
    return out;
}

interface FaceList {
    readonly at: number;
    readonly count: number;
    readonly quad: boolean;
    readonly points: readonly Vec3[];
    readonly texel: CcTexel;
}

function readFaces(view: DataView, { at, count, quad, points, texel }: FaceList): ModelFace[] {
    const ring = new Map<number, Vec3>();
    const out: ModelFace[] = [];
    const corners = quad ? 4 : 3;
    for (let i = 0; i < count; i++) {
        const face = at + i * (quad ? 16 : 12);
        const base = i * RING_STEP;
        const pick = (corner: number, offset: number): Vec3 => {
            const found = offset < 0 ? ring.get((offset + base + corner * POINT_BYTES) & RING_MASK) : points[offset >> 3];
            if (!found) throw new Error(`face ${i} names a point that isn’t there`);
            return found;
        };
        const first = view.getInt16(face + 8, true);
        const second = view.getInt16(face + 10, true);
        /* the points are read before any is stored: a face never names its own */
        const offsets = quad
            ? [first >> 1, second >> 1, view.getInt16(face + 12, true), view.getInt16(face + 14, true)]
            : [first >> 1, second >> 1, view.getInt16(face + 6, true)];
        const placed = offsets.map((offset, corner): ModelCorner => ({ point: pick(corner, offset), u: view.getUint8(face + corner * 2), v: view.getUint8(face + corner * 2 + 1) }));
        placed.forEach(({ point }, corner) => ring.set((base + corner * POINT_BYTES) & RING_MASK, point));
        const paint = (u: number, v: number): number => texel(u, v, first & 1, second & 1);
        for (let c = 0; c + 2 < corners; c++) {
            const [a, b, d] = [placed[c], placed[c + 1], placed[c + 2]];
            /* a quad's second half names its corners the other way round */
            if (a && b && d) out.push({ corners: c === 0 ? [a, b, d] : [b, a, d], texel: paint });
        }
    }
    return out;
}

const PLAIN_FACE_BYTES = 12;

/** Faces of one colour: the colour, then each corner's point, never a reused one. */
function readPlainFaces(view: DataView, { at, count, quad, points }: Omit<FaceList, 'texel'>): ModelFace[] {
    const out: ModelFace[] = [];
    for (let i = 0; i < count; i++) {
        const face = at + i * PLAIN_FACE_BYTES;
        const colour = (0xff000000 | (view.getUint32(face, true) & 0xffffff)) >>> 0;
        const placed = Array.from({ length: quad ? 4 : 3 }, (_, corner): ModelCorner => {
            const point = points[view.getUint16(face + 4 + corner * 2, true) >> 3];
            if (!point) throw new Error(`plain face ${i} names a point that isn’t there`);
            return { point, u: 0, v: 0 };
        });
        for (let c = 0; c + 2 < placed.length; c++) {
            const [a, b, d] = [placed[c], placed[c + 1], placed[c + 2]];
            if (a && b && d) out.push({ corners: c === 0 ? [a, b, d] : [b, a, d], texel: () => colour });
        }
    }
    return out;
}

const FIRST_MODEL_RECORD = 3193;
const RECORDS_A_MODEL = 3;
/* every monster's second movement is how it stands while it waits its turn */
const STANDING = 1;

/** A model standing as it does between turns, or null on a disc that leaves it out. */
export function readCcModel(discFs: Pick<CcDiscFs, 'readRecord'>, model: number): ModelFace[] | null {
    const record = FIRST_MODEL_RECORD + model * RECORDS_A_MODEL;
    const texture = discFs.readRecord(record);
    const file = discFs.readRecord(record + 1);
    if (!texture || !file) return null;
    const [shape, bones, , movements] = ccModelParts(file);
    if (!shape || !bones || !movements) throw new Error(`model ${model} is missing a part`);
    const pose = ccPose(movements, STANDING, viewOf(bones).getUint32(0, true));
    return ccModelFaces(shape, ccBonePlacements(bones, pose), ccTexture(texture));
}
