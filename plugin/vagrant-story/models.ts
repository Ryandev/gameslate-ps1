import { HOME, placeIn, placePoint, turnXyz, type ModelCorner, type ModelFace, type Placement, type Vec3 } from '../model-render.js';

/*
 * Vagrant Story's people, read from the player's disc: a shape file (OBJ/nn.SHP) of bones, points
 * tied to one bone each, faces and a 128x128 texture, and a movement file (OBJ/nn_*.SEQ) whose
 * movements each open with a turn for every bone. The layout is the one public documentation of the
 * game's files gives (morris/vstools, ser-pounce/rood-reverse), checked on the disc's shapes; no code
 * of either was taken.
 */

const SHAPE_MAGIC = 0x313048;
const HEADER_BYTES = 0xf8;
const BONES_AT = 0x138;
const BONE_BYTES = 16;
const GROUP_BYTES = 4;
const POINT_BYTES = 8;
const TRIANGLE = 0x24;
const QUAD = 0x2c;
/** A bone tied to none names one past the last there can be. */
const NO_BONE = 47;
const ONE_SIDED = 4;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

export interface VsShape {
    readonly bones: readonly { readonly length: number; readonly parent: number }[];
    readonly faces: (placements: readonly Placement[]) => ModelFace[];
}

export function readVsShape(file: Uint8Array): VsShape {
    const view = viewOf(file);
    if (view.getUint32(0, true) !== SHAPE_MAGIC) throw new Error('not a Vagrant Story shape file');
    const [bones, groups] = [view.getUint8(4), view.getUint8(5)];
    const faceCount = view.getUint16(6, true) + view.getUint16(8, true) + view.getUint16(10, true);
    const part = (at: number): number => view.getUint32(at, true) + HEADER_BYTES;
    const [magicAt, groupsAt, pointsAt, facesAt] = [part(0xf4), part(0x12c), part(0x130), part(0x134)];
    const texel = texture(view, magicAt + 8 + view.getUint32(magicAt + 4, true));
    return {
        bones: Array.from({ length: bones }, (_, i) => ({ length: view.getInt32(BONES_AT + i * BONE_BYTES, true), parent: view.getInt8(BONES_AT + i * BONE_BYTES + 4) })),
        faces: placements => {
            const points: Vec3[] = [];
            for (let g = 0; g < groups; g++) {
                const placement = placements[view.getUint8(groupsAt + g * GROUP_BYTES)];
                if (!placement) throw new Error(`points tied to a bone that isn’t there`);
                for (const end = view.getUint16(groupsAt + g * GROUP_BYTES + 2, true); points.length < end; ) {
                    const at = pointsAt + points.length * POINT_BYTES;
                    points.push(placePoint(placement, [view.getInt16(at, true), view.getInt16(at + 2, true), view.getInt16(at + 4, true)]));
                }
            }
            return readFaces(view, { at: facesAt, count: faceCount, points, texel });
        },
    };
}

interface Faces {
    readonly at: number;
    readonly count: number;
    readonly points: readonly Vec3[];
    readonly texel: (u: number, v: number) => number;
}

function readFaces(view: DataView, { at, count, points, texel }: Faces): ModelFace[] {
    const out: ModelFace[] = [];
    for (let i = 0; i < count; i++) {
        const [kind, size, sides] = [view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2)];
        if (kind !== TRIANGLE && kind !== QUAD) throw new Error(`unknown kind of face ${kind}`);
        const corners = kind === QUAD ? 4 : 3;
        const uvs = at + 4 + corners * 2;
        const placed = Array.from({ length: corners }, (_, c): ModelCorner => {
            const point = points[view.getUint16(at + 4 + c * 2, true) >> 2];
            if (!point) throw new Error(`face ${i} names a point that isn’t there`);
            /* a triangle's texture corners start from its last point */
            const uv = uvs + (corners === 3 ? (c + 1) % 3 : c) * 2;
            return { point, u: view.getUint8(uv), v: view.getUint8(uv + 1) };
        });
        for (let c = 0; c + 2 < corners; c++) {
            const [a, b, d] = [placed[c], placed[c + 1], placed[c + 2]];
            if (!a || !b || !d) continue;
            const front: ModelFace = { corners: c === 0 ? [a, b, d] : [b, a, d], texel };
            out.push(front);
            if (sides !== ONE_SIDED) out.push({ corners: c === 0 ? [b, a, d] : [a, b, d], texel });
        }
        at += size;
    }
    return out;
}

function texture(view: DataView, at: number): (u: number, v: number) => number {
    const [width, height, colours] = [view.getUint8(at + 5) * 2, view.getUint8(at + 6) * 2, view.getUint8(at + 7)];
    const table = at + 8;
    const image = table + colours * 2 * 2;
    return (u, v) => {
        if (u >= width || v >= height) return 0;
        const index = view.getUint8(image + v * width + u);
        const c = index < colours ? view.getUint16(table + index * 2, true) : 0;
        if (c === 0) return 0;
        const wide = (five: number): number => (five << 3) | (five >> 2);
        return ((0xff << 24) | (wide((c >> 10) & 31) << 16) | (wide((c >> 5) & 31) << 8) | wide(c & 31)) >>> 0;
    };
}

const MOVEMENTS_AT = 16;
const MOVEMENT_HEADER_BYTES = 10;
const PACK_SLOTS = 5;
const PACK_DATA = 0x40;
const PACK_OFFSETS = 0x2c;

/** The movements a cutscene's file (OBJ/Ennn.ESQ) keeps for one shape: five shapes' numbers, then where each one's are. */
export function vsCutsceneMovements(file: Uint8Array, shape: number): Uint8Array {
    const view = viewOf(file);
    for (let slot = 0; slot < PACK_SLOTS; slot++) {
        if (view.getUint32(4 + slot * 4, true) === shape) return file.subarray(PACK_DATA + view.getUint32(PACK_OFFSETS + slot * 4, true));
    }
    throw new Error(`the cutscene has no movements for shape ${shape}`);
}

/** Each bone's turn, then its place, at the start of a file's first movement, the whole turned as `facing`. */
export function vsPose(shape: Pick<VsShape, 'bones'>, movements: Uint8Array, facing: Placement = HOME): Placement[] {
    const view = viewOf(movements);
    const bones = view.getUint8(2);
    if (bones !== shape.bones.length) throw new Error(`a movement for ${bones} bones, not ${shape.bones.length}`);
    const data = view.getUint32(8, true) + 8;
    const from = MOVEMENTS_AT + MOVEMENT_HEADER_BYTES;
    const out: Placement[] = [];
    shape.bones.forEach(({ parent }, i) => {
        const at = data + view.getUint16(from + i * 2, true);
        /* these three are the file's only big-endian numbers */
        const turn = turnXyz([view.getInt16(at, false), view.getInt16(at + 2, false), view.getInt16(at + 4, false)]);
        const above = parent === NO_BONE ? undefined : out[parent];
        out.push(placeIn(above ?? facing, { turn, at: [above ? -(shape.bones[parent]?.length ?? 0) : 0, 0, 0] }));
    });
    return out;
}
