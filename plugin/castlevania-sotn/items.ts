/*
 * Relics (all 30 `g_RelicDefs` slots), Sub-Weapons (1..9), Key Progression Equipment, Spells (0..7),
 * Familiars, and Time Attack Boss / Story Milestones for Castlevania: Symphony of the Night.
 */

import type { EntryFactSpec } from '../entry-facts.js';
import { SOTN_ZONES } from './places.js';

const SECOND_CASTLE_ZONES: ReadonlySet<string> = new Set(
    SOTN_ZONES.filter(z => z.inverted).map(z => z.id),
);

/** Whether a place is in the castle that opens after the throne room. */
export const inSecondCastle = (locationId: string): boolean => SECOND_CASTLE_ZONES.has(locationId);

export interface SotnRelicSpec extends EntryFactSpec {
    readonly relicIndex: number;
    readonly id: string;
    readonly label: string;
    readonly short: string;
    readonly iconId: string;
    readonly draIconIndex: number;
    readonly draPaletteIndex: number;
    readonly group: 'movement' | 'ability' | 'familiar' | 'vlad' | 'extra';
    readonly locationId: string;
    /** Fallback 64x64 Castle grid cell `(tileX, tileY)` when obtained via shop/boss rather than static orb. */
    readonly summary: string;
}

