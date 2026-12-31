import { Bytes, extent, guard } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import type { Re1Place } from './rooms-named.js';

/*
 * Where the game's own map has each room, roughly: its pictures paint every room in colours of its own, so a room's are found by their
 * numbers. Only where they lie is taken, to lay the real rooms out by. Nothing of a picture is drawn.
 */

const FOLDER = 'PSXUSA/ITEM_M2/MAP';
/** The picture of each floor, by the part and then by the floor. */
const PICTURES: readonly (readonly string[])[] = [['01'], ['02', '03'], ['04', '05'], ['0A', '0B'], ['06', '07', '08', '09']];
const TIM = { magic: 0x10, kind: 9, palette: 8, head: 12, width: 8, height: 10 } as const;
/** The first colours are the frame's, and then each room has six. */
const COLOURS = { first: 16, aRoom: 6 } as const;
/** The rest of a picture's width holds none of the floor. */
const WIDTH = 160;

export interface Re1Box {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
export type Re1Boxes = ReadonlyMap<string, Re1Box>;
export const re1PlaceKey = ({ sheet, place }: Re1Place): string => `${sheet} ${place}`;

/** The largest run of squares that touch, corners too: a colour or two of a room is on another one's edge. */
function largestIn(squares: readonly number[], width: number): number[] {
    const left = new Set(squares);
    let largest: number[] = [];
    for (const first of squares) {
        if (!left.delete(first)) continue;
        const run = [first];
        for (let i = 0; i < run.length; i++) {
            const at = run[i] ?? 0;
            for (const by of [1, width - 1, width, width + 1]) for (const next of [at + by, at - by]) if (left.delete(next)) run.push(next);
        }
        if (run.length > largest.length) largest = run;
    }
    return largest;
}

/** The box round each room's own colours on one picture, by the room's number. */
export function re1BoxesIn(file: Uint8Array): Map<number, Re1Box> {
    const tim = new Bytes(file);
    guard(tim.readUInt32LE(0) === TIM.magic && tim.readUInt32LE(4) === TIM.kind, 'a picture of the map is of another kind');
    const at = TIM.palette + tim.readUInt32LE(TIM.palette);
    const [width, height] = [2 * tim.readUInt16LE(at + TIM.width), tim.readUInt16LE(at + TIM.height)];
    const pixels = file.subarray(at + TIM.head, at + TIM.head + width * height);
    const byRoom = new Map<number, number[]>();
    pixels.forEach((colour, i) => {
        if (colour < COLOURS.first || i % width >= WIDTH) return;
        const room = Math.floor((colour - COLOURS.first) / COLOURS.aRoom);
        const known = byRoom.get(room);
        if (known) known.push(i);
        else byRoom.set(room, [i]);
    });
    return new Map([...byRoom].map(([room, all]) => {
        const squares = largestIn(all, width);
        const [xs, ys] = [extent(squares.map(s => s % width), 'a room of the map'), extent(squares.map(s => Math.floor(s / width)), 'a room of the map')];
        return [room, { left: xs.min, top: ys.min, right: xs.max + 1, bottom: ys.max + 1 }] as const;
    }));
}

/** Every room's box on the picture of its own floor. */
export function readRe1Boxes(disc: PsxDisc, floorOf: (sheet: number, place: number) => number): Re1Boxes {
    const boxes = new Map<string, Re1Box>();
    PICTURES.forEach((floors, sheet) =>
        floors.forEach((name, floor) => {
            const file = disc.findFile(`${FOLDER}${name}.TIM`);
            guard(file !== null && file !== undefined, () => `the disc has no picture ${name} of the map`);
            for (const [place, box] of re1BoxesIn(disc.readRange(file.lba, file.size))) if (floorOf(sheet, place) === floor) boxes.set(re1PlaceKey({ sheet, place }), box);
        }));
    return boxes;
}
