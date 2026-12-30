import { Bytes, guard, guardNotNull } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS, RE2_FLOORS, type Re2Build } from './addresses.js';
import { RE2_LOOKS, re2IsHalves, type Re2Drawn } from './map-rules.js';
import { re2FloorDotsIn, type Re2FloorDot, type Re2FloorOf } from './set-out.js';
import { re2FloorsOf, type Re2Floors, type Re2Piece } from './sheets.js';

/*
 * The pictures of the game's own map on the player's disc: `MAPS.PIX` has the pages, one after another, a figure of
 * four bits a dot; their colours are the second picture's in `ST0.TIM`, a row of sixteen for each look a room can have.
 */
const PAGES_FILE = 'COMMON/DATA/MAPS.PIX';
const COLOURS_FILE = 'COMMON/DATA/ST0.TIM';
const PAGE = { side: 256, rowBytes: 128, bytes: 256 * 128 } as const;

/** On a dot's colour: it shows half through. */
export const HALF_THROUGH = 0x8000;

/** The parts of a TIM picture's header: what follows it is one block with the colours, then one with the picture. */
const TIM = { mark: 0x10, blocks: 8, head: 12, across: 8, down: 10 } as const;
const COLOURS_A_ROW = 16;
/** The lower of the two pictures of the room in halves. */
const SECOND_PICTURE_BELOW = 72;

export interface Re2MapDisc {
    readonly build: Re2Build;
    readonly floors: Re2Floors;
    /** What is left of the narrowed room's width. */
    readonly narrowedWidth: number;
    /** The colour figure of a dot of a page. */
    dotAt(this: void, page: number, left: number, top: number): number;
    /** A colour as the game writes it: 15 bits, and the top one for half through. */
    colourOf(this: void, row: number, figure: number): number;
}

function fileOf(disc: PsxDisc, path: string): Bytes {
    const entry = disc.findFile(path);
    guardNotNull(entry, `the disc has no ${path}`);
    return new Bytes(disc.readRange(entry.lba, entry.size));
}

/** Where the colours of the file's second picture begin. */
function secondColours(tims: Bytes): { readonly at: number; readonly rows: number } {
    const blockAfter = (at: number): number => at + tims.readUInt32LE(at);
    const second = blockAfter(blockAfter(TIM.blocks));
    guard(tims.readUInt32LE(second) === TIM.mark, 'no second picture in the file of colours');
    const block = second + TIM.blocks;
    guard(tims.readUInt16LE(block + TIM.across) === COLOURS_A_ROW, 'the rows of colours are not of sixteen');
    return { at: block + TIM.head, rows: tims.readUInt16LE(block + TIM.down) };
}

export function openRe2Map(disc: PsxDisc): Re2MapDisc {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    guardNotNull(build, `not a disc of Resident Evil 2 that has been read: ${disc.buildId}`);
    const program = new Bytes(disc.exe.bytes);
    const inProgram = (address: number): number => address - disc.exe.loadAddress + (disc.exe.bytes.length - disc.exe.textSize);
    const floors = re2FloorsOf(build, (address, length) => program.subarray(inProgram(address), inProgram(address) + length));
    guardNotNull(floors, 'the program has no tables of its map');
    const pages = fileOf(disc, PAGES_FILE);
    guard(pages.length >= RE2_FLOORS.count * PAGE.bytes, 'the file of pages is short');
    const tims = fileOf(disc, COLOURS_FILE);
    const colours = secondColours(tims);
    return {
        build,
        floors,
        narrowedWidth: program.readUInt16LE(inProgram(build.narrowedWidth)),
        dotAt: (page, left, top) => {
            const two = pages.readUInt8(page * PAGE.bytes + (top % PAGE.side) * PAGE.rowBytes + ((left % PAGE.side) >> 1));
            return (left & 1) === 1 ? two >> 4 : two & 0xf;
        },
        colourOf: (row, figure) => {
            guard(row < colours.rows, () => `no row ${row} of colours`);
            return tims.readUInt16LE(colours.at + 2 * (row * COLOURS_A_ROW + figure));
        },
    };
}

/** The picture of a room in one look: the game's colour of each dot, row by row, 0 where nothing is drawn. */
export function re2Picture(disc: Re2MapDisc, floor: number, index: number, { look, isSecond }: Re2Drawn): Uint16Array {
    const on = disc.floors[floor];
    const piece: Re2Piece | undefined = on?.pieces[index];
    guard(on !== undefined && piece !== undefined, () => `no piece ${index} on page ${floor}`);
    guard(!isSecond || re2IsHalves(floor, index), 'only the room in halves has a second picture');
    const { left, top } = piece.from;
    const from = top + (isSecond ? SECOND_PICTURE_BELOW : 0);
    return Uint16Array.from({ length: piece.width * piece.height }, (_, i) =>
        disc.colourOf(look, disc.dotAt(on.page, left + (i % piece.width), from + Math.floor(i / piece.width))));
}

/** The colour of the room's floor: the one most of its half-through dots have. None in an outline. */
export function re2GroundOf(picture: Uint16Array): number | undefined {
    const dots = new Map<number, number>();
    for (const colour of picture) if ((colour & HALF_THROUGH) !== 0) dots.set(colour, (dots.get(colour) ?? 0) + 1);
    return [...dots].sort(([, a], [, b]) => b - a)[0]?.[0];
}

/** Where in each room there is floor to put a pin on, as the room looks once it is been in. */
export function re2FloorDots(disc: Re2MapDisc): Re2FloorOf {
    const known = new Map<string, readonly Re2FloorDot[]>();
    return ({ floor, piece: index }) => {
        const key = `${floor}-${index}`;
        const before = known.get(key);
        if (before) return before;
        const piece = disc.floors[floor]?.pieces[index];
        guard(piece !== undefined, () => `no piece ${index} on page ${floor}`);
        const picture = re2Picture(disc, floor, index, { look: RE2_LOOKS.been, isSecond: false });
        const ground = re2GroundOf(picture);
        const isIn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < piece.width && y < piece.height;
        const dots = re2FloorDotsIn(piece, (x, y) => isIn(x - piece.x, y - piece.y) && picture[(y - piece.y) * piece.width + x - piece.x] === ground);
        known.set(key, dots);
        return dots;
    };
}