export const SOTN_RELICS: readonly SotnRelicSpec[] = [
    {
        relicIndex: 0,
        id: 'relic_soul_of_bat',
        label: 'Soul of Bat',
        short: 'Bat',
        iconId: 'sotn_relic_0',
        draIconIndex: 256,
        draPaletteIndex: 256,
        group: 'movement',
        locationId: 'long-library',
        summary: 'Transforms Alucard into a bat (R1) so he can fly freely across vertical shafts and chasms.',
        where: 'Long Library: past the Lesser Demon, behind a grate only Mist passes.',
        needs: ['relic_form_of_mist'],
    },
    {
        relicIndex: 1,
        id: 'relic_fire_of_bat',
        label: 'Fire of Bat',
        short: 'FBat',
        iconId: 'sotn_relic_1',
        draIconIndex: 256,
        draPaletteIndex: 257,
        group: 'movement',
        locationId: 'clock-tower',
        summary: 'Lets Alucard breathe fireballs while flying in Bat form.',
        where: 'Clock Tower: fly up at the top right of the open-air hall before the tower, into a hidden room.',
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 2,
        id: 'relic_echo_of_bat',
        label: 'Echo of Bat',
        short: 'Echo',
        iconId: 'sotn_relic_2',
        draIconIndex: 256,
        draPaletteIndex: 258,
        group: 'movement',
        locationId: 'olroxs-quarters',
        summary: 'Emits sonar pulses in Bat form, illuminating pitch-black rooms like the Catacombs spike hall.',
        where: "Olrox's Quarters: in the last room on the left past Olrox’s arena.",
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 3,
        id: 'relic_force_of_echo',
        label: 'Force of Echo',
        short: 'FEch',
        iconId: 'sotn_relic_3',
        draIconIndex: 256,
        draPaletteIndex: 259,
        group: 'movement',
        locationId: 'reverse-caverns',
        summary: 'Turns Bat sonar waves into damaging shockwaves.',
        where: 'Reverse Caverns: in the small cave at the far left of the top level. Break the crystal in the ceiling at the top of the long shaft, on the right, fly up and go left.',
    },
    {
        relicIndex: 4,
        id: 'relic_soul_of_wolf',
        label: 'Soul of Wolf',
        short: 'Wolf',
        iconId: 'sotn_relic_4',
        draIconIndex: 257,
        draPaletteIndex: 260,
        group: 'movement',
        locationId: 'outer-wall',
        summary: 'Transforms Alucard into a swift wolf (R2) for high-speed dashes and long running jumps.',
        where: 'Outer Wall: behind the elevator’s top door, up the tower from the Doppleganger’s room. It opens once you strike the lever on the big machine, higher still, in the tower’s top left corner.',
    },
    {
        relicIndex: 5,
        id: 'relic_power_of_wolf',
        label: 'Power of Wolf',
        short: 'PWlf',
        iconId: 'sotn_relic_5',
        draIconIndex: 257,
        draPaletteIndex: 261,
        group: 'movement',
        locationId: 'castle-entrance',
        summary: 'Grants an unstoppable high-speed sprint in Wolf form that damages enemies on contact.',
        where: 'Castle Entrance: in the small turret above the drawbridge, high out of reach on foot.',
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 6,
        id: 'relic_skill_of_wolf',
        label: 'Skill of Wolf',
        short: 'SWlf',
        iconId: 'sotn_relic_6',
        draIconIndex: 257,
        draPaletteIndex: 262,
        group: 'movement',
        locationId: 'alchemy-laboratory',
        summary: 'Gives Wolf form a spell to attack with and lets it swim: hold Triangle in deep water, once another relic keeps the water from hurting you.',
        where: 'Alchemy Laboratory: from the lower save room go left into the hall and fly up its left side through the opening; break the lit globe on the workbench at the far right.',
    },
    {
        relicIndex: 7,
        id: 'relic_form_of_mist',
        label: 'Form of Mist',
        short: 'Mist',
        iconId: 'sotn_relic_7',
        draIconIndex: 258,
        draPaletteIndex: 263,
        group: 'movement',
        locationId: 'colosseum',
        summary: 'Briefly turns Alucard into intangible mist (L1) to pass through iron grates and enemy attacks.',
        where: 'Colosseum: past the Minotaur and Werewolf, across the lift shaft that opens at your feet; double jump the gap.',
    },
    {
        relicIndex: 8,
        id: 'relic_power_of_mist',
        label: 'Power of Mist',
        short: 'PMst',
        iconId: 'sotn_relic_8',
        draIconIndex: 258,
        draPaletteIndex: 264,
        group: 'movement',
        locationId: 'castle-keep',
        summary: 'Extends Mist form into continuous flight for as long as MP holds out.',
        where: 'Castle Keep: in the ruined stair hall below the throne room, at the far left of a ledge under the broken stairs.',
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 9,
        id: 'relic_gas_cloud',
        label: 'Gas Cloud',
        short: 'Gas',
        iconId: 'sotn_relic_9',
        draIconIndex: 258,
        draPaletteIndex: 265,
        group: 'movement',
        locationId: 'floating-catacombs',
        summary: 'Turns Alucard’s Mist form into poisonous acid gas that damages every enemy inside it.',
        where: 'Floating Catacombs: from the arena at the far right leave by its upper right door; two rooms on, drop down and go left.',
    },
    {
        relicIndex: 10,
        id: 'relic_cube_of_zoe',
        label: 'Cube of Zoe',
        short: 'Zoe',
        iconId: 'sotn_relic_10',
        draIconIndex: 259,
        draPaletteIndex: 266,
        group: 'ability',
        locationId: 'castle-entrance',
        summary: 'Materializes hearts, gold, and sub-weapons inside candles and torches across the castle.',
        where: 'Castle Entrance: at the top of the great hall with five doorways, above its save room.',
    },
    {
        relicIndex: 11,
        id: 'relic_spirit_orb',
        label: 'Spirit Orb',
        short: 'Orb',
        iconId: 'sotn_relic_11',
        draIconIndex: 260,
        draPaletteIndex: 267,
        group: 'ability',
        locationId: 'marble-gallery',
        summary: 'Displays floating damage numbers whenever an attack strikes an enemy.',
        where: 'Marble Gallery: in the secluded corner at the far left of the lower route, guarded by two Marionettes.',
    },
    {
        relicIndex: 12,
        id: 'relic_gravity_boots',
        label: 'Gravity Boots',
        short: 'Grav',
        iconId: 'sotn_relic_12',
        draIconIndex: 261,
        draPaletteIndex: 268,
        group: 'movement',
        locationId: 'marble-gallery',
        summary: 'Unlocks the super-jump input (Down, Up + Jump) to launch straight up tall shafts.',
        where: 'Marble Gallery: fly up from the centre of the Clock Room; in the wide room above, on the right.',
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 13,
        id: 'relic_leap_stone',
        label: 'Leap Stone',
        short: 'Leap',
        iconId: 'sotn_relic_13',
        draIconIndex: 262,
        draPaletteIndex: 269,
        group: 'movement',
        locationId: 'castle-keep',
        summary: 'Grants a mid-air double jump, opening high ledges throughout the early castle.',
        where: 'Castle Keep: at the far left of the ruined courtyard past the elevators, among the Flea Riders.',
        needs: ['relic_jewel_of_open'],
    },
    {
        relicIndex: 14,
        id: 'relic_holy_symbol',
        label: 'Holy Symbol',
        short: 'Holy',
        iconId: 'sotn_relic_14',
        draIconIndex: 263,
        draPaletteIndex: 270,
        group: 'ability',
        locationId: 'underground-caverns',
        summary: 'Water no longer hurts Alucard, so he can walk into the flooded caverns.',
        where: 'Underground Caverns: in the far-right cavern at the end of the eastern ferry ride.',
        needs: ['relic_merman_statue'],
    },
    {
        relicIndex: 15,
        id: 'relic_faerie_scroll',
        label: 'Faerie Scroll',
        short: 'Scrl',
        iconId: 'sotn_relic_15',
        draIconIndex: 264,
        draPaletteIndex: 271,
        group: 'ability',
        locationId: 'long-library',
        summary: 'Shows an enemy’s name at the screen’s lower right the first time you strike it.',
        where: 'Long Library: at the dead end of the upward branch past the first fork.',
    },
    {
        relicIndex: 16,
        id: 'relic_jewel_of_open',
        label: 'Jewel of Open',
        short: 'Open',
        iconId: 'sotn_relic_16',
        draIconIndex: 266,
        draPaletteIndex: 273,
        group: 'ability',
        locationId: 'long-library',
        summary: 'Unseals every glowing blue magic door in the castle, opening the route to Royal Chapel and Underground Caverns.',
        where: 'Long Library: sold for 500 gold in the Master Librarian’s room.',
    },
    {
        relicIndex: 17,
        id: 'relic_merman_statue',
        label: 'Merman Statue',
        short: 'Merm',
        iconId: 'sotn_relic_17',
        draIconIndex: 272,
        draPaletteIndex: 279,
        group: 'ability',
        locationId: 'underground-caverns',
        summary: 'Summons the Ferryman at underground docks so he rows you across the water.',
        where: 'Underground Caverns: in the far-left area at the end of the western ferry ride.',
    },
    {
        relicIndex: 18,
        id: 'relic_bat_card',
        label: 'Bat Card',
        short: 'BatC',
        iconId: 'sotn_relic_18',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'familiar',
        locationId: 'alchemy-laboratory',
        summary: 'Summons the Bat Familiar, which swoops at nearby foes and flocks around you while in Bat form.',
        where: 'Alchemy Laboratory: in the side room at the top right of Slogra and Gaibon’s arena; smash the orb on the table.',
        needsText: 'Leap Stone or Bat',
    },
    {
        relicIndex: 19,
        id: 'relic_ghost_card',
        label: 'Ghost Card',
        short: 'Ghst',
        iconId: 'sotn_relic_19',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'familiar',
        locationId: 'castle-keep',
        summary: 'Summons the Ghost Familiar, which homes in on enemies near you. At high levels its hits give Alucard life.',
        where: 'Castle Keep: in the room at the top right of the ruined stair hall, in its lower-right corner.',
        needs: ['relic_soul_of_bat'],
    },
    {
        relicIndex: 20,
        id: 'relic_faerie_card',
        label: 'Faerie Card',
        short: 'Faer',
        iconId: 'sotn_relic_20',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'familiar',
        locationId: 'long-library',
        summary: 'Summons the Faerie Familiar, who automatically uses restorative potions/hammers and points out breakable walls.',
        where: 'Long Library: in the room off the platform at the top left, right of the save room.',
        needsText: 'Leap Stone or Gravity Boots',
    },
    {
        relicIndex: 21,
        id: 'relic_demon_card',
        label: 'Demon Card',
        short: 'Demn',
        iconId: 'sotn_relic_21',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'familiar',
        locationId: 'abandoned-mine',
        summary: 'Summons the Demon Familiar, who fights with elemental spears and presses a wall switch nothing of yours can.',
        where: 'Abandoned Mine: at the far end of the tunnel left of the crossroads, below Cerberus.',
    },
    {
        relicIndex: 22,
        id: 'relic_sword_card',
        label: 'Sword Card',
        short: 'Swrd',
        iconId: 'sotn_relic_22',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'familiar',
        locationId: 'olroxs-quarters',
        summary: 'Summons a living sword that fights beside you. It unlocks a spell you cast with it, and once it has levelled up far enough you can wield it yourself.',
        where: "Olrox's Quarters: above the hallway you reach from the ruins’ floor, on the left; break the ceiling close to its left end, among the tall columns, and fly up.",
    },
    {
        relicIndex: 23,
        id: 'relic_sprite_card',
        label: 'Sprite Card',
        short: 'Sprt',
        iconId: 'sotn_relic_23',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'extra',
        locationId: 'long-library',
        summary: 'Alternate Faerie Familiar variant retained in the disc table (accessible only in modded or randomized runs).',
        where: 'Unused in standard North American play (present in randomizers/mods).',
    },
    {
        relicIndex: 24,
        id: 'relic_nosedevil_card',
        label: 'Nosedevil Card',
        short: 'Nose',
        iconId: 'sotn_relic_24',
        draIconIndex: 265,
        draPaletteIndex: 272,
        group: 'extra',
        locationId: 'abandoned-mine',
        summary: 'Alternate Demon Familiar variant retained in the disc table (accessible only in modded or randomized runs).',
        where: 'Unused in standard North American play (present in randomizers/mods).',
    },
    {
        relicIndex: 25,
        id: 'relic_heart_of_vlad',
        label: 'Heart of Vlad',
        short: 'HrtV',
        iconId: 'sotn_relic_25',
        draIconIndex: 268,
        draPaletteIndex: 275,
        group: 'vlad',
        locationId: 'anti-chapel',
        summary: 'One of the five Relics of Vlad needed to unseal Reverse Castle Center; also grants Curse immunity.',
        where: 'Anti-Chapel: dropped by Medusa, in the arena between the first two towers.',
    },
    {
        relicIndex: 26,
        id: 'relic_tooth_of_vlad',
        label: 'Tooth of Vlad',
        short: 'TthV',
        iconId: 'sotn_relic_26',
        draIconIndex: 270,
        draPaletteIndex: 277,
        group: 'vlad',
        locationId: 'reverse-outer-wall',
        summary: 'One of the five Relics of Vlad needed to unseal Reverse Castle Center; boosts STR while held.',
        where: 'Reverse Outer Wall: dropped by the Creature, two floors below the red door from the gallery. Drop one floor, follow the hall right, then double back beneath it.',
    },
    {
        relicIndex: 27,
        id: 'relic_rib_of_vlad',
        label: 'Rib of Vlad',
        short: 'RibV',
        iconId: 'sotn_relic_27',
        draIconIndex: 267,
        draPaletteIndex: 274,
        group: 'vlad',
        locationId: 'death-wings-lair',
        summary: 'One of the five Relics of Vlad needed to unseal Reverse Castle Center; boosts CON while held.',
        where: "Death Wing's Lair: dropped by Akmodan II, past the hall at the bottom right of the open ruins.",
    },
    {
        relicIndex: 28,
        id: 'relic_ring_of_vlad',
        label: 'Ring of Vlad',
        short: 'RngV',
        iconId: 'sotn_relic_28',
        draIconIndex: 271,
        draPaletteIndex: 278,
        group: 'vlad',
        locationId: 'reverse-clock-tower',
        summary: 'One of the five Relics of Vlad needed to unseal Reverse Castle Center; boosts INT while held.',
        where: 'Reverse Clock Tower: dropped by Darkwing Bat at the tower’s bottom right, just inside the red door from the Reverse Keep.',
    },
    {
        relicIndex: 29,
        id: 'relic_eye_of_vlad',
        label: 'Eye of Vlad',
        short: 'EyeV',
        iconId: 'sotn_relic_29',
        draIconIndex: 269,
        draPaletteIndex: 276,
        group: 'vlad',
        locationId: 'cave',
        summary: 'One of the five Relics of Vlad needed to unseal Reverse Castle Center; boosts LCK while held.',
        where: 'Cave: dropped by Death, left through the wolf’s maw in the first shaft.',
    },
];

