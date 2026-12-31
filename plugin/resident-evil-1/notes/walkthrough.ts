import { DETOURS } from './detours.js';
import type { Re1Chapter } from './shape.js';
import { BELOW_CHAPTERS } from './walkthrough-below.js';
import { COURTYARD_CHAPTERS } from './walkthrough-courtyard.js';
import { LABORATORY_CHAPTERS } from './walkthrough-laboratory.js';
import { MANSION_CHAPTERS } from './walkthrough-mansion.js';

/** In the order of play; where two steps can be done either way round, the guides' order is kept. */
export const RE1_CHAPTERS: readonly Re1Chapter[] = [...MANSION_CHAPTERS, ...COURTYARD_CHAPTERS, ...BELOW_CHAPTERS, ...LABORATORY_CHAPTERS, ...DETOURS];
