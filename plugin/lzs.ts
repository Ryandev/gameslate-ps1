import { guard } from '@mabelguide/sdk';

/*
 * The LZS files of Final Fantasy VII and VIII, written from the Final Fantasy Inside wiki's "LZSS format": a flag byte says
 * of the next eight things, lowest bit first, whether each is a plain byte (1) or a copy (0). A copy
 * is two bytes: where in a 4096-byte window, and how many bytes less 3. The window starts as zeros,
 * and is written from 0xFEE on. A file starts with its packed length, a u32.
 */
const WINDOW = 4096;
const WINDOW_START = 0xfee;
const SHORTEST = 3;
/** A copy at its longest. */
const LONGEST = 0x0f + SHORTEST;
const HEADER = 4;
/** A file unpacks to a few times its size; one that is more gets more room. */
const USUALLY = 4;
/** The most a field file could unpack to: the console has 2 MB in all. */
const MOST = 2 * 1024 * 1024;

export function unpackLzs(file: Uint8Array): Uint8Array {
    guard(file.length >= HEADER, `an LZS file of ${file.length} bytes has no length`);
    const packed = new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(0, true);
    guard(packed <= file.length - HEADER, `an LZS file says it packs ${packed} bytes, and has ${file.length - HEADER}`);
    const end = HEADER + packed;
    /* what is written is its own window: it lies after a window of zeros, so a copy never reaches before the first byte */
    let out = new Uint8Array(WINDOW + USUALLY * packed);
    let into = WINDOW;
    let from = HEADER;
    const makeRoom = (): void => {
        guard(into - WINDOW < MOST, () => `an LZS file unpacks past ${MOST} bytes`);
        const larger = new Uint8Array(2 * out.length + LONGEST);
        larger.set(out);
        out = larger;
    };
    while (from < end) {
        const flags = file[from++] ?? 0;
        /* the last flag byte may speak of more things than there are */
        for (let bit = 0; bit < 8 && from < end; bit++) {
            if (into + LONGEST > out.length) makeRoom();
            if ((flags & (1 << bit)) !== 0) {
                out[into++] = file[from++] ?? 0;
                continue;
            }
            guard(from + 1 < end, () => `an LZS file ends in the middle of a copy, ${into - WINDOW} bytes in`);
            const [low, high] = [file[from] ?? 0, file[from + 1] ?? 0];
            from += 2;
            const start = low | ((high & 0xf0) << 4);
            const length = (high & 0x0f) + SHORTEST;
            /* a place in the window is where a byte was written last: this far back, a whole window at most */
            const back = ((into - WINDOW + WINDOW_START - start - 1) & (WINDOW - 1)) + 1;
            if (back >= length) out.copyWithin(into, into - back, into - back + length);
            /* a copy that runs into itself repeats what it has just written */
            else for (let i = 0; i < length; i++) out[into + i] = out[into + i - back] ?? 0;
            into += length;
        }
    }
    return out.slice(WINDOW, into);
}
