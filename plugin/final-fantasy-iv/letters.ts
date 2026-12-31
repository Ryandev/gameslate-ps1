/* The game's own letters as ours, sign for sign. */
const [CAPITALS, SMALL, DIGITS] = [0x42, 0x5c, 0x80];
const SIGNS: Readonly<Record<number, string>> = { 0x7b: '/', 0x7d: '’', 0x7e: '-', 0x7f: '.', 0x8a: ':', 0x8b: ',', 0x8f: '.' };
/** What is no letter is a gap. */
export const ffivLetters = (bytes: Uint8Array): string =>
    Array.from(bytes, sign => {
        if (sign >= CAPITALS && sign < CAPITALS + 26) return String.fromCharCode(65 + sign - CAPITALS);
        if (sign >= SMALL && sign < SMALL + 26) return String.fromCharCode(97 + sign - SMALL);
        if (sign >= DIGITS && sign < DIGITS + 10) return String(sign - DIGITS);
        return SIGNS[sign] ?? ' ';
    }).join('');
