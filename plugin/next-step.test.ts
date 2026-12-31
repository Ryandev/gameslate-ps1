import type { Catalogue, Condition, GameState, SpoilerView } from '@mabelguide/sdk';
import { createEvaluationContext, evaluate, getMissionReach, namesMatcher, spoilerView, unseenNames } from '@mabelguide/sdk';
import { playAsNext } from '@mabelguide/sdk/testing';
import { describe, expect, it } from 'vitest';
import { PACKS_AS_READ } from './packs-as-read.fixtures.js';

/*
 * Steps that name a held-back thing on purpose, by pack: the step's id, and why ("the song it
 * teaches"). What the step hands the player (an item) needs no entry.
 */
const SAID_ON_PURPOSE: Record<string, Record<string, string>> = {
    'castlevania-sotn': {
        /* each is the relic the step finds, whose Ref entry opens with the relic */
        ...Object.fromEntries(
            [
                'get_cube_of_zoe', 'get_soul_of_wolf', 'get_leap_stone', 'get_form_of_mist', 'get_soul_of_bat',
                'get_gravity_boots', 'get_echo_of_bat', 'ring_of_vlad', 'heart_of_vlad', 'rib_of_vlad',
                'tooth_of_vlad', 'eye_of_vlad', 'get_power_of_wolf', 'get_skill_of_wolf', 'get_bat_card',
                'get_spirit_orb', 'get_faerie_scroll', 'get_faerie_card', 'get_fire_of_bat', 'get_power_of_mist',
                'get_ghost_card', 'get_sword_card', 'get_merman_statue', 'get_holy_symbol', 'get_force_of_echo',
                'get_gas_cloud',
            ].map(id => [id, 'the relic it finds']),
        ),
        throne_room: 'its quest has the same title: a place, and nobody who is there',
        final_battle: 'its quest has the same title, and it says no more than that',
    },
    'chrono-trigger': {
        step_magus_keep: 'the game names him, as the enemy in the war, long before his castle; his entry waits because it says who he is',
    },
    xenogears: {
        step_bledavik_nisan_border: 'her rescue is asked for in the pirates’ lair, before this step comes up; her entry waits until she is seen',
    },
};

/*
 * What the catalogue gates nothing on, so the walk above can't know it: words a step's title and
 * directions, and its chapter's heading, may not say before the step named here has come up (never,
 * for null). The directions are open beside the title at the default spoiler level (#12).
 */
