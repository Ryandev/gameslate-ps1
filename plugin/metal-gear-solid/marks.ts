/*
 * The marks the game leaves as the story goes on, as its scripts number them: a byte of the list and a bit of it. The
 * reader sends the list whole, and the scripts' own tests on it become the pins' conditions when a map is built.
 */
export const MGS_FLAG_SETS = {
    /** The list itself, as far as any script goes. */
    marks: 'marks',
    /** One bit for each byte of the list: what was taken there isn't back yet. */
    gone: 'gone',
    /** The same for the few that are back after three comings and goings, whatever the difficulty. */
    goneThree: 'gone-three',
} as const;
/** The bytes of the list any script names, and a few more. */
export const MGS_MARK_BYTES = 1100;
/** How far the story is, from 0: the scripts set it, and never back. Two bytes at this place of the list. */
export const MGS_STORY_AT = 0x0a;
export const MGS_STORY = 'story';
/** Which of the disc's files he is in, by the Map's number for it; -1 outside the base. */
export const MGS_ROOM = 'room';

/** Two marks by the scripts' own number: the current in the storage building's floor is off, and he has his things back. */
export const [MGS_POWER_OFF, MGS_GEAR_BACK] = [0x14050037, 0x1401004e];

/** How the PAL key is: as it was, or changed by the heat or the cold it was carried through. */
export const MGS_KEY = 'pal';
/** The card's level, only once he has one; `card` is 0 without, which the pins ask. */
export const MGS_CARD_LEVEL = 'cardLevel';
export const [MGS_KEY_HOT, MGS_KEY_COLD] = [1, 2];

/** Goes up by one each time he leaves a place, always with its highest bit set. */
const LEFT_AT = 0;
const [HIGH, TURN] = [128, 127];
/** What is taken is back after so many times, on Easy, Normal and Hard; on any other setting never but the first. */
const BACK_AFTER = [3, 5, 7];
const NEVER = 9999;
const EXTREME = 3;

/** What was taken is marked with the count as it was: under 128 is "not taken". */
const isGone = (count: number, taken: number, after: number): boolean => taken >= HIGH && ((count - taken + HIGH) & TURN) < after;

function bitsOf(marks: readonly number[], after: number): number[] {
    const count = marks[LEFT_AT] ?? 0;
    const bits = new Array<number>(Math.ceil(marks.length / 8)).fill(0);
    marks.forEach((taken, i) => {
        if (isGone(count, taken, after)) bits[i >> 3] = (bits[i >> 3] ?? 0) | (1 << (i & 7));
    });
    return bits;
}

export const mgsStoryIn = (marks: readonly number[]): number => (marks[MGS_STORY_AT] ?? 0) | ((marks[MGS_STORY_AT + 1] ?? 0) << 8);

export function mgsFlagSets(marks: readonly number[], difficulty: number): Record<string, number[]> {
    /* on Extreme the scripts put back only what was never taken */
    const after = difficulty === EXTREME ? NEVER : BACK_AFTER[difficulty] ?? NEVER;
    return { [MGS_FLAG_SETS.marks]: [...marks], [MGS_FLAG_SETS.gone]: bitsOf(marks, after), [MGS_FLAG_SETS.goneThree]: bitsOf(marks, BACK_AFTER[0] ?? NEVER) };
}
