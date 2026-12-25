import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { ccBossIcon } from './bosses.js';
import { CC_CHARACTERS, LYNX_SPEC } from './characters.js';
import {
    CC_BACKSTORY,
    CC_BOSSES,
    CC_HOW_TO_PLAY,
    CC_PEOPLE,
    CC_STORY,
    type CcBossId,
    type CcPersonId,
    type CcStoryStage,
} from './manual-text.js';
import { CC_MISSIONS } from './missions.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own places: the backstory, the story so far, the characters, the bosses and how to
 * play. The text is manual-text.ts; this file says when each part is safe to show.
 *
 * Chrono Cross keeps its story as SCENARIO (0x80070ED8), and the save screen names 27 chapters by
 * the SCENARIO value each starts at (menu/menutest.prd's "stbl" table: missions.ts holds the
 * values, and map.test.ts checks them against the player's disc). The numbers below are those
 * chapters, counted from 1 as the Missions tab does. Each part opens at the first chapter that
 * comes after everything it tells, or on a New Game+ save, whose player has seen the whole story
 * (its SCENARIO starts over, so without it every part would close again). No run has shown New
 * Game+ set yet (evidence.ts, the `newGamePlus` group), so the state leaves it out: it reads
 * unknown, and until a run lifts the group a New Game+ save opens each part by its chapter alone,
 * and what waits for New Game+ alone waits for the player's Reveal.
 *
 * People are gated on the chapter they're first met in, not on the roster: most are met long
 * before (or without) joining, and the roster is unproven too.
 */

/** The SCENARIO value the save screen's chapter `n` (from 1) starts at. */
export function chapterStart(n: number): number {
    const mission = CC_MISSIONS[n - 1];
    /* callers name chapters 1..27, the save screen's */
    if (!mission) throw new Error(`chrono-cross: no chapter ${n}`);
    return mission.startScenario;
}

/** The save has reached chapter `n` (from 1), or is a New Game+ save. */
export function chapterReached(n: number): Condition {
    return { any: [{ counter: 'scenario', gte: chapterStart(n) }, { flag: 'newGamePlus' }] };
}

/** The story's parts, in the order the chapters reach them. */
export const CC_STORY_ORDER: readonly CcStoryStage[] = [
    'dream',
    'arni',
    'crossing',
    'grave',
    'termina',
    'manor',
    'guldove',
    'ghost-ship',
    'dragonia',
    'stranger',
    'masamune',
    'dead-sea',
    'porre',
    'restored',
    'chronopolis',
    'terra-tower',
    'ending',
];

/**
 * The chapter (from 1) from which each part is safe to tell: everything it tells has happened by
 * then. `undefined` is told from the start; `'new-game-plus'` only once the game is finished.
 */
export const CC_STORY_CHAPTER: Readonly<Record<CcStoryStage, number | 'new-game-plus' | undefined>> = {
    /* the dream at the fort is the first thing played */
    dream: undefined,
    /* chapter 3: Arni (2) told */
    arni: 3,
    /* chapter 4: the crossing at Opassa Beach (3) */
    crossing: 4,
    /* chapter 6: the other Arni (4), Cape Howl's grave and Kid (5) */
    grave: 6,
    /* chapter 8: the road north (6), Termina (7) */
    termina: 8,
    /* chapter 9: the manor (8) */
    manor: 9,
    /* chapter 11: Guldove (9; sources differ on whether Korcha's rescue ends 8 or starts 9), the Hermit's Hideaway (10) */
    guldove: 11,
    /* chapter 13: the ships (11), Water Dragon Isle and Mount Pyre (12) */
    'ghost-ship': 13,
    /* chapter 15: Fort Dragonia (13) and the vortex (14), a chapter past the swap */
    dragonia: 15,
    /* chapter 18: the lost portal (16), Termina under Porre (17) */
    stranger: 18,
    /* chapter 20: Marbule (18), the Masamune (19) */
    masamune: 20,
    /* chapter 21: the Dead Sea (20) */
    'dead-sea': 21,
    /* chapter 24: the other world again (21), the manor (22), the attack (23) */
    porre: 24,
    /* chapter 25: the Dragons and Serge's own body (24) */
    restored: 25,
    /* chapter 26: the Sea of Eden and Chronopolis (25) */
    chronopolis: 26,
    /* chapter 27: the way to Terra Tower (26) */
    'terra-tower': 27,
    /* the tower's top and the last fight: sources differ on chapter 26 or 27, so only once the game is finished */
    ending: 'new-game-plus',
};

/** The chapter (from 1) from which each person is safe to name: met on screen by then. */
export const CC_PERSON_MET_CHAPTER: Readonly<Record<CcPersonId, number | undefined>> = {
    /* the manual's Main Characters page introduces Serge, Kid and Lynx; Viper rules El Nido from the start */
    serge: undefined,
    kid: undefined,
    lynx: undefined,
    viper: undefined,
    /* chapter 3: both in Arni (2) */
    leena: 3,
    poshul: 3,
    /* chapter 6: Cape Howl (5) */
    karsh: 6,
    /* chapter 8: Termina (7) */
    guile: 8,
    riddel: 8,
    glenn: 8,
    /* chapter 9: the manor (8) */
    harle: 9,
    marcy: 9,
    /* chapter 10: Kid's rescue from the manor (end of 8 or start of 9) */
    korcha: 10,
    /* chapter 12: the pirate ship (11) */
    fargo: 12,
    /* chapter 13: Mount Pyre (12), where the sources agree he is met; one shows him at the manor (8) */
    zoah: 13,
    /* chapter 18: Termina under Porre (17) */
    norris: 18,
};

/** When each boss may be named: the chapter (from 1) after the one it's fought in, or once the game is finished. */
export const CC_BOSS_CHAPTER: Readonly<Record<CcBossId, number | 'new-game-plus'>> = {
    'cape-howl': 6,
    'lynx-manor': 9,
    'dead-head': 12,
    devas: 13,
    'viper-fort': 14,
    'lynx-fort': 14,
    radius: 17,
    sage: 19,
    garai: 20,
    miguel: 21,
    'hells-cook': 24,
    grobyc: 24,
    dragons: 25,
    'dark-serge': 25,
    fate: 26,
    /* sources differ on chapter 26 or 27 */
    'dragon-god': 'new-game-plus',
    'time-devourer': 'new-game-plus',
};

const NEW_GAME_PLUS: Condition = { flag: 'newGamePlus' };

function storyReach(stage: CcStoryStage): Condition | undefined {
    const at = CC_STORY_CHAPTER[stage];
    if (at === undefined) return undefined;
    return at === 'new-game-plus' ? NEW_GAME_PLUS : chapterReached(at);
}

function personMet(id: CcPersonId): Condition | undefined {
    const at = CC_PERSON_MET_CHAPTER[id];
    return at === undefined ? undefined : chapterReached(at);
}

function bossReach(id: CcBossId): Condition {
    const at = CC_BOSS_CHAPTER[id];
    return at === 'new-game-plus' ? NEW_GAME_PLUS : chapterReached(at);
}

/* the roster's portraits, read from the player's disc (icons.ts), for the people who join */
const PORTRAIT_BY_PERSON: Readonly<Partial<Record<CcPersonId, string>>> = {
    serge: 'char_serge',
    kid: 'char_kid',
    lynx: 'char_lynx',
    leena: 'char_leena',
    poshul: 'char_poshul',
    karsh: 'char_karsh',
    guile: 'char_guile',
    viper: 'char_viper',
    riddel: 'char_riddel',
    harle: 'char_harle',
    korcha: 'char_korcha',
    fargo: 'char_fargo',
    zoah: 'char_zoah',
    marcy: 'char_marcy',
    glenn: 'char_glenn',
    norris: 'char_norris',
};

function portraitOf(id: CcPersonId): { icon: string } | Record<string, never> {
    const charId = PORTRAIT_BY_PERSON[id];
    if (charId === undefined) return {};
    /* PORTRAIT_BY_PERSON names characters characters.ts lists */
    if (charId !== LYNX_SPEC.id && !CC_CHARACTERS.some(c => c.id === charId)) throw new Error(`chrono-cross: no character ${charId}`);
    return { icon: charId };
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const CC_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: CcStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = CC_STORY_ORDER.map(stage => {
        const t = CC_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(storyReach(stage)) };
    });
    const people: ReferenceEntry[] = CC_PEOPLE.map(p => ({
        id: `person_${p.id}`,
        title: p.title,
        summary: p.summary,
        /* the portrait only: `item` would make owning the character the entry's done state */
        ...portraitOf(p.id),
        ...(p.notes ? { notes: [...p.notes] } : {}),
        ...withReveal(personMet(p.id)),
    }));
    const bosses: ReferenceEntry[] = CC_BOSSES.map(b => ({
        id: `boss_${b.id}`,
        icon: ccBossIcon(b.id),
        title: b.title,
        summary: b.summary,
        ...(b.notes ? { notes: [...b.notes] } : {}),
        revealWhen: bossReach(b.id),
    }));
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: CC_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: CC_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'The opening is told from the start; each later part once your save has reached its chapter. GameSlate can’t tell a New Game+ save yet, so there each part waits for its chapter again, or for your Reveal.',
            entries: story,
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'Serge, Kid, Lynx and General Viper from the start, then each of the others once you’ve met them.',
            entries: people,
        },
        {
            id: 'bosses',
            title: 'Bosses',
            intro: 'Each once your save is past the fight.',
            entries: bosses,
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            intro: 'The PlayStation’s buttons as the game sets them; Customize, in the menu, changes them.',
            entries: CC_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const CC_MANUAL: ReferenceSection[] = manualSections();