const NOT_BEFORE: Record<string, ReadonlyArray<readonly [RegExp, string | null]>> = {
    /* its own tests hold every person and turn to a chapter (CC-26); these are the ones that would
     * hurt most, and nothing here may even hint at what Lynx does */
    'chrono-cross': [
        [/Lynx/, 'step_porre_key'],
        [/\b(swap|switch bod|trade bod|in your place|your own (face|shape|body)|back to normal|no longer yourself)/i, null],
        [/Kid (falls|is stabbed|sleeps|won’t wake|leaves)|poison|Harle (leaves|goes)/i, null],
        [/Dream Seal|Time Devourer|Dragon God|FATE|Schala|Dario|Miguel|\bfake\b/, null],
        [/Harle/, 'step_hermit_talk'],
        [/Radius/, 'step_home_smithy'],
        [/Starky|Terra Tower/, 'step_star_fragment'],
        [/Chrono Cross\b/, 'step_last_gate'],
    ],
    'final-fantasy-tactics': [
        [/Algus/, 'step_dorter_ambush'],
        [/Mustadio/, 'step_golgorand_lionel_gate'],
        [/Orlandu|Cidolfas/, 'step_limberry_igros'],
        [/\btrap\b/i, null],
        [/Capricorn/, null],
    ],
    'chrono-trigger': [
        [/jury|verdict|trial|prison|execution/i, null],
        [/Rescu\w+ Queen|Naga|Yakra|1999/i, null],
        [/Frog/, 'step_trial_prison'],
        [/Robo\b/, 'step_learn_magic'],
        [/Spekkio/, 'step_learn_magic'],
        [/Ayla/, 'step_magus_keep'],
        [/reforg|Bent (Sword|Hilt)/i, null],
        [/North Cape.*Magus|Magus.*(North Cape|recruit|join)/i, null],
    ],
    xenogears: [
        [/\braid during|during the .*raid/i, null],
        [/Elly|Grahf|Bart\b/, 'step_bledavik_nisan_border'],
        [/Wiseman|Rico/, 'step_gear_dock_goliath'],
        [/Billy|Emeralda/, 'step_shevat_defense_stones'],
        [/crashes|Achtzehn|Nikola|rescue Elly|Citan’s katana|Awaken(s|ing)? Xenogears|Xenogears awakens|Urobolus/i, null],
        [/(Confront|defeat|shoot down).*Grahf/i, null],
    ],
    'final-fantasy-viii': [
        [/Edea|Matron|orphan|Ultimecia|Adel\b|Griever|time compression|Ellone|Julia|Raine|Sorceress (is|was)|possess/i, null],
    ],
    'final-fantasy-ix': [
        [/\bDagger\b/, 'step_dali_shops'],
        [/princess (is|was)\b|\bGarnet\b|kidnap/i, null],
        [/\b(Kuja|Garland|Necron|Beatrix|Brahne|Genomes?|Terra|Bran Bal|Pandemonium|Memoria)\b/, null],
        [/destroyed|in ruins|\bdies?\b|\bdead queen|summoner|eidolon/i, null],
    ],
    /* VS-27: who is met and what is fought are never said; a place, a key or a power from the step that brings it */
    'vagrant-story': [
        [/Sydney|Hardin|Joshua|Callo|Merlose|Guildenstern|Samantha|Bardorba/, null],
        [/Duane|Grissom|Rosencrantz|Tieger|Neesa|Crimson Blade|Riskbreaker/, null],
        [/minotaur|dullahan|golem|dragon|wyvern|ogre|\blich|kali|marid|ifrit|\bdao\b|crusader|elemental|lizardm[ae]n|goblin|earthquake\b(?!’s Mark)/i, null],
        [/Catacombs/, 'step_cellar_down'],
        [/Sanctum/, 'step_catacombs_lily_door'],
        [/Town Center/, 'step_town_scout'],
        [/Crimson Key/, 'step_town_crimson'],
        [/\bmines\b/i, 'step_town_mines'],
        [/Undercity/, 'step_undercity_crab'],
        [/\bforest\b/i, 'step_undercity_out'],
        [/Bronze Key/, 'step_forest_dragon'],
        [/The Keep/, 'step_walls_south'],
        [/Iron Key/, 'step_east_iron_key'],
        [/send you/i, 'step_sigils_clematis'],
        [/quarry/i, 'step_quarry_door'],
        [/temple/i, 'step_temple_hall'],
        [/Silver Key/, 'step_temple_silver'],
        [/cathedral/i, 'step_cathedral_water'],
    ],
};

/*
 * The Next card, the AI's facts and its question all say the next step's title, so that title may
 * name nothing else the pack still holds back (`playAsNext`, from the sdk, plays the walk).
 * `spoilerProblems` leaves out a title that shares the gated thing's reveal, and Next shows that
 * title early: two late bosses of Symphony of the Night, 2026-12-25. It knows only names the
 * catalogue gates. One gated on a pin or in a file your extractor writes (a boss, an enemy) needs a
 * test of your own, over the same walk.
 */

