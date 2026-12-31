import type { Bytes, Condition } from '@mabelguide/sdk';
import { RE3_LATE_STAGE } from './addresses.js';

/** The game's marks in the state, mark n at bit n % 8 of byte n / 8. */
export const RE3_FLAG_SETS = { doors: 'doors-unlocked', pickups: 'picked-up', latePickups: 'picked-up-late', story: 'story-marks' } as const;

export const re3BitOf = (set: string, mark: number): Condition => ({ bit: { set, index: mark >> 3, mask: 1 << (mark & 7) } });
/** Which row has what is taken in a stage's rooms. */
export const re3TakenSet = (stage: number): string => (stage >= RE3_LATE_STAGE ? RE3_FLAG_SETS.latePickups : RE3_FLAG_SETS.pickups);

const BITS_IN_WORD = 32;

/** The marks that are set in a row of the game's words, which count from the top bit down. */
export function re3MarksIn(bytes: Bytes, first: number, words: number): number[] {
    return Array.from({ length: words * BITS_IN_WORD }, (_, mark) => mark).filter(mark => {
        const word = bytes.readUInt32LE(first + 4 * Math.floor(mark / BITS_IN_WORD));
        return ((word >>> (BITS_IN_WORD - 1 - (mark % BITS_IN_WORD))) & 1) === 1;
    });
}

/** Mark n at bit n % 8 of byte n / 8. */
const MARK_BYTES = 32;
export function re3Packed(marks: readonly number[]): number[] {
    const bytes = Array.from({ length: MARK_BYTES }, () => 0);
    for (const mark of marks) bytes[mark >> 3] = (bytes[mark >> 3] ?? 0) | (1 << (mark & 7));
    return bytes;
}
