import type { Catalogue, Condition } from '@gameslate/sdk';
import { playAsNext } from '@gameslate/sdk/testing';
import { describe, expect, it } from 'vitest';
import plugin from './live.js';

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
        [/Robo\b/, 'step_heckran_zenan'],
        [/Spekkio/, 'step_heckran_zenan'],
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
    const [first] = plugin.packs;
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

it.each(plugin.packs.map(p => [p.id, p.catalogue] as const))(
    '%s: what is next names nothing the pack still holds back',
    (id, catalogue) => {
        const { seen, told } = playAsNext(catalogue);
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
    'final-fantasy-tactics': ['step_dorter_ambush person_algus'],
    'chrono-trigger': [
        'step_heckran_zenan person_magus',
        'step_masamune_reforge person_frog',
        'step_masamune_reforge person_magus',
        'step_magus_keep person_magus',
    ],
    xenogears: [
        'step_bledavik_nisan_border person_bart',
        'step_bledavik_nisan_border person_margie',
        'step_three_solaris_gates person_bart',
    ],
};

it.each(Object.entries(MET_BY_THEN))('%s: directions and chapter headings name only who is met by then', (id, met) => {
    const cat = plugin.packs.find(p => p.id === id)?.catalogue;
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
};

it.each(Object.entries(NOT_IN_MISSIONS))('%s: Missions names nobody from a new game', (id, words) => {
    const cat = plugin.packs.find(p => p.id === id)?.catalogue;
    const drawn = [
        ...(cat?.missionSections ?? []).flatMap(s => [s.section, s.note ?? '']),
        ...(cat?.missions ?? []).filter(m => !m.revealWhen).flatMap(m => [m.section ?? '', m.title, m.detail ?? '']),
    ];
    expect(drawn.length).toBeGreaterThan(0);
    expect([...new Set(drawn)].filter(t => words.test(t))).toEqual([]);
});

describe.each(Object.entries(NOT_BEFORE))('%s: a step’s words tell nothing ahead of the story (#12)', (id, rules) => {
    const chapters = plugin.packs.find(p => p.id === id)?.catalogue.walkthrough?.chapters ?? [];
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
