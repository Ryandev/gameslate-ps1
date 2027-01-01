import type { Ff7Mark } from './field-finds.js';

/*
 * Where each of the game's great fights is (FF7-38), by the game's own numbers: the field, whom or what in it the pin stands at
 * (its place among the field's people), and the fight's number in the field's own script. What to do is in the guide's words: the
 * step's (`notes/walkthrough-*.ts`), or here where a step or a side quest has several. `bosses.ts` makes the pins.
 */
export interface Ff7BossFight {
    readonly id: string;
    /** What its pin says. One whose name gives the story away says only "Boss", at any level. */
    readonly label: string;
    readonly field: number;
    readonly person: number;
    /** Which of the spots the scripts put them on, 0 for the first. */
    readonly spot?: number;
    /** The numbers of its fight in the field's scripts: one for each form. */
    readonly fights: readonly number[];
    /** The step of the story it is in, or the side quest (`side-missions.ts`). */
    readonly step?: string;
    readonly quest?: string;
    readonly tip?: string;
    /** It is over from this story number on, where its step goes on after it. */
    readonly over?: number;
    /** Its step is over before it begins: it is won once the player stands in this field. */
    readonly next?: number;
    /** What the field's own script leaves in the save as the fight begins, for one that a player can go past, or whose step ends elsewhere. */
    readonly mark?: Ff7Mark;
    /** Nobody is there any more, fought or not: from a story number, or once this is marked. With no mark nothing shows a win. */
    readonly gone?: number | Ff7Mark;
}

export const FF7_UNNAMED = 'Boss';

export const ff7BossPinId = (id: string): string => `boss_${id}`;

export const FF7_BOSS_FIGHTS: readonly Ff7BossFight[] = [
    { id: 'guard_scorpion', label: 'Guard Scorpion', field: 125, person: 7, fights: [324], step: 'step_reactor1_bomb' },
    { id: 'air_buster', label: 'Air Buster', field: 127, person: 7, spot: 1, fights: [364], step: 'step_reactor5_bridge' },
    { id: 'aps', label: 'Aps', field: 212, person: 1, fights: [386], step: 'step_sewer' },
    { id: 'reno_pillar', label: 'Reno', field: 160, person: 6, fights: [412], step: 'step_pillar' },
    { id: 'sample_h0512', label: 'Sample H0512', field: 263, person: 7, fights: [456], step: 'step_hq_67_68' },
    { id: 'gunners', label: 'Hundred Gunner and Heli Gunner', field: 233, person: 7, fights: [460], step: 'step_top_floor_fights', over: 314,
        tip: 'Two machines, one after the other, and both are weak to lightning. They are out of a sword’s reach, so use magic, Barret’s gun or Long Range. Heal before the first one falls, for the second comes at once.' },
    { id: 'rufus', label: 'Rufus', field: 268, person: 7, fights: [464], step: 'step_top_floor_fights',
        tip: 'Cloud is alone here. Beat the dog first, since it shields its master, and then go for him. Heal with Restore whenever you are under half.' },
    { id: 'bottomswell', label: 'Bottomswell', field: 429, person: 13, fights: [480], step: 'step_junon_beach' },
    { id: 'ship', label: FF7_UNNAMED, field: 440, person: 15, fights: [488], step: 'step_ship_engine' },
    { id: 'junkyard', label: FF7_UNNAMED, field: 480, person: 8, fights: [527], step: 'step_junkyard' },
    { id: 'turks_gongaga', label: 'Reno and Rude', field: 515, person: 11, fights: [539], step: 'step_gongaga', mark: { index: 385, bit: 3 }, gone: 599 },
    { id: 'gi_nattak', label: 'Gi Nattak', field: 549, person: 15, fights: [555], step: 'step_cave_gi' },
    { id: 'lost_number', label: 'Lost Number', field: 299, person: 7, fights: [576], quest: 'boss-lost-number' },
    { id: 'materia_keeper', label: 'Materia Keeper', field: 317, person: 21, fights: [595], step: 'step_mt_nibel' },
    { id: 'palmer', label: 'Palmer', field: 774, person: 11, fights: [600], step: 'step_rocket_escape' },
    { id: 'rapps', label: 'Rapps', field: 597, person: 9, fights: [619], quest: 'boss-rapps' },
    { id: 'pagoda', label: 'The five masters', field: 586, person: 17, fights: [623, 624, 625, 626, 628], quest: 'boss-pagoda',
        tip: 'Yuffie fights Gorki, Shake, Chekhov, Staniv and Godo alone, each a floor higher. Gorki is weak to wind, and each has more health than the one before, so heal her fully in between. Godo heals himself: save her strongest attacks for the end.' },
    { id: 'red_dragon', label: 'Red Dragon', field: 612, person: 20, fights: [652], step: 'step_temple_murals' },
    { id: 'demons_gate', label: 'Demons Gate', field: 616, person: 16, fights: [644], step: 'step_temple_exit' },
    { id: 'capital', label: FF7_UNNAMED, field: 648, person: 3, fights: [671], step: 'step_capital_night' },
    { id: 'schizo', label: 'Schizo', field: 698, person: 2, fights: [740], step: 'step_gaea_upper', mark: { index: 134, bit: 2 } },
    { id: 'crater', label: FF7_UNNAMED, field: 705, person: 17, fights: [743], step: 'step_crater_wind' },
    { id: 'carry_armor', label: 'Carry Armor', field: 425, person: 14, fights: [780], step: 'step_junon_reactor' },
    { id: 'rude_rocket', label: 'Rude', field: 562, person: 10, fights: [818], step: 'step_rocket_launch' },
    { id: 'turks_tunnels', label: 'Reno, Rude and Elena', field: 778, person: 15, fights: [840], step: 'step_raid_tunnels', gone: 1602 },
    /* gone once the raid's last meeting with them is over */
    { id: 'turks_wreck', label: 'Reno and Rude', field: 89, person: 6, fights: [807], quest: 'boss-gelnika-turks', mark: { index: 391, bit: 4 }, gone: { index: 1152, bit: 2 } },
    { id: 'proud_clod', label: 'Proud Clod', field: 738, person: 13, fights: [844], step: 'step_raid_left' },
    { id: 'cannon', label: FF7_UNNAMED, field: 741, person: 13, fights: [856], step: 'step_raid_cannon' },
    { id: 'last_platform', label: FF7_UNNAMED, field: 767, person: 12, fights: [908], step: 'step_final_platforms', next: 768 },
    { id: 'last', label: FF7_UNNAMED, field: 768, person: 16, fights: [912, 916, 920, 924, 928, 932, 936], step: 'step_final_battle' },
];

/** The one of the World Map that never leaves its ground: its pin is at the middle of the marsh. */
export const FF7_MARSH_FIGHT = { id: 'midgar_zolom', label: 'Midgar Zolom', quest: 'boss-midgar-zolom' } as const;

/** Great fights that have no pin, and why. */
export const FF7_FIGHTS_WITHOUT_A_PIN: Readonly<Record<string, string>> = {
    'Motor Ball': 'it stops the lorry on the road out of Midgar, in no field',
    'Ultimate Weapon': 'it comes down on Mideel, and later flies about the world',
    'Diamond Weapon': 'it walks ashore',
    'Ruby Weapon': 'it lies in the desert, and moves',
    'Emerald Weapon': 'it goes about the seabed',
};
