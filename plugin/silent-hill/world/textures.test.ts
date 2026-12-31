import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { timBytes } from '../sheets/sheets.fixtures.js';
import { ATLAS_MARGIN, ATLAS_WHITE } from '../../world-drawing/face-atlas.js';
import { shAtlas, type ShTile } from './textures.js';

const [RED, HALF_BLUE] = [0x001f, 0x8000 | (0x1f << 10)];
/* no colour, red, and a blue that may be blended: row 3 is blue, column 2 red, the rest nothing */
const picture = timBytes(4, 8, 8, [0, RED, HALF_BLUE], (x, y) => (y === 3 ? 2 : x === 2 ? 1 : 0));
const tile = (box: Partial<ShTile> = {}): ShTile => ({ picture: 'WALL', row: 0, isSeeThrough: false, left: 0, top: 0, right: 7, bottom: 7, ...box });
const drawn = (...tiles: ShTile[]) => {
    const { pixels, width, spots } = shAtlas(tiles, name => (name === 'WALL' ? picture : null));
    return { spots, at: (x: number, y: number) => [...pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)] };
};

describe('the pictures the world wears', () => {
    it('SH1-29: takes the game’s own dots, with its blend only where a face has it', () => {
        const { at, spots: [plain, blended] } = drawn(tile(), tile({ isSeeThrough: true }));
        guardNotNull(plain, 'one tile');
        guardNotNull(blended, 'and another');
        expect([at(plain.x + 2, plain.y), at(plain.x, plain.y), at(plain.x, plain.y + 3)]).toEqual([[255, 0, 0, 255], [0, 0, 0, 0], [0, 0, 255, 255]]);
        expect([at(blended.x + 2, blended.y), at(blended.x, blended.y + 3)]).toEqual([[255, 0, 0, 255], [0, 0, 255, 128]]);
        expect(at(ATLAS_WHITE.x, ATLAS_WHITE.y)).toEqual([255, 255, 255, 255]);
    });

    it('SH1-29: cuts a tile to what is used, with its own edge once more around it', () => {
        const { at, spots: [spot] } = drawn(tile({ left: 2, right: 3, top: 1, bottom: 2 }));
        guardNotNull(spot, 'a tile');
        expect(spot.x).toBeGreaterThanOrEqual(ATLAS_MARGIN);
        expect([at(spot.x - 1, spot.y)[0], at(spot.x, spot.y)[0], at(spot.x + 1, spot.y)[3]]).toEqual([255, 255, 0]);
        /* the row under it is blue in the picture, and isn't part of the tile */
        expect(at(spot.x, spot.y + 2)).toEqual([255, 0, 0, 255]);
    });

    it('SH1-29: refuses what isn’t a picture, and a palette it hasn’t got', () => {
        expect(() => drawn(tile({ row: 1 }))).toThrow('palette');
        expect(() => shAtlas([tile()], () => picture.subarray(0, picture.length - 8))).toThrow('cut short');
        expect(() => shAtlas([tile()], () => new Uint8Array(64))).toThrow();
    });
});
