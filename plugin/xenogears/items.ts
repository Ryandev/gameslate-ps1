/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

/*
 * Xenogears (US SLUS-00664 / SLUS-00669) catalogue metadata:
 * - 9 playable heroes (covering all 11 `sGameState` character slots `0..10`, including Sword Citan
 *   slot 9 and Adult Emeralda slot 10)
 * - 15 playable Gears & Omnigears (`sGameState` Gear slots `0..15` / `16`)
 * - 33 Key Items (`Dir 0x11 File 5 sub[22]` IDs `0x4C..0x6C`)
 * - 16 Signature Rare Accessories & Ultimate Gear Parts (`cat 2` & `cat 4`)
 * - 68 Main Story Chapters (`storyProgress = 0..353` matching `Dir 0x11 File 1` runs `0..67`)
 * - 6 Major Side Quests
 */

import type { EntryFactSpec } from '../entry-facts.js';

export interface XgHeroSpec extends EntryFactSpec {
    readonly id: string;
    readonly label: string;
    readonly slots: readonly number[];
    readonly iconId: string;
    readonly homeland: string;
    readonly defaultGear: string;
    readonly locationId: string;
    readonly summary: string;
}

export const XG_HEROES: readonly XgHeroSpec[] = [
    {
        id: 'char_fei',
        label: 'Fei Fong Wong',
        slots: [0],
        iconId: 'icon_fei',
        homeland: 'Lahan Village',
        defaultGear: 'Weltall → Weltall-2 → Xenogears',
        locationId: 'lahan-village',
        where: 'Starts in his painting studio in Lahan Village at the beginning of Disc 1.',
        summary:
            'Martial artist of Lahan and Contact of the Zohar Modifier. Chains rapid 6- and 7-AP Deathblows on foot and pilots Weltall, Weltall-2 (with System Id), and the awakened Xenogears.',
    },
    {
        id: 'char_elly',
        label: 'Elhaym "Elly" Van Houten',
        slots: [1],
        iconId: 'icon_elly',
        homeland: 'Solaris (Jugend)',
        defaultGear: 'Vierge → Regurus',
        locationId: 'blackmoon-forest',
        where: 'Encountered in Blackmoon Forest during Chapter 6 and joins permanently aboard Thames and Nisan.',
        summary:
            'Gebler lieutenant and Antitype bound to Fei across incarnations. Excels at high-Ether elemental spells on foot and devastating Aerod funnel barrages in Vierge when equipped with EtherDoubler.',
    },
    {
        id: 'char_citan',
        label: 'Citan Uzuki',
        slots: [2, 9],
        iconId: 'icon_citan',
        homeland: 'Solaris (Hyuga Ricdeau)',
        defaultGear: 'Heimdal → Fenrir',
        locationId: 'citans-house',
        where: 'Joins at his mountaintop workshop above Lahan; unseals his katana before entering Solaris on Disc 1.',
        summary:
            'Fastest party tactician and former Guardian Angel of Solaris. Fights barehanded until unsealing his katana (character slot 9), then pilots the Anima-aligned Omnigear Fenrir.',
    },
    {
        id: 'char_bart',
        label: 'Bartholomew Fatima',
        slots: [3],
        iconId: 'icon_bart',
        homeland: 'Aveh Royal Dynasty',
        defaultGear: 'Brigandier → Andvari',
        locationId: 'pirates-lair',
        where: 'Joins after falling into Stalactite Cave beneath the Aveh Desert and returning to his Sand Cruiser Hilda.',
        summary:
            'One-eyed Sand Pirate prince of Aveh and commander of the Yggdrasil. Uses whip Deathblows and Wild Smile accuracy debuffs, upgrading Brigandier into the Omnigear Andvari inside Nisan Mausoleum.',
    },
    {
        id: 'char_billy',
        label: 'Billy Lee Black',
        slots: [4],
        iconId: 'icon_billy',
        homeland: 'Aquvy Ethos',
        defaultGear: 'Renmazuo → El-Renmazuo',
        locationId: 'ethos-orphanage',
        where: "Recruited aboard the Thames and Aquvy Orphanage prior to boarding the Reaper's Ship.",
        summary:
            'Sharpshooting Ethos exorcist who fires physical Handgun, Ether Gun, and heavy Big Gun rounds while offering party-wide Goddess Call speed buffs and white-magic healing.',
    },
    {
        id: 'char_rico',
        label: 'Ricardo "Rico" Banderas',
        slots: [5],
        iconId: 'icon_rico',
        homeland: 'Nortune D-Block',
        defaultGear: 'Stier → El-Stier',
        locationId: 'nortune-kislev',
        where: 'Champion of Nortune D-Block; joins before descending into the Nortune Sewers and Battling Arena.',
        summary:
            'Demi-human grappling powerhouse of Kislev D-Block. Absorbs punishment with unmatched HP and defense and pilots the heavy Omnigear El-Stier.',
    },
    {
        id: 'char_emeralda',
        label: 'Emeralda',
        slots: [6, 10],
        iconId: 'icon_emeralda',
        homeland: 'Zeboim Civilization',
        defaultGear: 'Crescens',
        locationId: 'zeboim-dig-site',
        where: 'Rescued after the Ethos Dig Site / Babel Tower arc; matures into her adult form (slot 10) via the Zeboim Lighthouse side quest on Disc 2.',
        summary:
            'Nanomachine colony created by Kim and Elly in the ancient Zeboim era. Completing the Zeboim Lighthouse side quest permanently boosts her growth curves and Ether multipliers into the strongest caster/striker hybrid in the game.',
    },
    {
        id: 'char_chuchu',
        label: 'Chu-Chu',
        slots: [7],
        iconId: 'icon_chuchu',
        homeland: 'Blackmoon Forest / Shevat',
        defaultGear: 'Giant Chu-Chu',
        locationId: 'shevat',
        where: 'Befriended in Bledavik and joins as a combatant during Achtzehn’s Raid of Shevat.',
        summary:
            'Oki inhabitant who grows to Gear scale without consuming Fuel—able to heal mechanical Gears directly in Gear battles via Forest Dance and scale directly from character stat-boost items.',
    },
    {
        id: 'char_maria',
        label: 'Maria Balthasar',
        slots: [8],
        iconId: 'icon_maria',
        homeland: 'Sky City Shevat',
        defaultGear: 'Seibzehn',
        locationId: 'shevat',
        where: 'Defends Sky City Shevat with Seibzehn during Nikola’s invasion on Disc 1.',
        summary:
            'Young protector of Shevat who commands the towering Gear Seibzehn directly during both foot and Gear battles, unleashing Gravity Cannon and Maria-Beat.',
    },
];

