/*
 * A made-up BO4.BIN for the Doppleganger's picture, in the game's layout: the pointers, the sprite and
 * the colours where the code reads them, none of them the game's. Only tests import this.
 */
const VRAM = 0x80180000;
const [SPRITES, FRAMES, COLOURS, FRAME_AT, SPRITE_AT] = [0x435c, 0x30a78, 0x2c288, 0x100, 0x200];
const [STANDING, SPRITE] = [0x13, 5];

/** The standing frame is a 4 x 2 sprite: colours 0 to 3, then 4 to 7. */
export function handDouble(): Uint8Array {
    const file = new Uint8Array(0x31000);
    const view = new DataView(file.buffer);
    view.setUint32(FRAMES + STANDING * 4, VRAM + FRAME_AT, true);
    view.setUint16(FRAME_AT, 0x8000 | SPRITE, true);
    view.setUint32(SPRITES + SPRITE * 4, VRAM + SPRITE_AT, true);
    file.set([4, 2, 0, 0, 0x10, 0x32, 0x54, 0x76], SPRITE_AT);
    /* colour 0 is clear, colour n is red n of 31 */
    for (let n = 1; n < 16; n++) view.setUint16(COLOURS + n * 2, 0x8000 | n, true);
    return file;
}
