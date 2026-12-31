import type { Condition } from '@mabelguide/sdk';

/* The story's marks, as the game's scripts name them: which part of the story, and which bit. tools/registry-specs.ts loads this file as it is. */
export const BOF4_MARKS_SET = 'marks';
export type Bof4Mark = readonly [part: number, bit: number];

export const bof4MarkSet = ([part, bit]: Bof4Mark): Condition => ({ bit: { set: BOF4_MARKS_SET, index: part * 4 + (bit >> 3), mask: 1 << (bit & 7) } });
export const bof4IsSet = (marks: readonly number[], [part, bit]: Bof4Mark): boolean => (((marks[part * 4 + (bit >> 3)] ?? 0) >> (bit & 7)) & 1) === 1;