export interface XgGearSpec extends EntryFactSpec {
    readonly id: string;
    readonly label: string;
    readonly gearSlots: readonly number[];
    readonly ownerCharSlots: readonly number[];
    /** Later-tier Gear slots whose presence implies this earlier frame was unlocked. */
    readonly impliedByGearSlots?: readonly number[];
    readonly iconId: string;
    readonly locationId: string;
    readonly summary: string;
}

export const XG_GEARS: readonly XgGearSpec[] = [
    {
        id: 'gear_weltall',
        label: 'Weltall',
        gearSlots: [0],
        ownerCharSlots: [0],
        impliedByGearSlots: [1, 15],
        iconId: 'icon_fei',
        locationId: 'lahan-village',
        where: 'Boarded by Fei during the night raid on Lahan Village (Chapter 4).',
        summary:
            'Fei’s dark-blue combat Gear originally built alongside Lacan/Grahf’s lineage, carrying him across Ignas, Aquvy, Shevat, and Solaris.',
    },
    {
        id: 'gear_weltall_2',
        label: 'Weltall-2',
        gearSlots: [1],
        ownerCharSlots: [0],
        impliedByGearSlots: [15],
        iconId: 'icon_fei',
        locationId: 'tauras-house-mahanon',
        where: 'Rebuilt by Isaac (Balthasar) and Taura Melchior at Taura’s House at the start of Disc 2.',
        summary:
            'Upgraded crimson-shouldered Weltall equipped with controlled System Id mode (on-demand Attack Level 3 Hyper Mode access at a steep Fuel cost) and Thor Wave / Flaming Hell Special Options.',
    },
    {
        id: 'gear_vierge',
        label: 'Vierge',
        gearSlots: [2],
        ownerCharSlots: [1],
        impliedByGearSlots: [10],
        iconId: 'icon_elly',
        locationId: 'blackmoon-forest',
        where: 'Piloted by Elly upon joining the party.',
        summary:
            'High-mobility Solaris commander Gear equipped with rod weaponry and remote Aerod Strike funnels that scale destructively with EtherDoubler and Power Magic.',
    },
    {
        id: 'gear_heimdal',
        label: 'Heimdal',
        gearSlots: [3, 16],
        ownerCharSlots: [2, 9],
        impliedByGearSlots: [11],
        iconId: 'icon_citan',
        locationId: 'dazil-desert',
        where: 'Delivered from Yui via the crane at Citan’s workshop and deployed in the Aveh Desert outside Dazil.',
        summary:
            'Citan’s agile melee Gear; switches from martial arts strikes (slot 3) to high-crit Gear katana combos (slot 16) once Citan unseals his blade.',
    },
    {
        id: 'gear_brigandier',
        label: 'Brigandier',
        gearSlots: [4],
        ownerCharSlots: [3],
        impliedByGearSlots: [12],
        iconId: 'icon_bart',
        locationId: 'stalactite-cave',
        where: 'Piloted by Bart from Stalactite Cave and the Sand Cruiser Hilda.',
        summary:
            'Crimson Aveh Sand Pirate Gear armed with twin heat whips capable of multi-hit mid-range Deathblows.',
    },
    {
        id: 'gear_renmazuo',
        label: 'Renmazuo',
        gearSlots: [5],
        ownerCharSlots: [4],
        impliedByGearSlots: [13],
        iconId: 'icon_billy',
        locationId: 'ethos-orphanage',
        where: "Deployed by Billy aboard the Reaper's Ship in Aquvy.",
        summary:
            'Ethos purification Gear wielding twin revolvers and a cape-concealed Ether cannon; benefits heavily from Ether Ar+ parts alongside Jessie Cannon.',
    },
    {
        id: 'gear_stier',
        label: 'Stier',
        gearSlots: [6],
        ownerCharSlots: [5],
        impliedByGearSlots: [14],
        iconId: 'icon_rico',
        locationId: 'gear-dock-goliath',
        where: 'Claimed by Rico during the Kislev Nortune Battling tournament and Gear Dock Raid.',
        summary:
            'Heavy-armor Kislev Battling champion Gear with massive frame HP and drill/grappling physical power.',
    },
    {
        id: 'gear_chuchu_giant',
        label: 'Giant Chu-Chu',
        gearSlots: [7],
        ownerCharSlots: [7],
        iconId: 'icon_chuchu',
        locationId: 'shevat',
        where: 'Awakened when Shevat lifts Chu-Chu’s physical limiter during Achtzehn’s attack.',
        summary:
            'Fuel-free organic titan whose stats scale directly with character Drive consumables and who can restore allied Gear HP mid-battle.',
    },
    {
        id: 'gear_seibzehn',
        label: 'Seibzehn',
        gearSlots: [8],
        ownerCharSlots: [8],
        iconId: 'icon_maria',
        locationId: 'shevat',
        where: 'Entrusted to Maria by Balthasar and awakened during the Raid of Shevat.',
        summary:
            'Fortress-class Shevat defense Gear built by Nikola and Balthasar, packing Gravity Cannon and Missile Pod heavy artillery.',
    },
    {
        id: 'gear_crescens',
        label: 'Crescens',
        gearSlots: [9],
        ownerCharSlots: [6, 10],
        iconId: 'icon_emeralda',
        locationId: 'babel-tower',
        where: 'Piloted by Emeralda upon joining the Yggdrasil crew.',
        summary:
            'Sleek nanomachine-linked wing Gear with top-tier agility and aerial claw combos.',
    },
    {
        id: 'gear_andvari',
        label: 'El-Andvari',
        gearSlots: [12],
        ownerCharSlots: [3],
        iconId: 'icon_bart',
        locationId: 'ft-jasper',
        where: 'Awakened inside Nisan Mausoleum / Ft. Jasper during Gate 1 when Brigandier aligns with the Dinah Anima Relic.',
        summary:
            'First party Omnigear, forged from the 500-year-old Fatima Anima Relic hidden beneath Nisan Mausoleum.',
    },
    {
        id: 'gear_fenrir',
        label: 'El-Fenrir',
        gearSlots: [11],
        ownerCharSlots: [2, 9],
        iconId: 'icon_citan',
        locationId: 'anima-dungeon-1',
        where: 'Aligned with the Zebulun Anima Relic inside Anima Relic Dungeon 1 on Disc 2.',
        summary:
            'Citan’s blindingly fast sword-wielding Omnigear, pairing elite agility with high-multiplier Hyper Mode katana strikes.',
    },
    {
        id: 'gear_el_renmazuo',
        label: 'El-Renmazuo',
        gearSlots: [13],
        ownerCharSlots: [4],
        iconId: 'icon_billy',
        locationId: 'anima-dungeon-2',
        where: 'Aligned with the Gad Anima Relic inside Anima Relic Dungeon 2 on Disc 2.',
        summary:
            'Billy’s white-winged Omnigear combining rapid firearm multi-hits with high-output Special Options.',
    },
    {
        id: 'gear_el_stier',
        label: 'El-Stier',
        gearSlots: [14],
        ownerCharSlots: [5],
        iconId: 'icon_rico',
        locationId: 'tauras-house-mahanon',
        where: 'Aligned with the Reuben Anima Relic during Disc 2.',
        summary:
            'Rico’s juggernaut Omnigear boasting the highest raw physical frame durability in the hangar.',
    },
    {
        id: 'gear_xenogears',
        label: 'Xenogears',
        gearSlots: [15],
        ownerCharSlots: [0],
        iconId: 'icon_fei',
        locationId: 'snowfield-hideout',
        where: 'Manifested inside Bethlehem / Snowfield when Fei makes contact with the Wave Existence inside the Zohar (Chapter 66).',
        summary:
            'Ultimate Gear powered directly by the Wave Existence, boasting near-guaranteed Hyper Mode activation and unrivaled attack, fuel efficiency, and agility.',
    },
];

