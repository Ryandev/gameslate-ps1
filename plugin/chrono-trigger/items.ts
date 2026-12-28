/*
 * Recruited Time Travelers, Key Items & Quest Relics, Triple-Tech Elemental Rocks, 26 Main Story
 * Chapters, and 8 endgame side quests for Chrono Trigger (`SLUS-01363`).
 *
 * All item IDs (`0x01..0xE3`), roster bitmasks (`0x800209AF`), storyline thresholds (`0x80010000`),
 * chapters' first steps, and endgame quest bits (`0x8001003A..0x800101ED`) match the
 * retail US PlayStation binary (`GAME1/K_NEW3.BIN`, `GAME2/MC_WRITE.BIN`, `ROM.BIN`).
 */

import type { EntryFactSpec } from '../entry-facts.js';
import { CT_RAM } from './addresses.js';

export interface CtCharacterSpec extends EntryFactSpec {
    readonly id: string;
    readonly charIndex: number; // 0..6
    readonly recruitMask: number; // MSB-first in 0x800209AF: 0x80 >> charIndex
    readonly label: string;
    readonly era: string;
    readonly element: string;
    readonly iconId: string;
    readonly summary: string;
    readonly locationId: string;
}

export interface CtKeyItemSpec extends EntryFactSpec {
    readonly id: string;
    readonly itemId: number; // GAME1/K_NEW3.BIN @ 0x12400 + itemId * 11
    /** the same thing under another item id (the Masamune as a key item, then as Frog's sword) */
    readonly alsoItemIds?: readonly number[];
    /**
     * What shows it was found though the story has used it up since: the item it became or was
     * traded for, a quest it was needed for, the chapter after it was spent, or the bit its room's
     * script sets as it changes hands: a byte from the storyline step on, and a mask (CT-23)
     */
    readonly usedUp?:
        | { readonly madeInto: string }
        | { readonly quest: string }
        | { readonly chapter: number }
        | { readonly scriptByte: number; readonly mask: number };
    readonly label: string;
    /** byte 0 of its K_NEW3.BIN name: the menu's type glyph drawn before the name */
    readonly menuGlyph: number;
    readonly iconId: string;
    readonly summary: string;
    readonly locationId?: string;
}

export interface CtChapterSpec {
    readonly id: string;
    readonly chapterIndex: number; // 0..25
    readonly startStoryline: number; // the storyline step (`0x80010000`) it starts at
    readonly fallbackTitle: string;
    readonly section: 'act1_time_gates' | 'act2_magus_war' | 'act3_zeal_antiquity' | 'act4_endgame';
    readonly locationId: string;
}

export interface CtSideQuestSpec {
    readonly id: string;
    readonly flagKey: string;
    readonly ramVa: number;
    readonly bitMask: number;
    readonly title: string;
    readonly locationId: string;
    readonly rewardSummary: string;
}

/*
 * The menu's type glyph (byte 0 of an item's K_NEW3.BIN name) to the FONT8 icon drawn for it. The
 * kinds follow the item ranges that carry each byte: 0x20 Crono's swords (Wood Sword, Rainbow),
 * 0x24 Frog's (Masamune), 0x29 the accessories (Hero Medal), 0xD8 the items from Tonic on, key
 * items included. `addresses.test.ts` reads every tracked item's byte off the player's disc.
 */
export const CT_MENU_GLYPH_ICONS: ReadonlyMap<number, string> = new Map([
    [0x20, 'ct_icon_katana'],
    [0x24, 'ct_icon_broadsword'],
    [0x29, 'ct_icon_accessory'],
    [0xd8, 'ct_icon_consumable'],
]);

