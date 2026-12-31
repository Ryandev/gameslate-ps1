import { Bytes, guard } from '@mabelguide/sdk';
import { emptyAtlas, paintTile, type Atlas, type AtlasSpot, type AtlasTile } from '../../world-drawing/face-atlas.js';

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

/** A picture in one palette, and as much of it as the faces use. */
export interface ShTile extends AtlasTile {
    readonly picture: string;
    readonly row: number;
}

function draw(tim: Tim, tile: ShTile, spot: AtlasSpot, atlas: Atlas): void {
    const palette = readPalette(tim, tile.row, tile.isSeeThrough);
    const dots = tim.file.data;
    paintTile(atlas, tile, spot, (across, down) => {
        const dot = Math.min(down, tim.height - 1) * tim.width + Math.min(across, tim.width - 1);
        const byte = tim.isFourBits ? (dots[tim.dots + (dot >> 1)] ?? 0) >> (4 * (dot & 1)) : (dots[tim.dots + dot] ?? 0);
        return palette[tim.isFourBits ? byte & 0xf : byte] ?? 0;
    });
}

export function shAtlas(tiles: readonly ShTile[], picture: (name: string) => Uint8Array | null): Atlas {
    const atlas = emptyAtlas(tiles);
    /* the tiles of one picture together, so that each is read once */
    const byPicture = new Map<string, number[]>();
    tiles.forEach((tile, i) => { byPicture.set(tile.picture, [...(byPicture.get(tile.picture) ?? []), i]); });
    for (const [name, all] of byPicture) {
        const contents = picture(name);
        if (!contents) continue;
        const tim = readTim(contents);
        for (const i of all) {
            const [tile, spot] = [tiles[i], atlas.spots[i]];
            if (tile && spot) draw(tim, tile, spot, atlas);
        }
    }
    return atlas;
}