export interface XgKeyItemSpec extends EntryFactSpec {
    readonly id: string;
    readonly itemCode: number; // `0x4C..0x6C` in `sGameState` itemIds (`0x8006F65A`)
    readonly label: string;
    readonly locationId: string;
    readonly summary: string;
}

export const XG_KEY_ITEMS: readonly XgKeyItemSpec[] = [
    {
        id: 'key_rps_badge',
        itemCode: 0x4c,
        label: 'RPS Badge',
        locationId: 'lahan-village',
        where: 'Win 5 consecutive rounds of Rock-Paper-Scissors against the RPS Champion in Lahan Village before the night attack.',
        summary:
            'Missable Lahan minigame trophy. Trade all three Lahan Badges (RPS, H&S, Tag) at the Snowfield Hideout on Disc 2 for rare late-game rewards.',
    },
    {
        id: 'key_hs_badge',
        itemCode: 0x4d,
        label: 'H&S Badge',
        locationId: 'bledavik-aveh',
        where: 'Find the Hide-and-Seek boy 5 times across Bledavik during the festival.',
        summary:
            'Second children’s game badge. Needed alongside the RPS Badge and Tag Badge for the Disc 2 Snowfield Hideout badge exchange.',
    },
    {
        id: 'key_tag_badge',
        itemCode: 0x4e,
        label: 'Tag Badge',
        locationId: 'thames-aquvy',
        where: 'Win the game of Tag on the deck of the Thames in Aquvy.',
        summary:
            'Third children’s game badge. Completes the RPS / H&S / Tag Badge trio for the Disc 2 Snowfield Hideout trader.',
    },
    {
        id: 'key_mermaid_tear',
        itemCode: 0x4f,
        label: 'Mermaid Tear',
        locationId: 'lahan-village',
        where: 'Examine the bar barrel / talk to Alice during wedding preparations in Lahan Village, or fish at Bledavik.',
        summary:
            'Keepsake jewel tied to Lahan’s wedding tragedy and tradable later for high-tier equipment.',
    },
    {
        id: 'key_ufo_photo',
        itemCode: 0x50,
        label: 'UFO Photo',
        locationId: 'citans-house',
        where: 'Peer through Citan’s observatory telescope during evening visits above Lahan.',
        summary: 'Curiosity photograph captured from Citan’s hilltop telescope.',
    },
    {
        id: 'key_master_key',
        itemCode: 0x51,
        label: 'Master Key',
        locationId: 'bledavik-aveh',
        where: 'Obtained inside Fatima Castle / Kislev infiltration to unlock sealed security doors.',
        summary: 'Security passkey unlocking restricted military doors.',
    },
    {
        id: 'key_sewer_keys',
        itemCode: 0x52,
        label: 'Sewer Keys',
        locationId: 'nortune-sewers',
        where: 'Found inside Nortune D-Block Sewers while hunting Redrum.',
        summary: 'Unlocks locked sluice gates and maintenance rooms across the Nortune D-Block Sewers.',
    },
    {
        id: 'key_bell_amulet',
        itemCode: 0x53,
        label: 'Bell Amulet',
        locationId: 'nortune-sewers',
        where: 'Recovered in Nortune D-Block Sewers to lure out the sewer monster Redrum.',
        summary: 'Resonant bell charm whose chime draws the murderer-mutant Redrum to the execution chamber.',
    },
    {
        id: 'key_book_1',
        itemCode: 0x54,
        label: 'Book 1',
        locationId: 'shevat',
        where: 'Found during the Shevat secret library / Stepping Stones side puzzle.',
        summary: 'First tome of the three-volume Shevat / Nisan lore collection.',
    },
    {
        id: 'key_book_2',
        itemCode: 0x55,
        label: 'Book 2',
        locationId: 'shevat',
        where: 'Found in Sky City Shevat’s residential chambers.',
        summary: 'Second tome required to unlock the hidden sage room in Sky City Shevat.',
    },
    {
        id: 'key_book_3',
        itemCode: 0x56,
        label: 'Book 3',
        locationId: 'shevat',
        where: 'Retrieved in Sky City Shevat to complete the three-book puzzle.',
        summary:
            'Third tome completing the Book 1–3 set to access Shevat’s secret Chu-Chu Idol / Power Crisis sage chamber.',
    },
    {
        id: 'key_spider',
        itemCode: 0x57,
        label: 'Spider',
        locationId: 'mountain-path',
        where: 'Caught along the trees on Lahan Mountain Path.',
        summary: 'Trade-chain critter collectible from Lahan Mountain Path.',
    },
    {
        id: 'key_bird_egg',
        itemCode: 0x58,
        label: 'Bird Egg',
        locationId: 'mountain-path',
        where: 'Plucked from the cliffside bird’s nest on Lahan Mountain Path (guard against the mother bird!).',
        summary: 'Collectible nest egg from Lahan Mountain Path.',
    },
    {
        id: 'key_dog_food',
        itemCode: 0x59,
        label: 'Dog Food',
        locationId: 'bledavik-aveh',
        where: 'Picked up in Bledavik’s kitchen / street stalls.',
        summary: 'Distracts guard dogs in Bledavik to reach hidden alleyways.',
    },
    {
        id: 'key_gold_nugget',
        itemCode: 0x5a,
        label: 'Gold Nugget',
        locationId: 'nortune-kislev',
        where: 'Found during Kislev prisoner/mining duties or dungeon chests.',
        summary: 'Valuable raw ore exchangeable for G.',
    },
    {
        id: 'key_spider_web',
        itemCode: 0x5b,
        label: 'Spider Web',
        locationId: 'lahan-village',
        where: 'Gathered for the Bledavik fishing rod mini-quest.',
        summary: 'Strong silk line used to string the Bledavik well fishing pole for the Mermaid Tear.',
    },
    {
        id: 'key_m_disk',
        itemCode: 0x5c,
        label: 'M Disk',
        locationId: 'solaris-etrenank',
        where: 'Found inside Solaris / Kislev recording terminals.',
        summary: 'Allows playback of unlocked soundtrack cues at jukebox terminals.',
    },
    {
        id: 'key_chuchu_doll',
        itemCode: 0x5d,
        label: 'Chu-chu Doll',
        locationId: 'bledavik-aveh',
        where: 'Won at the Bledavik Tournament festival carnival tent.',
        summary: 'Festival plush prize from Bledavik’s carnival stalls.',
    },
    {
        id: 'key_tickets',
        itemCode: 0x5e,
        label: 'Tickets',
        locationId: 'solaris-etrenank',
        where: 'Obtained in Etrenank Third-Class worker blocks in Solaris.',
        summary: 'Ration/transit pass inside Solaris Etrenank.',
    },
    {
        id: 'key_chuchu_idol',
        itemCode: 0x5f,
        label: 'Chu-chu Idol',
        locationId: 'shevat',
        where: 'Hidden in Sky City Shevat’s secret sage room.',
        summary: 'Sacred Chu-Chu relic prized by the Chu-Chu tribe in Shevat.',
    },
    {
        id: 'key_cabin_key',
        itemCode: 0x60,
        label: 'Cabin Key',
        locationId: 'ethos-orphanage',
        where: "Dropped aboard the Reaper's Ship in Aquvy.",
        summary: "Unlocks sealed crew cabins aboard the wels-infested Reaper's Ship.",
    },
    {
        id: 'key_kislev_map',
        itemCode: 0x61,
        label: 'Kislev Map',
        locationId: 'nortune-sewers',
        where: 'Found inside Nortune D-Block Sewers.',
        summary: 'Displays a full floor map and player marker while navigating Nortune D-Block Sewers.',
    },
    {
        id: 'key_merkava_map',
        itemCode: 0x62,
        label: 'Merkava Map',
        locationId: 'golgoda-merkava',
        where: 'Found early inside the airborne fortress Merkava on Disc 2.',
        summary: 'Unlocks the in-game dungeon map overlay inside Merkava.',
    },
    {
        id: 'key_shevat_map',
        itemCode: 0x63,
        label: 'Shevat Map',
        locationId: 'shevat',
        where: 'Found inside Sky City Shevat’s emergency shafts.',
        summary: 'Displays the interior shaft layout of Sky City Shevat.',
    },
    {
        id: 'key_rock',
        itemCode: 0x64,
        label: 'Rock',
        locationId: 'shevat',
        where: 'Ordinary stone found while searching for the three Stepping Stones in Shevat.',
        summary: 'Decoy stone discovered alongside the Dawn, Dusk, and Dark Rocks.',
    },
    {
        id: 'key_dawn_rock',
        itemCode: 0x65,
        label: 'Dawn Rock',
        locationId: 'shevat',
        where: 'One of three Stepping Stones hidden in Sky City Shevat.',
        summary:
            'Combine with Dusk Rock and Dark Rock at Shevat’s floating walkway to reach the hidden Chu-Chu sage room.',
    },
    {
        id: 'key_dusk_rock',
        itemCode: 0x66,
        label: 'Dusk Rock',
        locationId: 'shevat',
        where: 'Second Stepping Stone hidden in Sky City Shevat (check the fish fountain / children clues).',
        summary: 'Second of the three Stepping Stones opening Shevat’s floating platform.',
    },
    {
        id: 'key_dark_rock',
        itemCode: 0x67,
        label: 'Dark Rock',
        locationId: 'dazil-desert',
        where: 'Dropped by or traded via Duneman Isle / Sandworm in the Aveh Desert or Shevat questline.',
        summary: 'Final Stepping Stone required to complete the Shevat secret walkway.',
    },
    {
        id: 'key_gold_bullion',
        itemCode: 0x68,
        label: 'Gold Bullion',
        locationId: 'zeboim-dig-site',
        where: 'Looted from ancient Zeboim ruins and late-game vaults.',
        summary: 'High-value gold bar sold to fund costly late-game Gear engines and GNRS50 parts.',
    },
    {
        id: 'key_ivory',
        itemCode: 0x69,
        label: 'Ivory',
        locationId: 'dazil-desert',
        where: 'Rare desert trophy item.',
        summary: 'High-value trade commodity.',
    },
    {
        id: 'key_army_cardkey',
        itemCode: 0x6a,
        label: 'Army Cardkey',
        locationId: 'kislev-border',
        where: 'Confiscated from Gebler/Kislev military officers.',
        summary: 'Opens military bulkhead lifts and supply caches.',
    },
    {
        id: 'key_work_permit',
        itemCode: 0x6b,
        label: 'Work Permit',
        locationId: 'solaris-etrenank',
        where: 'Issued inside Solaris Etrenank’s Third-Class labor sector.',
        summary: 'Grants passage past Solaris Etrenank labor checkpoints.',
    },
    {
        id: 'key_dirty_badge',
        itemCode: 0x6c,
        label: 'Dirty Badge',
        locationId: 'bledavik-aveh',
        where: 'Fished up or traded in Bledavik before polishing.',
        summary: 'Tarnished badge curio from Bledavik.',
    },
];

