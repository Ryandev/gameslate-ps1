import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { VS_BOSS_MISSIONS } from './items.js';
import { VS_BACKSTORY, VS_HOW_TO_PLAY, VS_PEOPLE, VS_STORY, type VsPersonId, type VsStoryStage } from './manual-text.js';
import { vsPortraitIcon } from './portraits.js';

/*
 * The Ref page read like the game's manual (the maintainer's Ref trial, 2026-12-21), after the
 * pack's own sections: the backstory, the story so far, the characters and how to play. The text
 * is manual-text.ts; this file says when each part is safe to show.
 *
 * Vagrant Story keeps no chapter, but the pack reads which bosses the save has beaten
 * (`enemyKillFlags`, every route boss seen set in TASVideos 6315M's snapshots, in the order the
 * BradyGames walkthrough meets them). Each part and each person opens on the first route boss that
 * comes after everything they tell, so the beaten bit, sticky for the rest of the game, keeps them
 * open. The Iron Golem's bits were never seen set, so nothing waits on it; nor does anything wait
 * on the last fight's end, which the pack can't tell from its first form.
 */

/** The bosses the manual waits on, by the pack's mission id, in the order the route meets them. */
export type VsGateBoss =
    | 'boss_minotaur'
    | 'boss_dullahan'
    | 'boss_wyvern'
    | 'boss_earth_dragon'
    | 'boss_ogre_lord'
    | 'boss_arch_dragon'
    | 'boss_guildenstern';

export const VS_STORY_ORDER: readonly VsStoryStage[] = ['manor', 'gates', 'blades', 'stranger', 'vision', 'colleague', 'cathedral', 'dome'];

/** The boss after which each part is safe to tell. */
export const VS_STORY_GATE: Readonly<Record<VsStoryStage, VsGateBoss>> = {
    /* the house in the Graylands and the wyvern, before the city */
    manor: 'boss_minotaur',
    /* Sydney waits at the wine cellars' way out, past their boss; Callo taken then */
    gates: 'boss_minotaur',
    /* Duane's fight comes before the Abandoned Mines' wyvern */
    blades: 'boss_wyvern',
    /* the long talk with Rosencrantz comes before Snowfly Forest */
    stranger: 'boss_earth_dragon',
    /* Grissom's demon and Sydney's second vision, then Rosencrantz's fight at the Keep: both before the Limestone Quarry */
    vision: 'boss_ogre_lord',
    colleague: 'boss_ogre_lord',
    /* Rosencrantz's end and the Blades at the cathedral come before Ashley climbs it */
    cathedral: 'boss_arch_dragon',
    /* the key taken and Samantha given up, before the last fight */
    dome: 'boss_guildenstern',
};

/** The boss after which each person is safe to name; absent: from the start (the manual's cast, Callo and the duke, all met in the opening). */
export const VS_PERSON_GATE: Readonly<Partial<Record<VsPersonId, VsGateBoss>>> = {
    hardin: 'boss_minotaur',
    joshua: 'boss_minotaur',
    samantha: 'boss_wyvern',
    duane: 'boss_wyvern',
    rosencrantz: 'boss_earth_dragon',
    grissom: 'boss_ogre_lord',
    'tieger-neesa': 'boss_ogre_lord',
};

function beaten(boss: VsGateBoss): Condition {
    const b = VS_BOSS_MISSIONS.find(m => m.id === boss);
    /* VsGateBoss names only missions items.ts lists */
    if (!b) throw new Error(`vagrant-story: no boss ${boss}`);
    return { flag: b.flagId };
}

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const VS_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: VsStoryStage) => `story_${stage}`;

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    const story: ReferenceEntry[] = VS_STORY_ORDER.map(stage => {
        const t = VS_STORY[stage];
        return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], revealWhen: beaten(VS_STORY_GATE[stage]) };
    });
    const people: ReferenceEntry[] = VS_PEOPLE.map(p => {
        const gate = VS_PERSON_GATE[p.id];
        return {
            id: `person_${p.id}`,
            icon: vsPortraitIcon(p.id),
            title: p.title,
            summary: p.summary,
            ...(p.notes ? { notes: [...p.notes] } : {}),
            ...withReveal(gate ? beaten(gate) : undefined),
        };
    });
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: VS_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: VS_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'Each part opens once your save has beaten the boss that comes after it.',
            entries: story,
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'Those you meet at the start, then each person once the story has reached them.',
            entries: people,
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            intro: 'The PlayStation’s buttons as the game sets them.',
            entries: VS_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
    ];
}

export const VS_MANUAL: ReferenceSection[] = manualSections();
