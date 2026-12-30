import { guard } from '@mabelguide/sdk';

/*
 * The game's LZS files, written from the Final Fantasy Inside wiki's "LZSS format": a flag byte says
 * of the next eight things, lowest bit first, whether each is a plain byte (1) or a copy (0). A copy
 * is two bytes: where in a 4096-byte window, and how many bytes less 3. The window starts as zeros,
 * and is written from 0xFEE on. A file starts with its packed length, a u32.
 */
const WINDOW = 4096;
const WINDOW_START = 0xfee;
const SHORTEST = 3;
const HEADER = 4;
/** The most a field file could unpack to: the console has 2 MB in all. */
const MOST = 2 * 1024 * 1024;

export function unpackLzs(file: Uint8Array): Uint8Array {
    guard(file.length >= HEADER, `an LZS file of ${file.length} bytes has no length`);
    const packed = new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(0, true);
    guard(packed <= file.length - HEADER, `an LZS file says it packs ${packed} bytes, and has ${file.length - HEADER}`);
    const end = HEADER + packed;
    const window = new Uint8Array(WINDOW);
    const out: number[] = [];
    let into = WINDOW_START;
    let from = HEADER;
    const put = (byte: number): void => {
        guard(out.length < MOST, () => `an LZS file unpacks past ${MOST} bytes`);
        out.push(byte);
        window[into] = byte;
        into = (into + 1) % WINDOW;
    };
    const next = (): number => {
        guard(from < end, () => `an LZS file ends in the middle of a copy, ${out.length} bytes in`);
        return file[from++] ?? 0;
    };
    while (from < end) {
        const flags = next();
        /* the last flag byte may speak of more things than there are */
        for (let bit = 0; bit < 8 && from < end; bit++) {
            if ((flags & (1 << bit)) !== 0) {
                put(next());
                continue;
            }
            const [low, high] = [next(), next()];
            const start = low | ((high & 0xf0) << 4);
            for (let i = 0; i < (high & 0x0f) + SHORTEST; i++) put(window[(start + i) % WINDOW] ?? 0);
        }
    }
    return Uint8Array.from(out);
}
