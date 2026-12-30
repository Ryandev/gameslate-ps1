import { guard } from '@mabelguide/sdk';

/*
 * The game's own letters (Final Fantasy Inside wiki, "FF Text"): a byte below 0x5F is an ASCII
 * letter less 0x20, accented letters and marks follow, and 0xFF ends the text. In the kernel's
 * texts 0xF9 copies from earlier ones.
 */
const END = 0xff;
const PLAIN = 0x5f;
const MARKS_FROM = 0x60;
const MARKS = 'ÄÁÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü⌘°¢£ÙÛ¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂ΣΠπ⌡ªºΩæø¿¡¬√ƒ≈∆«»…';
const MORE: ReadonlyMap<number, string> = new Map([
    [0xa9, '…'], [0xb0, '–'], [0xb2, '“'], [0xb3, '”'], [0xb4, '‘'], [0xb5, '’'], [0xc1, '·'], [0xd0, ' '], [0xe1, ' '], [0xe2, ', '], [0xe3, '.”'], [0xe4, '…”'],
]);
/** A command and the byte after it: here only colours, which a name does without. */
const COMMAND = 0xfe;
const COPY = 0xf9;
/** An ASCII quote in the game is drawn as a curly one. */
const APOSTROPHE = 0x07;

function letterOf(byte: number): string | undefined {
    if (byte === APOSTROPHE) return '’';
    if (byte < PLAIN) return String.fromCharCode(byte + 0x20);
    return MORE.get(byte) ?? [...MARKS][byte - MARKS_FROM];
}

/** The text of these bytes, up to its end mark; null when it is empty or has something that is no letter. */
export function readFf7Text(bytes: ArrayLike<number>): string | null {
    const out: string[] = [];
    for (let i = 0; i < bytes.length && bytes[i] !== END; i++) {
        const byte = bytes[i] ?? END;
        if (byte === COMMAND) {
            i++;
            continue;
        }
        const letter = letterOf(byte);
        if (letter === undefined) return null;
        out.push(letter);
    }
    const text = out.join('').trim();
    return text === '' ? null : text;
}

/** A name as the player typed it; null when it holds a letter past the plain ones, or is empty. */
export function readFf7Name(bytes: readonly number[]): string | null {
    const end = bytes.indexOf(END);
    const letters = end === -1 ? bytes : bytes.slice(0, end);
    return letters.some(b => b >= PLAIN) ? null : readFf7Text(letters);
}

/** The bytes of a kernel text at `start`, its copies written out: a copy counts back from itself. */
export function unpackFf7Text(section: Uint8Array, start: number): number[] {
    const out: number[] = [];
    for (let at = start; ; at++) {
        guard(at < section.length, () => `a text at ${start} has no end`);
        const byte = section[at] ?? END;
        if (byte === END) return out;
        if (byte !== COPY) {
            out.push(byte);
            continue;
        }
        const what = section[at + 1] ?? 0;
        const from = at - (what & 0x3f) - 1;
        guard(from >= 0, () => `a text at ${start} copies from before its section`);
        const copied = section.subarray(from, from + (what >> 6) * 2 + 4);
        const end = copied.indexOf(END);
        /* spread-ok: a copy is at most 10 bytes */
        out.push(...(end === -1 ? copied : copied.subarray(0, end)));
        if (end !== -1) return out;
        at++;
    }
}
