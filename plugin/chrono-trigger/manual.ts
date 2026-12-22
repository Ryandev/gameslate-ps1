import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { CT_CHARACTERS } from './items.js';
import {
    CT_BACKSTORY,
    CT_HOW_TO_PLAY,
    CT_PEOPLE,
    CT_STORY,
    type CtPersonId,
    type CtStoryStage,
} from './manual-text.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part is safe to show.
 *
 * Chrono Trigger keeps its story as the save's chapter (0x80010061, 0..25: the 26 chapters the save
 * screen names, in the order GAME2/MC_WRITE.BIN lists them and the PlayStation guide's walkthrough
 * runs; the comments below count them from 1, as the Missions tab does). Each part opens at the first chapter that comes after everything it tells. No run has
 * shown the chapter byte step yet (evidence.ts, the `story` group), so the state leaves it out:
 * it reads unknown, and every part past the opening waits for the player's Reveal until a run
 * lifts the group. A person who joins on the way waits for the inventory to hold them (it ships
 * with the `party` and `items` groups, unproven too) and for the chapter they join in, so a
 * misread of either can only hold the entry back.
 */

/** The story's parts, in the order the chapters reach them. */
export const CT_STORY_ORDER: readonly CtStoryStage[] = [
    'fair',
    'queen',
    'homecoming',
    'future',
    'end-of-time',
    'medina',
    'masamune',
    'castle',
    'summoning',
    'red-star',
    'zeal',
    'ocean-palace',
    'time-egg',
    'final',
];

const chapterAtLeast = (index: number): Condition => ({ counter: 'chapter', gte: index });

/** The chapter (index, from 0) from which each part is safe to tell: everything it tells has happened by then. */
export const CT_STORY_CHAPTER: Readonly<Record<CtStoryStage, number | undefined>> = {
    /* the opening, as the manual's own introduction of Crono tells it */
    fair: undefined,
    /* chapter 2: 600 A.D., Marle taken for the queen */
    queen: 1,
    /* chapter 4: the queen found, Marle back, home through the gate */
    homecoming: 3,
    /* chapter 6: the arrest and the trial, out of the prison, through the forest's gate to 2300 A.D. */
    future: 5,
    /* chapter 8: the dome's record of 1999, Robo, the factory, the place outside time */
    'end-of-time': 7,
    /* chapter 9: magic learned at the End of Time, and Medina */
    medina: 8,
    /* chapter 12: the war in 600 A.D., the false hero, the broken sword, the trip to prehistory */
    masamune: 11,
    /* chapter 15: Ayla and the red rock, the sword whole again, Frog's past */
    castle: 14,
    /* chapter 16: the summoning at the castle */
    summoning: 15,
    /* chapter 18: the Reptites beaten, the red star's fall */
    'red-star': 17,
    /* chapter 19: the kingdom in the sky */
    zeal: 18,
    /* chapter 23: the Epoch, the mountain, what happened in the Ocean Palace */
    'ocean-palace': 22,
    /* chapter 25: Gaspar's egg, held by then */
    'time-egg': 24,
    /* chapter 26: the last fight */
    final: 25,
};

/** The chapter from which each person who joins on the way has joined, by every source. */
export const CT_PERSON_JOIN_CHAPTER: Readonly<Partial<Record<CtPersonId, number>>> = {
    /* chapter 14: he fights beside you in the cathedral (chapter 3) but leaves; he is back for good with the mended sword */
    frog: 13,
    /* chapter 7: repaired in the dome, he goes with you through the factory */
    robo: 6,
    /* chapter 13: she joins the chase after the feast */
    ayla: 12,
    /* chapter 23: he joins, if you let him, after the Ocean Palace */
    magus: 22,
};

/*
 * Frog leaves the party after the cathedral, so his entry waits for his return for good: opened at
 * the cathedral, it would close again if his place in the inventory went with him. From the
 * chapter after his return the chapter alone keeps it open, so a name shown once stays shown.
 */
export const CT_PERSON_STAYS_CHAPTER: Readonly<Partial<Record<CtPersonId, number>>> = {
    /* chapter 15: the sword mended, he is back */
    frog: 14,
};

const CHARACTER_BY_PERSON: Readonly<Record<CtPersonId, string>> = {
    crono: 'char_crono',
    marle: 'char_marle',
    lucca: 'char_lucca',
    frog: 'char_frog',
    robo: 'char_robo',
    ayla: 'char_ayla',
    magus: 'char_magus',
};

function storyReach(stage: CtStoryStage): Condition | undefined {
    const index = CT_STORY_CHAPTER[stage];
    return index === undefined ? undefined : chapterAtLeast(index);
}

function personMet(id: CtPersonId): Condition | undefined {
    const index = CT_PERSON_JOIN_CHAPTER[id];
    if (index === undefined) return undefined;
    const joined: Condition = { all: [{ has: CHARACTER_BY_PERSON[id] }, chapterAtLeast(index)] };
    const stays = CT_PERSON_STAYS_CHAPTER[id];
    return stays === undefined ? joined : { any: [joined, chapterAtLeast(stays)] };
}

function portraitOf(id: CtPersonId): string {
    const ch = CT_CHARACTERS.find(c => c.id === CHARACTER_BY_PERSON[id]);
    /* CHARACTER_BY_PERSON names the seven heroes items.ts lists */
    if (!ch) throw new Error(`chrono-trigger: no hero ${CHARACTER_BY_PERSON[id]}`);
    return ch.iconId;
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const CT_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: CtStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = CT_STORY_ORDER.map(stage => {
        const t = CT_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(storyReach(stage)) };
    });
    const people: ReferenceEntry[] = CT_PEOPLE.map(p => ({
        id: `person_${p.id}`,
        title: p.title,
        summary: p.summary,
        /* the portrait only: `item` would make owning the hero the entry's done state */
        icon: portraitOf(p.id),
        ...(p.notes ? { notes: [...p.notes] } : {}),
        ...withReveal(personMet(p.id)),
    }));
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: CT_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: CT_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'The opening is told from the start; each later part once your save has reached its chapter. GameSlate can’t read the chapter yet, so until it can, each waits for your Reveal.',
            entries: story,
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'Crono and the two friends he starts with, then each companion once they join.',
            entries: people,
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            intro: 'The PlayStation’s buttons as the game sets them; Configuration, in the menu, changes them.',
            entries: CT_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const CT_MANUAL: ReferenceSection[] = manualSections();
