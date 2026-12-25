import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { LOM_EVENTS } from './items.js';
import { LOM_BACKSTORY, LOM_HOW_TO_PLAY, LOM_PEOPLE, LOM_STORY, type LomStoryStage } from './manual-text.js';
import { lomPortraitIcon } from './portraits.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part of the story is safe to show.
 *
 * Fa'Diel's story is three arcs played in any order, then a final story. The only progress the
 * game keeps per arc is its Events' stages, which the pack doesn't ship yet (evidence.ts, the
 * `events` group: no run has started one), so no proven flag says an arc has begun. Each arc's
 * part, and the final one, wait for the final story's own Event to be done; until the Events are
 * read that never holds, so every part past the opening waits for the player's Reveal. The shared
 * gate can't tell the arcs apart: done, it opens all three, played or not. So before the `events`
 * group ships, each arc takes its own Events as its gate (manual.test.ts fails until then).
 */

/** The story's parts: the opening at Home, the three arcs (any order), then the final story. */
export const LOM_STORY_ORDER: readonly LomStoryStage[] = ['home', 'jumi', 'faerie-war', 'dragons', 'mana-tree'];

/* the final story's Event (id 20; the run that lifts `events` confirms it, README, Untracked) */
const FINAL_EVENT_ID = 20;

function finalStoryDone(): Condition {
    const ev = LOM_EVENTS.find(e => e.eventId === FINAL_EVENT_ID);
    /* items.ts lists every used Event id from 0 to 77; 20 is one of them */
    if (!ev) throw new Error(`legend-of-mana: no Event ${FINAL_EVENT_ID}`);
    return { flag: ev.doneFlagId };
}

/** When each part of the story is safe to tell: the opening from the start, the rest once the final story is done. */
export const LOM_STORY_REACH: Readonly<Record<LomStoryStage, Condition | undefined>> = {
    home: undefined,
    jumi: finalStoryDone(),
    'faerie-war': finalStoryDone(),
    dragons: finalStoryDone(),
    'mana-tree': finalStoryDone(),
};

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const LOM_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: LomStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = LOM_STORY_ORDER.map(stage => {
        const t = LOM_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(LOM_STORY_REACH[stage]) };
    });
    /* the people the game's own manual introduces: their names and these lines give nothing away */
    const people: ReferenceEntry[] = LOM_PEOPLE.map(p => ({
        id: `person_${p.id}`,
        icon: lomPortraitIcon(p.id),
        title: p.title,
        summary: p.summary,
        ...(p.where ? { where: p.where } : {}),
        ...(p.notes ? { notes: [...p.notes] } : {}),
    }));
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: LOM_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: LOM_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'The opening is told from the start. The three stories after it can be played in any order, and each waits for your Reveal: GameSlate can’t yet tell which you’ve begun.',
            entries: story,
        },
        { id: 'people', title: 'Characters', intro: 'The people the game’s own manual introduces.', entries: people },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            entries: LOM_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const LOM_MANUAL: ReferenceSection[] = manualSections();
