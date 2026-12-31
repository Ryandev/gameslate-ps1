import { guard } from '@mabelguide/sdk';

/*
 * The parts of a game's pictures that a floor's faces wear, put together as one, the game's own dots as they are. The
 * game says what is in each; this says where each goes.
 */
/** As much of a picture as the faces use, both ends of it in. */
export interface AtlasTile {
    readonly isSeeThrough: boolean;
    left: number;
    top: number;
    right: number;
    bottom: number;
}
/** Where a tile's first dot is in the picture made. */
export interface AtlasSpot {
    readonly x: number;
    readonly y: number;
}
export interface Atlas {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
    /** The same as `pixels`, a dot at a time. */
    readonly words: Uint32Array;
    readonly spots: readonly AtlasSpot[];
}

/** Around each tile its edge once more, so that a dot taken between two is never half another tile's. */
const EDGE = 1;
/** Every phone's screen takes a picture this big. */
const MAX_SIDE = 4096;
const LEAST_SIDE = 512;
/** Room for the app to count a tile from outside its first dot (`face-mesh.ts`). */
export const ATLAS_MARGIN = 4;
/** A white corner, for a face with a plain colour of its own. */
export const ATLAS_WHITE = { x: 0, y: 0, side: 3 } as const;

const acrossOf = ({ left, right }: AtlasTile): number => right - left + 1 + 2 * EDGE;
const downOf = ({ top, bottom }: AtlasTile): number => bottom - top + 1 + 2 * EDGE;

function pack(tiles: readonly AtlasTile[], width: number): { spots: AtlasSpot[]; height: number } {
    const spots: AtlasSpot[] = [];
    let [x, y, tallest] = [ATLAS_MARGIN, ATLAS_MARGIN, 0];
    const order = tiles.map((tile, i) => ({ i, across: acrossOf(tile), down: downOf(tile) })).sort((a, b) => b.down - a.down || a.i - b.i);
    for (const { i, across, down } of order) {
        if (x + across > width - ATLAS_MARGIN) [x, y, tallest] = [ATLAS_MARGIN, y + tallest, 0];
        spots[i] = { x: x + EDGE, y: y + EDGE };
        x += across;
        tallest = Math.max(tallest, down);
    }
    return { spots, height: y + tallest + ATLAS_MARGIN };
}

/** Room for every tile, with nothing painted yet but the white corner. */
export function emptyAtlas(tiles: readonly AtlasTile[]): Atlas {
    const dots = tiles.reduce((all, tile) => all + acrossOf(tile) * downOf(tile), 0);
    const width = Math.min(MAX_SIDE, 2 ** Math.ceil(Math.log2(Math.max(Math.sqrt(dots), LEAST_SIDE))));
    const { spots, height } = pack(tiles, width);
    guard(height <= MAX_SIDE, () => `a floor needs a picture ${height} dots high`);
    const words = new Uint32Array(width * height);
    for (let y = 0; y < ATLAS_WHITE.side; y++) words.fill(0xffffffff, y * width, y * width + ATLAS_WHITE.side);
    return { width, height, words, pixels: new Uint8Array(words.buffer), spots };
}

const within = (n: number, first: number, last: number): number => Math.max(first, Math.min(last, n));

/**
 * A tile and its edge, which over the top is the picture's own row there, where it has one. `colourAt` gives a dot of the game's own picture as the bytes red, green, blue, alpha of a number.
 */
export function paintTile({ words, width }: Atlas, tile: AtlasTile, { x, y }: AtlasSpot, colourAt: (across: number, down: number) => number): void {
    for (let down = tile.top - EDGE; down <= tile.bottom + EDGE; down++) {
        let to = (y + down - tile.top) * width + x - EDGE;
        for (let across = tile.left - EDGE; across <= tile.right + EDGE; across++) words[to++] = colourAt(within(across, tile.left, tile.right), within(down, 0, tile.bottom));
    }
}
