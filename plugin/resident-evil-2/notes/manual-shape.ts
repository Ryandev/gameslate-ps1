import type { ReferenceRow } from '@mabelguide/sdk';
import type { Re2Sign, Re2Step, Re2StoryId } from './shape.js';

/*
 * The shape of the Manual's text: words only. `manual.ts` turns it into the app's pages, and the numbers beside the words
 * (a room, a creature's kind, a paper) are there for the test that holds them to the player's discs.
 */

export interface Re2Topic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    /** What each button does, for the drawn pad. */
    readonly rows?: readonly ReferenceRow[];
}

/** A mark that says a thing was taken. The same one may stand for another thing in another story: then it says whose it is. */
export type Re2Taken = Re2Sign & { readonly stories?: readonly Re2StoryId[] };
export const only = (stories: readonly Re2StoryId[], sign: Re2Sign): Re2Taken => ({ ...sign, stories });

/** Something carried. */
export interface Re2ThingNote {
    /** Its id in `items.ts`: it gives the title and the picture. */
    readonly item: string;
    /** Where the entry is for several things, its own title and the others it is for. */
    readonly title?: string;
    readonly also?: readonly string[];
    readonly summary: string;
    readonly notes?: readonly string[];
    /** Whose it is, where only one of the two has it. */
    readonly stories?: readonly Re2StoryId[];
    /** The rooms whose scripts ask for it, by the number of their files. */
    readonly askedIn?: readonly string[];
    /** The marks of taking it, each in the stories where it is this thing's: it is used up, and its entry stays, ticked. */
    readonly taken?: readonly Re2Taken[];
}

export interface Re2Creature {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
    /** The game's numbers for its kinds. */
    readonly kinds: readonly number[];
    /** The rooms any of which has the player know it. None for what is there from the first street on. */
    readonly metIn: readonly string[];
    readonly stories?: readonly Re2StoryId[];
}

/** A puzzle, or a fight by its place: it waits for the step it comes with. */
export interface Re2AtStep {
    readonly id: string;
    readonly title: string;
    /** A nudge. The app folds the rest away only under a line like this one. */
    readonly summary: string;
    /** The step it may be shown from, or one for each of the ways the stories come to it. */
    readonly from: readonly Re2Step['id'][];
    readonly stories?: readonly Re2StoryId[];
    /** Opened by a tap. */
    readonly notes: readonly string[];
}

export interface Re2Paper {
    /** The game's number for it, which gives its title. */
    readonly number: number;
    readonly place: string;
    readonly room: string;
    /** The mark of having taken it; where the two discs differ, both. */
    readonly taken: readonly Re2Sign[];
    readonly stories?: readonly Re2StoryId[];
    /** What use it is, told once it has been read. */
    readonly use: string;
}
