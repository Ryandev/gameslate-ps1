import { guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { psxIconOutput } from '../psx-tim.js';
import { VRAM } from '../psx-vram.js';
import type { EmiPart } from './emi.js';
import type { Bof4Program } from './program.js';
import { bof4Vram, cutBof4 } from './textures.js';
import { bof4SignOf, BOF4_THINGS } from './thing-rows.js';

/* The sign the game's menus draw beside each thing, cut from the player's disc. */
export const BOF4_SIGNS_ASSET = 'signs';
export const BOF4_SIGNS = { path: 'BIN/SYSTEM/INIT.EMI', sheet: 0x1e000200 } as const;
/** On the sheet: how large a sign is, where the first one stands, and the two rows of 16 colours, as the program has them. */
const SIGN = { size: 12, left: 12, top: 0xf4, sheetX: 960, coloursY: 240, colours: 208, coloursWorn: 224 } as const;

export function bof4SignIcons(game: Bof4Program, parts: readonly EmiPart[]): AssetOutput[] {
    guardNotNull(parts.find(p => p.isPicture && p.to === BOF4_SIGNS.sheet), 'the disc has no sheet of signs');
    const video = bof4Vram(parts, []);
    return BOF4_THINGS.map(thing => {
        const { sign, isWorn } = bof4SignOf(game, thing);
        const colours = SIGN.coloursY * VRAM.width + (isWorn ? SIGN.coloursWorn : SIGN.colours);
        const pixels = new Uint8Array(4 * SIGN.size * SIGN.size);
        cutBof4({ pixels, width: SIGN.size, x: 0, y: 0 }, video, { page: SIGN.sheetX, left: SIGN.left + sign * SIGN.size, top: SIGN.top, width: SIGN.size, height: SIGN.size, colours });
        return psxIconOutput(thing.id, pixels, SIGN.size);
    });
}
