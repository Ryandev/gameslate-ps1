import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { ATLAS_MARGIN, emptyAtlas, paintTile, type AtlasTile } from './face-atlas.js';

const tile = (right: number, bottom: number): AtlasTile => ({ isSeeThrough: false, left: 0, top: 0, right, bottom });

describe('the pictures of a floor, put together', () => {
    it('gives each tile a place of its own, its edge included', () => {
        const tiles = [tile(299, 9), tile(299, 99), tile(99, 49)];
        const { spots, width, height, words } = emptyAtlas(tiles);
        const taken = new Set<number>();
        tiles.forEach((one, i) => {
            const spot = spots[i];
            guardNotNull(spot, 'a place');
            for (let y = spot.y - 1; y <= spot.y + one.bottom + 1; y++) for (let x = spot.x - 1; x <= spot.x + one.right + 1; x++) {
                expect(x >= ATLAS_MARGIN && y >= ATLAS_MARGIN && x < width && y < height && !taken.has(y * width + x)).toBe(true);
                taken.add(y * width + x);
            }
        });
        expect(words).toHaveLength(width * height);
    });

    it('paints a tile’s own dots, and its edge once more around it', () => {
        const one = tile(1, 0);
        const atlas = emptyAtlas([one]);
        const [spot] = atlas.spots;
        guardNotNull(spot, 'a place');
        paintTile(atlas, one, spot, across => 7 + across);
        const row = (y: number): number[] => [...atlas.words.subarray(y * atlas.width + spot.x - 1, y * atlas.width + spot.x + 3)];
        expect([row(spot.y - 1), row(spot.y)]).toEqual([[7, 7, 8, 8], [7, 7, 8, 8]]);
    });

    it('takes the row over a tile from the picture itself, and only that one', () => {
        const one: AtlasTile = { isSeeThrough: false, left: 5, top: 3, right: 6, bottom: 4 };
        const atlas = emptyAtlas([one]);
        const [spot] = atlas.spots;
        guardNotNull(spot, 'a place');
        paintTile(atlas, one, spot, (across, down) => 100 * down + across);
        const row = (y: number): number[] => [...atlas.words.subarray(y * atlas.width + spot.x - 1, y * atlas.width + spot.x + 3)];
        expect([-1, 0, 1, 2].map(y => row(spot.y + y))).toEqual([[205, 205, 206, 206], [305, 305, 306, 306], [405, 405, 406, 406], [405, 405, 406, 406]]);
    });

    it('refuses more than a phone’s screen takes', () => {
        expect(() => emptyAtlas(Array.from({ length: 5 }, () => tile(4000, 1000)))).toThrow('dots high');
    });
});