export const CT_CHARACTERS: readonly CtCharacterSpec[] = [
    {
        id: 'char_crono',
        charIndex: 0,
        recruitMask: 0x80,
        label: 'Crono',
        era: '1000 A.D.',
        element: 'Lightning',
        iconId: 'ct_char_crono',
        where: "Crono's House in Truce (1000 A.D.)",
        summary: 'Katana wielder and Lightning caster whose Luminaire clears entire battlefields.',
        locationId: 'cronos-house',
    },
    {
        id: 'char_marle',
        charIndex: 1,
        recruitMask: 0x40,
        label: 'Marle',
        era: '1000 A.D.',
        element: 'Ice / Water',
        iconId: 'ct_char_marle',
        where: 'Leene Square Bell Plaza (1000 A.D.)',
        summary: 'Crossbow sharpshooter and Ice/Water healer with Haste, Cure II, Arise, and Antipode combo techs with Lucca.',
        locationId: 'leene-square',
    },
    {
        id: 'char_lucca',
        charIndex: 2,
        recruitMask: 0x20,
        label: 'Lucca',
        era: '1000 A.D.',
        element: 'Fire',
        iconId: 'ct_char_lucca',
        where: 'Truce Canyon / Guardia Castle Prison escape (1000 A.D.)',
        summary: 'Genius inventor of the Telepod and Gate Key. High-Magic Fire caster armed with guns, Flare, Protect, and the Taban Vest/Suit.',
        locationId: 'luccas-house',
    },
    {
        id: 'char_robo',
        charIndex: 3,
        recruitMask: 0x10,
        label: 'Robo',
        era: '2300 A.D.',
        element: 'Shadow / Laser (Non-Elemental)',
        iconId: 'ct_char_robo',
        where: 'Repaired by Lucca inside Proto Dome (2300 A.D.)',
        summary: 'Unit R-66Y Prometheus. Combines heavy physical Rocket/Uzzi Punch damage, Laser Spin/Shock shadow beams, and party-wide Heal Beam.',
        locationId: 'lab32-proto-dome',
    },
    {
        id: 'char_frog',
        charIndex: 4,
        recruitMask: 0x08,
        label: 'Frog',
        era: '600 A.D.',
        element: 'Water',
        iconId: 'ct_char_frog',
        where: "Manoria Cathedral (600 A.D.), permanently rejoining at Cursed Woods with the reforged Masamune",
        summary: 'Knight of 600 A.D. Wields the legendary Masamune against fiends and Magus alongside Water magic, Heal, Leap Slash, and Frog Squash.',
        locationId: 'cursed-woods',
    },
    {
        id: 'char_ayla',
        charIndex: 5,
        recruitMask: 0x04,
        label: 'Ayla',
        era: '65,000,000 B.C.',
        element: 'Physical (Unarmed)',
        iconId: 'ct_char_ayla',
        where: 'Ioka Village Feast & Reptite Lair (65,000,000 B.C.)',
        summary: 'Chief of Ioka Tribe. Fights unarmed with automatically scaling Iron/Bronze Fist criticals, Charm item stealing, Kiss healing, and Triple Kick.',
        locationId: 'ioka-prehistory',
    },
    {
        id: 'char_magus',
        charIndex: 6,
        recruitMask: 0x02,
        label: 'Magus',
        era: '12,000 B.C. / 600 A.D.',
        element: 'Shadow (All Elements)',
        iconId: 'ct_char_magus',
        where: 'North Cape (12,000 B.C.) — decline to duel him',
        summary: 'Scythe master commanding Lightning 2, Ice 2, Fire 2, Dark Bomb, Dark Matter, and Black Hole/Eternal Darkness rock Triple Techs.',
        locationId: 'last-village',
    },
];

