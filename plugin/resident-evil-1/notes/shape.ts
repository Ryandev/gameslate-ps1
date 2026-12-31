import type { StoryChapter, StoryStep } from '../../resident-evil-2/story-steps.js';
import type { Re1Area } from '../rooms-named.js';

/*
 * The shape of the first Resident Evil's guide: our own words, and by the game's numbers the marks that go with them. One list serves all
 * four games: each entry says which of them it is in.
 */
export type Re1StoryId = 'chris' | 'jill' | 'chris-arrange' | 'jill-arrange';
/** What the save says: a thing taken, a lock undone, a mark of the story, a room entered by the number of its file. */
export type Re1Sign =
    | { readonly kind: 'pickups' | 'doors' | 'story'; readonly mark: number }
    | { readonly kind: 'been'; readonly room: string };

export interface Re1Step extends StoryStep<Re1StoryId, Re1Sign> {
    readonly area: Re1Area;
    /** The room by the number of its file. */
    readonly room: string;
    /** The lock of the door to go to, where the step is a door. */
    readonly door?: number;
}
export type Re1Chapter = StoryChapter<Re1Step>;

export const ALL: readonly Re1StoryId[] = ['chris', 'jill', 'chris-arrange', 'jill-arrange'];
export const CHRIS: readonly Re1StoryId[] = ['chris', 'chris-arrange'];
export const JILL: readonly Re1StoryId[] = ['jill', 'jill-arrange'];
/** Both players in the ordinary game, and in the Arrange game, where many things lie elsewhere. */
export const PLAIN: readonly Re1StoryId[] = ['chris', 'jill'];
export const ARRANGE: readonly Re1StoryId[] = ['chris-arrange', 'jill-arrange'];

export const took = (mark: number): Re1Sign => ({ kind: 'pickups', mark });
export const undid = (mark: number): Re1Sign => ({ kind: 'doors', mark });
export const told = (mark: number): Re1Sign => ({ kind: 'story', mark });
export const been = (room: string): Re1Sign => ({ kind: 'been', room });
