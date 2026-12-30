import { guardNotNull, type Condition, type ReferenceEntry, type ReferenceSection } from '@mabelguide/sdk';
import { LOM_EVENTS, LOM_FINAL_EVENT_ID, type LomEventMissionSpec } from './items.js';
import { LOM_BACKSTORY, LOM_HOW_TO_PLAY, LOM_PEOPLE, LOM_STORY, type LomStoryStage } from './manual-text.js';
import { lomPortraitIcon } from './portraits.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part of the story is safe to show.
 *
 * Fa'Diel's story is three arcs played in any order, then a final story. The only progress the
 * game keeps per arc is its Events' stages. Three sources agree on the Event each arc ends on (any
 * of the three opens the final story), and none on where each begins, so an arc's part waits for
 * its own end.
 */

/** The story's parts: the opening at Home, the three arcs (any order), then the final story. */
export const LOM_STORY_ORDER: readonly LomStoryStage[] = ['home', 'jumi', 'faerie-war', 'dragons', 'mana-tree'];

/** The Event each of the three tales ends on, whichever way it went. */
const ARC_LAST_EVENT = { jumi: 36, 'faerie-war': 16, dragons: 43 } as const;

function getEvent(eventId: number): LomEventMissionSpec {
    const ev = LOM_EVENTS.find(e => e.eventId === eventId);
    guardNotNull(ev, `legend-of-mana: no Event ${eventId}`);
    return ev;
}

/* a tale that ended badly has ended too, and its text says nothing of how */
function eventOver(eventId: number): Condition {
    const ev = getEvent(eventId);
    return { any: [{ flag: ev.doneFlagId }, { flag: ev.failedFlagId }] };
}


/** When each part of the story is safe to tell: the opening from the start, each tale once its own last Event is over. */
export const LOM_STORY_REACH: Readonly<Record<LomStoryStage, Condition | undefined>> = {
    home: undefined,
    jumi: eventOver(ARC_LAST_EVENT.jumi),
    'faerie-war': eventOver(ARC_LAST_EVENT['faerie-war']),
    dragons: eventOver(ARC_LAST_EVENT.dragons),
    /* a save begun again after the ending clears its Events, and says it was finished once */
    'mana-tree': { any: [{ flag: getEvent(LOM_FINAL_EVENT_ID).doneFlagId }, { flag: 'newGamePlus' }] },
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
            intro: 'The opening is told from the start. The three stories after it can be played in any order, and each is told here once it’s over.',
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