export const CT_KEY_ITEMS: readonly CtKeyItemSpec[] = [
    {
        id: 'item_pendant',
        itemId: 0xd6,
        menuGlyph: 0xd8,
        label: 'Pendant',
        iconId: 'ct_icon_consumable',
        where: 'Dropped by Marle at Leene Square; charged by the Mammon Machine in Zeal Palace (12,000 B.C.)',
        summary: 'Marle’s heirloom. Once charged in Zeal, unseals glowing Mysterious Chests and doors across 600 A.D., 1000 A.D., and 2300 A.D.',
        locationId: 'leene-square',
    },
    {
        id: 'item_gate_key',
        itemId: 0xd7,
        menuGlyph: 0xd8,
        label: 'Gate Key',
        iconId: 'ct_icon_consumable',
        where: 'Built by Lucca at Truce Canyon after rescuing Queen Leene in 600 A.D.',
        summary: 'Stabilizes and opens dormant Time Gates across every era. Stolen briefly by Azala’s Reptites in 65,000,000 B.C. Forest Maze.',
        locationId: 'truce-canyon',
    },
    {
        id: 'item_c_trigger',
        usedUp: { quest: 'questCronoRevived' },
        itemId: 0xd9,
        menuGlyph: 0xd8,
        label: 'C. Trigger (Time Egg)',
        iconId: 'ct_icon_consumable',
        where: 'Given by Gaspar at The End of Time once the Wings of Time are unlocked',
        summary: 'Gaspar’s Time Egg. Take it to the top of Death Peak.',
        locationId: 'end-of-time',
    },
    {
        id: 'item_clone',
        usedUp: { quest: 'questCronoRevived' },
        itemId: 0xe2,
        menuGlyph: 0xd8,
        label: 'Clone',
        iconId: 'ct_icon_consumable',
        where: "Won from Bekkler's mimic game inside the Tent of Horrors at Leene Square",
        summary: 'A lifelike copy of Crono.',
        locationId: 'leene-square',
    },
    {
        id: 'item_bent_sword',
        usedUp: { madeInto: 'item_masamune' },
        itemId: 0x50,
        menuGlyph: 0x24,
        label: 'Bent Sword',
        iconId: 'ct_icon_broadsword',
        where: 'Guarded by Masa & Mune at the summit of Denadoro Mountains (600 A.D.)',
        summary: 'Shattered blade half of Cyrus’s Masamune. Bring it with the Bent Hilt and Prehistoric Dreamstone to Melchior.',
        locationId: 'denadoro-mts',
    },
    {
        id: 'item_bent_hilt',
        usedUp: { madeInto: 'item_masamune' },
        itemId: 0x51,
        menuGlyph: 0x24,
        label: 'Bent Hilt',
        iconId: 'ct_icon_broadsword',
        where: "Kept inside Frog's chest in Cursed Woods",
        needs: ['item_hero_medal'],
        summary: 'Hilt half of the broken Masamune, inscribed with Melchior’s name.',
        locationId: 'cursed-woods',
    },
    {
        id: 'item_dreamstone',
        usedUp: { madeInto: 'item_masamune' },
        itemId: 0xdc,
        menuGlyph: 0xd8,
        label: 'Dreamstone',
        iconId: 'ct_icon_consumable',
        where: 'Awarded by Ayla for out-drinking her at the Ioka Village Soup Feast (65,000,000 B.C.)',
        summary: 'Crimson prehistoric mineral extinct in modern eras; required by Melchior to reforge the Masamune and later craft the Ruby Knife.',
        locationId: 'ioka-prehistory',
    },
    {
        id: 'item_hero_medal',
        itemId: 0xb3,
        menuGlyph: 0x29,
        label: 'Hero Medal',
        iconId: 'ct_icon_accessory',
        where: "Handed over by Tata at Tata's House in Porre / Dorino (600 A.D.) after Denadoro Mountains",
        summary: 'Cyrus’s Knight Captain badge. Proves your resolve to Frog and raises Masamune critical-hit rate when equipped.',
        locationId: 'zenan-dorino-600',
    },
    {
        id: 'item_masamune',
        usedUp: { madeInto: 'item_masamune_2' },
        itemId: 0x3d,
        alsoItemIds: [0x52],
        menuGlyph: 0x24,
        label: 'Masamune',
        iconId: 'ct_icon_broadsword',
        where: "Reforged by Melchior & Lucca at Melchior's Hut (1000 A.D.), then taken to Frog at Cursed Woods (600 A.D.)",
        needs: ['item_bent_sword', 'item_bent_hilt', 'item_dreamstone'],
        summary: 'Legendary broadsword of Masa & Mune. A key item until Frog takes it at Cursed Woods to cleave the Magic Cave cliff, then his sword, which lowers Magus’s Magic Defense in battle.',
        locationId: 'medina-village',
    },
    {
        id: 'item_masamune_2',
        itemId: 0x42,
        menuGlyph: 0x24,
        label: 'Masamune II (Awakened)',
        iconId: 'ct_icon_broadsword',
        where: "Laid to rest Cyrus's Ghost at Northern Ruins (600 A.D. / 1000 A.D.)",
        summary: 'True form of Frog’s Masamune, unlocked with extra power against magic and fiend enemies once Cyrus finds peace.',
        locationId: 'northern-ruins',
    },
    {
        id: 'item_ruby_knife',
        usedUp: { chapter: 22 },
        itemId: 0xe0,
        menuGlyph: 0xd8,
        label: 'Ruby Knife',
        iconId: 'ct_icon_consumable',
        where: 'Crafted by Melchior on the Mountain of Woe / Terra Cave (12,000 B.C.)',
        needs: ['item_dreamstone'],
        summary: 'Dreamstone dagger capable of disrupting the Mammon Machine inside the Ocean Palace, transforming into the Masamune across time.',
        locationId: 'ocean-palace',
    },
    {
        id: 'item_tomas_pop',
        /* set as Toma gives it (room 0x0BC) */
        usedUp: { scriptByte: 0x1a0, mask: 0x02 },
        itemId: 0xe3,
        menuGlyph: 0xd8,
        label: "Toma's Pop",
        iconId: 'ct_icon_consumable',
        where: 'Given by Toma the explorer inside Choras Cafe (600 A.D.)',
        summary: 'Pour on Toma’s Grave at West Cape (1000 A.D.) so Toma’s spirit pinpoints the Giant’s Claw cavern in 600 A.D.',
        locationId: 'choras-1000',
    },
    {
        id: 'item_prism_shard',
        itemId: 0xd8,
        menuGlyph: 0xd8,
        label: 'PrismShard',
        iconId: 'ct_icon_consumable',
        where: 'Chipped from the Rainbow Shell inside Guardia Castle Basement (1000 A.D.)',
        needsText: 'Giant’s Claw cleared',
        summary: 'Iridescent shard proving Chancellor Yakra XIII’s plot at King Guardia XXXIII’s Trial and enabling Melchior to forge the Rainbow.',
        locationId: 'guardia-castle-1000',
    },
    {
        id: 'item_moon_stone',
        /* set as Son of Sun gives it (room 0x0FB) */
        usedUp: { scriptByte: 0x13a, mask: 0x02 },
        itemId: 0xde,
        menuGlyph: 0xd8,
        label: 'Moon Stone',
        iconId: 'ct_icon_consumable',
        where: 'Dropped by Son of Sun inside the Sun Palace (2300 A.D.)',
        summary: 'Faded solar stone. Leave it inside the Prehistoric Sun Keep (65,000,000 B.C.) to charge across 65 million years.',
        locationId: 'sun-palace',
    },
    {
        id: 'item_sun_stone',
        itemId: 0xdf,
        menuGlyph: 0xd8,
        label: 'Sun Stone',
        iconId: 'ct_icon_consumable',
        where: 'Sun Keep (2300 A.D.)',
        needsText: 'The stolen Moon Stone taken back from Porre Mayor’s Manor (1000 A.D.)',
        needs: ['item_moon_stone'],
        summary: 'Fully charged stone of pure sunlight; Lucca crafts the Wondershot & Sun Shades while Melchior forges Crono’s Rainbow.',
        locationId: 'sun-palace',
    },
    {
        id: 'item_rainbow',
        itemId: 0x55,
        menuGlyph: 0x20,
        label: 'Rainbow',
        iconId: 'ct_icon_katana',
        where: 'Forged by Melchior in Guardia Castle Basement (1000 A.D.)',
        needs: ['item_sun_stone'],
        needsText: 'The Rainbow Shell',
        summary: 'Crono’s ultimate high-critical katana.',
        locationId: 'guardia-castle-1000',
    },
    {
        id: 'item_seed',
        usedUp: { madeInto: 'item_bike_key' },
        itemId: 0xd4,
        menuGlyph: 0xd8,
        label: 'Seed',
        iconId: 'ct_icon_consumable',
        where: 'Found in the cold storage vault beneath Arris Dome after defeating Guardian (2300 A.D.)',
        summary: 'Last surviving sprout in 2300 A.D.; gives Doan’s survivors hope and earns you the Bike Key for Lab 32.',
        locationId: 'arris-dome',
    },
    {
        id: 'item_bike_key',
        itemId: 0xd5,
        menuGlyph: 0xd8,
        label: 'Bike Key',
        iconId: 'ct_icon_consumable',
        where: 'Given by Doan at Arris Dome (2300 A.D.)',
        needs: ['item_seed'],
        summary: 'Ignites the Jetbike in Lab 32 to race Johnny across the ruined highway to Proto Dome.',
        locationId: 'lab32-proto-dome',
    },
    {
        id: 'item_race_log',
        itemId: 0xdd,
        menuGlyph: 0xd8,
        label: 'Race Log',
        iconId: 'ct_icon_consumable',
        where: 'Optional Lab 32 score tracker robot (2300 A.D.)',
        summary: 'Records high-speed Jetbike race scores against Johnny in Lab 32 for Ether/Tab prizes.',
        locationId: 'lab32-proto-dome',
    },
    {
        id: 'item_jerky',
        /* set as Porre's Elder's wife takes it (room 0x09A); the Chef's, spent at the bridge, isn't this one */
        usedUp: { scriptByte: 0x1d2, mask: 0x04 },
        itemId: 0xdb,
        menuGlyph: 0xd8,
        label: 'Jerky',
        iconId: 'ct_icon_consumable',
        where: 'Purchased at Snail Stop in Porre (1000 A.D.) or received from Guardia Castle Chef (1000 A.D.)',
        summary: 'Give freely to the Mayor’s wife in Porre (600 A.D.) so her descendants become generous and return the stolen Moon Stone in 1000 A.D.',
        locationId: 'porre-1000',
    },
    {
        id: 'item_tools',
        /* set as the carpenter's wife lends them (room 0x03D) */
        usedUp: { scriptByte: 0x19e, mask: 0x80 },
        itemId: 0xda,
        menuGlyph: 0xd8,
        label: 'Tools',
        iconId: 'ct_icon_consumable',
        where: 'Borrowed from the carpenter’s wife in Choras Residence (1000 A.D.)',
        summary: 'Deliver to the carpenter inside Choras Cafe (600 A.D.) so his crew repairs the Northern Ruins.',
        locationId: 'choras-1000',
    },
    {
        id: 'item_yakra_key',
        itemId: 0xe1,
        menuGlyph: 0xd8,
        label: 'Yakra Key',
        iconId: 'ct_icon_consumable',
        where: 'Dropped by Yakra XIII after the Rainbow Shell Trial in Guardia Castle (1000 A.D.)',
        summary: 'Unlocks the chest in Guardia Castle Courtroom tower holding the real Chancellor.',
        locationId: 'guardia-castle-1000',
    },
];