describe('playing a walkthrough as Next', () => {
    const [first] = PACKS_AS_READ;
    if (!first) throw new Error('the plugin has no pack');
    const met = { flag: 'met_warden' };
    const play = (title: string, done: Condition) =>
        playAsNext({
            ...first.catalogue,
            items: [{ id: 'lantern', label: 'Old Lantern', revealWhen: { flag: 'cave_seen' } }],
            missions: [],
            reference: [
                {
                    id: 'people',
                    title: 'People',
                    entries: [{ id: 'warden', title: 'Orrin, the warden', revealWhen: met }],
                },
            ],
            walkthrough: {
                chapters: [
                    {
                        id: 'c',
                        title: 'The cave',
                        steps: [
                            { id: 'enter', title: 'Go in', text: 'Go in.', done: { flag: 'in' } },
                            { id: 'then', title, text: 'Do it.', done },
                        ],
                    },
                ],
            },
        });

    it.each<[string, Condition, string[]]>([
        /* met by the very step that names him: still too early, as Next shows it before */
        ['Find Orrin', met, ['then: "Find Orrin" names reference warden']],
        ['Find the cell', met, []],
        ['Take the Old Lantern', { has: 'lantern' }, []],
        [
            'Light the Old Lantern',
            { flag: 'lit' },
            ['then: "Light the Old Lantern" names item lantern'],
        ],
        [
            'Meet Orrin again',
            { all: [met, { flag: 'in' }] },
            ['then: "Meet Orrin again" names reference warden'],
        ],
    ])('%s', (title, done, told) => {
        expect(play(title, done)).toEqual({ seen: ['enter', 'then'], told });
    });

    it('refuses a step nothing can finish', () => {
        expect(() => play('Wait', { all: [{ flag: 'x' }, { not: { flag: 'x' } }] })).toThrow(
            /then stays next/,
        );
    });
});

/* a game of several stories is walked once in each: a step of another is never next */
const storiesOf = ({ walkthrough, variants = [] }: Catalogue): (string | undefined)[] =>
    walkthrough?.chapters.some(c => c.when ?? c.steps.some(s => s.when)) ? variants.map(v => v.id) : [undefined];

it.each(PACKS_AS_READ.flatMap(p => storiesOf(p.catalogue).map(variant => ({ id: p.id, catalogue: p.catalogue, variant, played: [p.id, variant].join(' ').trim() }))))(
    '$played: what is next names nothing the pack still holds back',
    ({ id, catalogue, variant }) => {
        const { seen, told } = variant === undefined ? playAsNext(catalogue) : playAsNext(catalogue, { variant });
        expect(seen.length > 0).toBe(catalogue.walkthrough !== undefined);
        const onPurpose = Object.keys(SAID_ON_PURPOSE[id] ?? {});
        const stepOf = (line: string) => line.slice(0, line.indexOf(':'));
        expect(told.filter(t => !onPurpose.includes(stepOf(t)))).toEqual([]);
        /* an entry no step needs any more goes */
        expect(onPurpose.filter(s => !told.some(t => stepOf(t) === s))).toEqual([]);
    },
);

/* the same walk with each chapter's heading and directions read as part of its step's title */
function withDirections(cat: Catalogue): Catalogue {
    const chapters = cat.walkthrough?.chapters.map(c => ({
        ...c,
        steps: c.steps.map(s => ({ ...s, title: [c.title, s.title, s.text].join(' ') })),
    }));
    return chapters ? { ...cat, walkthrough: { ...cat.walkthrough, chapters } } : cat;
}

/*
 * People a step's directions name though their entry waits: each is met by then, and the entry
 * waits on something later, or on a count this walk doesn't set. Castlevania isn't walked so: a
 * lift's shaft reads as the man, and its own tests hold its directions (SOTN-71, SOTN-160).
 */
const MET_BY_THEN: Record<string, readonly string[]> = {
    'chrono-cross': [],
    'final-fantasy-tactics': ['step_dorter_ambush person_algus'],
    'chrono-trigger': [
        'step_learn_magic person_magus',
        'step_heckran_cave person_magus',
        'step_zenan_rations person_magus',
        'step_zenan_bridge person_magus',
        'step_denadoro person_magus',
        'step_tata_medal person_frog',
        'step_tata_medal person_magus',
        'step_frogs_burrow person_frog',
        'step_frogs_burrow person_magus',
        'step_melchior_asks person_magus',
        'step_dreamstone person_magus',
        'step_masamune_reforge person_magus',
        'step_sword_to_frog person_frog',
        'step_sword_to_frog person_magus',
        'step_magus_keep person_frog',
        'step_magus_keep person_magus',
        'step_laruba person_magus',
        'step_dactyl_nest person_ayla',
        'step_dactyl_nest person_magus',
        'step_tyrano_lair person_magus',
        'step_northern_ruins person_frog',
    ],
    xenogears: [
        'step_bledavik_nisan_border person_bart',
        'step_bledavik_nisan_border person_margie',
        'step_three_solaris_gates person_bart',
    ],
    'vagrant-story': [],
    'final-fantasy-viii': [],
    'final-fantasy-ix': [],
};

