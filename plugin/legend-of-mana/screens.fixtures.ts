import fs from 'node:fs';
import { inflateSync } from 'node:zlib';

export interface Picture {
    readonly width: number;
    /** RGB, 3 bytes a pixel */
    readonly rgb: Uint8Array;
}

/** An 8-bit RGB PNG, as the emulator saves its screen. */
export function readPng(file: string): Picture {
    const bytes = fs.readFileSync(file);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (bytes[24] !== 8 || bytes[25] !== 2) throw new Error(`${file} is no 8-bit RGB PNG`);
    const data: Buffer[] = [];
    for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12)
        if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(data));
    const stride = width * 3;
    const rgb = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        for (let x = 0; x < stride; x++) {
            const a = x >= 3 ? (rgb[y * stride + x - 3] ?? 0) : 0;
            const b = y > 0 ? (rgb[(y - 1) * stride + x] ?? 0) : 0;
            const c = x >= 3 && y > 0 ? (rgb[(y - 1) * stride + x - 3] ?? 0) : 0;
            const nearest = [a, b, c].reduce((best, n) => (Math.abs(a + b - c - n) < Math.abs(a + b - c - best) ? n : best));
            const guess = [0, a, b, (a + b) >> 1, nearest][filter ?? 0] ?? 0;
            rgb[y * stride + x] = (raw[y * (stride + 1) + 1 + x] ?? 0) + guess;
        }
    }
    return { width, rgb };
}
