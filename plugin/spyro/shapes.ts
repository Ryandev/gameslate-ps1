/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard, guardNotNull } from '@mabelguide/sdk';
import { PLAIN, type ModelCorner, type ModelFace, type Vec3 } from '../model-render.js';
import { SPYRO_PICTURE_BYTES, spyroView } from './level-file.js';
import type { SpyroThing } from './things.js';

/*
 * The shape of a thing that walks about, as the game draws it close by (open-spyro's `EmitActorDrawList` and `RelocateActorMeshHeader`):
 * for each of its moves a list of frames, each with a place for every corner, and the faces with their colours and pictures. Armour shines
 * (`EmitSecondaryActorPrimitives`): its faces wear a picture of light that depends on which way each corner lies from the thing's own place.
 */
const WORD = 4;
const SHAPE = { moves: 0, shared: 0x34, firstMove: 0x38 } as const;
const MOVE = { frames: 0x00, isPlayers: 0x04, step: 0x06, corners: 0x08, faces: 0x14, colours: 0x18, firstFrame: 0x24, frameBytes: 8 } as const;
const NO_MOVE = 0xffffffff;
/** A frame's two words: where its corners are, then how many words of them come whole and where its own faces are. */
const [CORNERS_AT, OWN_FACES] = [0x1fffff, 0xffff];
const LAST = 0x80000000;
/** What a face says of itself in its first word. */
const FACE = { isQuad: 0x80000000, isHidden: 8, isSign: 4, shines: 4, isPictured: 2, isBothSides: 1 } as const;
const BYTES = { sign: 0x14, quad: 0xc, triangle: 8, picture: 0xc } as const;
const [NINE_BITS, CLEAR, LEFT, ROW_WORDS] = [0x1ff, 0, 512, 512];
const eightBits = (five: number): number => (five << 3) | (five >> 2);
const WHITE = ((255 << 24) | (PLAIN << 16) | (PLAIN << 8) | PLAIN) >>> 0;

/** Bits of a word as a signed number: how many, from which. */
const signed = (word: number, from: number, count: number): number => (word << (32 - from - count)) >> (32 - count);

/** Where each corner is in one frame: the first is whole, and then each says whether the next is whole or a step from it. */
function cornersOf(shape: DataView, { at, steps, count, shift }: { readonly at: number; readonly steps: number; readonly count: number; readonly shift: number }): Vec3[] {
    let [whole, step, isStep] = [at, steps, false];
    let [x, y, z] = [0, 0, 0];
    return Array.from({ length: count }, () => {
        if (isStep) {
            const by = shape.getInt16(step, true);
            step += 2;
            x -= signed(by, 6, 5) << shift;
            y -= signed(by, 1, 5) << shift;
            z += signed(by, 11, 5) << shift;
            isStep = (by & 1) !== 0;
        } else {
            const word = shape.getInt32(whole, true);
            whole += WORD;
            [x, y, z] = [signed(word, 11, 11), signed(word, 0, 12) * 2, signed(word, 21, 11)];
            isStep = (word & 1) !== 0;
        }
        return [x, y, z];
    });
}

/** The faces with what this frame has in place of them: an eye that shuts, a part that is out of sight. */
function facesIn(shape: DataView, { shared, faces, own }: { readonly shared: number; readonly faces: number; readonly own: number }): DataView {
    const bytes = shape.getUint32(faces, true) + WORD;
    const list = spyroView(new Uint8Array(shape.buffer, shape.byteOffset + faces, bytes).slice());
    if (own === 0) return list;
    let at = shared + WORD * own;
    for (let isLast = false; !isLast;) {
        const what = shape.getUint32(at, true);
        at += WORD;
        isLast = (what & LAST) !== 0;
        for (let i = 0; i < ((what >>> 24) & 0x7f); i++, at += WORD) list.setUint32((what & OWN_FACES) + WORD * i, shape.getUint32(at, true), true);
    }
    return list;
}