/*
 * The relics in play that no stage places (SOTN-36): the Jewel of Open is bought from the
 * Librarian, and the Ring of Vlad is Darkwing Bat's reward, the orb its fight spawns
 * (`st/rnz1/bossfight.c`). Neither has a disc placement to pin.
 */
export const SOTN_RELICS_NOT_PLACED = ['relic_jewel_of_open', 'relic_ring_of_vlad'] as const;

export interface SotnSubWeaponSpec {
    readonly subWeaponId: number;
    readonly id: string;
    readonly label: string;
    readonly short: string;
    readonly iconId: string;
    readonly summary: string;
}

export const SOTN_SUBWEAPONS: readonly SotnSubWeaponSpec[] = [
    {
        subWeaponId: 1,
        id: 'subwpn_dagger',
        label: 'Dagger',
        short: 'Dagr',
        iconId: 'sotn_subwpn_1',
        summary: 'Flies fast and straight ahead. Light, and the cheapest to throw.',
    },
    {
        subWeaponId: 2,
        id: 'subwpn_axe',
        label: 'Axe',
        short: 'Axe',
        iconId: 'sotn_subwpn_2',
        summary: 'Goes up and over in an arc: good for what flies or stands above you.',
    },
    {
        subWeaponId: 3,
        id: 'subwpn_holy_water',
        label: 'Holy Water',
        short: 'Watr',
        iconId: 'sotn_subwpn_3',
        summary: 'Drops just ahead and breaks where it lands; flames burn on that spot for a moment. Richter’s spread along the floor.',
    },
    {
        subWeaponId: 4,
        id: 'subwpn_cross',
        label: 'Cross',
        short: 'Crss',
        iconId: 'sotn_subwpn_4',
        summary: 'As Alucard, a pillar of light that spreads until it has hit the whole screen, for far more hearts than any other. Richter’s flies out and comes back.',
    },
    {
        subWeaponId: 5,
        id: 'subwpn_bible',
        label: 'Bible',
        short: 'Bibl',
        iconId: 'sotn_subwpn_5',
        summary: 'Circles you for about five seconds, hurting what it touches, then flies off.',
    },
    {
        subWeaponId: 6,
        id: 'subwpn_stopwatch',
        label: 'Stopwatch',
        short: 'Time',
        iconId: 'sotn_subwpn_6',
        summary: 'Nearly nine seconds in which most enemies around you stand still. As Alucard, only the Cross costs more.',
    },
    {
        subWeaponId: 7,
        id: 'subwpn_rebound_stone',
        label: 'Rebound Stone',
        short: 'Stne',
        iconId: 'sotn_subwpn_7',
        summary: 'Bounces off walls, floors and ceilings, so throw it where the space is tight.',
    },
    {
        subWeaponId: 8,
        id: 'subwpn_vibhuti',
        label: 'Vibhuti',
        short: 'Vibh',
        iconId: 'sotn_subwpn_8',
        summary: 'A handful of ash that falls just ahead and hurts what touches it for a couple of seconds.',
    },
    {
        subWeaponId: 9,
        id: 'subwpn_agunea',
        label: 'Agunea',
        short: 'Agun',
        iconId: 'sotn_subwpn_9',
        summary: 'Lightning that locks on to the first enemy it meets. As Alucard, keep D-pad up and Square held and it strikes again and again, each strike paid for in hearts; thrown with Circle, it strikes once.',
    },
];

