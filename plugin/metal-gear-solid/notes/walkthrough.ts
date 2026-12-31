import type { MgsChapter } from './shape.js';
import { BASE_CHAPTERS } from './walkthrough-base.js';
import { HANGAR_CHAPTERS } from './walkthrough-hangar.js';
import { STORAGE_CHAPTERS } from './walkthrough-storage.js';
import { TOWER_CHAPTERS } from './walkthrough-towers.js';

/** The whole story, in the order it has to be done. */
export const MGS_WALKTHROUGH: readonly MgsChapter[] = [...HANGAR_CHAPTERS, ...STORAGE_CHAPTERS, ...TOWER_CHAPTERS, ...BASE_CHAPTERS];