export interface XgRareEquipSpec extends EntryFactSpec {
    readonly id: string;
    readonly kind: 'char_acc' | 'gear_part';
    readonly code: number;
    readonly label: string;
    readonly locationId: string;
    readonly summary: string;
}

export const XG_RARE_EQUIP: readonly XgRareEquipSpec[] = [
    {
        id: 'acc_speed_shoes',
        kind: 'char_acc',
        code: 124,
        label: 'Speed Shoes',
        locationId: 'babel-tower',
        where: 'Babel Tower chest, Battling Arena prize shop, or Disc 2 Snowfield badge trade.',
        summary:
            'Grants permanent Booster/Haste combat speed on foot—arguably the single strongest turn-economy accessory for character bosses.',
    },
    {
        id: 'acc_ether_doubler',
        kind: 'char_acc',
        code: 126,
        label: 'EtherDoubler',
        locationId: 'nisan-sanctuary',
        where: 'Sold in Nisan Shop on Disc 1 BEFORE Solaris (missable shop stock!) and dropped once late-game.',
        summary:
            'Doubles all Ether damage output at double EP cost—AND boosts Vierge Aerod / Gear Special Option Ether scaling with zero Fuel penalty!',
    },
    {
        id: 'acc_fei_jr_doll',
        kind: 'char_acc',
        code: 135,
        label: 'Fei Jr.Doll',
        locationId: 'snowfield-hideout',
        where: 'Late-game boss / badge-trade miniature doll.',
        summary: 'Reduces EP consumption and enhances character combat attributes.',
    },
    {
        id: 'acc_bart_jr_doll',
        kind: 'char_acc',
        code: 136,
        label: 'Bart Jr.Doll',
        locationId: 'dazil-desert',
        where: 'Rare Duneman Isle / late-game collectible doll.',
        summary: 'Boosts hit accuracy and Deathblow consistency.',
    },
    {
        id: 'acc_billy_jr_doll',
        kind: 'char_acc',
        code: 137,
        label: 'BillyJr.Doll',
        locationId: 'ethos-orphanage',
        where: 'Rare Aquvy / late-game collectible doll.',
        summary: 'Sharpens critical and firearm performance.',
    },
    {
        id: 'acc_elly_jr_doll',
        kind: 'char_acc',
        code: 138,
        label: 'Elly Jr.Doll',
        locationId: 'solaris-etrenank',
        where: 'Rare Solaris / late-game collectible doll.',
        summary: 'Halves EP spell costs for sustained Ether casting.',
    },
    {
        id: 'acc_emer_jr_doll',
        kind: 'char_acc',
        code: 139,
        label: 'Emer Jr.Doll',
        locationId: 'zeboim-dig-site',
        where: 'Zeboim / late-game collectible doll.',
        summary: 'Amplifies Ether power for spellcasters.',
    },
    {
        id: 'acc_mermaid_ring',
        kind: 'char_acc',
        code: 140,
        label: 'Mermaid Ring',
        locationId: 'thames-aquvy',
        where: 'Reward from the Mermaid Tear / Aquvy trade quest.',
        needs: ['key_mermaid_tear'],
        summary: 'Provides elite water/Ether defense and agility.',
    },
    {
        id: 'acc_combo_star',
        kind: 'char_acc',
        code: 141,
        label: 'Combo Star',
        locationId: 'nortune-kislev',
        where: 'Nortune Battling Arena prize counter.',
        summary: 'Raises maximum AP banking for extended multi-Deathblow Combo chains.',
    },
    {
        id: 'acc_momento_chain',
        kind: 'char_acc',
        code: 143,
        label: 'MomentoChain',
        locationId: 'lahan-village',
        where: 'Inherited keepsake necklace.',
        summary: 'Boosts defensive resilience against status ailments.',
    },
    {
        id: 'part_frame_hp90',
        kind: 'gear_part',
        code: 94,
        label: 'Frame HP90',
        locationId: 'snowfield-hideout',
        where: 'Sold at Joe’s Shop in Zeboim Lighthouse or Snowfield Hideout Gear hangar.',
        summary:
            'Restores nearly all of a Gear’s maximum HP per Charge command in combat at a high Fuel cost—essential sustain against Deus and its four pillars.',
    },
    {
        id: 'part_deathblower_1',
        kind: 'gear_part',
        code: 96,
        label: 'DeathBlower1',
        locationId: 'babel-tower',
        where: 'Babel Tower / Shevat Gear engineering shops.',
        summary: 'Unlocks Gear Attack Level 1 X-button finisher combos immediately without waiting an extra turn.',
    },
    {
        id: 'part_deathblower_2',
        kind: 'gear_part',
        code: 97,
        label: 'DeathBlower2',
        locationId: 'shevat',
        where: 'Sky City Shevat / Solaris Gear part shops.',
        summary: 'Unlocks Gear Attack Level 2 X-button finisher combos for rapid Hyper Mode buildup.',
    },
    {
        id: 'part_deathblower_3',
        kind: 'gear_part',
        code: 98,
        label: 'DeathBlower3',
        locationId: 'snowfield-hideout',
        where: 'Disc 2 late-game Gear shop / dungeon chest.',
        summary: 'Unlocks Gear Attack Level 3 X-button finishers.',
    },
    {
        id: 'part_gnrs50',
        kind: 'gear_part',
        code: 100,
        label: 'GNRS50',
        locationId: 'zeboim-dig-site',
        where: 'Sold by Big Joe’s hidden shop inside Zeboim Lighthouse or dropped by Alpha Weltall / Dragons.',
        summary:
            'Substantially increases Gear engine output (physical attack power)—stacking multiple GNRS50 units turns Fenrir, Weltall-2, and Xenogears into boss-shredders.',
    },
    {
        id: 'part_x_charger',
        kind: 'gear_part',
        code: 103,
        label: 'X Charger',
        locationId: 'deus',
        where: 'Late-game Disc 2 chest / boss drop (paired with S Charger from Opiomorph).',
        summary: 'Recovers massive Gear Fuel every time the Charge command is used in battle.',
    },
];

