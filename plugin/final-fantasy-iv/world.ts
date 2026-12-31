import { guard, guardNotNull } from '@mabelguide/sdk';
import type { TilePicture } from '../tile-map.js';
import { FFIV_ROM } from './addresses.js';
import type { FfivCartridge } from './cartridge.js';
import { FFIV_HALF, FFIV_KIND, unpackFfiv, type FfivSpot } from './field.js';
import { FFIV_SQUARE_PX, ffivColour } from './paint.js';

/* A world as one walks on it, from straight above. The game tilts and turns it as one flies; the squares are these. */
const SQUARES = 128;
/** Where each world's rows are, and how long a row is. */
const WORLDS = [
    { pointers: 0xb0000, rows: 0xb0480, size: 256 },
    /* its rows are twice as long, with nothing in the second half; one walks round it at 128 */
    { pointers: 0xb0200, rows: 0xb4480, size: 128 },
    { pointers: 0xb0400, rows: 0xb6180, size: 64 },
] as const;
/** On the first world a forest, a mountain and two more of their kind are four squares wide, and written as one. */
const WIDE: ReadonlySet<number> = new Set([0x00, 0x10, 0x20, 0x30]);
const WIDE_REST = 0x70;
/**
 * The way down under the ground, on the first world: the cartridge has it open, and the game draws a mountain over it and
 * its rim until a scene opens it. Its own square is nowhere else.
 */
export const FFIV_WAY_DOWN = { square: 0x7c, shut: 0x13, event: 0x30 } as const;
/** The lower door of the tower under the ground: a scene leads in, so it is no door in the lists, and another shuts it for good. */
export const FFIV_TOWER_DOOR = { world: 1, event: 0x58, map: 0x121, shutBy: 0x3b } as const;

export interface FfivWorldDoor extends FfivSpot {
    readonly map: number;
}
export interface FfivWorld {
    readonly size: number;
    readonly squares: Uint8Array;
    /** What a square is to walk on: the first bit is a person's. */
    readonly kindOf: (square: number) => number;
    readonly doors: readonly FfivWorldDoor[];
    readonly events: readonly (FfivSpot & { readonly event: number })[];
    /** The squares of the way down, where a world has one. */
    readonly wayDown: readonly FfivSpot[];
    readonly picture: () => TilePicture;
}

function rowOf(cartridge: FfivCartridge, at: number, size: number, isFirst: boolean): Uint8Array {
    if (!isFirst) return unpackFfiv(cartridge, at, size);
    const out = new Uint8Array(size);
    for (let from = at, i = 0; i < size; ) {
        const byte = cartridge.byte(from++);
        if (WIDE.has(byte)) {
            const next = WIDE_REST + 3 * (byte >> 4);
            out.set([byte, next, next + 1, next + 2].slice(0, size - i), i);
            i += 4;
            continue;
        }
        const run = (byte & 0x80) === 0 ? 1 : cartridge.byte(from++) + 1;
        out.fill(byte & 0x7f, i, i + run);
        i += run;
    }
    return out;
}

/** The 128 squares of a world, drawn: each small tile has its colours' row in a byte of its own. */
function drawSquares(cartridge: FfivCartridge, world: number): Uint32Array[] {
    const colours = Uint32Array.from({ length: 64 }, (_, i) => ffivColour(cartridge.word(FFIV_ROM.worldColours + 0x80 * world + 2 * i)));
    const graphics = FFIV_ROM.worldGraphics + 0x2000 * world;
    return Array.from({ length: SQUARES }, (_, square) => {
        const out = new Uint32Array(FFIV_SQUARE_PX * FFIV_SQUARE_PX);
        for (let quarter = 0; quarter < 4; quarter++) {
            const tile = cartridge.byte(FFIV_ROM.worldSquares + 0x200 * world + SQUARES * quarter + square);
            const row = cartridge.byte(FFIV_ROM.worldColourRows + 0x100 * world + tile);
            const pixels = cartridge.part(graphics + 32 * tile, 32);
            for (let i = 0; i < 64; i++) {
                const pair = pixels[i >> 1] ?? 0;
                const colour = row + ((i & 1) === 0 ? pair & 15 : pair >> 4);
                out[((quarter >> 1) * 8 + (i >> 3)) * FFIV_SQUARE_PX + (quarter & 1) * 8 + (i & 7)] = colours[colour & 63] ?? 0;
            }
        }
        return out;
    });
}

function paint(size: number, squares: Uint8Array, drawn: readonly Uint32Array[]): TilePicture {
    const width = size * FFIV_SQUARE_PX;
    const whole = new Uint32Array(width * width);
    for (const [i, number] of squares.entries()) {
        const square = drawn[number];
        guardNotNull(square, 'a world has a square its set has not');
        const at = (Math.floor(i / size) * width + (i % size)) * FFIV_SQUARE_PX;
        for (let line = 0; line < FFIV_SQUARE_PX; line++) whole.set(square.subarray(line * FFIV_SQUARE_PX, (line + 1) * FFIV_SQUARE_PX), at + line * width);
    }
    return { width, height: width, pixels: new Uint8Array(whole.buffer) };
}

const [IS_EVENT, NO_MORE] = [0xff, 0xffff];
function triggersOf(cartridge: FfivCartridge, world: number, acts: (spot: FfivSpot) => boolean): Pick<FfivWorld, 'doors' | 'events'> {
    const start = (n: number): number => FFIV_ROM.worldTriggerData + cartridge.word(FFIV_ROM.worldTriggers + 2 * n);
    /* the last world's end where the list's own filling begins */
    const end = world + 1 < WORLDS.length ? start(world + 1) : FFIV_ROM.triggers;
    const doors: FfivWorldDoor[] = [];
    const events: { x: number; y: number; event: number }[] = [];
    for (let at = start(world); at + 5 <= end && cartridge.word(at) !== NO_MORE; at += 5) {
        const [x = 0, y = 0, what = 0, first = 0] = cartridge.part(at, 5);
        if (!acts({ x, y })) continue;
        if (what === IS_EVENT) events.push({ x, y, event: first });
        else doors.push({ x, y, map: what | (world === 0 ? 0 : FFIV_HALF) });
    }
    return { doors, events };
}

/** Draws the mountain where the way down is, and says where that was. */
function shutWayDown(squares: Uint8Array, size: number): FfivSpot[] {
    const at = [...squares.keys()].filter(i => squares[i] === FFIV_WAY_DOWN.square);
    guard(at.length > 0, 'the first world has no way down');
    for (const i of at) for (const next of [i, i - 1, i + 1, i - size, i + size]) squares[next] = FFIV_WAY_DOWN.shut;
    return at.map(i => ({ x: i % size, y: Math.floor(i / size) }));
}

export function readFfivWorld(cartridge: FfivCartridge, world: number): FfivWorld {
    const known = WORLDS[world];
    guardNotNull(known, () => `the game has no world ${world}`);
    const { pointers, rows, size } = known;
    const squares = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) squares.set(rowOf(cartridge, rows + cartridge.word(pointers + 2 * y), size, world === 0), y * size);
    const wayDown = world === 0 ? shutWayDown(squares, size) : [];
    const kindOf = (square: number): number => cartridge.word(FFIV_ROM.worldKinds + 0x100 * world + 2 * square);
    return {
        size, squares, kindOf, wayDown,
        ...triggersOf(cartridge, world, ({ x, y }) => (kindOf(squares[y * size + x] ?? 0) & FFIV_KIND.acts) !== 0),
        picture: () => paint(size, squares, drawSquares(cartridge, world)),
    };
}
