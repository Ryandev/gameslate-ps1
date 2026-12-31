/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import { SPYRO_STEP, type SpyroFaceLook, type SpyroFormat } from './formats.js';
import { spyroView } from './level-file.js';

/*
 * The world of a level: pieces, each with a rough set of faces for the distance and a fine one for close by. The fine one is
 * read. Everything is in the engine's own units: x east, y north and z up.
 */
/** A piece's first bytes: where it is, then how many of everything it has. */
const PIECE = { y: 8, x: 10, z: 14, fine: 20, roughWords: 23, bytes: 28 } as const;
const [WORD, FACE_BYTES] = [4, 16];

export interface SpyroFaces {
    readonly count: number;
    /** x, y and z of four corners, round the face; a triangle has its third twice. */
    readonly at: Int32Array;
    /** The colour at each corner: red, green, blue in the low bytes. 128 leaves a picture as it is. */
    readonly colour: Uint32Array;
    /** Which of the level's pictures it wears; -1 for a face of plain colour. */
    readonly picture: Int16Array;
    /** Quarter turns of the picture on a triangle. */
    readonly turn: Uint8Array;
    readonly isTriangle: Uint8Array;
    readonly isSeeThrough: Uint8Array;
    /** Which side of it the game draws, looked at from above: 1 its face, -1 its back (so not drawn), 0 on edge; both sides counts as its face. */
    readonly up: Int8Array;
    /** Which piece it is in. */
    readonly piece: Uint16Array;
}

interface Piece {
    readonly at: number;
    readonly corners: number;
    readonly colours: number;
    readonly faces: number;
    readonly fine: number;
}

function pieceAt(world: Uint8Array, at: number): Piece {
    const [corners = 0, colours = 0, faces = 0, rough = 0] = world.subarray(at + PIECE.fine, at + PIECE.fine + WORD);
    const fine = at + PIECE.bytes + WORD * rough;
    guard(fine + WORD * (corners + 2 * colours) + FACE_BYTES * faces <= world.length, 'a piece of the world is cut short');
    return { at, corners, colours, faces, fine };
}

export function spyroFaces(world: Uint8Array, format: Pick<SpyroFormat, 'world' | 'face' | 'heightStep'>): SpyroFaces {
    const view = spyroView(world);
    const pieces = format.world(world).pieces.map(at => pieceAt(world, at));
    const count = pieces.reduce((all, { faces }) => all + faces, 0);
    const out = {
        count,
        at: new Int32Array(12 * count),
        colour: new Uint32Array(4 * count),
        picture: new Int16Array(count),
        turn: new Uint8Array(count),
        isTriangle: new Uint8Array(count),
        isSeeThrough: new Uint8Array(count),
        up: new Int8Array(count),
        piece: new Uint16Array(count),
    };
    let face = 0;
    pieces.forEach((piece, i) => {
        const place = [view.getUint16(piece.at + PIECE.x, true), view.getUint16(piece.at + PIECE.y, true), view.getUint16(piece.at + PIECE.z, true)] as const;
        const height = format.heightStep(world, piece.at);
        /* two lists of colours: what is laid over the pictures close by, then the plain ones the pictures fade to far away */
        const colours = piece.fine + WORD * piece.corners;
        const faces = colours + 2 * WORD * piece.colours;
        for (let k = 0; k < piece.faces; k++, face++) {
            const at = faces + FACE_BYTES * k;
            const isTriangle = world[at] === world[at + 1];
            for (let corner = 0; corner < 4; corner++) {
                /* a triangle's last corner is its third again, and its colour nothing the game reads */
                const from = isTriangle && corner === 3 ? 1 : 3 - corner;
                const [which, tint] = [world[at + from] ?? 0, world[at + WORD + from] ?? 0];
                guard(which < piece.corners && tint < piece.colours, 'a face names a corner its piece has not');
                const packed = view.getUint32(piece.fine + WORD * which, true);
                const to = 12 * face + 3 * corner;
                out.at[to] = SPYRO_STEP * (place[0] + (packed >>> 21));
                out.at[to + 1] = SPYRO_STEP * (place[1] + ((packed >>> 10) & 0x7ff));
                out.at[to + 2] = SPYRO_STEP * place[2] + height * (packed & 0x3ff);
                out.colour[4 * face + corner] = view.getUint32(colours + WORD * tint, true) & 0xffffff;
            }
            const look = format.face(world, at);
            out.isTriangle[face] = isTriangle ? 1 : 0;
            out.picture[face] = look.picture;
            out.isSeeThrough[face] = look.isSeeThrough ? 1 : 0;
            out.turn[face] = look.turn;
            out.piece[face] = i;
            out.up[face] = upOf(out.at, face, look);
        }
    });
    return out;
}

