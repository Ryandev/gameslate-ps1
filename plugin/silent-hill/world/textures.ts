import { Bytes, guard } from '@mabelguide/sdk';

/*
 * The parts of the game's pictures that a floor's faces wear, put together as one, the game's own dots as they are.
 * A picture has several palettes, and a face names one: the same picture in two palettes is two parts.
 */
const TIM = { magic: 0x10, fourBits: 8, eightBits: 9, block: 8, colours: 12 } as const;
const HALF = 0x80;
const FULL = 0xff;
const STP = 0x8000;
const CHANNEL_MASK = 0x1f;

interface Tim {
    readonly width: number;
    readonly height: number;
    readonly isFourBits: boolean;
    readonly colours: number;
    readonly rows: number;
    readonly file: Bytes;
    readonly palettes: number;
    readonly dots: number;
}

function readTim(contents: Uint8Array): Tim {
    const file = new Bytes(contents);
    const kind = file.readUInt32LE(4);
    guard(file.readUInt32LE(0) === TIM.magic && (kind === TIM.fourBits || kind === TIM.eightBits), 'a picture of Silent Hill’s world has no palette');
    const image = TIM.block + file.readUInt32LE(TIM.block);
    const isFourBits = kind === TIM.fourBits;
    const tim = {
        isFourBits,
        width: file.readUInt16LE(image + 8) * (isFourBits ? 4 : 2),
        height: file.readUInt16LE(image + 10),
        colours: file.readUInt16LE(TIM.block + 8),
        rows: file.readUInt16LE(TIM.block + 10),
        file,
        palettes: TIM.block + TIM.colours,
        dots: image + TIM.colours,
    };
    guard(tim.dots + (tim.width * tim.height) / (isFourBits ? 2 : 1) <= file.length, 'a picture of Silent Hill’s world is cut short');
    return tim;
}

const eightBit = (five: number): number => (five << 3) | (five >> 2);

/** Each colour as the bytes red, green, blue, alpha of a number. The console's 0 is no colour at all. */
function readPalette({ file, colours, rows, palettes }: Tim, row: number, isSeeThrough: boolean): Uint32Array {
    guard(row < rows, 'a face of Silent Hill’s world wears a palette its picture has not');
    return Uint32Array.from({ length: colours }, (_, i) => {
        const word = file.readUInt16LE(palettes + 2 * (row * colours + i));
        if (word === 0) return 0;
        const alpha = isSeeThrough && (word & STP) !== 0 ? HALF : FULL;
        const channel = (shift: number): number => eightBit((word >> shift) & CHANNEL_MASK);
        return ((alpha << 24) | (channel(10) << 16) | (channel(5) << 8) | channel(0)) >>> 0;
    });
}

/** A picture in one palette, and as much of it as the faces use, both ends of it in. */
export interface ShTile {
    readonly picture: string;
    readonly row: number;
    readonly isSeeThrough: boolean;
    left: number;
    top: number;
    right: number;
    bottom: number;
}
/** Where a tile's first dot is in the picture made. */
export interface ShTileSpot {
    readonly x: number;
    readonly y: number;
}
export interface ShAtlas {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
    readonly spots: readonly ShTileSpot[];
}

/** Around each tile its edge once more, so that a dot taken between two is never half another tile's. */
const EDGE = 1;
/** Every phone's screen takes a picture this big. */
const MAX_SIDE = 4096;
/** Room for the app to count a tile from outside its first dot (`mesh.ts`). */
export const SH_ATLAS_MARGIN = 4;

function pack(tiles: readonly ShTile[], width: number): { spots: ShTileSpot[]; height: number } {
    const spots: ShTileSpot[] = [];
    let [x, y, tallest] = [SH_ATLAS_MARGIN, SH_ATLAS_MARGIN, 0];
    const order = tiles.map((tile, i) => ({ i, across: tile.right - tile.left + 1 + 2 * EDGE, down: tile.bottom - tile.top + 1 + 2 * EDGE })).sort((a, b) => b.down - a.down || a.i - b.i);
    for (const { i, across, down } of order) {
        if (x + across > width - SH_ATLAS_MARGIN) [x, y, tallest] = [SH_ATLAS_MARGIN, y + tallest, 0];
        spots[i] = { x: x + EDGE, y: y + EDGE };
        x += across;
        tallest = Math.max(tallest, down);
    }
    return { spots, height: y + tallest + SH_ATLAS_MARGIN };
}

const within = (n: number, last: number): number => Math.max(0, Math.min(last, n));

function draw(tim: Tim, tile: ShTile, { x, y }: ShTileSpot, out: { readonly words: Uint32Array; readonly width: number }): void {
    const palette = readPalette(tim, tile.row, tile.isSeeThrough);
    const dots = tim.file.data;
    for (let down = tile.top - EDGE; down <= tile.bottom + EDGE; down++) {
        const from = within(within(down, tile.bottom), tim.height - 1) * tim.width;
        let to = (y + down - tile.top) * out.width + x - EDGE;
        for (let across = tile.left - EDGE; across <= tile.right + EDGE; across++) {
            const dot = from + within(across < tile.left ? tile.left : Math.min(across, tile.right), tim.width - 1);
            const byte = tim.isFourBits ? (dots[tim.dots + (dot >> 1)] ?? 0) >> (4 * (dot & 1)) : (dots[tim.dots + dot] ?? 0);
            out.words[to++] = palette[tim.isFourBits ? byte & 0xf : byte] ?? 0;
        }
    }
}

/** A white corner, for a face with a plain colour of its own. */
export const SH_WHITE = { x: 0, y: 0, side: 3 } as const;

export function shAtlas(tiles: readonly ShTile[], picture: (name: string) => Uint8Array | null): ShAtlas {
    const dots = tiles.reduce((all, t) => all + (t.right - t.left + 1 + 2 * EDGE) * (t.bottom - t.top + 1 + 2 * EDGE), 0);
    const width = Math.min(MAX_SIDE, 2 ** Math.ceil(Math.log2(Math.max(Math.sqrt(dots), 512))));
    const { spots, height } = pack(tiles, width);
    guard(height <= MAX_SIDE, () => `a floor of Silent Hill’s world needs a picture ${height} dots high`);
    const words = new Uint32Array(width * height);
    for (let y = 0; y < SH_WHITE.side; y++) words.fill(0xffffffff, y * width, y * width + SH_WHITE.side);
    /* the tiles of one picture together, so that each is read once */
    const byPicture = new Map<string, number[]>();
    tiles.forEach((tile, i) => { byPicture.set(tile.picture, [...(byPicture.get(tile.picture) ?? []), i]); });
    for (const [name, all] of byPicture) {
        const contents = picture(name);
        if (!contents) continue;
        const tim = readTim(contents);
        for (const i of all) {
            const [tile, spot] = [tiles[i], spots[i]];
            if (tile && spot) draw(tim, tile, spot, { words, width });
        }
    }
    return { width, height, pixels: new Uint8Array(words.buffer), spots };
}
