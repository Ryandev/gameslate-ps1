import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { XG_CHAPTER_MISSIONS } from './items.js';
import { XG_BACKSTORY, XG_HOW_TO_PLAY, XG_PEOPLE, XG_STORY, type XgPersonId, type XgStoryStage } from './manual-text.js';
import { XG_PERSON_ICONS } from './portraits.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part is safe to show.
 *
 * Xenogears keeps its story as one scenario value (0..353), which the disc's save-block titles
 * group into 68 chapters (`XG_CHAPTER_MISSIONS`, from Dir 0x11 File 1; the `chapter` counter is the
 * chapter that value falls in, counted from 0 here and in the comments below). Each part opens at
 * the first chapter after everything it tells, a person at the chapter after their first scene.
 * The value is monotonic, so a gate at a chapter holds every earlier one with it: one condition is
 * the whole chain. Disc 2's rooms set the value as they tell each turn, and its parts wait for the next
 * chapter after it. The last chapter starts before the last dungeon, so how it ends isn't told.
 */

/** The story's parts, in the order the chapters reach them. */
export const XG_STORY_ORDER: readonly XgStoryStage[] = [
    'lahan',
    'forest',
    'desert',
    'aveh',
    'nisan',
    'kislev',
    'goliath',
    'thames',
    'ethos',
    'shevat',
    'solaris',
    'id',
    'wels',
    'relics',
    'mahanon',
    'merkava',
    'xenogears',
];

/** The chapter (from 0) from which each part is safe to tell: everything it tells has happened by then. */
export const XG_STORY_CHAPTER: Readonly<Record<XgStoryStage, number>> = {
    /* chapter 5: the raid on Lahan (chapter 4) is over and Fei has left */
    lahan: 5,
    /* chapter 8: out of the forest where Elly was met (chapter 6), on the way to Dazil */
    forest: 8,
    /* chapter 11: Grahf, the capture and the pirates' raid all came in the desert (chapter 10) */
    desert: 11,
    /* chapter 16: the tournament and the castle (chapters 14 and 15) are behind them */
    aveh: 16,
    /* chapter 20: Nisan, the push on Aveh and the desert (chapters 16 to 19) are behind them */
    nisan: 20,
    /* chapter 24: the Battling title is won (chapter 23) */
    kislev: 24,
    /* chapter 28: the flight from Ignas (chapter 27) has ended in the sea */
    goliath: 28,
    /* chapter 33: Ramsus's attack (chapter 32) is over */
    thames: 33,
    /* chapter 39: Zeboim (chapters 37 and 38) is behind them, Babel Tower ahead */
    ethos: 39,
    /* chapter 47: the third gate (chapter 46) has fallen */
    shevat: 47,
    /* chapter 53: Solaris has fallen behind them (chapter 52), the first chapter of Disc 2 */
    solaris: 53,
    /* chapter 55: Shevat, where Citan explains Id (chapters 53 and 54), is behind them */
    id: 55,
    /* chapter 57: Taura's house and the Sufal Mass (chapter 56) are behind them */
    wels: 57,
    /* chapter 60: both ruins (57 and 58) and the night before Mahanon (59) */
    relics: 60,
    /* chapter 62: Mahanon, and Elly's going (chapters 60 and 61) */
    mahanon: 62,
    /* chapter 64: Merkava (chapter 63) */
    merkava: 64,
    /* chapter 67: Id, the father and Grahf (chapters 64 to 66) are past, the last dungeon ahead */
    xenogears: 67,
};

/** The chapter after each person's first scene; absent: from the start (Fei and Citan, met in Lahan). */
export const XG_PERSON_CHAPTER: Readonly<Partial<Record<XgPersonId, number>>> = {
    /* met in the forest, chapter 6 */
    elly: 7,
    /* met in the desert, chapter 10 */
    grahf: 11,
    /* aboard his ship from chapter 11; named Aveh's heir at his lair, chapter 12 */
    bart: 13,
    /* all three first seen in Aveh's capital, chapter 13 */
    shakhan: 14,
    ramsus: 14,
    margie: 14,
    /* seen there too, but her entry tells her healing Ramsus, first at Margie's rescue, chapter 15 */
    miang: 16,
    /* met in D Block, chapter 20 */
    rico: 21,
    /* his part in Fei's past told after the Battling final, chapter 23 */
    wiseman: 24,
    /* met in Aquvy, chapter 33 */
    billy: 34,
    /* met at the top of Babel Tower, chapter 39 */
    maria: 40,
};

/** The condition for "the save has reached this chapter": the chapter counter (worked out from the scenario value) is at least this index. */
export function chapterReached(index: number): Condition {
    const ch = XG_CHAPTER_MISSIONS[index];
    /* every index above is one of the disc's 68 chapters */
    if (!ch) throw new Error(`xenogears: no chapter ${index}`);
    return { counter: 'chapter', gte: ch.index };
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const XG_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: XgStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = XG_STORY_ORDER.map(stage => {
        const t = XG_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], revealWhen: chapterReached(XG_STORY_CHAPTER[stage]) };
    });
    const people: ReferenceEntry[] = XG_PEOPLE.map(p => {
        const at = XG_PERSON_CHAPTER[p.id];
        return {
            id: `person_${p.id}`,
            title: p.title,
            summary: p.summary,
            /* the picture only (portraits.ts): it is drawn where the entry is, so it waits with them */
            icon: XG_PERSON_ICONS[p.id],
            ...(p.notes ? { notes: [...p.notes] } : {}),
            ...withReveal(at === undefined ? undefined : chapterReached(at)),
        };
    });
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: XG_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: XG_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'The story on both discs, each part once your save has reached the chapter after it.',
            entries: story,
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'Those you know at the start, then each person once the story has reached them.',
            entries: people,
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            intro: 'The PlayStation’s buttons as the game sets them.',
            entries: XG_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const XG_MANUAL: ReferenceSection[] = manualSections();