export const CT_ELEMENTAL_ROCKS: readonly CtKeyItemSpec[] = [
    {
        id: 'rock_black',
        itemId: 0xae,
        menuGlyph: 0x29,
        label: 'Black Rock',
        iconId: 'ct_icon_accessory',
        where: 'Secret Nu scratch-point door inside Kajar (12,000 B.C.)',
        summary: 'Enables Dark Eternal (`Marle + Lucca + Magus`).',
        locationId: 'zeal-palace',
    },
    {
        id: 'rock_blue',
        itemId: 0xaf,
        menuGlyph: 0x29,
        label: 'Blue Rock',
        iconId: 'ct_icon_accessory',
        where: "Giant's Claw cavern chest (600 A.D.)",
        summary: 'Enables Omega Flare (`Lucca + Robo + Magus`).',
        locationId: 'giants-claw',
    },
    {
        id: 'rock_silver',
        itemId: 0xb0,
        menuGlyph: 0x29,
        label: 'SilverRock',
        iconId: 'ct_icon_accessory',
        where: 'Gift from the Nu in Laruba Ruins (65,000,000 B.C.) during the endgame',
        summary: 'Enables Spin Strike (`Robo + Frog + Ayla`).',
        locationId: 'ioka-prehistory',
    },
    {
        id: 'rock_white',
        itemId: 0xb1,
        menuGlyph: 0x29,
        label: 'White Rock',
        iconId: 'ct_icon_accessory',
        where: 'Dropped by Krawlie inside the Black Omen (any era)',
        summary: 'Enables Poyozo Dance (`Marle + Lucca + Ayla`).',
        locationId: 'black-omen',
    },
    {
        id: 'rock_gold',
        itemId: 0xb2,
        menuGlyph: 0x29,
        label: 'Gold Rock',
        iconId: 'ct_icon_accessory',
        where: 'Catch four thrown rocks from Masa & Mune in Denadoro Mountains (600 A.D.)',
        needsText: 'Frog leading the party',
        summary: 'Enables Grand Dream (`Marle + Robo + Frog`).',
        locationId: 'denadoro-mts',
    },
];

