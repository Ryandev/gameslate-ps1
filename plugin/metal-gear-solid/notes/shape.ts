/*
 * The shape of Metal Gear Solid's guide text: words only, nothing here reads the game. When a step is over is in
 * `../steps.ts`, and where on the Map it is in `../step-spots.ts`.
 */
import type { ReferenceRow } from '@mabelguide/sdk';
import type { MgsPlaceId } from '../places.js';

/** A fight the step leads to; who it is shows only where the player opens it. */
export interface MgsFight {
    readonly name: string;
    readonly tip: string;
}

export interface MgsStep {
    /** never changes once released: a player's own ticks are kept by it */
    readonly id: `step_${string}`;
    /** what to do, never how it turns out, and nobody the player hasn't met */
    readonly title: string;
    readonly text: string;
    /** none for the two fights at the end, which have no place of the base */
    readonly at?: MgsPlaceId;
    /** which floor or side of the place */
    readonly spot?: string;
    /** the story goes on without it */
    readonly optional?: true;
    readonly fight?: MgsFight;
    /** what can be lost for good here, and the last moment it can be had */
    readonly missable?: { readonly what: string; readonly until: string };
}

export interface MgsChapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    readonly steps: readonly MgsStep[];
}

export interface MgsTopic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    /** what each button does, for the drawn pad */
    readonly rows?: readonly ReferenceRow[];
}

/** A thing to carry: what it does for him, and where one lies. */
export interface MgsThingNote {
    readonly does: string;
    readonly where?: string;
}
