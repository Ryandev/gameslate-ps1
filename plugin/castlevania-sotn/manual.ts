import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { has, SECOND_CENTER_OPEN, TA, timeAttack } from './guide/conditions.js';
import { SOTN_RELICS } from './items.js';
import {
    SOTN_BACKSTORY,
    SOTN_HOW_TO_PLAY,
    SOTN_PEOPLE,
    SOTN_STORY,
    type SotnHowToId,
    type SotnPersonId,
    type SotnStoryStage,
} from './manual-text.js';
import { sotnPortraitIconId } from './portraits.js';
import { SECOND_CASTLE_OPEN } from './story.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part is safe to show.
 *
 * Each part of the story opens on the game's own record of the scene that tells it: a time-attack
 * record (the 192% save's Time Attack screen matched all of 0..26, README), the second castle
 * opening, a Relic of Vlad held. The two last parts rest on records no save has shown set (the
 * floor to the second castle's centre, and the final battle's record, README Caveats), so each
 * also waits for all five Relics of Vlad, which the 169% save showed: a misread record can only
 * hold the part back.
 */

/** The story's parts, in the order most saves reach them (the Succubus is optional, and can come earlier). */
export const SOTN_STORY_ORDER: readonly SotnStoryStage[] = [
    'bloodlines',
    'arrival',
    'maria',
    'lord',
    'dream',
    'glasses',
    'throne-room',
    'remains',
    'shaft',
    'father',
];

const VLAD_RELICS = SOTN_RELICS.filter(r => r.group === 'vlad').map(r => r.id);
const ANY_VLAD_RELIC: Condition = { any: VLAD_RELICS.map(has) };
const EVERY_VLAD_RELIC: Condition = { all: VLAD_RELICS.map(has) };

/** When each part of the story is safe to tell. */
export const SOTN_STORY_REACH: Readonly<Record<SotnStoryStage, Condition | undefined>> = {
    /* the prologue is the first thing played, and the manual's Rooms page names Death's scene */
    bloodlines: undefined,
    arrival: undefined,
    /* Maria's clock-room scene writes its own record (npcs.ts) */
    maria: timeAttack(TA.firstMaria),
    /* the Colosseum's scene and its pair's fight come together; guides differ on which is first, so the fight's own record */
    lord: timeAttack(TA.minotaurWerewolf),
    dream: timeAttack(TA.succubus),
    glasses: timeAttack(TA.holyGlasses),
    'throne-room': SECOND_CASTLE_OPEN,
    remains: { all: [SECOND_CASTLE_OPEN, ANY_VLAD_RELIC] },
    shaft: { all: [EVERY_VLAD_RELIC, SECOND_CENTER_OPEN] },
    father: { all: [EVERY_VLAD_RELIC, SECOND_CENTER_OPEN, timeAttack(TA.finalBoss)] },
};

/** When each person is safe to name: the US manual's six and Death from the start, Shaft once the throne room shows him. */
export const SOTN_PERSON_MET: Readonly<Partial<Record<SotnPersonId, Condition>>> = {
    shaft: SECOND_CASTLE_OPEN,
};

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

/** What shows once its relic is found: each form's button with the relic that grants it. */
const HOW_TO_NEEDS: Readonly<Partial<Record<SotnHowToId, string>>> = {
    'double-jump': 'relic_leap_stone',
    bat: 'relic_soul_of_bat',
    wolf: 'relic_soul_of_wolf',
    mist: 'relic_form_of_mist',
};

export const SOTN_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: SotnStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = SOTN_STORY_ORDER.map(stage => {
        const t = SOTN_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(SOTN_STORY_REACH[stage]) };
    });
    const people: ReferenceEntry[] = SOTN_PEOPLE.map(p => ({
        id: `person_${p.id}`,
        title: p.title,
        summary: p.summary,
        /* their dialogue portrait (portraits.ts): drawn only where the entry itself is, under its revealWhen */
        icon: sotnPortraitIconId(p.id),
        ...(p.notes ? { notes: [...p.notes] } : {}),
        ...withReveal(SOTN_PERSON_MET[p.id]),
    }));
    const howTo: ReferenceEntry[] = SOTN_HOW_TO_PLAY.map(h => {
        const relic = HOW_TO_NEEDS[h.id];
        return {
            id: `how_${h.id}`,
            title: h.title,
            ...(h.summary ? { summary: h.summary } : {}),
            ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
            ...(h.notes ? { notes: [...h.notes] } : {}),
            ...(relic ? { item: relic, revealWhen: has(relic) } : {}),
        };
    });
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: SOTN_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: SOTN_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'The prologue and Alucard’s arrival are told from the start; each later part once your save has reached its scene.',
            entries: story,
        },
        { id: 'people', title: 'Characters', intro: 'The people the game’s manual introduces, and those you meet on the way.', entries: people },
        { id: 'how_to_play', title: 'How to Play', pad: 'ps', intro: 'The PlayStation’s buttons as the game sets them; System → Button settings changes them.', entries: howTo },
    ];
}

export const SOTN_MANUAL: ReferenceSection[] = manualSections();