export interface SotnKeyGearSpec extends EntryFactSpec {
    readonly id: string;
    readonly label: string;
    readonly short: string;
    readonly iconId: string;
    readonly kind: 'hand' | 'body';
    /** the zone it's found in */
    readonly locationId: string;
    /** Index in `equipHandCount[0..168]` or `equipBodyCount[0..89]` in `g_Status`. */
    readonly tableIndex: number;
    readonly draIconIndex: number;
    readonly draPaletteIndex: number;
    readonly summary: string;
}

export const SOTN_KEY_GEAR: readonly SotnKeyGearSpec[] = [
    {
        id: 'gear_gold_ring',
        label: 'Gold Ring',
        short: 'Gold',
        iconId: 'sotn_gear_gold_ring',
        kind: 'body',
        locationId: 'underground-caverns',
        tableIndex: 72,
        draIconIndex: 239,
        draPaletteIndex: 239,
        summary: 'Carries half of a clock-chamber clue; wear together with the Silver Ring beneath Marble Gallery’s central pendulum.',
        where: 'Underground Caverns: on the floor of the Nightmare room, the coffin room right of the urn rooms, after the fight there.',
    },
    {
        id: 'gear_silver_ring',
        label: 'Silver Ring',
        short: 'Slvr',
        iconId: 'sotn_gear_silver_ring',
        kind: 'body',
        locationId: 'royal-chapel',
        tableIndex: 73,
        draIconIndex: 238,
        draPaletteIndex: 238,
        summary: 'Completes the Gold Ring’s clock-chamber clue; wear both rings together in Marble Gallery’s clock room to open Castle Center.',
        where: 'Royal Chapel: in the room beyond the spike corridor under the rafters of the first bell tower.',
        /* SOTN-09: the disc's Royal Chapel layout (`ST/DAI/DAI.BIN`) puts the ring (`PrizeDrops[2]`)
         * in the room west of a one-cell corridor with spikes at both ends and a mist door
         * (`EntityMistDoor`) between them */
        needs: ['gear_spike_breaker', 'relic_form_of_mist'],
    },
    {
        id: 'gear_holy_glasses',
        label: 'Holy Glasses',
        short: 'Glss',
        iconId: 'sotn_gear_holy_glasses',
        kind: 'body',
        locationId: 'center-cube',
        tableIndex: 34,
        draIconIndex: 167,
        draPaletteIndex: 167,
        summary: 'Lets you see what others can’t. Wear them where it matters.',
        where: 'Castle Center: given by Maria in the room below the clock room of the Marble Gallery.',
        needs: ['gear_gold_ring', 'gear_silver_ring'],
    },
    {
        id: 'gear_spike_breaker',
        label: 'Spike Breaker',
        short: 'Spke',
        iconId: 'sotn_gear_spike_breaker',
        kind: 'body',
        locationId: 'catacombs',
        tableIndex: 14,
        draIconIndex: 198,
        draPaletteIndex: 198,
        summary: 'Heavy armor that shatters floor and ceiling spikes on contact, opening the Royal Chapel spike hall to the Silver Ring.',
        where: 'Catacombs: past the pitch-black spike room, in a small room further down and to the left.',
        needs: ['relic_echo_of_bat'],
    },
    {
        id: 'gear_alucard_sword',
        label: 'Alucard Sword',
        short: 'ASwd',
        iconId: 'sotn_gear_alucard_sword',
        kind: 'hand',
        locationId: 'cave',
        tableIndex: 123,
        draIconIndex: 123,
        draPaletteIndex: 123,
        summary: 'Alucard’s own heirloom blade, one of the gear Death took from him at the entrance.',
        /* SOTN-10: sotn-decomp `castle_flags.h` files it under the Cave's collectibles (`RCHI_ALUCARD_SWORD`) */
        where: 'Cave: at the far right of the hall where the tunnels cross, level with the Warp Room, up the shaft left of Death’s arena.',
    },
    {
        id: 'gear_alucard_shield',
        label: 'Alucard Shield',
        short: 'AShd',
        iconId: 'sotn_gear_alucard_shield',
        kind: 'hand',
        locationId: 'reverse-caverns',
        tableIndex: 16,
        draIconIndex: 4,
        draPaletteIndex: 4,
        summary: 'Blocks every elemental affinity and unleashes an invulnerable contact-damage aura when invoked with the Shield Rod.',
        where: 'Reverse Caverns: in the last cave at the far right of the top level, past the great waterfall.',
    },
    {
        id: 'gear_alucard_mail',
        label: 'Alucard Mail',
        short: 'AMal',
        iconId: 'sotn_gear_alucard_mail',
        kind: 'body',
        locationId: 'death-wings-lair',
        tableIndex: 15,
        draIconIndex: 199,
        draPaletteIndex: 199,
        summary: 'Alucard’s own armor, resisting Fire, Ice and Thunder attacks.',
        /* SOTN-10: `RNO2_ALUCARD_MAIL` in sotn-decomp `castle_flags.h`: Death Wing's Lair, not the laboratory */
        where: "Death Wing's Lair: in the last room left of the open ruins, through the passage above their save room.",
    },
    {
        id: 'gear_dragon_helm',
        label: 'Dragon Helm',
        short: 'Dhlm',
        iconId: 'sotn_gear_dragon_helm',
        kind: 'body',
        locationId: 'reverse-clock-tower',
        tableIndex: 45,
        draIconIndex: 178,
        draPaletteIndex: 178,
        summary: 'Intimidating dragon-crested helm that halves enemy physical DEFENSE on every strike.',
        where: 'Reverse Clock Tower: in the little room off the open-air hall’s bottom left corner.',
    },
    {
        id: 'gear_twilight_cloak',
        label: 'Twilight Cloak',
        short: 'Clok',
        iconId: 'sotn_gear_twilight_cloak',
        kind: 'body',
        locationId: 'anti-chapel',
        tableIndex: 56,
        draIconIndex: 223,
        draPaletteIndex: 223,
        summary: 'Alucard’s jet-black heirloom cloak, one of the gear Death took from him at the entrance.',
        where: 'Anti-Chapel: past the spikes, where the Silver Ring lay in the first castle; wear the Spike Breaker to cross them.',
    },
    {
        id: 'gear_shield_rod',
        label: 'Shield Rod',
        short: 'SRod',
        iconId: 'sotn_gear_shield_rod',
        kind: 'hand',
        locationId: 'colosseum',
        tableIndex: 4,
        draIconIndex: 5,
        draPaletteIndex: 5,
        summary: 'Press Left-Hand + Right-Hand together while holding any shield to invoke that shield’s hidden spell.',
        where: 'Colosseum: on the bottom level, in the room at its far left end.',
    },
];