/**
 * The 26 chapters a save file is titled with. The game keeps no chapter number: its save writer
 * (`GAME2/MC_WRITE.BIN`) takes the last chapter whose storyline step has been reached, from a
 * table of the steps below (`addresses.test.ts` checks them against the disc). Generic milestone
 * summaries live here; the titles are extracted locally from the same file via the `chapters`
 * `labels` asset (`data-licensing.md`).
 */
export const CT_MAIN_CHAPTERS: readonly CtChapterSpec[] = [
    { id: 'chapter_00', chapterIndex: 0, startStoryline: 0x00, fallbackTitle: 'Chapter 1', section: 'act1_time_gates', locationId: 'leene-square' },
    { id: 'chapter_01', chapterIndex: 1, startStoryline: 0x0c, fallbackTitle: 'Chapter 2', section: 'act1_time_gates', locationId: 'guardia-castle-600' },
    { id: 'chapter_02', chapterIndex: 2, startStoryline: 0x10, fallbackTitle: 'Chapter 3', section: 'act1_time_gates', locationId: 'cathedral' },
    { id: 'chapter_03', chapterIndex: 3, startStoryline: 0x27, fallbackTitle: 'Chapter 4', section: 'act1_time_gates', locationId: 'truce-canyon' },
    { id: 'chapter_04', chapterIndex: 4, startStoryline: 0x2d, fallbackTitle: 'Chapter 5', section: 'act1_time_gates', locationId: 'guardia-castle-1000' },
    { id: 'chapter_05', chapterIndex: 5, startStoryline: 0x33, fallbackTitle: 'Chapter 6', section: 'act1_time_gates', locationId: 'arris-dome' },
    { id: 'chapter_06', chapterIndex: 6, startStoryline: 0x3c, fallbackTitle: 'Chapter 7', section: 'act1_time_gates', locationId: 'factory-ruins' },
    { id: 'chapter_07', chapterIndex: 7, startStoryline: 0x49, fallbackTitle: 'Chapter 8', section: 'act1_time_gates', locationId: 'end-of-time' },
    { id: 'chapter_08', chapterIndex: 8, startStoryline: 0x4e, fallbackTitle: 'Chapter 9', section: 'act2_magus_war', locationId: 'heckran-cave' },
    { id: 'chapter_09', chapterIndex: 9, startStoryline: 0x54, fallbackTitle: 'Chapter 10', section: 'act2_magus_war', locationId: 'zenan-dorino-600' },
    { id: 'chapter_10', chapterIndex: 10, startStoryline: 0x5d, fallbackTitle: 'Chapter 11', section: 'act2_magus_war', locationId: 'denadoro-mts' },
    { id: 'chapter_11', chapterIndex: 11, startStoryline: 0x6c, fallbackTitle: 'Chapter 12', section: 'act2_magus_war', locationId: 'ioka-prehistory' },
    { id: 'chapter_12', chapterIndex: 12, startStoryline: 0x78, fallbackTitle: 'Chapter 13', section: 'act2_magus_war', locationId: 'reptite-lair' },
    { id: 'chapter_13', chapterIndex: 13, startStoryline: 0x7e, fallbackTitle: 'Chapter 14', section: 'act2_magus_war', locationId: 'cursed-woods' },
    { id: 'chapter_14', chapterIndex: 14, startStoryline: 0x88, fallbackTitle: 'Chapter 15', section: 'act2_magus_war', locationId: 'magus-castle' },
    { id: 'chapter_15', chapterIndex: 15, startStoryline: 0x8d, fallbackTitle: 'Chapter 16', section: 'act2_magus_war', locationId: 'ioka-prehistory' },
    { id: 'chapter_16', chapterIndex: 16, startStoryline: 0x93, fallbackTitle: 'Chapter 17', section: 'act2_magus_war', locationId: 'tyrano-lair' },
    { id: 'chapter_17', chapterIndex: 17, startStoryline: 0x9f, fallbackTitle: 'Chapter 18', section: 'act3_zeal_antiquity', locationId: 'zeal-palace' },
    { id: 'chapter_18', chapterIndex: 18, startStoryline: 0xab, fallbackTitle: 'Chapter 19', section: 'act3_zeal_antiquity', locationId: 'keepers-dome-death-peak' },
    { id: 'chapter_19', chapterIndex: 19, startStoryline: 0xb1, fallbackTitle: 'Chapter 20', section: 'act3_zeal_antiquity', locationId: 'mountain-of-woe' },
    { id: 'chapter_20', chapterIndex: 20, startStoryline: 0xba, fallbackTitle: 'Chapter 21', section: 'act3_zeal_antiquity', locationId: 'zeal-palace' },
    { id: 'chapter_21', chapterIndex: 21, startStoryline: 0xbd, fallbackTitle: 'Chapter 22', section: 'act3_zeal_antiquity', locationId: 'ocean-palace' },
    { id: 'chapter_22', chapterIndex: 22, startStoryline: 0xcf, fallbackTitle: 'Chapter 23', section: 'act3_zeal_antiquity', locationId: 'blackbird' },
    { id: 'chapter_23', chapterIndex: 23, startStoryline: 0xd3, fallbackTitle: 'Chapter 24', section: 'act4_endgame', locationId: 'keepers-dome-death-peak' },
    { id: 'chapter_24', chapterIndex: 24, startStoryline: 0xd5, fallbackTitle: 'Chapter 25', section: 'act4_endgame', locationId: 'end-of-time' },
    { id: 'chapter_25', chapterIndex: 25, startStoryline: 0xd6, fallbackTitle: 'Chapter 26', section: 'act4_endgame', locationId: 'lavos' },
];

