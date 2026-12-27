import { CC_PIECE, pieceColour, type CcBackdrop, type CcPiece } from './backdrop.js';

/* A room's picture for the Map: the game's own painted backdrop, as the room opens. */
export interface CcPainted {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

const lightOf = (c: number): number => Math.max(c & 31, (c >> 5) & 31, (c >> 10) & 31);
/** Of the console's 31 steps: what lies round a room, and under its water. */
const NEAR_BLACK = 2;

const WANTED = 90;
const STRONGEST = 0.55;
const DARK = 5;

/** One curve for a whole picture, from its middle brightness: black and white stay as they are. */
function liftFor(colours: Uint16Array): Uint8Array {
    const seen = new Uint32Array(32);
    let all = 0;
    for (const c of colours) {
        const light = lightOf(c);
        if (light < NEAR_BLACK) continue;
        seen[light] = (seen[light] ?? 0) + 1;
        all++;
    }
    let middle = 0;
    for (let sum = 0; middle < 31 && sum < all / 2; middle++) sum += seen[middle] ?? 0;
    const power = Math.max(STRONGEST, Math.min(1, Math.log(WANTED / 255) / Math.log(Math.max(2, middle) / 31)));
    /* near black is left alone, or the dark round a room turns into ground */
    return Uint8Array.from({ length: 32 }, (_, i) => Math.round(255 * Math.min((i / 31) ** power, i < DARK ? (i / DARK) * (DARK / 31) ** power : 1)));
}

/** The most a side a backdrop is still doubled at, to be sharp when it's zoomed in on. */
const DOUBLED = 500;

/** Lays a piece's colours down where `wanted` says so, by the one already there. */
function layDown(b: CcBackdrop, p: CcPiece, colours: Uint16Array, wanted: (there: number, own: number) => boolean): void {
    const [left, top] = [p.x - b.left, p.y - b.top];
    /* a drifting layer's pieces can lie partly or wholly out of the frame */
    const [x0, x1] = [Math.max(0, -left), Math.min(CC_PIECE, b.width - left)];
    const [y0, y1] = [Math.max(0, -top), Math.min(CC_PIECE, b.height - top)];
    for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            const at = (top + y) * b.width + left + x;
            const c = pieceColour(b, p, x, y);
            if (c !== 0 && wanted(colours[at] ?? 0, c)) colours[at] = c;
        }
}

/** The backdrop's own pixels as the room opens: its pieces laid down the furthest first. */
function laidDown(b: CcBackdrop): Uint16Array {
    const colours = new Uint16Array(b.width * b.height);
    const pieces = [...b.pieces].sort((q, r) => r.depth - q.depth);
    const furthest = pieces[0]?.depth;
    const solid = (p: CcPiece): boolean => p.blend === 0 || p.depth === furthest;
    /* a black piece on a layer of its own darkens the part of the room the player isn't in (170) */
    for (const p of pieces.filter(solid)) layDown(b, p, colours, (there, own) => p.layer === 0 || there === 0 || lightOf(own) >= NEAR_BLACK);
    /* light and haze over the picture come and go, so they're left out; but over nothing, or over
       black, the see-through piece is all there is to see: the water and grass of rooms 256, 290 and 422 */
    for (const p of pieces.filter(q => !solid(q))) layDown(b, p, colours, there => lightOf(there) < NEAR_BLACK);
    return colours;
}

/** The backdrop as the room opens. Its shape is its floor's own `viewBox` (`throughRoomCamera`, map.ts). */
export function backdropPicture(b: CcBackdrop): CcPainted {
    const scale = Math.max(b.width, b.height) <= DOUBLED ? 2 : 1;
    const [width, height] = [b.width * scale, b.height * scale];
    const own = laidDown(b);
    const lift = liftFor(own);
    const pixels = new Uint8Array(4 * width * height);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const c = own[Math.floor(y / scale) * b.width + Math.floor(x / scale)] ?? 0;
            if (c === 0) continue;
            const i = 4 * (y * width + x);
            pixels[i] = lift[c & 31] ?? 0;
            pixels[i + 1] = lift[(c >> 5) & 31] ?? 0;
            pixels[i + 2] = lift[(c >> 10) & 31] ?? 0;
            pixels[i + 3] = 255;
        }
    return { width, height, pixels };
}
