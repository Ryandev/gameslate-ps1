import { guardNotNull, type Condition, type Walkthrough } from '@mabelguide/sdk';
import { RE2_FLAG_SETS } from './flag-sets.js';
import type { Re2Sign, Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2RoomMark } from './sheets.js';
import { isPlayed, storyGuide, storyStepPin, storyStepText } from './story-steps.js';

/* The walkthrough of all four stories as the app's one (`story-steps.ts`), by this game's own marks. */

const STORY_IDS: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];

/** A room by the number of its file: the part from 1, then the room in hex. */
export const re2RoomOf = (name: string): { readonly stage: number; readonly room: number } => ({ stage: Number(name.slice(0, 1)) - 1, room: parseInt(name.slice(1), 16) });

/** The number of the mark a sign is, in its own set. */
export function re2MarkOf(sign: Re2Sign): number {
    if (sign.kind !== 'been') return sign.mark;
    const { stage, room } = re2RoomOf(sign.room);
    const mark = re2RoomMark(stage, room);
    guardNotNull(mark, `there is no room ${sign.room}`);
    return mark;
}

const SETS = { pickups: RE2_FLAG_SETS.pickups, latePickups: RE2_FLAG_SETS.latePickups, story: RE2_FLAG_SETS.story, scenes: RE2_FLAG_SETS.scenes, been: RE2_FLAG_SETS.rooms } as const;
export const re2SignSet = (sign: Re2Sign): Condition => {
    const mark = re2MarkOf(sign);
    return { bit: { set: SETS[sign.kind], index: mark >> 3, mask: 1 << (mark & 7) } };
};

const guide = storyGuide<Re2StoryId, Re2Sign, Re2Step>({ stories: STORY_IDS, chapters: RE2_CHAPTERS, signSet: re2SignSet, areaOf: step => step.area });
export const RE2_WALKTHROUGH: Walkthrough = guide.walkthrough;
export const { stepOver: re2StepOver, namedFrom: re2NamedFrom, cameTo: re2CameTo } = guide;
export const re2StepText: (step: Re2Step) => string = storyStepText;
export const re2StepPin: (step: Pick<Re2Step, 'id'>) => string = storyStepPin;
export const re2IsPlayed: (stories: readonly Re2StoryId[]) => Condition = isPlayed;

/** One of the stories is the one played. None told: everybody's. */
export const re2PlayedIn = (stories: readonly Re2StoryId[] | undefined): { readonly when?: Condition } => (stories ? { when: re2IsPlayed(stories) } : {});
