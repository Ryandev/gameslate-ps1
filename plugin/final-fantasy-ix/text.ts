import { guard } from '@mabelguide/sdk';

/*
 * The game's own letters, one byte each, as the US release has them. A name with anything else in it, a colour
 * or an unknown sign, isn't told: the caller gives the place's number instead.
 */
const END = 0xff;
const NEW_LINE = 0xf7;
const ACCENTED = 'ÁÀÂÄÉÈÊËÍÌÎÏÓÒÔÖÚÙÛÜáàâäéèêëíìîïóòôöúùûüÇÑçñŒß’';
const LETTERS = new Map<number, string>(
    ([[0x00, '0123456789+-=*%'], [0x0f, ' '], [0x10, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ(!?“:.'], [0x30, 'abcdefghijklmnopqrstuvwxyz),/'], [0x4e, '~&'], [0x50, ACCENTED], [0x7f, '”']] as const)
        .flatMap(([from, letters]) => Array.from(letters, (letter, i) => [from + i, letter] as const)),
);

function nameOf(bytes: Uint8Array): string | null {
    const letters = Array.from(bytes, b => LETTERS.get(b));
    const name = letters.join('').trim();
    return letters.includes(undefined) || name === '' ? null : name;
}

/** The name that starts at `from`; null when it is empty, never ends, or has a letter we can't read. */
export function readFf9Name(bytes: Uint8Array, from = 0): string | null {
    const end = bytes.indexOf(END, from);
    return end < 0 ? null : nameOf(bytes.subarray(from, end));
}

/** A block of texts: how many, a row for each, then the texts. A row is 8 bytes where a text has a shape of its own. */
const [TEXT_ROWS_AT, SHORT_ROW, LONG_ROW, LONG_ROW_TEXT] = [4, 4, 8, 4];

interface Texts {
    readonly count: number;
    /** Where text `i` starts. */
    readonly startOf: (i: number) => number;
}
function textsOf(block: Uint8Array): Texts {
    const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
    const count = view.getUint16(0, true);
    const isLong = view.getUint16(TEXT_ROWS_AT, true) > SHORT_ROW * count;
    guard(TEXT_ROWS_AT + count * (isLong ? LONG_ROW : SHORT_ROW) <= block.length, 'a block of texts ends inside its rows');
    return { count, startOf: i => TEXT_ROWS_AT + view.getUint16(TEXT_ROWS_AT + i * (isLong ? LONG_ROW : SHORT_ROW) + (isLong ? LONG_ROW_TEXT : 0), true) };
}

/** The first texts of a block where each is a name; null for one we can't read, such as a name the player can change. */
export function readFf9Names(block: Uint8Array, most: number): (string | null)[] {
    const { count, startOf } = textsOf(block);
    return Array.from({ length: Math.min(count, most) }, (_, i) => readFf9Name(block, startOf(i)));
}

/** The first text of a block, line by line, where it is a list of names; null for one we can't read. */
export function readFf9NameList(block: Uint8Array): (string | null)[] {
    const { startOf } = textsOf(block);
    const at = startOf(0);
    const end = block.indexOf(END, at);
    guard(end >= 0, 'a text of the block never ends');
    const lines: number[][] = [[]];
    for (const letter of block.subarray(at, end)) {
        if (letter === NEW_LINE) lines.push([]);
        else lines.at(-1)?.push(letter);
    }
    return lines.map(line => nameOf(Uint8Array.from(line)));
}