it.each(Object.entries(MET_BY_THEN))('%s: directions and chapter headings name only who is met by then', (id, met) => {
    const cat = PACKS_AS_READ.find(p => p.id === id)?.catalogue;
    const told = cat ? playAsNext(withDirections(cat)).told : [];
    expect(told.map(t => t.replace(/^(\w+):[^]* names reference (\w+)$/, '$1 $2'))).toEqual(met);
});

/*
 * Missions draws every section's heading and note, and every quest with no reveal of its own, from
 * a new game at the default spoiler level: these may not be in any of them (#12).
 */
const NOT_IN_MISSIONS: Record<string, RegExp> = {
    'final-fantasy-tactics': /Algus|Mustadio|Orlandu|Zalmo|Beowulf|Reis\b|Cloud|Elidibs/,
    'chrono-trigger': /Frog|Robo\b|Magus|Ayla|Reforg|Time Egg|Clone|Gaspar|Cyrus/,
    xenogears: /Elly|Bart\b|Margie|Rico|Billy|Maria|Emeralda|Grahf|Imprison|Prison|awaken/i,
    'final-fantasy-viii': /Edea|Matron|orphan|Ultimecia|Adel\b|Griever|Ellone|Julia|Raine/i,
    'final-fantasy-ix': /Garnet|Eiko|Amarant|Kuja|Garland|Necron|Beatrix|Brahne|Genome|Terra\b|Bran Bal|Memoria|summoner|eidolon/i,
    'vagrant-story': /Sydney|Guildenstern|Rosencrantz|Duane|Grissom|Hardin|Joshua|Samantha|Tieger|Neesa|Kali\b/,
};

it.each(Object.entries(NOT_IN_MISSIONS))('%s: Missions names nobody from a new game', (id, words) => {
    const cat = PACKS_AS_READ.find(p => p.id === id)?.catalogue;
    const drawn = [
        ...(cat?.missionSections ?? []).flatMap(s => [s.section, s.note ?? '']),
        ...(cat?.missions ?? []).filter(m => !m.revealWhen).flatMap(m => [m.section ?? '', m.title, m.detail ?? '']),
    ];
    expect(drawn.length).toBeGreaterThan(0);
    expect([...new Set(drawn)].filter(t => words.test(t))).toEqual([]);
});

/*
 * The quests held back until the save is there, at the default spoiler level: chapters (from 0)
 * whose title on the disc tells a turn, and Chrono Trigger's endgame quests, which open with
 * chapter 23. Written out here, so a gate dropped or moved in the pack fails.
 */
const HELD_CHAPTERS: Record<string, { held: readonly number[]; last: number; endgame?: number }> = {
    'chrono-trigger': { held: [2, 4, 22, 23], last: 25, endgame: 23 },
    xenogears: { held: [4, 15, 27, 28, 31, 32, 42, 43, 48, 50, 52, 55], last: 67 },
};

/* the state with a quest's own record of being done set: a flag, a bit the save keeps, or several */
function withDone(done: Condition, state: GameState): GameState {
    if ('all' in done) return done.all.reduce((s, c) => withDone(c, s), state);
    if ('flag' in done) return { ...state, flags: { ...state.flags, [done.flag]: true } };
    if (!('bit' in done)) throw new Error(`a quest done by ${JSON.stringify(done)}`);
    const { set, index, mask } = done.bit;
    const bytes = [...(state.flagSets?.[set] ?? [])];
    for (let i = bytes.length; i <= index; i++) bytes.push(0);
    bytes[index] = (bytes[index] ?? 0) | mask;
    return { ...state, flagSets: { ...state.flagSets, [set]: bytes } };
}