export interface SotnSpellSpec {
    /** the bit in `g_Status.spellsLearnt`: sotn-decomp's `SpellIds` (Dark Metamorphosis 0 … Sword Brothers 7) */
    readonly spellIndex: number;
    readonly id: string;
    readonly flagId: string;
    readonly title: string;
    readonly sequence: readonly string[];
    /** what casting takes besides the motion: a form or a familiar (the Ref entry's Needs line) */
    readonly needs?: readonly string[];
    readonly needsText?: string;
    /** what the glyphs can't draw: a held direction or button */
    readonly castNote?: string;
    readonly effect: string;
}

export const SOTN_SPELLS: readonly SotnSpellSpec[] = [
    {
        spellIndex: 2,
        id: 'spell_hellfire',
        flagId: 'spell_2',
        title: 'Hellfire',
        sequence: ['up', 'down', 'down-right', 'right', 'a'],
        castNote: 'Hold ↑ during the teleport for two large meteors instead.',
        effect: 'Teleports Alucard in Dracula’s cloak and fires three spread fireballs or two heavy dark meteors.',
    },
    {
        spellIndex: 1,
        id: 'spell_summon_spirit',
        flagId: 'spell_1',
        title: 'Summon Spirit',
        sequence: ['left', 'right', 'up', 'down', 'a'],
        effect: 'Releases a homing ectoplasmic spirit that tracks an enemy anywhere on screen.',
    },
    {
        spellIndex: 0,
        id: 'spell_dark_metamorphosis',
        flagId: 'spell_0',
        title: 'Dark Metamorphosis',
        sequence: ['left', 'up-left', 'up', 'up-right', 'right', 'a'],
        effect: 'Bathes Alucard in dark aura for several seconds so sprayed enemy blood restores HP.',
    },
    {
        spellIndex: 3,
        id: 'spell_tetra_spirit',
        flagId: 'spell_3',
        title: 'Tetra Spirit',
        sequence: ['up', 'up-right', 'right', 'down-right', 'down', 'a'],
        castNote: 'Hold the first ↑ for about half a second before you roll on.',
        effect: 'Unleashes four homing spirits simultaneously for heavy burst damage against bosses.',
    },
    {
        spellIndex: 5,
        id: 'spell_soul_steal',
        flagId: 'spell_5',
        title: 'Soul Steal',
        sequence: ['left', 'right', 'down-right', 'down', 'down-left', 'left', 'right', 'a'],
        effect: 'Drains life from every enemy on screen and gives it to Alucard.',
    },
    {
        spellIndex: 4,
        id: 'spell_wolf_charge',
        flagId: 'spell_4',
        title: 'Wolf Charge',
        sequence: ['down', 'down-right', 'right', 'a'],
        needs: ['relic_skill_of_wolf'],
        needsText: 'Wolf form',
        castNote: 'Attack with Square: Circle doesn’t start it.',
        effect: 'Lunges forward in Wolf form with a hard bite. Nothing can hurt him while he’s moving that fast.',
    },
    {
        spellIndex: 7,
        id: 'spell_sword_brothers',
        flagId: 'spell_7',
        title: 'Sword Brothers',
        sequence: ['down', 'down-right', 'right', 'up-right', 'up', 'down', 'a'],
        needs: ['relic_sword_card'],
        needsText: 'The Sword Familiar out',
        castNote: 'Hold the ↑ for a full second, let go, then press ↓ and attack.',
        effect: 'Your flying sword spins across the entire screen, striking every foe in the room.',
    },
    {
        spellIndex: 6,
        id: 'spell_wing_smash',
        flagId: 'spell_6',
        title: 'Wing Smash',
        sequence: ['up', 'up-left', 'left', 'down-left', 'down', 'down-right', 'right'],
        needsText: 'Bat form',
        castNote: 'Hold Jump through the motion, then release it.',
        effect: 'Rockets across long corridors in Bat form while fully invulnerable.',
    },
];

