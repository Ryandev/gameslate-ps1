import type { Walkthrough } from '@mabelguide/sdk';
import { storyGuide } from '../resident-evil-2/story-steps.js';
import type { Re1Sign, Re1Step, Re1StoryId } from './notes/shape.js';
import { ALL } from './notes/shape.js';
import { RE1_CHAPTERS } from './notes/walkthrough.js';
import { re1SignSet } from './signs.js';

/* The walkthrough of all four games as the app's one, as Resident Evil 2's is made (`story-steps.ts`), by this game's own marks. */
const guide = storyGuide<Re1StoryId, Re1Sign, Re1Step>({ stories: ALL, chapters: RE1_CHAPTERS, signSet: re1SignSet, areaOf: step => step.area });
export const RE1_WALKTHROUGH: Walkthrough = guide.walkthrough;
export const { namedFrom: re1NamedFrom } = guide;
