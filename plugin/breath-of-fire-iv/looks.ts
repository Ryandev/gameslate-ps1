import { Bytes, extent, guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { psxIconOutput } from '../psx-tim.js';
import { VRAM } from '../psx-vram.js';
import type { EmiPart } from './emi.js';
import { bof4Vram, cutBof4 } from './textures.js';

/*
 * Those who are drawn flat, cut from the player's disc. A fight's file has a table of them, by number: whose colours, and where on the sheet
 * their part begins. Each has poses, a pose has frames, and a frame is pieces of the sheet, laid one over the other. The table is documented
 * by bof4-recomp (facts only: README); how a pose is kept was read off the files.
 */
export const BOF4_LOOKS = { table: 0x8004e000, poses: 0x8003e000, colours: 0x80038200, /** The sheets go from here on, in columns of 32 words. */ sheetColumn: 0x0e } as const;
export const isBof4Look = ({ to, isPicture }: Pick<EmiPart, 'to' | 'isPicture'>): boolean =>
    isPicture ? to >>> 24 === BOF4_LOOKS.sheetColumn : to === BOF4_LOOKS.table || to === BOF4_LOOKS.poses || to === BOF4_LOOKS.colours;

const [ROW_BYTES, PIECE_BYTES, STEP_BYTES] = [8, 7, 2];
/** From the seventeenth row of colours on they lie at 496 in the console's memory; a row there has sixteen of them. */
const [COLOURS_Y, ROWS_BEFORE, ROWS_ACROSS, ROW_COLOURS] = [496, 16, 16, 16];
const PAGE_WORDS = 64;

interface Look {
    readonly at: number;
    readonly colours: number;
    /** With more than one row of colours a pixel is a byte, and else half of one. */
    readonly isWide: boolean;
    readonly page: number;
    readonly top: number;
}
interface Piece {
    readonly x: number;
    readonly y: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

function lookOf(table: Bytes, number: number): Look {
    const nth = Array.from({ length: table.readUInt32LE(0) }, (_, i) => 4 + i * ROW_BYTES).findIndex(at => table.readUInt16LE(at) === number);
    guard(nth >= 0, () => `nobody has the look ${number}`);
    const row = 4 + nth * ROW_BYTES;
    const slot = table.readUInt8(row + 2) + ROWS_BEFORE;
    return {
        at: nth, isWide: table.readUInt8(row + 3) > 0, page: table.readUInt8(row + 4) * PAGE_WORDS, top: table.readUInt8(row + 5),
        colours: (COLOURS_Y + Math.floor(slot / ROWS_ACROSS)) * VRAM.width + (slot % ROWS_ACROSS) * ROW_COLOURS,
    };
}
/** The first frame of the first pose, which is how one stands there. */
function standing(poses: Bytes, nth: number): Piece[] {
    const own = poses.readUInt32LE(nth * 4);
    const pose = own + poses.readUInt32LE(own);
    const frames = pose + 2 + poses.readUInt8(pose + 1) * STEP_BYTES;
    /* a step is for how long, and which frame */
    const frame = frames + poses.readUInt16LE(frames + poses.readUInt8(pose + 3) * 2);
    return Array.from({ length: poses.readUInt8(frame) }, (_, i) => {
        const at = frame + 1 + i * PIECE_BYTES;
        return { x: poses.readInt8(at), y: poses.readInt8(at + 1), left: poses.readUInt8(at + 2), top: poses.readUInt8(at + 3), width: poses.readUInt8(at + 4), height: poses.readUInt8(at + 5) };
    });
}

/** Everybody in a fight's file, drawn as they stand there, by the number their record has. */
export function bof4LooksIn(parts: readonly EmiPart[]): (number: number, id: string) => AssetOutput {
    const [table, poses] = [BOF4_LOOKS.table, BOF4_LOOKS.poses].map(to => parts.find(part => part.to === to));
    guardNotNull(table, 'the fight has no table of looks');
    guardNotNull(poses, 'the fight has no poses');
    const video = bof4Vram(parts, []);
    return (number, id) => {
        const look = lookOf(new Bytes(table.bytes), number);
        const pieces = standing(new Bytes(poses.bytes), look.at);
        const [across, down] = [extent(pieces.flatMap(({ x, width: w }) => [x, x + w]), 'pieces'), extent(pieces.flatMap(({ y, height: h }) => [y, y + h]), 'pieces')];
        const [left, top, width, height] = [across.min, down.min, across.max - across.min, down.max - down.min];
        const pixels = new Uint8Array(4 * width * height);
        for (const piece of pieces) cutBof4({ pixels, width, x: piece.x - left, y: piece.y - top }, video, { ...look, left: piece.left, top: piece.top + look.top, width: piece.width, height: piece.height });
        const picture = psxIconOutput(id, pixels, width, height);
        return picture.kind === 'image' ? { ...picture, purpose: 'actor' } : picture;
    };
}
