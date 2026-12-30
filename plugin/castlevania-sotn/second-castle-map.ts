import { guard } from '@mabelguide/sdk';
import { SOTN_DRA_LOAD_ADDR, SOTN_DRA_SECOND_CASTLE_PAINT } from './addresses.js';
import { SOTN_BLUEPRINT_ROW_BYTES } from './castle-map.js';

/*
 * The second castle's own map. The game keeps one blueprint for both castles (`F_MAP.BIN`) and, on a
 * load into the second, paints a few squares of the Reverse Caverns onto it that the first castle's
 * player never enters (sotn-decomp `dra/5087C.c`, `repaintMapTilesOnCastleBlueprint`). They are why
 * the game's highest count gives the second castle more rooms than the first.
 *
 * Which squares is read from the calls in the player's `DRA.BIN`, never kept here.
 */

/** `ori a<n>, zero, imm` and `addu a2, zero, zero`: how the calls load their arguments. */
const ORI_FROM_ZERO = 0x3400;
const FIRST_ARGUMENT = 4;
const CLEAR_A2 = 0x00003021;
const JAL = 0x0c000000;
/** `jr ra`, the function's end */
const RETURN = 0x03e00008;
/** nothing here is longer: a search past this has missed the function's end */
const MAX_INSTRUCTIONS = 64;

interface PaintedSquare {
    /** in the first castle's grid, as the blueprint is kept */
    readonly x: number;
    readonly y: number;
    /** 1: a wall on its left too; 2: open to its right */
    readonly style: number;
}

export function readPaintedSquares(dra: Uint8Array): PaintedSquare[] {
    const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
    const { codeOff, paintOff } = SOTN_DRA_SECOND_CASTLE_PAINT;
    const callPaint = (JAL | (((SOTN_DRA_LOAD_ADDR + paintOff) & 0x0fffffff) >>> 2)) >>> 0;
    const squares: PaintedSquare[] = [];
    const args = [0, 0, 0];
    let isCalled = false;
    for (let at = codeOff; at < codeOff + MAX_INSTRUCTIONS * 4; at += 4) {
        const word = view.getUint32(at, true);
        const argument = ((word >>> 16) & 0x1f) - FIRST_ARGUMENT;
        if (word >>> 21 === ORI_FROM_ZERO >>> 5 && argument >= 0 && argument < args.length) args[argument] = word & 0xffff;
        else if (word === CLEAR_A2) args[2] = 0;
        /* a call takes effect after the instruction behind it, which loads its last argument */
        if (isCalled) {
            const [x = 0, y = 0, style = 0] = args;
            guard(x < 64 && y < 64 && style <= 2, `the second castle's map paints ${x},${y} in style ${style}`);
            squares.push({ x, y, style });
        }
        isCalled = word === callPaint;
        if (word === RETURN) {
            guard(squares.length > 0, 'DRA.BIN paints nothing onto the second castle’s map');
            return squares;
        }
    }
    throw new RangeError('DRA.BIN: the second castle’s map painting has no end');
}

/** The blueprint as it stands in the second castle: a copy, with those squares painted on. */
export function secondCastleBlueprint(fmap: Uint8Array, dra: Uint8Array): Uint8Array {
    const painted = fmap.slice();
    for (const { x, y, style } of readPaintedSquares(dra))
        for (let row = 0; row < 4; row++)
            for (let column = 0; column < 5; column++) {
                const isWall = (style === 1 && column === 0) || (style !== 2 && column === 4);
                const px = x * 4 + column;
                const at = (y * 4 + row) * SOTN_BLUEPRINT_ROW_BYTES + (px >>> 1);
                const was = painted[at] ?? 0;
                const colour = isWall ? 0 : 1;
                painted[at] = (px & 1) === 0 ? (was & 0xf0) | colour : (was & 0x0f) | (colour << 4);
            }
    return painted;
}
