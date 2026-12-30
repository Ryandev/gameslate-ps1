import { Bytes, guard, guardNotNull, type FloorplanDrawingOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS, RE2_FLOORS } from './addresses.js';
import { re2FloorsOnDisc } from './map-disc.js';
import { re2IsHalves, type Re2Drawn } from './map-rules.js';
import { re2CellsOf, type Re2Cut } from './places.js';
import type { Re2Floors, Re2Piece } from './sheets.js';

/*
 * The game's own map, as its screen shows it: what the tests hold the Map's rooms, pins and places to. The Map itself draws the real rooms
 * and has nothing of these pictures. `MAPS.PIX` has the pages, one after another, a figure of four bits a dot; their colours are the second
 * picture's in `ST0.TIM`, a row of sixteen for each look a room can have.
 */
/** Where the program sets the width it leaves of one room of the laboratory in scenario B, on each disc, and which room it is. */
const NARROWED_WIDTH = { leon: 0x800640cc, claire: 0x80064050 } as const;
const RE2_NARROWED = { floor: 17, piece: 4 } as const;
const PAGES_FILE = 'COMMON/DATA/MAPS.PIX';
const COLOURS_FILE = 'COMMON/DATA/ST0.TIM';
const PAGE = { side: 256, rowBytes: 128, bytes: 256 * 128 } as const;

/** On a dot's colour: it shows half through. */
const HALF_THROUGH = 0x8000;

/** The parts of a TIM picture's header: what follows it is one block with the colours, then one with the picture. */
const TIM = { mark: 0x10, blocks: 8, head: 12, across: 8, down: 10 } as const;
const COLOURS_A_ROW = 16;
/** The lower of the two pictures of the room in halves. */
const SECOND_PICTURE_BELOW = 72;

export interface GamePages {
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

export function openGamePages(disc: PsxDisc): GamePages {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    guardNotNull(build, `not a disc of Resident Evil 2 that has been read: ${disc.buildId}`);
    const program = new Bytes(disc.exe.bytes);
    const inProgram = (address: number): number => address - disc.exe.loadAddress + (disc.exe.bytes.length - disc.exe.textSize);
    const pages = fileOf(disc, PAGES_FILE);
    guard(pages.length >= RE2_FLOORS.count * PAGE.bytes, 'the file of pages is short');
    const tims = fileOf(disc, COLOURS_FILE);
    const colours = secondColours(tims);
    return {
        floors: re2FloorsOnDisc(disc),
        narrowedWidth: program.readUInt16LE(inProgram(NARROWED_WIDTH[build.character])),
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
function re2Picture(disc: GamePages, floor: number, index: number, { look, isSecond }: Re2Drawn): Uint16Array {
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
function re2GroundOf(picture: Uint16Array): number | undefined {
    const dots = new Map<number, number>();
    for (const colour of picture) if ((colour & HALF_THROUGH) !== 0) dots.set(colour, (dots.get(colour) ?? 0) + 1);
    return [...dots].sort(([, a], [, b]) => b - a)[0]?.[0];
}

type Layer = FloorplanDrawingOutput['layers'][number];

const FIVE_BITS = 31;
const FULL = 255;

/** What the game's colour is on its own black page, where one marked half through shows at half its strength. */
function re2ColourHex(colour: number): string {
    const part = (shift: number): string => {
        const full = (((colour >> shift) & FIVE_BITS) * FULL) / FIVE_BITS;
        return Math.round((colour & HALF_THROUGH) === 0 ? full : full / 2).toString(16).padStart(2, '0');
    };
    return `#${part(0)}${part(5)}${part(10)}`;
}

interface Box {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    height: number;
}

/** The dots that are `isIn`, as boxes: runs along a row, joined to the same run of the row above. */
function boxesOf(width: number, height: number, isIn: (x: number, y: number) => boolean): Box[] {
    const done: Box[] = [];
    let open: Box[] = [];
    for (let y = 0; y < height; y++) {
        const next: Box[] = [];
        for (let x = 0; x < width; x++) {
            if (!isIn(x, y)) continue;
            const from = x;
            while (x + 1 < width && isIn(x + 1, y)) x++;
            const above = open.find(b => b.x === from && b.width === x + 1 - from);
            if (above) above.height++;
            next.push(above ?? { x: from, y, width: x + 1 - from, height: 1 });
        }
        for (const box of open) if (!next.includes(box)) done.push(box);
        open = next;
    }
    return done.concat(open);
}

interface Shape {
    readonly cell: string;
    readonly isFloor: boolean;
    readonly fill: string;
    readonly path: string;
}

function shapesOf(disc: GamePages, floor: number, index: number, { cut, isScenarioB }: GamePage): Shape[] {
    const piece = disc.floors[floor]?.pieces[index];
    guardNotNull(piece, `no piece ${index} on page ${floor}`);
    const { width, height } = piece;
    const isNarrowed = isScenarioB && floor === RE2_NARROWED.floor && index === RE2_NARROWED.piece;
    return re2CellsOf(floor, index).flatMap(({ id, drawn }) => {
        const picture = re2Picture(disc, floor, index, drawn);
        const colourAt = (x: number, y: number): number => (isNarrowed && x >= disc.narrowedWidth ? 0 : (picture[y * width + x] ?? 0));
        const ground = re2GroundOf(picture);
        return [...new Set(picture)].filter(colour => colour !== 0).flatMap((colour): Shape[] => {
            /* the floor goes on under the walls and doors, or a hair of the page would show between the two */
            const isFloor = colour === ground;
            const boxes = boxesOf(width, height, (x, y) => (isFloor ? colourAt(x, y) !== 0 : colourAt(x, y) === colour));
            if (boxes.length === 0) return [];
            const [left, top] = [piece.x - cut.x, piece.y - cut.y];
            const path = boxes.map(b => `M${left + b.x} ${top + b.y}h${b.width}v${b.height}h${-b.width}z`).join('');
            return [{ cell: id, isFloor, fill: re2ColourHex(colour), path }];
        });
    });
}

/** A layer a colour: every room's floor first, then the walls, stairs and doors over them. */
function layersOf(shapes: readonly Shape[]): Layer[] {
    const ordered = [...shapes.filter(s => s.isFloor), ...shapes.filter(s => !s.isFloor)];
    return [...new Set(ordered.map(s => s.fill))].map(fill => {
        const on = ordered.filter(s => s.fill === fill);
        return { fill, paths: on.map(s => s.path), cells: on.map(s => s.cell) };
    });
}

export interface GamePage {
    readonly cut: Re2Cut;
    readonly isScenarioB: boolean;
}
export function gamePageOf(disc: GamePages, floor: number, page: GamePage): FloorplanDrawingOutput {
    const { cut } = page;
    const pieces = disc.floors[floor]?.pieces ?? [];
    return { width: cut.width, height: cut.height, layers: layersOf(pieces.flatMap((_, i) => shapesOf(disc, floor, i, page))) };
}