/** A face that is added to what lies under it lets it through, the more the darker the dot: of those only the dots as bright as this, of 31, are drawn. */
const FAINT = 24;
const [FIVE_BITS, ADDED] = [31, 1];
/** A dot of the picture a face wears, from the level's own picture memory. */
function texelIn(memory: DataView, { clut, page, isMixed = false }: { readonly clut: number; readonly page: number; readonly isMixed?: boolean }): ModelFace['texel'] {
    const wordAt = (x: number, y: number): number => memory.getUint16(2 * (y * ROW_WORDS + x - LEFT), true);
    const [clutX, clutY] = [(clut & 0x3f) * 16, (clut >> 6) & 0x1ff];
    const [pageX, pageY, depth] = [(page & 15) * 64, page & 0x10 ? 256 : 0, (page >> 7) & 3];
    guard(depth < 2 && pageX >= LEFT && clutX >= LEFT, () => `a face's picture lies at ${pageX},${pageY}, its colours at ${clutX},${clutY}`);
    const least = isMixed && ((page >> 5) & 3) === ADDED ? FAINT : 0;
    return (u, v) => {
        const word = wordAt(pageX + (depth === 0 ? u >> 2 : u >> 1), pageY + v);
        const colour = wordAt(clutX + (depth === 0 ? (word >> (4 * (u & 3))) & 15 : (word >> (8 * (u & 1))) & 255), clutY);
        const [red, green, blue] = [colour & FIVE_BITS, (colour >> 5) & FIVE_BITS, (colour >> 10) & FIVE_BITS];
        if (colour === CLEAR || Math.max(red, green, blue) < least) return 0;
        return ((255 << 24) | (eightBits(blue) << 16) | (eightBits(green) << 8) | eightBits(red)) >>> 0;
    };
}

export interface SpyroShine {
    readonly clut: number;
    readonly page: number;
    /** The picture is a dome seen from above, and not a band that goes round. */
    readonly isDome: boolean;
}
/** Where the file of what stands in a level has the picture its armour shines with. */
const SHINE = { clut: 0x80, page: 0x84 } as const;
const BAND = 1;
export function spyroShineOf(file: Uint8Array, { shines }: Pick<SpyroThing, 'shines'>): SpyroShine | undefined {
    const view = spyroView(file);
    return shines === 0 ? undefined : { clut: view.getUint32(SHINE.clut, true) >>> 16, page: view.getUint32(SHINE.page, true) >>> 16, isDome: shines !== BAND };
}
export interface SpyroPose {
    readonly moves: number;
    readonly frame: number;
    /** What its armour shines with, where it has any. */
    readonly shine?: SpyroShine | undefined;
}

/** The light's picture is 128 dots each way, a quarter turn to 32 of them from top to bottom and to 64 round it. */
const [SHINE_SIDE, RIM] = [128, 63];
function shineAt([x, y, z]: Vec3, isDome: boolean): { readonly u: number; readonly v: number } {
    const around = Math.atan2(x, z) / (2 * Math.PI);
    const down = SHINE_SIDE / 2 + (Math.asin(y / (Math.hypot(x, y, z) || 1)) / Math.PI) * SHINE_SIDE;
    if (!isDome) return { u: (around < 0 ? around + 1 : around) * SHINE_SIDE, v: Math.min(SHINE_SIDE - 1, down) };
    const out = Math.min(RIM, down);
    return { u: SHINE_SIDE / 2 + out * Math.cos(around * 2 * Math.PI), v: SHINE_SIDE / 2 + out * Math.sin(around * 2 * Math.PI) };
}
/** A face's corners with the light on them. One that lies over the picture's seam goes on past it, where the picture begins again. */
function shining([first, second, third]: ModelFace['corners'], isDome: boolean): ModelFace['corners'] {
    const lay = (corner: ModelCorner): ModelCorner => ({ ...corner, ...shineAt(corner.point, isDome) });
    const [a, b, c] = [lay(first), lay(second), lay(third)];
    const half = SHINE_SIDE / 2;
    if (isDome || Math.max(a.u, b.u, c.u) - Math.min(a.u, b.u, c.u) <= half) return [a, b, c];
    const past = (corner: ModelCorner): ModelCorner => (corner.u < half ? { ...corner, u: corner.u + SHINE_SIDE } : corner);
    return [past(a), past(b), past(c)];
}

