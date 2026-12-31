/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import { spyroListed, spyroSections, spyroView } from './level-file.js';

/*
 * The world of a level: pieces, each with a rough set of faces for the distance and a fine one for close by. The fine one is
 * read. Everything is in the engine's own units: x east, y north and z up.
 */
/** The sections of a world's part, in their order. */
const SECTION = { pieces: 1, special: 3, collision: 4, portals: 6 } as const;
/** A piece's first bytes: where it is, then how many of everything it has. */
const PIECE = { y: 8, x: 10, z: 14, fine: 20, roughWords: 23, bytes: 28 } as const;
const [WORD, FACE_BYTES] = [4, 16];
/** A corner's numbers and a piece's own place are counted in sixteenths. */
export const SPYRO_STEP = 16;
const NO_PICTURE = 0xff;
const SEE_THROUGH = 0x80;
const FLIPPED = 0x2;
const BOTH_SIDES = 0x4;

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

export function spyroFaces(world: Uint8Array): SpyroFaces {
    const view = spyroView(world);
    const sections = spyroSections(world, 0, SECTION.pieces + 1);
    const pieces = spyroListed(world, sections[SECTION.pieces] ?? 0).map(at => pieceAt(world, at));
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
        /* two lists of colours: what is laid over the pictures close by, then the plain ones the pictures fade to far away */
        const colours = piece.fine + WORD * piece.corners;
        const faces = colours + 2 * WORD * piece.colours;
        for (let k = 0; k < piece.faces; k++, face++) {
            const at = faces + FACE_BYTES * k;
            for (let corner = 0; corner < 4; corner++) {
                const [which, tint] = [world[at + 3 - corner] ?? 0, world[at + WORD + 3 - corner] ?? 0];
                guard(which < piece.corners && tint < piece.colours, 'a face names a corner its piece has not');
                const packed = view.getUint32(piece.fine + WORD * which, true);
                const to = 12 * face + 3 * corner;
                out.at[to] = SPYRO_STEP * (place[0] + (packed >>> 21));
                out.at[to + 1] = SPYRO_STEP * (place[1] + ((packed >>> 10) & 0x7ff));
                out.at[to + 2] = SPYRO_STEP * (place[2] + (packed & 0x3ff));
                out.colour[4 * face + corner] = view.getUint32(colours + WORD * tint, true) & 0xffffff;
            }
            const [picture = 0, turn = 0] = world.subarray(at + 8, at + 10);
            const flags = world[at + 12] ?? 0;
            out.isTriangle[face] = world[at] === world[at + 1] ? 1 : 0;
            out.picture[face] = picture === NO_PICTURE ? -1 : picture & 0x7f;
            out.isSeeThrough[face] = picture !== NO_PICTURE && (picture & SEE_THROUGH) !== 0 ? 1 : 0;
            out.turn[face] = turn & 3;
            out.piece[face] = i;
            out.up[face] = upOf(out.at, face, flags);
        }
    });
    return out;
}

/** The game draws a face whose corners go with the clock on the screen, or against it where the face says so. */
function upOf(at: Int32Array, face: number, flags: number): number {
    const x = (corner: number): number => at[12 * face + 3 * corner] ?? 0;
    const y = (corner: number): number => at[12 * face + 3 * corner + 1] ?? 0;
    const turn = (x(1) - x(0)) * (y(2) - y(0)) - (x(2) - x(0)) * (y(1) - y(0)) + ((x(2) - x(0)) * (y(3) - y(0)) - (x(3) - x(0)) * (y(2) - y(0)));
    if (turn === 0) return 0;
    if ((flags & BOTH_SIDES) !== 0) return 1;
    return turn < 0 === ((flags & FLIPPED) === 0) ? 1 : -1;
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
const GROUND = { coded: 4, triangles: 16, zones: 20, codes: 24, bytes: 12 } as const;
const NOT_SPECIAL = 0x3f;

export function spyroGround(world: Uint8Array): SpyroGround {
    const view = spyroView(world);
    const sections = spyroSections(world, 0, SECTION.collision + 1);
    const start = (sections[SECTION.collision] ?? 0) + WORD;
    const kinds = spyroListed(world, sections[SECTION.special] ?? 0).map(at => world[at]);
    const word = (at: number): number => view.getUint32(start + at, true);
    const [coded, triangles, zones, codes] = [word(GROUND.coded), start + word(GROUND.triangles), start + word(GROUND.zones), start + word(GROUND.codes)];
    const count = Math.floor((zones - triangles) / GROUND.bytes);
    guard(count > 0 && coded <= count && codes + coded <= world.length, 'the ground of a level is cut short');
    const at = new Int32Array(9 * count);
    const isHarmful = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        for (let axis = 0; axis < 3; axis++) {
            const packed = view.getInt32(triangles + GROUND.bytes * i + WORD * axis, true);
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

export function spyroPortals(world: Uint8Array): SpyroPortal[] {
    const view = spyroView(world);
    /* the list has no length of its own: it follows the sky */
    const sky = spyroSections(world, 0, SECTION.portals)[SECTION.portals - 1] ?? 0;
    let at = sky + view.getUint32(sky, true);
    const count = view.getUint32(at, true);
    at += WORD;
    return Array.from({ length: count }, () => {
        const corners = view.getUint32(at + WORD * PORTAL.corners, true);
        guard(corners > 0 && corners < 256, () => `a portal has ${corners} corners`);
        const middle = (axis: number): number => {
            let all = 0;
            for (let i = 0; i < corners; i++) all += view.getInt32(at + WORD * (PORTAL.words + 3 * i + axis), true);
            return Math.round(all / corners);
        };
        const portal = { level: view.getInt32(at + WORD * PORTAL.level, true), x: middle(0), y: middle(1), z: middle(2) };
        at += WORD * (PORTAL.words + 3 * corners + PORTAL.skyWords);
        at += view.getUint32(at, true);
        return portal;
    });
}
