/*
 * The shape of Silent Hill's guide text: words only, nothing here reads the game. `steps.ts` turns a
 * step's `doneWhen` into a condition; it and `spoiler` are notes to whoever wires it, never shown.
 */
import type { ReferenceRow } from '@mabelguide/sdk';

/** A fight the step leads to; its name is shown only where the player opens it. */
export interface Fight {
    readonly name: string;
    readonly tip: string;
}

export interface GuideStep {
    /** never changes once released: a player's own ticks are kept by it */
    readonly id: `step_${string}`;
    /** what to do, never how it turns out, and no name the player hasn't met */
    readonly title: string;
    /** the way on, with no puzzle's answer in it */
    readonly text: string;
    readonly place: string;
    /** what in the game shows it is over. For wiring. */
    readonly doneWhen: string;
    /** the story goes on without it */
    readonly optional?: true;
    readonly fight?: Fight;
    /** what can be lost for good here, and the last moment it can be had */
    readonly missable?: { readonly what: string; readonly until: string };
    readonly spoiler?: string;
}

export interface GuideChapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    readonly steps: readonly GuideStep[];
}

/** A puzzle, a creature: a line that waits for the step the player meets it on. */
export interface Entry {
    readonly id: string;
    /** says no more than where it is */
    readonly title: string;
    readonly summary: string;
    /** the step it may be shown from */
    readonly from: GuideStep['id'];
    /** opened by a tap: a nudge first, then the answer */
    readonly notes: readonly string[];
}

/** One of the ways the game ends, or what comes after: only the player's own Reveal opens it. */
export interface LateEntry {
    readonly id: string;
    readonly title: string;
    readonly notes: readonly string[];
}

export interface HowToTopic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    /** what each button does, for the drawn pad (docs/specs/pads.md) */
    readonly rows?: readonly ReferenceRow[];
}