/** One frame: where its corners are, its faces, and the light each of them may have. */
interface Posed {
    readonly corners: readonly Vec3[];
    readonly faces: DataView;
    readonly lightOf: (which: number) => Vec3;
}
function posed(shape: DataView, { moves, frame }: SpyroPose): Posed {
    const count = shape.getInt32(SHAPE.moves, true);
    guard(moves < count, () => `a shape of ${count} moves has no move ${moves}`);
    const [move, shared] = [shape.getUint32(SHAPE.firstMove + WORD * moves, true), shape.getUint32(SHAPE.shared, true)];
    guard(move !== NO_MOVE && frame < shape.getUint16(move + MOVE.frames, true), () => `move ${moves} of a shape has no frame ${frame}`);
    guard(shape.getUint8(move + MOVE.isPlayers) === 0, 'a shape that moves as the player does');
    const row = move + MOVE.firstFrame + MOVE.frameBytes * frame;
    const [at, more] = [shared + (shape.getUint32(row, true) & CORNERS_AT), shape.getUint32(row + WORD, true)];
    const colours = shared + shape.getUint32(move + MOVE.colours, true);
    return {
        corners: cornersOf(shape, { at, steps: at + WORD * (more >>> 24), count: shape.getUint8(move + MOVE.corners), shift: shape.getUint8(move + MOVE.step) + 1 }),
        faces: facesIn(shape, { shared, faces: shared + shape.getUint32(move + MOVE.faces, true), own: more & OWN_FACES }),
        lightOf: which => {
            const from = colours + WORD * which;
            return [shape.getUint8(from), shape.getUint8(from + 1), shape.getUint8(from + 2)];
        },
    };
}

/** One face of the list, and how long it is there. Nothing is drawn of one the game leaves out, or of a flat sign that is turned to who looks at it. */
function faceAt({ corners, faces, lightOf }: Posed, at: number, { memory, shine }: { readonly memory: DataView; readonly shine: SpyroShine | undefined }): { readonly bytes: number; readonly found: ModelFace[] } {
    const [what, paint] = [faces.getUint32(at, true), faces.getUint32(at + WORD, true)];
    const has = (bit: number): boolean => (what & bit) !== 0;
    const isQuad = has(FACE.isQuad);
    if (isQuad && has(FACE.isSign)) return { bytes: BYTES.sign, found: [] };
    const own = isQuad ? BYTES.quad : BYTES.triangle;
    const isPictured = has(FACE.isPictured);
    const bytes = own + (isPictured ? BYTES.picture : 0);
    if (has(FACE.isHidden)) return { bytes, found: [] };
    const worn = (word: number): number => (isPictured ? faces.getUint32(at + own + WORD * word, true) : 0);
    const [first, second, third] = [worn(0), worn(1), worn(2)];
    const light = !isQuad && has(FACE.shines) ? shine : undefined;
    const texelOf = (): ModelFace['texel'] => {
        if (light) return texelIn(memory, light);
        return isPictured ? texelIn(memory, { clut: first >>> 16, page: second >>> 16, isMixed: (paint & 1) !== 0 }) : () => WHITE;
    };
    const corner = (which: number, colour: number, uv: number): ModelCorner => {
        const point = corners[which & NINE_BITS];
        guardNotNull(point, () => `a face has corner ${which & NINE_BITS} of a shape of ${corners.length}`);
        return { point, u: uv & 0xff, v: (uv >> 8) & 0xff, light: lightOf(colour & NINE_BITS) };
    };
    const [a, b, c] = [corner(what >>> 22, paint >>> 19, first), corner(what >>> 13, paint >>> 10, second), corner(what >>> 4, paint >>> 1, third)];
    const sides: ModelFace['corners'][] = [[a, b, c]];
    if (isQuad) {
        const last = faces.getUint32(at + 2 * WORD, true);
        /* four corners are given the other way round */
        sides.splice(0, 1, [a, c, b], [b, c, corner(last >>> 2, last >>> 11, third >>> 16)]);
    }
    const texel = texelOf();
    return {
        bytes,
        found: sides.flatMap((side): ModelFace[] => {
            const [front, next, then] = light ? shining(side, light.isDome) : side;
            return [{ corners: [front, next, then], texel }, ...(has(FACE.isBothSides) ? [{ corners: [front, then, next] as const, texel }] : [])];
        }),
    };
}

/** A thing's faces in one frame of one of its moves, seen from behind it: to its right, down, and the way it looks. */
export function spyroShapeFaces(file: Uint8Array, memory: Uint8Array, pose: SpyroPose): ModelFace[] {
    guard(memory.length === SPYRO_PICTURE_BYTES, () => `a level's pictures are ${memory.length} bytes`);
    const [frame, wears] = [posed(spyroView(file), pose), { memory: spyroView(memory), shine: pose.shine }];
    const all: ModelFace[] = [];
    for (let at = WORD; at < frame.faces.byteLength;) {
        const { bytes, found } = faceAt(frame, at, wears);
        for (const face of found) all.push(face);
        at += bytes;
    }
    return all;
}
