import { DETOURS } from './detours.js';
import type { Re2Chapter } from './shape.js';
import { BASEMENT_CHAPTERS } from './walkthrough-basement.js';
import { BELOW_CHAPTERS } from './walkthrough-below.js';
import { STATION_CHAPTERS } from './walkthrough-station.js';

/** In the order of play; where a story does two steps the other way round, either may be done first. */
export const RE2_CHAPTERS: readonly Re2Chapter[] = [...STATION_CHAPTERS, ...BASEMENT_CHAPTERS, ...BELOW_CHAPTERS, ...DETOURS];