export type XgActSection =
    | 'act1_ignas_aveh'
    | 'act2_kislev_nortune'
    | 'act3_aquvy_babel'
    | 'act4_shevat_solaris'
    | 'act5_disc2_anima'
    | 'act6_merkava_deus';

export interface XgChapterMissionSpec {
    readonly index: number;
    readonly id: string;
    readonly fallbackTitle: string;
    readonly startProgress: number;
    readonly endProgress: number;
    readonly doneAtProgress: number; // next chapter start, or 353 for the final chapter
    readonly section: XgActSection;
    readonly locationId: string;
}

const RAW_CHAPTER_DEFS: ReadonlyArray<
    readonly [number, number, XgActSection, string]
> = [
    [0, 7, 'act1_ignas_aveh', 'lahan-village'],
    [8, 9, 'act1_ignas_aveh', 'mountain-path'],
    [10, 14, 'act1_ignas_aveh', 'citans-house'],
    [15, 17, 'act1_ignas_aveh', 'mountain-path'],
    [18, 23, 'act1_ignas_aveh', 'lahan-village'],
    [24, 26, 'act1_ignas_aveh', 'blackmoon-forest'],
    [27, 30, 'act1_ignas_aveh', 'blackmoon-forest'],
    [31, 32, 'act1_ignas_aveh', 'blackmoon-forest'],
    [33, 36, 'act1_ignas_aveh', 'ignis-world-map'],
    [37, 41, 'act1_ignas_aveh', 'dazil-desert'],
    [42, 47, 'act1_ignas_aveh', 'dazil-desert'],
    [48, 53, 'act1_ignas_aveh', 'stalactite-cave'],
    [54, 59, 'act1_ignas_aveh', 'pirates-lair'],
    [60, 64, 'act1_ignas_aveh', 'bledavik-aveh'],
    [65, 71, 'act1_ignas_aveh', 'bledavik-aveh'],
    [72, 74, 'act1_ignas_aveh', 'bledavik-aveh'],
    [75, 80, 'act1_ignas_aveh', 'nisan-sanctuary'],
    [81, 86, 'act1_ignas_aveh', 'nisan-sanctuary'],
    [87, 92, 'act1_ignas_aveh', 'kislev-border'],
    [93, 98, 'act1_ignas_aveh', 'kislev-border'],
    [99, 107, 'act2_kislev_nortune', 'nortune-kislev'],
    [108, 110, 'act2_kislev_nortune', 'nortune-kislev'],
    [111, 113, 'act2_kislev_nortune', 'nortune-sewers'],
    [114, 119, 'act2_kislev_nortune', 'nortune-kislev'],
    [120, 125, 'act2_kislev_nortune', 'gear-dock-goliath'],
    [126, 134, 'act2_kislev_nortune', 'nortune-kislev'],
    [135, 137, 'act2_kislev_nortune', 'gear-dock-goliath'],
    [138, 138, 'act2_kislev_nortune', 'yggdrasil'],
    [139, 139, 'act3_aquvy_babel', 'thames-aquvy'],
    [140, 142, 'act3_aquvy_babel', 'thames-aquvy'],
    [143, 144, 'act3_aquvy_babel', 'thames-aquvy'],
    [145, 146, 'act3_aquvy_babel', 'thames-aquvy'],
    [147, 148, 'act3_aquvy_babel', 'thames-aquvy'],
    [149, 151, 'act3_aquvy_babel', 'thames-aquvy'],
    [152, 153, 'act3_aquvy_babel', 'ethos-orphanage'],
    [154, 157, 'act3_aquvy_babel', 'ethos-orphanage'],
    [158, 164, 'act3_aquvy_babel', 'ethos-hq'],
    [165, 165, 'act3_aquvy_babel', 'zeboim-dig-site'],
    [166, 168, 'act3_aquvy_babel', 'zeboim-dig-site'],
    [169, 174, 'act3_aquvy_babel', 'babel-tower'],
    [175, 178, 'act4_shevat_solaris', 'shevat'],
    [179, 179, 'act4_shevat_solaris', 'shevat'],
    [180, 186, 'act4_shevat_solaris', 'shevat'],
    [187, 197, 'act4_shevat_solaris', 'nisan-sanctuary'],
    [198, 200, 'act4_shevat_solaris', 'ft-jasper'],
    [201, 203, 'act4_shevat_solaris', 'ft-jasper'],
    [204, 207, 'act4_shevat_solaris', 'sargasso-gate-caves'],
    [208, 215, 'act4_shevat_solaris', 'solaris-etrenank'],
    [216, 218, 'act4_shevat_solaris', 'solaris-etrenank'],
    [219, 221, 'act4_shevat_solaris', 'solaris-etrenank'],
    [222, 230, 'act4_shevat_solaris', 'soylent-krelian-lab'],
    [231, 236, 'act4_shevat_solaris', 'soylent-krelian-lab'],
    [237, 240, 'act4_shevat_solaris', 'solaris-etrenank'],
    [241, 242, 'act5_disc2_anima', 'shevat'],
    [243, 248, 'act5_disc2_anima', 'tauras-house-mahanon'],
    [249, 251, 'act5_disc2_anima', 'tauras-house-mahanon'],
    [252, 262, 'act5_disc2_anima', 'tauras-house-mahanon'],
    [263, 280, 'act5_disc2_anima', 'anima-dungeon-1'],
    [281, 284, 'act5_disc2_anima', 'anima-dungeon-2'],
    [285, 287, 'act5_disc2_anima', 'tauras-house-mahanon'],
    [288, 289, 'act5_disc2_anima', 'tauras-house-mahanon'],
    [290, 294, 'act5_disc2_anima', 'golgoda-merkava'],
    [295, 297, 'act5_disc2_anima', 'shevat'],
    [298, 309, 'act6_merkava_deus', 'golgoda-merkava'],
    [310, 324, 'act6_merkava_deus', 'snowfield-hideout'],
    [325, 329, 'act6_merkava_deus', 'golgoda-merkava'],
    [330, 339, 'act6_merkava_deus', 'snowfield-hideout'],
    [340, 353, 'act6_merkava_deus', 'deus'],
];

