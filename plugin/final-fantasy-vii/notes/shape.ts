/*
 * The shape of Final Fantasy VII's guide text. It is words only: nothing here reads the game. The
 * live pack turns each `doneWhen` into a condition, and until then it is a note to whoever wires it,
 * never shown to a player.
 */

import type { ReferenceRow } from '@mabelguide/sdk';

/** something that can be lost for good, and the last moment it can be had */
export interface Missable {
    readonly what: string;
    readonly until: string;
}

/** a fight the step leads to; shown once the player is on the step, since a boss's name can tell */
export interface Fight {
    readonly name: string;
    readonly tip: string;
}

export interface GuideStep {
    /** never changes once released: a player's own ticks are kept by it */
    readonly id: `step_${string}`;
    /** what to do, never how it turns out; safe to show before the player gets there */
    readonly title: string;
    /** safe to show before the player gets there, like the title */
    readonly text: string;
    /** where it is done, in the words the game's maps would use */
    readonly place: string;
    /** what in the game shows it is over: an event, a place reached or a thing held. For wiring. */
    readonly doneWhen: string;
    /** the player can skip it and the story still goes on */
    readonly optional?: true;
    readonly fight?: Fight;
    readonly missable?: readonly Missable[];
    /** gives away a turn of the story: shown only when the player asks for it */
    readonly spoiler?: string;
}

export interface GuideChapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    readonly disc: 1 | 2 | 3;
    readonly steps: readonly GuideStep[];
}

/** one line of a list that isn't the story */
export interface QuestEntry {
    readonly id: string;
    readonly name: string;
    readonly where: string;
    /** when it can first be had, and when it is lost if it can be */
    readonly when: string;
    readonly how: string;
    readonly needs?: string;
    readonly reward?: string;
    readonly missable?: true;
    /** What is true of it later on, by what the line is called: each told from its own story number. */
    readonly later?: readonly { readonly label: string; readonly how: string; readonly from: number }[];
    /** gives away a turn of the story: shown only when the player asks for it */
    readonly spoiler?: string;
}

export interface QuestList {
    readonly id: string;
    readonly title: string;
    readonly intro: string;
    readonly entries: readonly QuestEntry[];
}

export interface HowToTopic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    /** what each button does, for the drawn pad (docs/specs/pads.md) */
    readonly rows?: readonly ReferenceRow[];
}
