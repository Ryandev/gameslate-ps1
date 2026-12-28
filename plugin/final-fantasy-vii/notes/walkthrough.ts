import type { GuideChapter } from './shape.js';
import { DISC1_CHAPTERS } from './walkthrough-disc1.js';
import { DISC2_CHAPTERS } from './walkthrough-disc2.js';
import { MIDGAR_CHAPTERS } from './walkthrough-midgar.js';

/** the whole story, in the order it is played */
export const WALKTHROUGH: readonly GuideChapter[] = [
    ...MIDGAR_CHAPTERS,
    ...DISC1_CHAPTERS,
    ...DISC2_CHAPTERS,
];
