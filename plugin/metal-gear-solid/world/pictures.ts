import { Bytes, guard } from '@mabelguide/sdk';

/*
 * The game's pictures: each a PCX file, in 16 colours laid out as four planes or in 256, squeezed by runs. The game keeps
 * its own few numbers in the part of the header PCX leaves empty.
 */
const HEADER = { bytes: 128, minX: 4, minY: 6, maxX: 8, maxY: 10, palette: 16, rowBytes: 66, stamp: 74, flags: 76, colours: 86 } as const;
const STAMP = 12_345;
const IN_256 = 1;
const RUN = 0xc0;
/** The game tells black that is drawn from the black that is a hole by any of a colour's three low bits. */
const LOW_BITS = 7;
const HALF = 0x80;
const FULL = 0xff;

export interface MgsPicture {
    readonly width: number;
    readonly height: number;
    /** each dot's colour, by its number in the palette */
    readonly dots: Uint8Array;
    /** red, green and blue of each colour, a byte each */
    readonly palette: Uint8Array;
}

/** The runs of a squeezed file written out: `bytes` of them, and where the next part of the file starts. */
function unsqueeze(file: Uint8Array, from: number, bytes: number): { out: Uint8Array; next: number } {
    const out = new Uint8Array(bytes);
    let at = from;
    let to = 0;
    while (to < bytes) {
        guard(at < file.length, 'a picture of Metal Gear Solid is cut short');
        const code = file[at++] ?? 0;
        /* the game's own rule: only what is over the mark is a run, so the mark itself is a colour */
        if (code <= RUN) {
            out[to++] = code;
        } else {
            const end = Math.min(bytes, to + code - RUN);
            out.fill(file[at++] ?? 0, to, end);
            to = end;
        }
    }
    return { out, next: at };
}

function dotsOfPlanes(planes: Uint8Array, rowBytes: number, width: number, height: number): Uint8Array {
    const dots = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const at = 4 * y * rowBytes + (x >> 3);
            const bit = 7 - (x & 7);
            let colour = 0;
            for (let plane = 0; plane < 4; plane++) colour |= (((planes[at + plane * rowBytes] ?? 0) >> bit) & 1) << plane;
            dots[y * width + x] = colour;
        }
    }
    return dots;
}

export function mgsPicture(contents: Uint8Array): MgsPicture {
    const file = new Bytes(contents);
    guard(file.readUInt16LE(HEADER.stamp) === STAMP, 'a picture of Metal Gear Solid has no stamp of the game');
    const width = file.readUInt16LE(HEADER.maxX) - file.readUInt16LE(HEADER.minX) + 1;
    const height = file.readUInt16LE(HEADER.maxY) - file.readUInt16LE(HEADER.minY) + 1;
    const rowBytes = file.readUInt16LE(HEADER.rowBytes);
    if ((file.readUInt16LE(HEADER.flags) & IN_256) !== 0) {
        const { out, next } = unsqueeze(contents, HEADER.bytes, width * height);
        return { width, height, dots: out, palette: contents.subarray(next + 1, next + 1 + 256 * 3) };
    }
    const { out } = unsqueeze(contents, HEADER.bytes, 4 * rowBytes * height);
    return { width, height, dots: dotsOfPlanes(out, rowBytes, width, height), palette: contents.subarray(HEADER.palette, HEADER.palette + 48) };
}

/** What the console shows of a colour below this is black. */
const DARK = 8;
const isDark = ({ palette }: MgsPicture, colour: number): boolean => Math.max(palette[3 * colour] ?? 0, palette[3 * colour + 1] ?? 0, palette[3 * colour + 2] ?? 0) < DARK;

/** Whether the part of a picture inside four corners, u and v of each, is black all over. */
export function mgsIsBlack(picture: MgsPicture, uv: readonly number[]): boolean {
    const [us, vs] = [uv.filter((_, i) => i % 2 === 0), uv.filter((_, i) => i % 2 === 1)];
    /* spread-ok: four corners */
    const [left, right, top, bottom] = [Math.floor(Math.min(...us)), Math.max(...us), Math.floor(Math.min(...vs)), Math.max(...vs)];
    for (let v = top; v <= bottom; v++) {
        for (let u = left; u <= right; u++) {
            if (!isDark(picture, picture.dots[Math.min(v, picture.height - 1) * picture.width + Math.min(u, picture.width - 1)] ?? 0)) return false;
        }
    }
    return true;
}

/** Each colour as the bytes red, green, blue, alpha of a number, as the console would draw it. */
export function mgsColours({ palette }: MgsPicture, isSeeThrough: boolean): Uint32Array {
    return Uint32Array.from({ length: palette.length / 3 }, (_, i) => {
        const [red = 0, green = 0, blue = 0] = palette.subarray(3 * i, 3 * i + 3);
        if (red === 0 && green === 0 && blue === 0) return 0;
        const isMixed = ((red | green | blue) & LOW_BITS) !== 0;
        /* the console keeps five bits of each */
        const five = (n: number): number => (n & 0xf8) | (n >> 5);
        return (((isSeeThrough && isMixed ? HALF : FULL) << 24) | (five(blue) << 16) | (five(green) << 8) | five(red)) >>> 0;
    });
}