describe.each(Object.entries(HELD_CHAPTERS))('%s: quests held back until reached (#12)', (id, { held, last, endgame }) => {
    const found = PACKS_AS_READ.find(p => p.id === id);
    if (!found) throw new Error(`no pack ${id}`);
    const cat = found.catalogue;
    const main = cat.missions.filter(m => m.group === 'main');
    const side = cat.missions.filter(m => m.group === 'side');

    /* the game's own marks of its side quests, which a save always holds, all clear */
    const questsUndone = Object.fromEntries(side.flatMap(({ done }) => ('flag' in done ? [[done.flag, false]] : [])));

    /* a save at the start of chapter `at`, every count that says so set together; `last + 1` is a
     * finished game, whose last value is the last quest's own */
    function saveAt(at: number): GameState {
        const before = at === 0 ? undefined : main[at - 1]?.done;
        const progress = before && 'counter' in before ? before.gte : 0;
        const counters: Record<string, number> = id === 'xenogears' ? { storyProgress: progress ?? 0 } : {};
        return {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'nowhere',
            position: null,
            inventory: [],
            objectives: {},
            flags: endgame === undefined ? {} : { ...questsUndone, endgameUnlocked: at >= endgame, questBlackOmen: at > last },
            counters: { chapter: Math.min(at, last), ...counters },
        };
    }

    /* what the Missions page draws of a quest, as its MissionList works it out */
    function drawn(m: Catalogue['missions'][number], state: GameState): SpoilerView {
        const ctx = createEvaluationContext(cat, state);
        const reach = getMissionReach(m, state, ctx);
        const names = unseenNames({ catalogue: cat, state, ctx, level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        return spoilerView('left', {
            found: reach === 'reached' ? 'met' : reach === 'ahead' ? 'unmet' : 'unknown',
            ...(m.revealWhen ? { safe: evaluate(m.revealWhen, state, ctx) } : {}),
            kind: 'title',
            namesUnseen: namesMatcher(names)(m.title),
        });
    }

    const chapters = Array.from({ length: last + 2 }, (_, at) => at);

    it('has every chapter it speaks of', () => expect(main).toHaveLength(last + 1));

    it.each(chapters)('a save at chapter %i: the held ones ahead are a "?", every one reached is shown', at => {
        const state = saveAt(at);
        const views = main.map(m => drawn(m, state));
        expect(views.flatMap((v, i) => (v === 'masked' ? [i] : []))).toEqual(held.filter(i => i > at));
        expect(views).not.toContain('withheld');
    });

    it('opens the endgame quests together at their chapter, and keeps them open', () => {
        if (endgame === undefined) return;
        const gated = side.filter(m => m.revealWhen);
        expect(gated).toHaveLength(8);
        for (const at of chapters) {
            const state = saveAt(at);
            /* only the gate: a title naming a find (the Sun Stone) stays a "?" until it is held */
            const open = gated.map(m => (m.revealWhen ? evaluate(m.revealWhen, state) : 'none'));
            expect(new Set(open), `chapter ${at}`).toEqual(new Set([at >= endgame ? 'met' : 'unmet']));
        }
    });

    it('with the story not read, holds back only these, and a quest the save marks done stays shown', () => {
        const { counters: _none, ...rest } = saveAt(last);
        const unread: GameState = { ...rest, flags: {}, counters: {} };
        const views = main.map(m => drawn(m, unread));
        expect(views.flatMap((v, i) => (v === 'masked' ? [i] : []))).toEqual(held);
        for (const m of side.filter(q => q.revealWhen)) {
            expect(drawn(m, unread), m.id).toBe('masked');
            expect(drawn(m, withDone(m.done, unread)), m.id).toBe('shown');
        }
    });
});

describe.each(Object.entries(NOT_BEFORE))('%s: a step’s words tell nothing ahead of the story (#12)', (id, rules) => {
    const chapters = PACKS_AS_READ.find(p => p.id === id)?.catalogue.walkthrough?.chapters ?? [];
    const steps = chapters.flatMap(c => c.steps.map(s => ({ id: s.id, words: `${c.title}\n${s.title}\n${s.text}` })));

    it.each(rules)('%s, before %s', (word, from) => {
        const at = steps.findIndex(s => s.id === from);
        /* a rule naming a step that is gone would hold nothing */
        expect(at >= 0 || from === null).toBe(true);
        const before = from === null ? steps : steps.slice(0, at);
        expect(before.length).toBeGreaterThan(0);
        expect(before.filter(s => word.test(s.words)).map(s => s.id)).toEqual([]);
    });
});
