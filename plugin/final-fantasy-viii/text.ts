import { guard } from '@mabelguide/sdk';

/*
 * The game's letters, from the FF8 Modding Wiki's "FF8 Char". 0 ends a text, and a few bytes take one more
 * after them: 0x0E puts in a word from the disc's own list, which is how most places are named.
 */
const WORD = 0x0e;
/** A command's second byte counts from here. */
const WORDS_FROM = 0x20;
const [SPACE, DIGITS, CAPITALS, SMALL] = [0x20, 0x21, 0x45, 0x5f];
const MARKS: ReadonlyMap<number, string> = new Map([
    [0x2b, '%'], [0x2c, '/'], [0x2d, ':'], [0x2e, '!'], [0x2f, '?'], [0x30, '…'], [0x31, '+'], [0x32, '-'], [0x33, '='], [0x34, '*'], [0x35, '&'],
    [0x38, '('], [0x39, ')'], [0x3a, '·'], [0x3b, '.'], [0x3c, ','], [0x3d, '~'], [0x3e, '”'], [0x3f, '“'], [0x40, '‘'], [0x41, '#'], [0x42, '$'], [0x43, '’'], [0x44, '_'],
]);

const within = (byte: number, from: number, count: number): boolean => byte >= from && byte < from + count;

function letterOf(byte: number): string | undefined {
    if (byte === SPACE) return ' ';
    if (within(byte, DIGITS, 10)) return String.fromCharCode(byte - DIGITS + 0x30);
    if (within(byte, CAPITALS, 26)) return String.fromCharCode(byte - CAPITALS + 0x41);
    if (within(byte, SMALL, 26)) return String.fromCharCode(byte - SMALL + 0x61);
    return MARKS.get(byte);
}

/** A list of short texts, by number; null where one is empty or holds what isn't a letter. */
export type Ff8Words = ReadonlyArray<string | null>;

export function readFf8Text(bytes: Uint8Array, start: number, words: Ff8Words = []): string | null {
    let text = '';
    for (let at = start; ; at++) {
        guard(at < bytes.length, () => `a text at ${start} has no end`);
        const byte = bytes[at] ?? 0;
        if (byte === 0) return text.trim() === '' ? null : text.trim();
        const part = byte === WORD ? words[(bytes[++at] ?? 0) - WORDS_FROM] : letterOf(byte);
        if (part === undefined || part === null) return null;
        text += part;
    }
}

/** A list at `start`: how many (u16), then where each is from there (u16). */
export function readFf8Words(bytes: Uint8Array, start: number, words: Ff8Words = []): Ff8Words {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    guard(start + 2 <= bytes.length, 'a list of words is past the end of its file');
    const count = view.getUint16(start, true);
    guard(count > 0 && start + 2 + 2 * count <= bytes.length, `a list of ${count} words doesn't fit its file`);
    return Array.from({ length: count }, (_, i) => {
        const from = view.getUint16(start + 2 + 2 * i, true);
        return from === 0 ? null : readFf8Text(bytes, start + from, words);
    });
}
