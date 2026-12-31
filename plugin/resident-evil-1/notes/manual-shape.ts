import type { ReferenceRow } from '@mabelguide/sdk';
import type { Re1Sign, Re1Step, Re1StoryId } from './shape.js';

/* The shape of the Manual's text: words, and beside them the numbers that hold them to the player's disc. */

/** A mark that says a thing was taken. The same one may be another thing's for the other player: then it says whose it is. */
export type Re1Taken = Re1Sign & { readonly stories?: readonly Re1StoryId[] };

/** Something carried. */
export interface Re1ThingNote {
    /** Its id in `items.ts`: it gives the title and the picture. */
    readonly item: string;
    /** Where the entry is for several things, its own title and the others it is for. */
    readonly title?: string;
    readonly also?: readonly string[];
    readonly summary: string;
    readonly notes?: readonly string[];
    readonly stories?: readonly Re1StoryId[];
    /** The rooms behind the doors it opens, by the numbers of their files. */
    readonly opens?: readonly string[];
    /** The rooms whose scripts ask for it. */
    readonly askedIn?: readonly string[];
    readonly taken?: readonly Re1Taken[];
}

export interface Re1Topic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    readonly rows?: readonly ReferenceRow[];
}
export interface Re1Creature {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
    /** The game's numbers for its kinds. */
    readonly kinds: readonly number[];
    /** The rooms any of which has the player know it: one where it is only on the way back isn't among them. */
    readonly metIn: readonly string[];
    /** A room that can't be come to without having passed one. */
    readonly passedBy?: readonly string[];
}
/** A fight by where it is; who it is with is told only in the entry. */
export interface Re1Fight {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
    readonly room: string;
    /** What has it told: the room been in, or the last thing before it. */
    readonly from: readonly Re1Sign[];
    readonly stories: readonly Re1StoryId[];
    readonly kinds: readonly number[];
}
export interface Re1Puzzle {
    readonly id: string;
    readonly title: string;
    /** A nudge; the answer is under it. */
    readonly summary: string;
    readonly notes: readonly string[];
    /** Told once any of these rooms has been entered. */
    readonly rooms: readonly string[];
}
export interface Re1Paper {
    readonly number: number;
    readonly place: string;
    readonly room: string;
    readonly taken: number;
    readonly use: string;
}
export type { Re1Step };
