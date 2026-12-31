/*
 * The shape of Resident Evil 3's walkthrough: our own words, and by the game's numbers what ends each step.
 */

/** What says that something is done: a mark of the save, a room been in, or a thing carried or put away. */
export type Re3Sign =
    /** A thing taken, and which, where that is one thing in every game. */
    | { readonly kind: 'pickups'; readonly mark: number; readonly item?: string }
    /** As `pickups`, in the later stages: the game counts those from the start again, in a row of their own. */
    | { readonly kind: 'latePickups'; readonly mark: number; readonly item: string }
    | { readonly kind: 'doors'; readonly mark: number }
    | { readonly kind: 'been'; readonly room: string }
    /** Any of these: a thing has another number, and may have another name, once it has been looked at or joined to another. */
    | { readonly kind: 'held'; readonly items: readonly string[] };

export interface Re3Step {
    /** Never changes once released: a player's own ticks are kept by it. */
    readonly id: `step_${string}`;
    /** What to do, and never how it turns out. */
    readonly title: string;
    /** The place in our words; the text begins with it. */
    readonly place: string;
    readonly text: string;
    /** The room by the number of its file. */
    readonly room: string;
    /** The lock of the door to go to, where the step is a door. */
    readonly door?: number;
    /** It is over when there is a sign of each of these; each has several signs where a thing is used up, or found in either of two places. */
    readonly done: readonly (readonly Re3Sign[])[];
    /** Why nothing ends it: the last step alone. */
    readonly untracked?: string;
    /** For a chapter's last step that can be done early: the steps before it that a later chapter needs. Its tick waits for them,
     * since Next leaves a chapter for good once its last step is done. */
    readonly waitsFor?: readonly Re3Step['id'][];
    /** For a detour: the step after which it can be done. */
    readonly after?: Re3Step['id'];
}

export interface Re3Chapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    /** The story goes on without any of it. */
    readonly optional?: true;
    /** Rooms the story comes to only when all of the chapter is behind it: things are used up, and then only these say so. */
    readonly past?: readonly string[];
    readonly steps: readonly Re3Step[];
}

export const took = (mark: number, item?: string): Re3Sign => ({ kind: 'pickups', mark, ...(item === undefined ? {} : { item }) });
/** From the clock tower on. What is used up in the room it is used in is known by it until another room is entered. */
export const tookLate = (mark: number, item: string): Re3Sign => ({ kind: 'latePickups', mark, item });
/** The game keeps what a door's bar, a locker or a switch has had done to it in one row with the locks. */
export const undone = (mark: number): Re3Sign => ({ kind: 'doors', mark });
export const been = (room: string): Re3Sign => ({ kind: 'been', room });
export const held = (...items: readonly string[]): Re3Sign => ({ kind: 'held', items });