export interface SotnMilestoneSpec {
    readonly eventIndex: number;
    readonly id: string;
    readonly flagId: string;
    readonly title: string;
    readonly group: 'main' | 'side';
    readonly locationId: string;
    /** an optional boss's row at a glance (SOTN-108): what the way takes, the way and the fight. The guide's
     * step has the route in full, the boss's pin the tactics */
    readonly glance?: { readonly needs?: string; readonly way: string; readonly win: string };
}

export const SOTN_MILESTONES: readonly SotnMilestoneSpec[] = [
    /* Main Story Progression (`g_Settings.timeAttackRecords[eventIndex] > 0`) */
    {
        eventIndex: 0,
        id: 'boss_prologue_dracula',
        flagId: 'ta_0',
        title: 'Defeat Dracula as Richter',
        group: 'main',
        locationId: 'prologue-bloodlines',
    },
    {
        eventIndex: 23,
        id: 'event_meet_death',
        flagId: 'ta_23',
        title: 'Encounter Death',
        group: 'main',
        locationId: 'castle-entrance',
    },
    {
        eventIndex: 6,
        id: 'boss_slogra_gaibon',
        flagId: 'ta_6',
        title: 'Defeat Slogra & Gaibon',
        group: 'main',
        locationId: 'alchemy-laboratory',
    },
    {
        eventIndex: 26,
        id: 'event_first_maria',
        flagId: 'ta_26',
        title: 'Meet Maria Renard',
        group: 'main',
        locationId: 'marble-gallery',
    },
    {
        eventIndex: 2,
        id: 'boss_doppleganger10',
        flagId: 'ta_2',
        title: 'Defeat the Doppleganger',
        group: 'main',
        locationId: 'outer-wall',
    },
    {
        eventIndex: 25,
        id: 'event_master_librarian',
        flagId: 'ta_25',
        title: 'Visit the Master Librarian',
        group: 'main',
        locationId: 'long-library',
    },
    {
        eventIndex: 7,
        id: 'boss_hippogryph',
        flagId: 'ta_7',
        title: 'Defeat Hippogryph',
        group: 'main',
        locationId: 'royal-chapel',
    },
    {
        eventIndex: 4,
        id: 'boss_minotaur_werewolf',
        flagId: 'ta_4',
        title: 'Defeat Minotaur & Werewolf',
        group: 'main',
        locationId: 'colosseum',
    },
    /* a story boss: the way to the Soul of Bat is through his room, and books shut it until he falls (`st/lib/unk_3B200.c`) */
    {
        eventIndex: 17,
        id: 'boss_lesser_demon',
        flagId: 'ta_17',
        title: 'Defeat Lesser Demon',
        group: 'main',
        locationId: 'long-library',
    },
    {
        eventIndex: 1,
        id: 'boss_olrox',
        flagId: 'ta_1',
        title: 'Defeat Olrox',
        group: 'main',
        locationId: 'olroxs-quarters',
    },
    {
        eventIndex: 5,
        id: 'boss_scylla',
        flagId: 'ta_5',
        title: 'Defeat Scylla',
        group: 'main',
        locationId: 'underground-caverns',
    },
    {
        eventIndex: 9,
        id: 'boss_succubus',
        flagId: 'ta_9',
        title: 'Defeat Succubus',
        group: 'main',
        locationId: 'nightmare',
    },
    {
        eventIndex: 13,
        id: 'boss_cerberus',
        flagId: 'ta_13',
        title: 'Defeat Cerberus',
        group: 'main',
        locationId: 'abandoned-mine',
    },
    {
        eventIndex: 3,
        id: 'boss_granfaloon',
        flagId: 'ta_3',
        title: 'Defeat Granfaloon',
        group: 'main',
        locationId: 'catacombs',
    },
    {
        eventIndex: 24,
        id: 'event_holy_glasses',
        flagId: 'ta_24',
        title: 'Receive the Holy Glasses',
        group: 'main',
        locationId: 'center-cube',
    },
    {
        eventIndex: 14,
        id: 'boss_save_richter',
        flagId: 'ta_14',
        title: 'The Keep’s throne room',
        group: 'main',
        locationId: 'castle-keep',
    },
    {
        eventIndex: 20,
        id: 'boss_darkwing_bat',
        flagId: 'ta_20',
        title: 'Defeat Darkwing Bat',
        group: 'main',
        locationId: 'reverse-clock-tower',
    },
    {
        eventIndex: 15,
        id: 'boss_medusa',
        flagId: 'ta_15',
        title: 'Defeat Medusa',
        group: 'main',
        locationId: 'anti-chapel',
    },
    {
        eventIndex: 16,
        id: 'boss_the_creature',
        flagId: 'ta_16',
        title: 'Defeat the Creature',
        group: 'main',
        locationId: 'reverse-outer-wall',
    },
    {
        eventIndex: 19,
        id: 'boss_akmodan_ii',
        flagId: 'ta_19',
        title: 'Defeat Akmodan II',
        group: 'main',
        locationId: 'death-wings-lair',
    },
    {
        eventIndex: 12,
        id: 'boss_death',
        flagId: 'ta_12',
        title: 'Defeat Death',
        group: 'main',
        locationId: 'cave',
    },
    {
        eventIndex: 22,
        id: 'event_final_savepoint',
        flagId: 'ta_22',
        title: 'Reach the last save room',
        group: 'main',
        /* dra func_800F24F4 sets it on RNO0 cell (32,36), the gallery's save room */
        locationId: 'black-marble-gallery',
    },
    {
        eventIndex: 28,
        id: 'boss_shaft_dracula',
        flagId: 'ta_28',
        title: 'The final battle',
        group: 'main',
        locationId: 'reverse-center',
    },
    /* Optional bosses */
    {
        eventIndex: 10,
        id: 'boss_karasuman',
        flagId: 'ta_10',
        title: 'Defeat Karasuman',
        group: 'side',
        locationId: 'clock-tower',
        glance: {
            needs: 'relic_leap_stone',
            way: 'High in the Outer Wall, take the red door left, then cross the gear rooms to the tower’s top left.',
            win: 'Hit him as he hovers: each blow knocks him back. When he sends out crows, stand right below him.',
        },
    },
    {
        eventIndex: 8,
        id: 'boss_beelzebub',
        flagId: 'ta_8',
        title: 'Defeat Beelzebub',
        group: 'side',
        locationId: 'necromancy-laboratory',
        glance: {
            way: 'In the shaft past the Necromancy Laboratory’s first room, take the door at the top right.',
            win: 'Cut his limbs away first, then strike the body from the ledges.',
        },
    },
    {
        eventIndex: 11,
        id: 'boss_fake_trio',
        flagId: 'ta_11',
        title: 'Defeat Fake Trevor, Grant & Sypha',
        group: 'side',
        locationId: 'reverse-colosseum',
        glance: {
            way: 'From the top of the Anti-Chapel’s tallest tower go right, take the hall’s top left door, then keep left.',
            win: 'Sypha first, before more enemies are called in. Strike Trevor from right beside him, Grant from the side.',
        },
    },
    {
        eventIndex: 18,
        id: 'boss_doppleganger40',
        flagId: 'ta_18',
        title: 'Defeat the second Doppleganger',
        group: 'side',
        locationId: 'reverse-caverns',
        glance: {
            way: 'At the top of the Reverse Caverns’ long shaft, take the upper of the two doors on the left.',
            win: 'Crouch near him so he leaps at you, block it, then strike as he lands.',
        },
    },
    {
        eventIndex: 21,
        id: 'boss_galamoth',
        flagId: 'ta_21',
        title: 'Defeat Galamoth',
        group: 'side',
        locationId: 'floating-catacombs',
        glance: {
            way: 'In the Floating Catacombs go left, up through the big cave, then right along the upper level past the tall room.',
            win: 'Fly to the ledge behind his head and strike there.',
        },
    },
];