export const XG_CHAPTER_MISSIONS: readonly XgChapterMissionSpec[] = RAW_CHAPTER_DEFS.map(
    ([startProgress, endProgress, section, locationId], index) => ({
        index,
        id: `chapter_${String(index).padStart(2, '0')}`,
        fallbackTitle: `Chapter ${index + 1}`,
        startProgress,
        endProgress,
        doneAtProgress: index + 1 < RAW_CHAPTER_DEFS.length ? endProgress + 1 : 353,
        section,
        locationId,
    }),
);

export function xgChapterIndexForProgress(storyProgress: number): number {
    if (storyProgress <= 0) return 0;
    for (let i = XG_CHAPTER_MISSIONS.length - 1; i >= 0; i--) {
        const ch = XG_CHAPTER_MISSIONS[i];
        if (ch && storyProgress >= ch.startProgress) return ch.index;
    }
    return 0;
}

export interface XgSideQuestSpec {
    readonly id: string;
    readonly label: string;
    readonly locationId: string;
}

export const XG_SIDE_QUESTS: readonly XgSideQuestSpec[] = [
    {
        id: 'sq_children_badges',
        label: 'Children’s Game Badges (RPS, Hide & Seek & Tag → Snowfield Exchange)',
        locationId: 'snowfield-hideout',
    },
    {
        id: 'sq_nisan_ether_doubler',
        label: 'Nisan Pre-Solaris EtherDoubler Stockpile',
        locationId: 'nisan-sanctuary',
    },
    {
        id: 'sq_shevat_stepping_stones',
        label: 'Shevat Stepping Stones & Three Books Sage Chamber',
        locationId: 'shevat',
    },
    {
        id: 'sq_zeboim_lighthouse',
        label: 'Zeboim Lighthouse — Emeralda’s Awakening & Big Joe’s Shop',
        locationId: 'zeboim-dig-site',
    },
    {
        id: 'sq_duneman_isle',
        label: 'Duneman Isle — Dragon Hunting & Desert Treasures',
        locationId: 'dazil-desert',
    },
    {
        id: 'sq_snowfield_gear_tuning',
        label: 'Snowfield Hideout — GNRS50 & Ultimate Gear Tuning',
        locationId: 'snowfield-hideout',
    },
];
