import { parseFftTerrainResourceBytes, type FftTacticalGrid } from './terrain.js';

/** A level of a tile, as the game stores it. */
export interface TileSpec {
    readonly height: number;
    readonly rise?: number;
    readonly slope?: number;
    readonly depth?: number;
    /** where no unit can be */
    readonly blocked?: boolean;
    readonly over?: TileSpec;
}

/** A battlefield made of tiles, row by row from the south west; a tile without `over` has nothing above it. */
export function fieldOf(width: number, tiles: readonly TileSpec[]): FftTacticalGrid {
    const terrain = new Uint8Array(4098);
    terrain.set([width, tiles.length / width]);
    const put = (at: number, t: TileSpec): void => {
        terrain.set([1, 0, t.height, (t.rise ?? 0) | ((t.depth ?? 0) << 5), t.slope ?? 0, 0, t.blocked ? 3 : 0], 2 + at * 8);
    };
    tiles.forEach((t, i) => {
        put(i, t);
        put(256 + i, t.over ?? { height: 0, blocked: true });
    });
    return parseFftTerrainResourceBytes(1, 'Field', terrain);
}
