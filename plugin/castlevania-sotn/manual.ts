import type { Condition, Manual, ReferenceEntry, ReferenceRow, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { has, MET_LIBRARIAN, NOT_RICHTER, RICHTER_PLAYED, SECOND_CENTER_OPEN, TA, timeAttack } from './guide/conditions.js';
import { RICHTERS_GAME_REACHED } from './guide/reference.js';
import { SOTN_SCREEN_PICTURE_ID } from './addresses.js';
import { inSecondCastle, SOTN_RELICS } from './items.js';
import { SOTN_LOGO_ICON_ID } from './logo.js';
import {
    SOTN_BACKSTORY,
    SOTN_HOW_TO_PLAY,
    SOTN_PEOPLE,
    SOTN_STORY,
    type SotnHowToId,
    type SotnHowTo,
    type SotnHowToRow,
    type SotnHowToSetId,
    type SotnPersonId,
    type SotnPersonLine,
    type SotnPersonSince,
    type SotnStoryStage,
} from './manual-text.js';
import { SOTN_CALLOUTS } from './on-screen-text.js';
import { sotnPortraitIconId } from './portraits.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';
import { SOTN_WEAPONS_SECTION_ID } from './weapons.js';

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

const allOf = (c: Condition | undefined): Condition[] => (c ? [c] : []);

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

/**
 * When each line under a person's name is safe to tell: with the story's part that tells the same, or
 * once the save has met them (SOTN-118). The story's two parts told from the start never hold a line back.
 */
const PERSON_LINE_REACH: Readonly<Record<SotnPersonSince, Condition | undefined>> = {
    ...SOTN_STORY_REACH,
    'prologue-won': timeAttack(TA.dracula),
    'in-the-castle': placeReachedWhen('castle-entrance'),
    'gear-taken': timeAttack(TA.meetDeath),
    'first-form': { any: ['relic_soul_of_bat', 'relic_soul_of_wolf', 'relic_form_of_mist'].map(has) },
    'librarian-met': MET_LIBRARIAN,
    /* the dream can be missed; the last fight tells of her too */
    'mother-remembered': { any: [timeAttack(TA.succubus), ...allOf(SOTN_STORY_REACH.father)] },
    'death-beaten': { all: [SECOND_CASTLE_OPEN, timeAttack(TA.death)] },
};

/*
 * One entry a person, and what the save adds as rows of it, each with its own reveal: two entries that
 * stand in for each other are both drawn where nothing is read. The lines are Alucard's story: Richter's
 * own game marks the second castle open and every relic held as it starts, so there they'd all be told at once.
 */
function personRow({ since, label, detail }: SotnPersonLine): ReferenceRow {
    return { label, detail, revealWhen: { all: [NOT_RICHTER, ...allOf(PERSON_LINE_REACH[since])] } };
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

/** Each form's set opens with the relic that gives the form; Richter's once he's been played, the prologue included. */
const HOW_TO_OPENS: Readonly<Record<SotnHowToSetId, Partial<ReferenceEntry>>> = {
    foot: {},
    bat: { item: 'relic_soul_of_bat', revealWhen: has('relic_soul_of_bat') },
    wolf: { item: 'relic_soul_of_wolf', revealWhen: has('relic_soul_of_wolf') },
    mist: { item: 'relic_form_of_mist', revealWhen: has('relic_form_of_mist') },
    richter: { revealWhen: RICHTER_PLAYED },
    menus: {},
};
/** An entry with a pad of its own is a set of its own (the core's PADREF-25); one without joins every set. */
const setOf = (id: SotnHowToId): Partial<ReferenceEntry> => {
    const set = Object.entries(HOW_TO_OPENS).find(([key]) => key === id);
    return set ? { pad: 'ps', ...set[1] } : {};
};

/** A move waits for all it needs, and a form's spell for its cast, when the game lists its motion (mabelguide#540). */
function howToRow({ cast, ...row }: SotnHowToRow): ReferenceRow {
    const held = [...(row.needs ?? []).map(has), ...(cast ? [{ flag: cast }] : [])];
    return held.length > 0 ? { ...row, revealWhen: { all: held } } : row;
}

/**
 * A button that does nothing until a relic is found says "?" (SOTN-122): a row in the place of each such
 * move while something it needs is missing. A row held back is off its button, and one with `needs` and no
 * reveal is told in full, so neither says it. Not for a spell's button, whose motion waits for the cast,
 * nor while Richter is played: no relic wakes a button of his.
 */
function buttonsThatWait(rows: readonly SotnHowToRow[]): ReferenceRow[] {
    const awake = new Set(rows.filter(r => !r.needs).flatMap(r => [...(r.buttons ?? []), ...(r.with ?? [])]));
    return rows.flatMap(({ needs, cast, buttons = [] }) => {
        const asleep = buttons.filter(b => !awake.has(b));
        if (!needs || cast || asleep.length === 0) return [];
        const waits: Condition = { all: [{ not: { all: needs.map(has) } }, { not: { flag: 'isRichter' } }] };
        const name = asleep.join(' or ');
        return [{ label: `${name}: nothing yet`, short: '?', detail: `${name} takes something you haven’t found yet.`, buttons: asleep, needs, revealWhen: waits }];
    });
}

export const SOTN_STORY_SECTION_ID = 'story_so_far';
export const SOTN_BASICS_SECTION_ID = 'basics';
/** Controls is for buttons only; what has none (hearts, levels, food, saving) is How to play's (SOTN-124). */
const onControls = (h: SotnHowTo): boolean => (h.rows ?? []).some(r => (r.buttons?.length ?? 0) > 0);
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
        rows: p.lines.map(personRow),
        ...withReveal(SOTN_PERSON_MET[p.id]),
    }));
    const howTo = (part: readonly SotnHowTo[]): ReferenceEntry[] => part.map(h => {
        return {
            id: `how_${h.id}`,
            title: h.title,
            ...(h.summary ? { summary: h.summary } : {}),
            ...(h.rows ? { rows: [...h.rows.map(howToRow), ...buttonsThatWait(h.rows)] } : {}),
            ...(h.notes ? { notes: [...h.notes] } : {}),
            ...setOf(h.id),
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
        { id: 'how_to_play', title: 'Controls', pad: 'ps', /* else it would count the forms, and say there are three */ badge: '', intro: 'The PlayStation’s buttons as the game sets them; System → Button settings changes them.', entries: howTo(SOTN_HOW_TO_PLAY.filter(onControls)) },
        { id: SOTN_BASICS_SECTION_ID, title: 'How to Play', badge: '', intro: 'How the game works, once you know its buttons.', entries: howTo(SOTN_HOW_TO_PLAY.filter(h => !onControls(h))) },
    ];
}

export const SOTN_MANUAL: ReferenceSection[] = manualSections();

/**
 * The relics as the manual pictures them: what each does, once it's found. Until then a relic has no
 * place on the page at any spoiler level (`when`). Its name is kept back exactly as the guide's step
 * for it is, so holding it back here never blanks that step; one of the second castle waits only for
 * the castle, as its slot in Items does, though its step waits to be next or done (SOTN-03); `done` shows a held one whatever that
 * reveal says. Where to look for one is the Items tab's and the guide's. A list, not a grid: in the
 * old Ref a grid of one or two, as every player starts with, opens a card one column wide.
 */
export function relicsSection(guide: Walkthrough): ReferenceSection {
    const steps = guide.chapters.flatMap(c => c.steps);
    return {
        id: 'relics',
        title: 'Relics',
        intro: 'What each one you’ve found does. One that’s switched off in the game’s Relics menu does nothing.',
        /* a count would say how many there are to find */
        badge: '',
        entries: SOTN_RELICS.filter(r => r.group !== 'extra').map(r => {
            const reveal = inSecondCastle(r.locationId) ? SECOND_CASTLE_OPEN : steps.find(s => s.title === r.label)?.revealWhen;
            return {
                id: `ref_${r.id}`,
                title: r.label,
                icon: r.iconId,
                summary: r.summary,
                when: has(r.id),
                done: has(r.id),
                ...(reveal ? { revealWhen: reveal } : {}),
            };
        }),
    };
}

/** Its own ending too: the endings page opens for whoever has reached either (guide/reference.ts). */
const PAST_THE_KEEP: Condition = { any: [SECOND_CASTLE_OPEN, RICHTERS_GAME_REACHED] };

/**
 * Ref as the game's manual, page by page (mabelguide#540): the maintainer's nine in their order, how to play after the buttons,
 * then the shop, and two that wait for the second castle, unless the player asked to see everything. The sections above
 * are what each page holds.
 */
export const SOTN_MANUAL_PAGES: Manual = {
    logo: SOTN_LOGO_ICON_ID,
    sections: [
        { id: 'story', title: 'Story', kind: 'story', ref: 'backstory', soFar: SOTN_STORY_SECTION_ID },
        { id: 'characters', title: 'Characters', kind: 'people', ref: 'people' },
        { id: 'controls', title: 'Controls', kind: 'controls', ref: 'how_to_play' },
        {
            id: 'on_screen',
            title: 'On screen',
            kind: 'onScreen',
            picture: SOTN_SCREEN_PICTURE_ID,
            callouts: SOTN_CALLOUTS,
        },
        /* folded cards, as Controls has under its pad. This kind must name a pad, and the core draws none when no row here has a button */
        { id: 'how_to_play', title: 'How to play', kind: 'controls', pad: 'ps', ref: SOTN_BASICS_SECTION_ID },
        { id: 'relics', title: 'Relics', kind: 'items', ref: 'relics' },
        { id: 'weapons', title: 'Weapons', kind: 'items', ref: SOTN_WEAPONS_SECTION_ID },
        { id: 'spells', title: 'Spells', kind: 'moves', ref: 'spells_commands' },
        { id: 'enemies', title: 'Enemies', kind: 'bestiary', ref: 'enemies' },
        { id: 'castle', title: 'Castle', kind: 'obstacles', ref: 'movement_gates' },
        { id: 'librarian', title: 'Librarian', kind: 'items', ref: 'librarian' },
        { id: 'second_castle', title: 'Later on', kind: 'items', ref: 'second_castle', revealWhen: SECOND_CASTLE_OPEN },
        { id: 'endings', title: 'How it ends', kind: 'items', ref: 'endings', revealWhen: PAST_THE_KEEP },
    ],
};
