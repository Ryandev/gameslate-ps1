import type { Re2Place } from '../places.js';

/*
 * The shape of Resident Evil 2's walkthrough: our own words, and by the game's numbers the marks that end each step. One list serves
 * all four stories, so a step says whose it is (`steps.ts` makes the app's walkthrough of it).
 */

export type Re2StoryId = 'leon-a' | 'claire-a' | 'leon-b' | 'claire-b';

/** A mark of the save: something taken, something done, a room been in. */
export type Re2Sign =
    | { readonly kind: 'pickups' | 'latePickups' | 'story' | 'scenes'; readonly mark: number }
    | { readonly kind: 'been'; readonly room: string };

export interface Re2Step {
    /** Never changes once released: a player's own ticks are kept by it. */
    readonly id: `step_${string}`;
    /** What to do, and never how it turns out. */
    readonly title: string;
    /** The place in our words; the text begins with it. */
    readonly place: string;
    readonly text: string;
    readonly stories: readonly Re2StoryId[];
    /** Which of the Map's places the room is in, and the room by the number of its file. */
    readonly area: Re2Place;
    readonly room: string;
    /** The lock of the door to go to, where the step is a door. */
    readonly door?: number;
    /** It is over when all of these are set; when empty, `untracked` says why there is none. */
    readonly done: readonly Re2Sign[];
    /** Or when any of these is, where the game has another mark for the same thing. */
    readonly orDone?: readonly Re2Sign[];
    readonly untracked?: string;
    /** For a chapter's last step that can be done early: the steps before it that a later chapter needs. Its tick waits for them,
     * since Next leaves a chapter for good once its last step is done. In the stories named, or in all. */
    readonly waitsFor?: ReadonlyArray<Re2Step['id'] | { readonly step: Re2Step['id']; readonly stories: readonly Re2StoryId[] }>;
    /** For a detour: the step after which it can be done. */
    readonly after?: Re2Step['id'];
}

export interface Re2Chapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    /** The stories go on without any of it. */
    readonly optional?: true;
    readonly steps: readonly Re2Step[];
}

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