/** The game draws a face whose corners go with the clock on the screen, or against it where the face says so. */
function upOf(at: Int32Array, face: number, { isFlipped, isBothSides }: Pick<SpyroFaceLook, 'isFlipped' | 'isBothSides'>): number {
    const x = (corner: number): number => at[12 * face + 3 * corner] ?? 0;
    const y = (corner: number): number => at[12 * face + 3 * corner + 1] ?? 0;
    const turn = (x(1) - x(0)) * (y(2) - y(0)) - (x(2) - x(0)) * (y(1) - y(0)) + ((x(2) - x(0)) * (y(3) - y(0)) - (x(3) - x(0)) * (y(2) - y(0)));
    if (turn === 0) return 0;
    if (isBothSides) return 1;
    return turn < 0 === !isFlipped ? 1 : -1;
}

/** What Spyro can touch. */
export interface SpyroGround {
    readonly count: number;
    /** x, y and z of three corners. */
    readonly at: Int32Array;
    /** Water, lava and the like, that he can't stand in. */
    readonly isHarmful: Uint8Array;
}
/** The kind of a special floor that hurts him. */
const HARMFUL = 0;
const TRIANGLE_BYTES = 12;
const NOT_SPECIAL = 0x3f;

export function spyroGround(world: Uint8Array, format: Pick<SpyroFormat, 'world'>): SpyroGround {
    const view = spyroView(world);
    const { special, ground: { coded, triangles, triangleEnd, codes } } = format.world(world);
    const kinds = special.map(at => world[at]);
    const count = Math.floor((triangleEnd - triangles) / TRIANGLE_BYTES);
    guard(count > 0 && coded <= count && codes + coded <= world.length, 'the ground of a level is cut short');
    const at = new Int32Array(9 * count);
    const isHarmful = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        for (let axis = 0; axis < 3; axis++) {
            const packed = view.getInt32(triangles + TRIANGLE_BYTES * i + WORD * axis, true);
            const first = packed & 0x3fff;
            /* a height's two steps go up only, a byte each; the others have a sign and nine bits */
            const [second, third] = axis === 2 ? [(packed >>> 16) & 0xff, packed >>> 24] : [(packed << 9) >> 23, packed >> 23];
            at[9 * i + axis] = SPYRO_STEP * first;
            /* the game goes round them the other way: so, one that faces up goes against the clock from above */
            at[9 * i + 3 + axis] = SPYRO_STEP * (first + third);
            at[9 * i + 6 + axis] = SPYRO_STEP * (first + second);
        }
        const code = i < coded ? (world[codes + i] ?? 0) & NOT_SPECIAL : NOT_SPECIAL;
        if (code !== NOT_SPECIAL && kinds[code] === HARMFUL) isHarmful[i] = 1;
    }
    return { count, at, isHarmful };
}

/** A way into another level: a window in the wall, with that level's sky in it. */
export interface SpyroPortal {
    /** The level it leads to, by the game's own number. */
    readonly level: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
const PORTAL = { corners: 1, level: 7, words: 8, skyWords: 5 } as const;
/** The later way: five corners, then what is seen through it, and the level. */
const LISTED = { bytes: 0x44, corners: 5, level: 0x42 } as const;

export function spyroPortals(world: Uint8Array, format: Pick<SpyroFormat, 'world' | 'portals'>): SpyroPortal[] {
    const view = spyroView(world);
    let at = format.world(world).portals;
    const middle = (from: number, corners: number, axis: number): number => {
        let all = 0;
        for (let i = 0; i < corners; i++) all += view.getInt32(from + WORD * (3 * i + axis), true);
        return Math.round(all / corners);
    };
    const portalAt = (level: number, from: number, corners: number): SpyroPortal => ({ level, x: middle(from, corners, 0), y: middle(from, corners, 1), z: middle(from, corners, 2) });
    if (format.portals === 'listed') {
        const list = at + 2 * WORD;
        const found = Array.from({ length: view.getUint32(at + WORD, true) }, (_, i) => portalAt(view.getUint16(list + LISTED.bytes * i + LISTED.level, true), list + LISTED.bytes * i, LISTED.corners));
        /* a level that is flown into has one for its own sky, which stands nowhere */
        return found.filter(({ x, y, z }) => x !== 0 || y !== 0 || z !== 0);
    }
    const count = view.getUint32(at, true);
    at += WORD;
    return Array.from({ length: count }, () => {
        const corners = view.getUint32(at + WORD * PORTAL.corners, true);
        guard(corners > 0 && corners < 256, () => `a portal has ${corners} corners`);
        const portal = portalAt(view.getInt32(at + WORD * PORTAL.level, true), at + WORD * PORTAL.words, corners);
        at += WORD * (PORTAL.words + 3 * corners + PORTAL.skyWords);
        at += view.getUint32(at, true);
        return portal;
    });
}
