import type { ReferenceRow } from '@mabelguide/sdk';
import type { Re3Step } from './shape.js';

/*
 * The shape of the Manual's text: words only. `manual.ts` turns it into the app's pages, and the numbers beside the words
 * (a room, a creature's kind, a paper) are there for the test that holds them to the player's disc.
 */

export interface Re3Topic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    /** What each button does, for the drawn pad. */
    readonly rows?: readonly ReferenceRow[];
}

/** Something carried. */
export interface Re3ThingNote {
    /** Its id in `items.ts`: it gives the title and the picture. */
    readonly item: string;
    /** Where the entry is for several things, its own title and the others it is for; without a title, the others are this one by another name. */
    readonly title?: string;
    readonly also?: readonly string[];
    readonly summary: string;
    readonly notes?: readonly string[];
}

export interface Re3Creature {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
    /** The game's numbers for its kinds. */
    readonly kinds: readonly number[];
    /** The rooms any of which has the player know it. None for what is there from the first street on. */
    readonly metIn: readonly string[];
}

/** A puzzle, which waits for the step it comes with. */
export interface Re3Puzzle {
    readonly id: string;
    readonly title: string;
    /** A nudge. The app folds the rest away only under a line like this one. */
    readonly summary: string;
    readonly from: Re3Step['id'];
    /** Opened by a tap. */
    readonly notes: readonly string[];
}

/** A fight by its place, told once the player has come there: nothing says beforehand that there is one. */
export interface Re3Fight extends Omit<Re3Puzzle, 'from'> {
    readonly room: string;
    /** Where the room is been in long before the fight: the step it comes with. */
    readonly from?: Re3Step['id'];
    readonly kinds: readonly number[];
}

export interface Re3Paper {
    /** The game's number for it, which gives its title. */
    readonly number: number;
    readonly place: string;
    readonly room: string;
    /** The mark of having taken it, in the row of its room's stage. */
    readonly taken: number;
    /** What use it is, told once its room has been in. */
    readonly use: string;
}
