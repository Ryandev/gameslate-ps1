import zlib from 'node:zlib';
import { join, letters, u16 } from './field.fixtures.js';

/* A made-up kernel in the documented layout: none of the game's names is here. */

export function textsBytes(texts: readonly string[]): Uint8Array {
    const packed = texts.map(letters);
    const starts = packed.map((_, i) => 2 * texts.length + packed.slice(0, i).reduce((n, t) => n + t.length, 0));
    return join(u16(...starts), ...packed);
}

export const MADE_NAMES: Readonly<Record<number, readonly string[]>> = {
    20: ['Made Tonic', '', 'Made Tent'],
    21: ['Made Sword'],
    22: ['Made Band'],
    23: ['Made Ring'],
    24: ['Made Orb', 'Made Orb Plus'],
    25: ['Made Key'],
};

export function kernelBytes(names = MADE_NAMES): Uint8Array {
    return join(
        ...Array.from({ length: 27 }, (_, i) => {
            const section = textsBytes(names[i + 1] ?? ['Other']);
            const packed = zlib.gzipSync(section);
            return join(u16(packed.length, section.length, i), packed);
        }),
    );
}
