import type { StepShow, Walkthrough } from '@mabelguide/sdk';

/** A picture the pack already has: an actor's (`actors/<id>`), an item's icon, or any icon by its id. */
export type StepPicture = StepShow;

/** Each step with its entry of `pictures` as `shows`: the picture files stay the one source of them. */
export function withStepPictures(walkthrough: Walkthrough, pictures: Readonly<Record<string, readonly StepPicture[]>>): Walkthrough {
    return {
        ...walkthrough,
        chapters: walkthrough.chapters.map(chapter => ({
            ...chapter,
            steps: chapter.steps.map(step => {
                const shows = pictures[step.id];
                return shows ? { ...step, shows: [...shows] } : step;
            }),
        })),
    };
}

/*
 * Who or what each walkthrough step is about, for Missions' picture cards (core #731): what the player
 * knows it by on getting there, and never more than the step's own title and text tell. The pack
 * gives each step its entry as `shows` (`withStepPictures`).
 */
export const STEP_PICTURES: Readonly<Record<string, readonly StepPicture[]>> = {
    prologue_dracula: [{ actor: 'dracula' }],
    meet_death: [{ actor: 'death' }],
    first_maria: [{ icon: 'sotn_portrait_maria' }],
    meet_librarian: [{ icon: 'sotn_portrait_librarian' }],
    /* what opens the door it is titled for; Maria is only past it */
    maria_in_laboratory: [{ item: 'relic_jewel_of_open' }],
    get_cube_of_zoe: [{ item: 'relic_cube_of_zoe' }],
    slogra_gaibon: [{ actor: 'slogra' }, { actor: 'gaibon' }],
    doppleganger10: [{ actor: 'doppleganger10' }],
    get_soul_of_wolf: [{ item: 'relic_soul_of_wolf' }],
    buy_jewel_of_open: [{ item: 'relic_jewel_of_open' }],
    hippogryph: [{ actor: 'hippogryph' }],
    get_leap_stone: [{ item: 'relic_leap_stone' }],
    minotaur_werewolf: [{ actor: 'minotaurus' }, { actor: 'werewolf' }],
    get_form_of_mist: [{ item: 'relic_form_of_mist' }],
    lesser_demon: [{ actor: 'lesser_demon' }],
    get_soul_of_bat: [{ item: 'relic_soul_of_bat' }],
    get_gravity_boots: [{ item: 'relic_gravity_boots' }],
    olrox: [{ actor: 'olrox' }],
    get_echo_of_bat: [{ item: 'relic_echo_of_bat' }],
    scylla: [{ actor: 'scylla' }],
    gold_ring: [{ item: 'gear_gold_ring' }],
    break_the_bridge: [{ actor: 'skeleton_ape' }],
    cerberus: [{ actor: 'cerberos' }],
    granfaloon: [{ actor: 'granfaloon' }],
    spike_breaker: [{ item: 'gear_spike_breaker' }],
    claim_silver_ring: [{ item: 'gear_silver_ring' }],
    clock_room_floor: [{ item: 'gear_gold_ring' }, { item: 'gear_silver_ring' }],
    holy_glasses: [{ item: 'gear_holy_glasses' }],
    ring_of_vlad: [{ actor: 'darkwing_bat' }],
    heart_of_vlad: [{ actor: 'medusa' }],
    rib_of_vlad: [{ actor: 'akmodan_ii' }],
    tooth_of_vlad: [{ actor: 'the_creature' }],
    eye_of_vlad: [{ actor: 'death' }],
    all_five_relics: [{ item: 'relic_heart_of_vlad' }, { item: 'relic_ring_of_vlad' }],
    get_power_of_wolf: [{ item: 'relic_power_of_wolf' }],
    get_skill_of_wolf: [{ item: 'relic_skill_of_wolf' }],
    get_bat_card: [{ item: 'relic_bat_card' }],
    get_spirit_orb: [{ item: 'relic_spirit_orb' }],
    get_faerie_scroll: [{ item: 'relic_faerie_scroll' }],
    get_faerie_card: [{ item: 'relic_faerie_card' }],
    get_fire_of_bat: [{ item: 'relic_fire_of_bat' }],
    karasuman: [{ actor: 'karasuman' }],
    get_power_of_mist: [{ item: 'relic_power_of_mist' }],
    get_ghost_card: [{ item: 'relic_ghost_card' }],
    get_sword_card: [{ item: 'relic_sword_card' }],
    get_merman_statue: [{ item: 'relic_merman_statue' }],
    get_holy_symbol: [{ item: 'relic_holy_symbol' }],
    get_demon_card: [{ item: 'relic_demon_card' }],
    get_force_of_echo: [{ item: 'relic_force_of_echo' }],
    get_gas_cloud: [{ item: 'relic_gas_cloud' }],
};