export const SOTN_FAMILIAR_NAMES: Readonly<Record<number, string>> = {
    0: 'None',
    1: 'Bat Familiar',
    2: 'Ghost Familiar',
    3: 'Faerie Familiar',
    4: 'Demon Familiar',
    5: 'Sword Familiar',
    6: 'Sprite Familiar',
    7: 'Nosedevil Familiar',
};

/** a familiar the US build has, by its `statsFamiliars` row (`FAM_STATS_*`), shown once its card is held (`dra/menu.c`) */
export interface SotnFamiliar {
    readonly id: 'bat' | 'ghost' | 'faerie' | 'demon' | 'sword';
    readonly label: string;
    readonly statsIndex: number;
    readonly cardRelicId: string;
}

/* the Japanese build's Yousei and Nose Demon (rows 5 and 6) have no card in the US build */
export const SOTN_FAMILIARS: readonly SotnFamiliar[] = [
    { id: 'bat', label: 'Bat', statsIndex: 0, cardRelicId: 'relic_bat_card' },
    { id: 'ghost', label: 'Ghost', statsIndex: 1, cardRelicId: 'relic_ghost_card' },
    { id: 'faerie', label: 'Faerie', statsIndex: 2, cardRelicId: 'relic_faerie_card' },
    { id: 'demon', label: 'Demon', statsIndex: 3, cardRelicId: 'relic_demon_card' },
    { id: 'sword', label: 'Sword', statsIndex: 4, cardRelicId: 'relic_sword_card' },
];

export const familiarLevelCounter = (f: SotnFamiliar): string => `familiar_${f.id}_level`;
export const familiarExpCounter = (f: SotnFamiliar): string => `familiar_${f.id}_exp`;

/*
 * A boss whose fight the game marks begun: every `boss_` milestone. The decomp's
 * `TimeAttackController(.., TIMEATTACK_SET_VISITED)` calls name all but three, whose overlays
 * aren't decompiled yet (Minotaur & Werewolf `bo2`, Cerberus `bo7`, Galamoth `rbo8`); the shared
 * saves set those three's bits alongside their records (SOTN-27)
 */
export const hasMetStep = (ms: SotnMilestoneSpec): boolean => ms.id.startsWith('boss_');
export const metFlagId = (ms: SotnMilestoneSpec): string => `${ms.flagId}_met`;
export const SOTN_MET_EVENTS_NOT_DECOMPILED: readonly number[] = [4, 13, 21];
