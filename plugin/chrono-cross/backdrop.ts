import { extent, guard } from '@gameslate/sdk';
import { parseCpt } from './disc-fs.js';
import { maybeDecompressSszl } from './sszl.js';

/*
 * A room's painted backdrop and the camera it was painted for, both off the player's disc.
 *
 * Worked out from the disc's own files and the recorded runs (2026-12-25), with neither public
 * Chrono Cross repository opened:
 * - Room file, subfile 0: the camera. A 3x3 turn (4096 = 1), a move, the distance to the screen in
 *   pixels, then how far the picture scrolls each way (most and least x, most and least y), a count of
 *   layers and a word pair for each: 0 for one that isn't drawn as the room opens.
 * - Subfile 1: tables of 256 colours. Subfile 7: 16x16 pieces in groups, 12 bytes a piece: where it
 *   goes, where its pixels are in video memory with its colour table, its layer, and its depth.
 * - The room's third file: the blocks of pixels, each with its place in video memory.
 * The picture's (160, 120) is the camera's middle: the runs' screens and characters agree
 * (`backdrop.disc.test.ts`).
 */

export const CC_SCREEN = { width: 320, height: 240 } as const;
const ONE = 4096;
export const CC_PIECE = 16;
const PIECE_BYTES = 12;
const TABLE_COLOURS = 256;
const VIDEO = { width: 1024, height: 512 } as const;
/** The pieces' rows count from the lower half of video memory. */
const PIECES_FROM_ROW = 256;
const PIXEL_BLOCK = 1;

export interface CcCamera {
    readonly turn: readonly number[];
    readonly move: readonly [number, number, number];
    /** The screen's distance, in pixels. */
    readonly screen: number;
}

export interface CcPiece {
    readonly x: number;
    readonly y: number;
    readonly videoX: number;
    readonly videoY: number;
    readonly table: number;
    /** Which of the room's layers it moves with; 0 is the picture itself. */
    readonly layer: number;
    /** How it's mixed with what is behind: 0 for not at all. */
    readonly blend: number;
    /** How far back it's drawn: the higher, the further. */
    readonly depth: number;
}

