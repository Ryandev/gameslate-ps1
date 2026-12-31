/*! Derived from theMagicalKarp/open-spyro and TheMobyCollective/spyro-2 (both CC0-1.0) */
import { spyroListed, spyroSections, spyroView } from './level-file.js';

/*
 * Where each of the games on this engine keeps the same things in a level's file. A piece, a triangle of the ground and a thing that
 * stands there are made the same in both; the way to them differs, and so does what a face says of its picture.
 */
export interface SpyroWorldParts {
    /** Where each piece of the world begins. */
    readonly pieces: readonly number[];
    /** Where each special floor's record begins. */
    readonly special: readonly number[];
    /** The ground: its triangles, then a byte for each of the first `coded` of them. */
    readonly ground: { readonly coded: number; readonly triangles: number; readonly triangleEnd: number; readonly codes: number };
    /** Where the list of portals begins. */
    readonly portals: number;
}
export interface SpyroFaceLook {
    /** Which of the level's pictures it wears; -1 for plain colour. */
    readonly picture: number;
    /** Quarter turns of the picture on a triangle. */
    readonly turn: number;
    readonly isSeeThrough: boolean;
    /** Its corners go round the other way. */
    readonly isFlipped: boolean;
    readonly isBothSides: boolean;
}
export interface SpyroFormat {
    /** A picture's own bytes in its list, and where in them the first of its four quarters is; `before` each picture has more, in a list of its own. How a see-through one is laid over what is behind it: always half and half, or as its page says. */
    readonly picture: { readonly before: number; readonly bytes: number; readonly quarters: number; readonly lays: 'half' | 'asItsPageSays' };
    readonly world: (world: Uint8Array) => SpyroWorldParts;
    /** What a face says of itself, from where it begins. */
    readonly face: (world: Uint8Array, at: number) => SpyroFaceLook;
    /** How much a corner's height counts in a piece, in the engine's own units. */
    readonly heightStep: (world: Uint8Array, piece: number) => number;
    readonly portals: 'loose' | 'listed';
    /** Bytes before the first section of what stands there, and which section lists it. */
    readonly things: { readonly head: number; readonly section: number };
}

const WORD = 4;
const NO_PICTURE = 0xff;
const SEE_THROUGH = 0x80;
const PICTURE = 0x7f;
/** A corner's numbers and a piece's own place are counted in sixteenths. */
export const SPYRO_STEP = 16;
/** The ground's own first words say where the rest of it is, from the word after its length. */
function groundAt(world: Uint8Array, section: number, at: { readonly coded: number; readonly triangles: number; readonly end: number; readonly codes: number }): SpyroWorldParts['ground'] {
    const [view, start] = [spyroView(world), section + WORD];
    const word = (which: number): number => view.getUint32(start + WORD * which, true);
    return { coded: word(at.coded), triangles: start + word(at.triangles), triangleEnd: start + word(at.end), codes: start + word(at.codes) };
}
/** What follows a section. */
const after = (world: Uint8Array, section: number): number => section + spyroView(world).getUint32(section, true);

/** Spyro the Dragon. The pages of a few pictures say added; seen from the game's own camera in Icy Flight, that came no nearer to its screen than half and half. */
export const SPYRO_FIRST: SpyroFormat = {
    picture: { before: 0x10, bytes: 0xa8, quarters: 8, lays: 'half' },
    world: world => {
        const [, pieces = 0, , special = 0, ground = 0, sky = 0] = spyroSections(world, 0, 6);
        return {
            pieces: spyroListed(world, pieces),
            special: spyroListed(world, special),
            ground: groundAt(world, ground, { coded: 1, triangles: 4, end: 5, codes: 6 }),
            portals: after(world, sky),
        };
    },
    face: (world, at) => {
        const [picture = 0, turn = 0, , , flags = 0] = world.subarray(at + 8, at + 13);
        const isPlain = picture === NO_PICTURE;
        return { picture: isPlain ? -1 : picture & PICTURE, turn: turn & 3, isSeeThrough: !isPlain && (picture & SEE_THROUGH) !== 0, isFlipped: (flags & 2) !== 0, isBothSides: (flags & 4) !== 0 };
    },
    heightStep: () => SPYRO_STEP,
    portals: 'loose',
    things: { head: 34 * WORD, section: 7 },
};

/** Spyro 2's pictures: their records, after the section's length and their number, and the byte that says see-through. */
const SECOND_PICTURE = { from: 8, bytes: 0x30, mixed: 7 } as const;
/** Spyro 2's pieces stand twice as tall as their numbers, but for the low, wide ones (water, for the most part), counted finely. */
const [TALL, FINE, IS_FINE] = [2 * SPYRO_STEP, SPYRO_STEP / 4, 0x10] as const;
/** Three words, a place, that stand between two sections. */
const PLACE_BYTES = 3 * WORD;

/** Spyro 2: a short table goes before the list of pieces, and the ground comes after two more sections. */
export const SPYRO_SECOND: SpyroFormat = {
    picture: { before: 0, bytes: SECOND_PICTURE.bytes, quarters: 0x10, lays: 'asItsPageSays' },
    world: world => {
        const [, pieces = 0, , , special = 0, last = 0] = spyroSections(world, 0, 6);
        const [ground = 0, sky = 0] = spyroSections(world, after(world, last) + PLACE_BYTES, 2);
        const table = spyroView(world).getUint32(pieces + WORD, true);
        return {
            pieces: spyroListed(world, pieces, table),
            special: spyroListed(world, special),
            ground: groundAt(world, ground, { coded: 1, triangles: 5, end: 6, codes: 6 }),
            portals: after(world, sky),
        };
    },
    face: (world, at) => {
        const [low = 0, high = 0] = world.subarray(at + 12, at + 14);
        const picture = low & PICTURE;
        const mixed = world[SECOND_PICTURE.from + SECOND_PICTURE.bytes * picture + SECOND_PICTURE.mixed] ?? 0;
        return { picture, turn: (high >> 4) & 3, isSeeThrough: (mixed & SEE_THROUGH) !== 0, isFlipped: (high & 4) !== 0, isBothSides: (high & 8) !== 0 };
    },
    heightStep: (world, piece) => (((world[piece + 5] ?? 0) & IS_FINE) === 0 ? TALL : FINE),
    portals: 'listed',
    things: { head: 0x2c, section: 8 },
};
