import type { Re2Place } from '../places.js';
import type { StoryChapter, StoryStep } from '../story-steps.js';

/*
 * The shape of Resident Evil 2's walkthrough: our own words, and by the game's numbers the marks that end each step. One list serves
 * all four stories, so a step says whose it is (`steps.ts` makes the app's walkthrough of it).
 */

export type Re2StoryId = 'leon-a' | 'claire-a' | 'leon-b' | 'claire-b';

/** A mark of the save: something taken, something done, a room been in. */
export type Re2Sign =
    | { readonly kind: 'pickups' | 'latePickups' | 'story' | 'scenes'; readonly mark: number }
    | { readonly kind: 'been'; readonly room: string };

export interface Re2Step extends StoryStep<Re2StoryId, Re2Sign> {
    /** Which of the Map's places the room is in, and the room by the number of its file. */
    readonly area: Re2Place;
    readonly room: string;
    /** The lock of the door to go to, where the step is a door. */
    readonly door?: number;
}
export type Re2Chapter = StoryChapter<Re2Step>;

export const ALL: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
export const FIRST: readonly Re2StoryId[] = ['leon-a', 'claire-a'];
export const SECOND: readonly Re2StoryId[] = ['leon-b', 'claire-b'];
export const LEON: readonly Re2StoryId[] = ['leon-a', 'leon-b'];
export const CLAIRE: readonly Re2StoryId[] = ['claire-a', 'claire-b'];

export const took = (mark: number): Re2Sign => ({ kind: 'pickups', mark });
/** In parts 5 to 7, which number what is taken from 0 again. */
export const tookLate = (mark: number): Re2Sign => ({ kind: 'latePickups', mark });
export const story = (mark: number): Re2Sign => ({ kind: 'story', mark });
export const scene = (mark: number): Re2Sign => ({ kind: 'scenes', mark });
export const been = (room: string): Re2Sign => ({ kind: 'been', room });