/** The picture's frame on the screen the camera looks through. */
export interface CcFrame {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

/** What the Map needs to place a room as its camera sees it, picture or not. */
export interface CcView {
    readonly camera: CcCamera;
    /** Null for the one room with no picture of its own (387). */
    readonly frame: CcFrame | null;
}

export interface CcBackdrop extends CcFrame {
    readonly camera: CcCamera;
    readonly pieces: readonly CcPiece[];
    readonly colours: Uint16Array;
    /** Video memory as bytes: two of these pixels to each of its own. */
    readonly pixels: Uint8Array;
}

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

const LAYERS_AT = 18;

function readCamera(b: Uint8Array): { camera: CcCamera; shown: ReadonlySet<number> } {
    const v = viewOf(b);
    const at = (i: number): number => v.getInt16(2 * i, true);
    const layers = Array.from({ length: at(LAYERS_AT) }, (_, i) => i);
    return {
        camera: { turn: Array.from({ length: 9 }, (_, i) => at(i) / ONE), move: [at(9), at(10), at(11)], screen: at(12) },
        shown: new Set(layers.filter(i => LAYERS_AT + 2 + 2 * i < b.length >> 1 && at(LAYERS_AT + 2 + 2 * i) !== 0)),
    };
}

function readPieces(b: Uint8Array): CcPiece[] {
    const v = viewOf(b);
    const groups = v.getUint32(0, true);
    const count = v.getUint32(4 + 4 * groups, true);
    const base = 8 + 4 * groups;
    return Array.from({ length: count }, (_, i): CcPiece => {
        const o = base + PIECE_BYTES * i;
        const where = v.getUint16(o + 6, true);
        const kind = v.getUint16(o + 8, true);
        return {
            x: v.getInt16(o, true),
            y: v.getInt16(o + 2, true),
            videoX: v.getUint16(o + 4, true) & 0x3ff,
            videoY: where & 0x7ff,
            table: where >>> 11,
            layer: kind & 0xff,
            blend: kind >>> 12 === 2 ? 0 : kind >>> 12,
            depth: v.getUint16(o + 10, true),
        };
    });
}

function readPixels(file: Uint8Array): Uint8Array {
    const video = new Uint8Array(VIDEO.width * 2 * VIDEO.height);
    for (const block of parseCpt(file)) {
        const v = viewOf(block);
        if (block.length < 20 || v.getUint32(4, true) !== PIXEL_BLOCK) continue;
        const [x, y, w, h] = [v.getUint16(12, true), v.getUint16(14, true), v.getUint16(16, true), v.getUint16(18, true)];
        for (let row = 0; row < h; row++) video.set(block.subarray(20 + row * w * 2, 20 + (row + 1) * w * 2), ((y + row) * VIDEO.width + x) * 2);
    }
    return video;
}

const CAMERA_BYTES = 34;

function readParts(room: Uint8Array): CcView & { readonly pieces: readonly CcPiece[]; readonly tables: Uint8Array | undefined } {
    const [cameraPart, tables, , , , , , piecesPart] = parseCpt(room);
    guard(cameraPart !== undefined && cameraPart.length >= CAMERA_BYTES, 'a Chrono Cross room has no camera');
    const { camera, shown } = readCamera(cameraPart);
    const pieces = piecesPart?.length ? readPieces(maybeDecompressSszl(piecesPart)).filter(p => shown.has(p.layer)) : [];
    const still = pieces.filter(p => p.layer === 0);
    if (still.length === 0) return { camera, frame: null, pieces, tables };
    const across = extent(still.map(p => p.x), 'pieces of a Chrono Cross backdrop');
    const down = extent(still.map(p => p.y), 'pieces of a Chrono Cross backdrop');
    const frame = { left: across.min, top: down.min, width: across.max + CC_PIECE - across.min, height: down.max + CC_PIECE - down.min };
    return { camera, frame, pieces, tables };
}

export const readCcView = (room: Uint8Array): CcView => {
    const { camera, frame } = readParts(room);
    return { camera, frame };
};

/** Null for a room with no picture of its own. */
export function readCcBackdrop(room: Uint8Array, pictures: Uint8Array): CcBackdrop | null {
    const { camera, frame, pieces, tables } = readParts(room);
    if (!frame || !tables) return null;
    const bytes = maybeDecompressSszl(tables);
    const v = viewOf(bytes);
    return {
        camera,
        ...frame,
        pieces,
        colours: Uint16Array.from({ length: bytes.length >> 1 }, (_, i) => v.getUint16(2 * i, true)),
        pixels: readPixels(pictures),
    };
}

/** A piece's pixel as the console's colour; 0 is see-through. */
export function pieceColour(b: CcBackdrop, p: CcPiece, x: number, y: number): number {
    const index = b.pixels[((p.videoY + PIECES_FROM_ROW + y) * VIDEO.width + p.videoX) * 2 + x] ?? 0;
    return b.colours[p.table * TABLE_COLOURS + index] ?? 0;
}

type Row = readonly [number, number, number, number];
export type CameraMatrix = readonly [...Row, ...Row, ...Row];

/** Where the app puts a spot of the room, y up, by a floor's `camera`; null behind it (the core's ticket Ryandev/gameslate#829). */
export function throughMatrix(m: CameraMatrix, [x, y, z]: readonly [number, number, number]): [number, number] | null {
    const [pu, pv, w] = [m.slice(0, 4), m.slice(4, 8), m.slice(8)].map(([a = 0, b = 0, c = 0, d = 0]) => a * x + b * y + c * z + d);
    return pu === undefined || pv === undefined || w === undefined || w <= 0 ? null : [pu / w, pv / w];
}

/** Where the camera puts a point (the game's own axes, y down), with the picture's middle at (160, 120), and how far off it is; null behind the camera. */
export function throughCamera({ turn, move, screen }: CcCamera, [x, y, z]: readonly [number, number, number]): [number, number, number] | null {
    const row = (i: number): number => (turn[3 * i] ?? 0) * x + (turn[3 * i + 1] ?? 0) * y + (turn[3 * i + 2] ?? 0) * z + (move[i] ?? 0);
    const far = row(2);
    if (far <= 0) return null;
    return [CC_SCREEN.width / 2 + (screen * row(0)) / far, CC_SCREEN.height / 2 + (screen * row(1)) / far, far];
}

/**
 * The camera as the Map's floor carries it, for a drawing `scale` times the picture and moved by `left` and `top`:
 * rows of a 3x4 matrix from the room's own units, y up, to `[u * w, v * w, w]`, `w` how far off the spot is.
 */
export function cameraMatrix({ turn, move, screen }: CcCamera, { scale, left, top }: { readonly scale: number; readonly left: number; readonly top: number }): CameraMatrix {
    /* the game's y runs down; 0 - n, so a 0 is never written as -0 */
    const row = (i: number): Row => [turn[3 * i] ?? 0, 0 - (turn[3 * i + 1] ?? 0), turn[3 * i + 2] ?? 0, move[i] ?? 0];
    const far = row(2);
    const onDrawing = (own: Row, middle: number): Row => {
        const at = (k: 0 | 1 | 2 | 3): number => scale * screen * own[k] + middle * far[k];
        return [at(0), at(1), at(2), at(3)];
    };
    return [...onDrawing(row(0), scale * (CC_SCREEN.width / 2) + left), ...onDrawing(row(1), scale * (CC_SCREEN.height / 2) + top), ...far];
}