/** The steps with nobody and nothing to show, and why: the map with a ring stands for them. */
export const STEPS_WITHOUT_PICTURE: Readonly<Record<string, string>> = {
    throne_room: 'who is fought there is never told (SOTN-05)',
    second_clock_room: 'a room',
    final_battle: 'who is fought there is never told (SOTN-91)',
    every_first_castle_find: 'a tally',
    beelzebub: 'its title and text name nobody',
    trevor_grant_sypha: 'its title and text name nobody',
    doppleganger40: 'its title and text name nobody',
    galamoth: 'its title and text name nobody',
    every_second_castle_find: 'a tally',
};

/**
 * Who each Side Quest is about, by its mission's id. A row's title names him, and a row whose title is
 * kept back is a "?" with no picture, so a picture never tells more than its row. The guide's own steps
 * to the four arenas of the second castle still show nobody: their titles name only the place.
 */
export const QUEST_PICTURES: Readonly<Record<string, readonly StepPicture[]>> = {
    boss_karasuman: [{ actor: 'karasuman' }],
    boss_beelzebub: [{ actor: 'beezelbub' }],
    /* two is the most a row takes: the first two its title names */
    boss_fake_trio: [{ actor: 'fake_trevor' }, { actor: 'fake_grant' }],
    boss_doppleganger40: [{ actor: 'doppleganger40' }],
    boss_galamoth: [{ actor: 'galamoth' }],
};

/** Who or what each of the Clear times is of, by its entry's id (`bossClearTimes`): only what is done is listed. */
export const CLEAR_TIME_PICTURES: Readonly<Record<string, readonly StepPicture[]>> = {
    boss_prologue_dracula: [{ actor: 'dracula' }],
    event_meet_death: [{ actor: 'death' }],
    event_first_maria: [{ icon: 'sotn_portrait_maria' }],
    event_master_librarian: [{ icon: 'sotn_portrait_librarian' }],
    boss_slogra_gaibon: [{ actor: 'slogra' }, { actor: 'gaibon' }],
    boss_doppleganger10: [{ actor: 'doppleganger10' }],
    boss_hippogryph: [{ actor: 'hippogryph' }],
    boss_minotaur_werewolf: [{ actor: 'minotaurus' }, { actor: 'werewolf' }],
    boss_lesser_demon: [{ actor: 'lesser_demon' }],
    boss_olrox: [{ actor: 'olrox' }],
    boss_scylla: [{ actor: 'scylla' }],
    boss_succubus: [{ actor: 'succubus' }],
    boss_cerberus: [{ actor: 'cerberos' }],
    boss_granfaloon: [{ actor: 'granfaloon' }],
    event_holy_glasses: [{ item: 'gear_holy_glasses' }],
    boss_darkwing_bat: [{ actor: 'darkwing_bat' }],
    boss_medusa: [{ actor: 'medusa' }],
    boss_the_creature: [{ actor: 'the_creature' }],
    boss_akmodan_ii: [{ actor: 'akmodan_ii' }],
    boss_death: [{ actor: 'death' }],
};

/** The Clear times with nobody and nothing to show, and why. */
export const CLEAR_TIMES_WITHOUT_PICTURE: Readonly<Record<string, string>> = {
    boss_save_richter: 'who is fought there is never told (SOTN-05)',
    event_final_savepoint: 'a room',
    boss_shaft_dracula: 'who is fought there is never told (SOTN-91)',
};