/** The chapter a save made at this storyline step is titled with, as the save writer picks it. */
export function ctChapterForStoryline(storyline: number): number {
    return CT_MAIN_CHAPTERS.reduce(
        (chapter, c) => (storyline >= c.startStoryline ? c.chapterIndex : chapter),
        0,
    );
}

export const CT_ENDGAME_QUESTS: readonly CtSideQuestSpec[] = [
    {
        id: 'side_crono_revival',
        flagKey: 'questCronoRevived',
        ramVa: CT_RAM.questCronoRevivalAddr,
        bitMask: 0x40,
        title: 'Hatch the Time Egg atop Death Peak',
        locationId: 'keepers-dome-death-peak',
        rewardSummary: 'Climb Death Peak with the Time Egg (C. Trigger) and the Clone, sheltering behind the Poyozo trees from the wind.',
    },
    {
        id: 'side_ozzies_fort',
        flagKey: 'questOzziesFort',
        ramVa: CT_RAM.questOzziesFortAddr,
        bitMask: 0x80,
        title: 'Beat Ozzie, Flea & Slash in Their Fort (600 A.D.)',
        locationId: 'ozzies-fort',
        rewardSummary: 'Unlocks Magus’s ultimate gear (DoomSickle, Gloom Helm, Gloom Cape) inside a secret wall chamber.',
    },
    {
        id: 'side_fionas_forest',
        flagKey: 'questFionasForest',
        ramVa: CT_RAM.questFionasForestAddr,
        bitMask: 0x02,
        title: 'Bring Back Fiona’s Forest',
        locationId: 'sunken-desert',
        rewardSummary: 'Restores Fiona’s lush forest in 1000 A.D., unlocks Lucca’s campfire memory (L-A-R-A), and grants GreenDream.',
    },
    {
        id: 'side_sun_stone',
        flagKey: 'questSunStone',
        ramVa: CT_RAM.questSunStoneAddr,
        bitMask: 0x40,
        title: 'Win the Dark Stone in the Sun Palace & Charge It',
        locationId: 'sun-palace',
        rewardSummary: 'Charges the Moon Stone into the Sun Stone for Lucca’s Wondershot, Sun Shades, and Crono’s Rainbow.',
    },
    {
        id: 'side_rainbow_shell',
        flagKey: 'questRainbowShell',
        ramVa: CT_RAM.questRainbowShellAddr,
        bitMask: 0x40,
        title: 'Find the Many-Coloured Shell & Help the King',
        locationId: 'giants-claw',
        rewardSummary: 'Defeats Rust Tyrano & Yakra XIII, yielding Prism Dresses or a Prism Helm, PrismSpecs and Crono’s Rainbow.',
    },
    {
        id: 'side_geno_dome',
        flagKey: 'questGenoDome',
        ramVa: CT_RAM.questGenoDomeAddr,
        bitMask: 0x10,
        title: 'Shut Down the Robots’ Factory (2300 A.D.)',
        locationId: 'geno-dome',
        rewardSummary: 'Permanently boosts Robo’s Speed and Magic Defense, and awards Robo’s Tera Arm & Crisis Arm.',
    },
    {
        id: 'side_northern_ruins',
        flagKey: 'questNorthernRuins',
        ramVa: CT_RAM.questNorthernRuinsAddr,
        bitMask: 0x40,
        title: 'Mend the Northern Ruins & Lay Cyrus to Rest',
        locationId: 'northern-ruins',
        rewardSummary: 'Lays Cyrus’s Ghost to rest, upgrades Frog’s Masamune to Masamune II, and unlocks Nova Armor, Moon Armor, Valkerye & Shiva Edge.',
    },
    {
        id: 'side_black_omen',
        flagKey: 'questBlackOmen',
        ramVa: CT_RAM.questBlackOmenAddr,
        bitMask: 0x80,
        title: 'Climb the Fortress in the Sky & Face Queen Zeal',
        locationId: 'black-omen',
        rewardSummary: 'Can be cleared in 1000 A.D., 600 A.D., then 12,000 B.C., charming Prism Dresses & Prism Helms each time, before facing Lavos.',
    },
];

/** Every item id a tracked item is held under: the Masamune has two. */
export const ctItemIdsOf = (k: CtKeyItemSpec): readonly number[] => [k.itemId, ...(k.alsoItemIds ?? [])];

export const CT_TRACKED_ITEM_BY_RAW_ID: ReadonlyMap<number, string> = new Map(
    [...CT_KEY_ITEMS, ...CT_ELEMENTAL_ROCKS].flatMap(k => ctItemIdsOf(k).map(i => [i, k.id] as const)),
);
