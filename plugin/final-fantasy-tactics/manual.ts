import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { FFT_BACKSTORY, FFT_HOW_TO_PLAY, FFT_PEOPLE, FFT_STORY, type FftPersonId, type FftStoryStage } from './manual-text.js';
import { fftPortraitIconId } from './portraits.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part is safe to show.
 *
 * Final Fantasy Tactics keeps its story as one script value (variable 0x6E, `storyProgress`),
 * which only rises, so a gate at a value holds every earlier one with it: one condition is the
 * whole chain. The values each battle sets are the pack's Missions' (`FFT_STORY_MILESTONES`), and
 * the disc's own events set them (`story-places.test.ts`; the README's saves show them step). A part
 * opens at the milestone after the last thing it tells, not at the battle itself, and a chapter's
 * last part at the next chapter's first value (the pack's `chapter` split, 15, 31 and 42).
 * Chapter 4's parts open at its own Missions. The ending isn't told: 99 is set as it starts, and no
 * later value says it has been seen.
 */

/** The story's parts, in the order the values reach them. */
export const FFT_STORY_ORDER: readonly FftStoryStage[] = ['orbonne', 'cadets', 'zeakden', 'escort', 'lionel', 'vaults', 'riovanes', 'bethla', 'limberry', 'igros', 'murond', 'airships'];

/** The story value from which each part is safe to tell: everything it tells has happened by then. */
export const FFT_STORY_GATE: Readonly<Record<FftStoryStage, number>> = {
    /* 1: Gariland is won (the prologue at Orbonne lies before it) */
    orbonne: 1,
    /* 13: Thieves Fort and Fovoham, the milestone after Dorter (6), the last battle the part tells */
    cadets: 13,
    /* 15: the first value of Chapter 2, after Fort Zeakden */
    zeakden: 15,
    /* 25: Goug and Bariaus Hill, the milestone after Zirekile Falls and Zaland (19) */
    escort: 25,
    /* 31: the first value of Chapter 3, after the battle inside Lionel Castle */
    lionel: 31,
    /* 39: Yardow, the milestone after the Orbonne vaults (35) */
    vaults: 39,
    /* 42: the first value of Chapter 4, after Riovanes Castle (41) */
    riovanes: 42,
    /* 47: the sluice at Bethla Garrison, whose own event frees Orlandu */
    bethla: 47,
    /* 50: the battle under Limberry Castle; Goltana's end, seen soon after Bethla, waits for it */
    limberry: 50,
    /* 52: Igros Castle, both of its battles */
    igros: 52,
    /* 53: the last of the three battles in St. Murond Temple */
    murond: 53,
    /* 99: the last battle is won */
    airships: 99,
};

/**
 * The story value of the milestone after each person's first scene; absent: from the start (Ramza,
 * Delita, Ovelia, Larg and Goltana, whom the US manual introduces; Agrias and Gafgarion, met in
 * the opening battle; and the Beoulves and Teta, whom the Backstory names, all met within the
 * first battles of Chapter 1).
 */
export const FFT_PERSON_GATE: Readonly<Partial<Record<FftPersonId, number>>> = {
    /* saved on Mandalia Plains (3) */
    algus: 6,
    /* the Death Corps' leaders and their captive, all met before Thieves Fort's milestone */
    wiegraf: 13,
    miluda: 13,
    elmdor: 13,
    /* Zaland (19), then the cardinal at Lionel before Goug (25) */
    mustadio: 25,
    draclau: 25,
    /* Goland, the first battle of Chapter 3 (34 its milestone, with Lesalia) */
    olan: 35,
    /* the Orbonne vaults (35) */
    simon: 39,
    izlude: 39,
    /* Yardow (39); the next milestone (41) ends the chapter, so they wait with the part that tells them */
    rafa: 42,
    malak: 42,
};

/** The condition for "the save has reached this story value". */
export function storyReached(value: number): Condition {
    return { counter: 'storyProgress', gte: value };
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const FFT_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: FftStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = FFT_STORY_ORDER.map(stage => {
        const t = FFT_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], revealWhen: storyReached(FFT_STORY_GATE[stage]) };
    });
    const people: ReferenceEntry[] = FFT_PEOPLE.map(p => {
        const at = FFT_PERSON_GATE[p.id];
        return {
            id: `person_${p.id}`,
            title: p.title,
            summary: p.summary,
            /* the portrait (portraits.ts), drawn only where the entry is, so it waits with them */
            icon: fftPortraitIconId(p.id),
            ...(p.notes ? { notes: [...p.notes] } : {}),
            ...withReveal(at === undefined ? undefined : storyReached(at)),
        };
    });
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: FFT_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: FFT_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'Chapters 1 to 4, each part once your save is past the battles it tells.',
            entries: story,
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'Those the story starts with, then each person once the story has reached them.',
            entries: people,
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            intro: 'The PlayStation’s buttons as the game sets them.',
            entries: FFT_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const FFT_MANUAL: ReferenceSection[] = manualSections();
