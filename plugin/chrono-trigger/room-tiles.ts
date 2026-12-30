import { CT_DISC_OFFSETS } from './addresses.js';
import { decompressCtSnesLz } from './lz.js';
import type { CtBlockSet, CtScreenRules } from './tiles.js';

/*
 * A field room's own package on the disc (`DATA/SUBMAP.DAT`), as the console draws it. Its end
 * lists where each part starts, each packed as `decompressCtSnesLz` reads:
 *   0 to 5  tile pictures for layers 1 and 2, 128 a part, numbered from 0x100 (tile 0x100 is clear)
 *   6       more frames for the tiles that move, which the first frame doesn't need
 *   8       layer 3's tile pictures, in four colours
 *   9       the room's layout (`parseCtRoomLayout`)
 *   10, 11  the 16x16 blocks for layers 1 and 2, and for layer 3
 * Its colours are in `GAME1/K_NEW3.BIN`: seven rows of fifteen, the first colour of each clear.
 * Every one of these was read off the disc and checked against the game's own screens (CT-14).
 */

const PART = { tiles: 0, tileParts: 6, tiles3: 8, layout: 9, blocks: 10, blocks3: 11 } as const;
const NO_PART = 0xffff;
const TILE_PART_BYTES = 0x1000;
const FIRST_TILE_BYTES = 0x2000; // tile 0x100
const TILES_BYTES = FIRST_TILE_BYTES + PART.tileParts * TILE_PART_BYTES;
const COLOUR_ROWS = 7;
const ROW_COLOURS = 15;
const ROW_STRIDE = 16;
const LAYOUT_HEAD_BYTES = 6;
const LAYER3_FLAG = 0x80;
const RUN_FLAG = 0x80;
const TILE_FACT_BYTES = 3;

export interface CtRoomLayer {
    readonly width: number;
    readonly height: number;
    readonly blocks: Uint8Array;
}

export interface CtRoomLayout {
    readonly layers: readonly [CtRoomLayer, CtRoomLayer, CtRoomLayer | null];
    /** a byte a block of layer 1: how it's walked on, and in bits 0 and 1 which half of the block
     * list layers 1 and 2 use there; shorter than the layer where the disc's list ends early */
    readonly facts: Uint8Array;
    /** a byte a block of layer 1: bits 0 and 1 are the levels someone can stand at there, none for a wall */
    readonly standing: Uint8Array;
    readonly rules: CtScreenRules;
}

export interface CtRoomPackage {
    part(this: void, index: number): Uint8Array | null;
    readonly layout: CtRoomLayout;
}

/** A room's layout: the layers' sizes, how they're blended, their blocks, then facts about each. */
export function parseCtRoomLayout(raw: Uint8Array): CtRoomLayout {
    const [b0 = 0, b1 = 0, , , screens = 0, math = 0] = raw;
    const side = (b: number, shift: number): number => (((b >>> shift) & 3) + 1) * 16;
    let pos = LAYOUT_HEAD_BYTES;
    const layer = (width: number, height: number): CtRoomLayer => {
        const blocks = raw.subarray(pos, pos + width * height);
        pos += width * height;
        return { width, height, blocks };
    };
    const one = layer(side(b0, 0), side(b0, 2));
    const two = layer(side(b0, 4), side(b0, 6));
    const three = b1 & LAYER3_FLAG ? layer(side(b1, 0), side(b1, 2)) : null;

    const count = one.width * one.height;
    const facts = new Uint8Array(count);
    const standing = new Uint8Array(count);
    let filled = 0;
    while (pos + TILE_FACT_BYTES <= raw.length && filled < count) {
        const first = raw[pos] ?? 0;
        const isRun = (first & RUN_FLAG) !== 0;
        const run = isRun ? raw[pos + TILE_FACT_BYTES] || 256 : 1;
        const end = Math.min(count, filled + run);
        facts.fill(first & ~RUN_FLAG, filled, end);
        standing.fill(raw[pos + 2] ?? 0, filled, end);
        filled = end;
        pos += TILE_FACT_BYTES + (isRun ? 1 : 0);
    }
    return {
        layers: [one, two, three],
        facts: facts.subarray(0, filled),
        standing: standing.subarray(0, filled),
        rules: { main: screens & 0x0f, sub: screens >>> 4, math },
    };
}

export function openCtRoomPackage(pkg: Uint8Array): CtRoomPackage {
    const view = new DataView(pkg.buffer, pkg.byteOffset, pkg.byteLength);
    const part = (index: number): Uint8Array | null => {
        const at = view.getUint16(CT_DISC_OFFSETS.submapTrailerOff + index * 2, true);
        return at === NO_PART ? null : decompressCtSnesLz(pkg, at);
    };
    const raw = part(PART.layout);
    if (!raw) throw new Error('the room has no layout');
    return { part, layout: parseCtRoomLayout(raw) };
}

/** The seven rows of a room's colours at the rows its blocks name (1 to 7). */
export function ctColourRows(table: Uint8Array, at: number): Uint16Array {
    const colours = new Uint16Array((COLOUR_ROWS + 1) * ROW_STRIDE);
    if (at + COLOUR_ROWS * ROW_COLOURS * 2 > table.length) throw new RangeError('colours past the table');
    for (let row = 0; row < COLOUR_ROWS; row++)
        for (let c = 0; c < ROW_COLOURS; c++) {
            const p = at + (row * ROW_COLOURS + c) * 2;
            colours[(row + 1) * ROW_STRIDE + c + 1] = (table[p] ?? 0) | ((table[p + 1] ?? 0) << 8);
        }
    return colours;
}

/** What layers 1 and 2, then layer 3, are drawn from; null for a room that has no pictures of its own. */
export function ctRoomBlockSets(
    room: CtRoomPackage,
    colours: Uint16Array,
): { ground: CtBlockSet; third: CtBlockSet | null } | null {
    const blocks = room.part(PART.blocks);
    if (!blocks) return null;
    const tiles = new Uint8Array(TILES_BYTES);
    for (let i = 0; i < PART.tileParts; i++) {
        const pictures = room.part(PART.tiles + i);
        if (pictures) tiles.set(pictures.subarray(0, TILE_PART_BYTES), FIRST_TILE_BYTES + i * TILE_PART_BYTES);
    }
    const blocks3 = room.part(PART.blocks3);
    const tiles3 = room.part(PART.tiles3);
    return {
        ground: { blocks, tiles, planes: 4, colours },
        third: blocks3 && tiles3 ? { blocks: blocks3, tiles: tiles3, planes: 2, colours } : null,
    };
}
