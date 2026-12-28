/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

/*
 * Xenogears (US SLUS-00664 / SLUS-00669) catalogue metadata:
 * - 9 playable heroes (covering all 11 `sGameState` character slots `0..10`, including Sword Citan
 *   slot 9 and Adult Emeralda slot 10)
 * - 15 playable Gears & Omnigears (`sGameState` Gear slots `0..15` / `16`)
 * - 28 Key Items (`Dir 0x11 File 5 sub[22]` IDs `0x4C..0x6C`, less the five no script ever gives)
 * - 16 Signature Rare Accessories & Ultimate Gear Parts (`cat 2` & `cat 4`)
 * - 68 Main Story Chapters (`storyProgress = 0..353` matching `Dir 0x11 File 1` runs `0..67`)
 * - 6 Major Side Quests
 */

import type { EntryFactSpec } from '../entry-facts.js';

/* An entry's facts, its Where left out where no source says where it is (FACTS-05): the lines
 * that hedged between places ("A / B", "late-game") were dropped rather than guessed. */
export type XgFactSpec = Omit<EntryFactSpec, 'where'> & { readonly where?: string };

export interface XgHeroSpec extends XgFactSpec {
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
            'Martial artist and painter of Lahan. Chains rapid 6- and 7-AP Deathblows on foot and pilots Weltall, Weltall-2 and the awakened Xenogears.',
    },
    {
        id: 'char_elly',
        label: 'Elhaym "Elly" Van Houten',
        slots: [1],
        iconId: 'icon_elly',
        homeland: 'Solaris (Jugend)',
        defaultGear: 'Vierge',
        locationId: 'blackmoon-forest',
        where: 'Encountered in Blackmoon Forest during Chapter 6 and joins permanently aboard Thames and Nisan.',
        summary:
            'Gebler lieutenant. Excels at high-Ether elemental spells on foot and devastating Aerod funnel barrages in Vierge when equipped with EtherDoubler.',
    },
    {
        id: 'char_citan',
        label: 'Citan Uzuki',
        slots: [2, 9],
        iconId: 'icon_citan',
        homeland: 'Solaris',
        defaultGear: 'Heimdal → Fenrir',
        locationId: 'citans-house',
        where: 'Joins at his mountaintop workshop above Lahan; unseals his katana before entering Solaris on Disc 1.',
        summary:
            'Fastest party tactician, Lahan’s doctor. Fights barehanded until unsealing his katana (character slot 9), then pilots the Anima-aligned Omnigear Fenrir.',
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
        locationId: 'yggdrasil',
        where: 'Joins aboard the Yggdrasil, after the battle at the third gate.',
        summary:
            'Nanomachine colony from the ancient Zeboim era. Completing the Zeboim Lighthouse side quest permanently boosts her growth curves and Ether multipliers into the strongest caster/striker hybrid in the game.',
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

export interface XgGearSpec extends XgFactSpec {
    readonly id: string;
    readonly label: string;
    readonly gearSlots: readonly number[];
    readonly ownerCharSlots: readonly number[];
    /** Later-tier Gear slots whose presence implies this earlier frame was unlocked. */
    readonly impliedByGearSlots?: readonly number[];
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
        locationId: 'lahan-village',
        where: 'Boarded by Fei during the night raid on Lahan Village (Chapter 4).',
        summary:
            'Fei’s dark-blue combat Gear, carrying him across Ignas, Aquvy, Shevat, and Solaris.',
    },
    {
        id: 'gear_weltall_2',
        label: 'Weltall-2',
        gearSlots: [1],
        ownerCharSlots: [0],
        impliedByGearSlots: [15],
        locationId: 'tauras-house-mahanon',
        where: 'Rebuilt by Isaac (Balthasar) and Taura Melchior at Taura’s House at the start of Disc 2.',
        summary:
            'Upgraded Weltall with on-demand Attack Level 3 Hyper Mode access at a steep Fuel cost, and Thor Wave / Flaming Hell Special Options.',
    },
    {
        id: 'gear_vierge',
        label: 'Vierge',
        gearSlots: [2],
        ownerCharSlots: [1],
        impliedByGearSlots: [10],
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
        locationId: 'yggdrasil',
        where: 'Piloted by Emeralda upon joining the Yggdrasil crew.',
        summary:
            'Sleek nanomachine-linked wing Gear with top-tier agility and aerial claw combos.',
    },
    {
        id: 'gear_andvari',
        label: 'El-Andvari',
        gearSlots: [12],
        ownerCharSlots: [3],
        locationId: 'ft-jasper',
        where: 'In its hangar at Ft. Jasper, once its Jasper locks are open.',
        summary:
            'First party Omnigear, forged from the 500-year-old Fatima Anima Relic hidden beneath Nisan Mausoleum.',
    },
    {
        id: 'gear_fenrir',
        label: 'El-Fenrir',
        gearSlots: [11],
        ownerCharSlots: [2, 9],
        locationId: 'tauras-house-mahanon',
        where: 'Handed to Citan at Taura’s House on Disc 2.',
        summary:
            'Citan’s blindingly fast sword-wielding Omnigear, pairing elite agility with high-multiplier Hyper Mode katana strikes.',
    },
    {
        id: 'gear_el_renmazuo',
        label: 'El-Renmazuo',
        gearSlots: [13],
        ownerCharSlots: [4],
        locationId: 'anima-dungeon-1',
        where: 'Aligned with the Anima Relic inside Anima Relic Dungeon 1 on Disc 2.',
        summary:
            'Billy’s white-winged Omnigear combining rapid firearm multi-hits with high-output Special Options.',
    },
    {
        id: 'gear_el_stier',
        label: 'El-Stier',
        gearSlots: [14],
        ownerCharSlots: [5],
        locationId: 'anima-dungeon-2',
        where: 'Aligned with the Anima Relic inside Anima Relic Dungeon 2 on Disc 2.',
        summary:
            'Rico’s juggernaut Omnigear boasting the highest raw physical frame durability in the hangar.',
    },
    {
        id: 'gear_xenogears',
        label: 'Xenogears',
        gearSlots: [15],
        ownerCharSlots: [0],
        locationId: 'snowfield-hideout',
        summary:
            'Ultimate Gear, boasting near-guaranteed Hyper Mode activation and unrivaled attack, fuel efficiency, and agility.',
    },
];

export interface XgKeyItemSpec extends XgFactSpec {
    readonly id: string;
    readonly itemCode: number; // `0x4C..0x6C` in `sGameState` itemIds (`0x8006F65A`)
    readonly label: string;
    readonly locationId: string;
    readonly summary: string;
}

/* The bag's names run to 33, but no field script on either disc gives five of them and none of 63 shared
 * saves holds one: UFO Photo (0x50), Chu-chu Doll (0x5D), Chu-chu Idol (0x5F: the one given is an
 * accessory), Rock (0x64) and Dirty Badge (0x6C). A row for one could never tick (XG-24). */
export const XG_KEY_ITEMS: readonly XgKeyItemSpec[] = [
    {
        id: 'key_rps_badge',
        itemCode: 0x4c,
        label: 'RPS Badge',
        locationId: 'lahan-village',
        where: 'Win 5 consecutive rounds of Rock-Paper-Scissors against the RPS Champion in Lahan Village before the night attack.',
        summary: 'The first of three children’s game badges. A Chu-chu in Shevat trades all three for an A Charger and a Power Ring S, on Disc 1.',
    },
    {
        id: 'key_hs_badge',
        itemCode: 0x4d,
        label: 'H&S Badge',
        locationId: 'bledavik-aveh',
        where: 'Find the hide-and-seek boy in each of his hiding places around Bledavik.',
        summary: 'The second children’s game badge, for the trade in Shevat.',
    },
    {
        id: 'key_tag_badge',
        itemCode: 0x4e,
        label: 'Tag Badge',
        locationId: 'ethos-orphanage',
        where: 'Bring the three loose chickens back to the coop at the orphanage in Aquvy, for their keeper.',
        summary: 'The third children’s game badge, for the trade in Shevat.',
    },
    {
        id: 'key_mermaid_tear',
        itemCode: 0x4f,
        label: 'Mermaid Tear',
        locationId: 'lahan-village',
        where: 'A man in Lahan gives it to Fei: he has no use for it.',
        summary: 'Keep it for Disc 2: a designer in the Snowfield Hideout makes it into the Mermaid Ring.',
    },
    {
        id: 'key_master_key',
        itemCode: 0x51,
        label: 'Master Key',
        locationId: 'gear-dock-goliath',
        where: 'In a cabinet off the air ducts of the Kislev Gear Dock, once two guards have left.',
        summary: 'Opens the locked doors of the Kislev Gear Dock.',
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
        where: 'In a chest in the Nortune sewers.',
        summary: 'Its chime draws Redrum out in the sewers. Afterwards a boy at the orphanage in Aquvy gives Book 3 for it.',
    },
    {
        id: 'key_book_1',
        itemCode: 0x54,
        label: 'Book 1',
        locationId: 'ethos-orphanage',
        where: 'From the child up on the orphanage’s catwalk, for keeping a secret.',
        summary: 'One of three books for the shelf at the orphanage, which hides a gun.',
    },
    {
        id: 'key_book_2',
        itemCode: 0x55,
        label: 'Book 2',
        locationId: 'ethos-orphanage',
        where: 'From the child behind the orphanage’s bathroom door.',
        summary: 'One of three books for the shelf at the orphanage, which hides a gun.',
    },
    {
        id: 'key_book_3',
        itemCode: 0x56,
        label: 'Book 3',
        locationId: 'ethos-orphanage',
        where: 'From the boy at the orphanage who takes the Bell Amulet.',
        summary: 'One of three books for the shelf at the orphanage, which hides a gun.',
    },
    {
        id: 'key_spider',
        itemCode: 0x57,
        label: 'Spider',
        locationId: 'mountain-path',
        where: 'Caught along the trees on Lahan Mountain Path.',
        summary: 'Something aboard the Yggdrasil eats it later, and gives an Ether Veiler for it.',
    },
    {
        id: 'key_bird_egg',
        itemCode: 0x58,
        label: 'Bird Egg',
        locationId: 'mountain-path',
        where: 'Plucked from the cliffside bird’s nest on Lahan Mountain Path (guard against the mother bird!).',
        summary: 'Citan’s wife cooks it for dinner.',
    },
    {
        id: 'key_dog_food',
        itemCode: 0x59,
        label: 'Dog Food',
        locationId: 'nortune-kislev',
        where: 'A guard beside a dog in Nortune sells it for 5 G.',
        summary: 'For the barking dog beside the guard.',
    },
    {
        id: 'key_gold_nugget',
        itemCode: 0x5a,
        label: 'Gold Nugget',
        locationId: 'stalactite-cave',
        where: 'In a chest in the Stalactite Cave; many later chests hold more.',
        summary: 'Sells for a high price. A man digging in the Snowfield Hideout takes them on Disc 2.',
    },
    {
        id: 'key_spider_web',
        itemCode: 0x5b,
        label: 'Spider Web',
        locationId: 'lahan-village',
        where: 'In Fei’s house in Lahan. A woman in Shevat sells one too, for 50 G.',
        summary: 'The fishing line for Shevat’s fountain, where the Dark Rock is.',
    },
    {
        id: 'key_m_disk',
        itemCode: 0x5c,
        label: 'M Disk',
        locationId: 'nortune-kislev',
        where: 'On the ground in Nortune, where Big Joe took 5,000 G from Fei. It’s there only if he did.',
        summary: 'Plays the game’s music on the jukebox in Nortune’s bar.',
    },
    {
        id: 'key_tickets',
        itemCode: 0x5e,
        label: 'Tickets',
        locationId: 'solaris-etrenank',
        where: 'From a man in Etrenank who has hurt his back.',
        summary: 'Tickets to the Dedication in Etrenank.',
    },
    {
        id: 'key_cabin_key',
        itemCode: 0x60,
        label: 'Cabin Key',
        locationId: 'ethos-orphanage',
        where: "In a chest aboard the Reaper's Ship in Aquvy.",
        summary: "Unlocks sealed crew cabins aboard the wels-infested Reaper's Ship.",
    },
    {
        id: 'key_kislev_map',
        itemCode: 0x61,
        label: 'Kislev Map',
        locationId: 'nortune-sewers',
        where: 'In a chest in the Nortune sewers.',
        summary: 'Displays a full floor map and player marker while navigating Nortune D-Block Sewers.',
    },
    {
        id: 'key_merkava_map',
        itemCode: 0x62,
        label: 'Merkava Map',
        locationId: 'deus',
        where: 'Made on the way through the last dungeon on Disc 2.',
        summary: 'Shows the map of the last dungeon.',
    },
    {
        id: 'key_shevat_map',
        itemCode: 0x63,
        label: 'Shevat Map',
        locationId: 'shevat',
        where: 'In a chest in Shevat’s shafts.',
        summary: 'Displays the interior shaft layout of Sky City Shevat.',
    },
    {
        id: 'key_dawn_rock',
        itemCode: 0x65,
        label: 'Dawn Rock',
        locationId: 'shevat',
        where: 'At the end of the south-west spoke of Shevat’s town map.',
        summary: 'One of three rocks that raise a stone lift to a hidden room in Shevat.',
    },
    {
        id: 'key_dusk_rock',
        itemCode: 0x66,
        label: 'Dusk Rock',
        locationId: 'shevat',
        where: 'On a doll in the ruined house below Shevat’s Gear shop.',
        summary: 'One of three rocks that raise a stone lift to a hidden room in Shevat.',
    },
    {
        id: 'key_dark_rock',
        itemCode: 0x67,
        label: 'Dark Rock',
        locationId: 'shevat',
        where: 'Fished out of the fountain in Shevat, with the Spider Web.',
        summary: 'One of three rocks that raise a stone lift to a hidden room in Shevat.',
    },
    {
        id: 'key_gold_bullion',
        itemCode: 0x68,
        label: 'Gold Bullion',
        locationId: 'babel-tower',
        where: 'In a chest in Babel Tower, and another in Etrenank.',
        summary: 'Sells for a high price. The man digging in the Snowfield Hideout asks for one on Disc 2.',
    },
    {
        id: 'key_ivory',
        itemCode: 0x69,
        label: 'Ivory',
        locationId: 'solaris-etrenank',
        where: 'In a chest in Etrenank.',
        summary: 'Sells for a high price.',
    },
    {
        id: 'key_army_cardkey',
        itemCode: 0x6a,
        label: 'Army Cardkey',
        locationId: 'solaris-etrenank',
        where: 'In a study in Etrenank.',
        summary: 'Opens the way past the trash chute in Etrenank.',
    },
    {
        id: 'key_work_permit',
        itemCode: 0x6b,
        label: 'Work Permit',
        locationId: 'solaris-etrenank',
        where: 'Issued inside Solaris Etrenank’s Third-Class labor sector.',
        summary: 'Grants passage past Solaris Etrenank labor checkpoints.',
    },
];

export interface XgRareEquipSpec extends XgFactSpec {
    readonly id: string;
    readonly kind: 'char_acc' | 'gear_part';
    readonly code: number;
    readonly label: string;
    /** None where no script gives it and no source says who sells it. */
    readonly locationId?: string;
    readonly summary: string;
}

export const XG_RARE_EQUIP: readonly XgRareEquipSpec[] = [
    {
        id: 'acc_speed_shoes',
        kind: 'char_acc',
        code: 124,
        label: 'Speed Shoes',
        locationId: 'nortune-kislev',
        where: 'A Battle Points prize at Nortune’s arena. The Snowfield Hideout has a pair too, in a display case.',
        summary:
            'Grants permanent Booster/Haste combat speed on foot—arguably the single strongest turn-economy accessory for character bosses.',
    },
    {
        id: 'acc_ether_doubler',
        kind: 'char_acc',
        code: 126,
        label: 'EtherDoubler',
        locationId: 'nisan-sanctuary',
        where: 'Sold in Nisan’s Accessory Shop for 30,000 G.',
        summary:
            'Doubles all Ether damage output at double EP cost—AND boosts Vierge Aerod / Gear Special Option Ether scaling with zero Fuel penalty!',
    },
    {
        id: 'acc_fei_jr_doll',
        kind: 'char_acc',
        code: 135,
        label: 'Fei Jr.Doll',
        locationId: 'nortune-kislev',
        where: 'A Battle Points prize at Nortune’s arena.',
        summary: 'Reduces EP consumption and enhances character combat attributes.',
    },
    {
        id: 'acc_bart_jr_doll',
        kind: 'char_acc',
        code: 136,
        label: 'Bart Jr.Doll',
        locationId: 'nortune-kislev',
        where: 'A Battle Points prize at Nortune’s arena.',
        summary: 'Boosts hit accuracy and Deathblow consistency.',
    },
    {
        id: 'acc_billy_jr_doll',
        kind: 'char_acc',
        code: 137,
        label: 'BillyJr.Doll',
        locationId: 'nortune-kislev',
        where: 'A Battle Points prize at Nortune’s arena.',
        summary: 'Sharpens critical and firearm performance.',
    },
    {
        id: 'acc_elly_jr_doll',
        kind: 'char_acc',
        code: 138,
        label: 'Elly Jr.Doll',
        locationId: 'snowfield-hideout',
        where: 'Beat Kanna at cards five times in a row in the Snowfield Hideout.',
        summary: 'Halves EP spell costs for sustained Ether casting.',
    },
    {
        id: 'acc_emer_jr_doll',
        kind: 'char_acc',
        code: 139,
        label: 'Emer Jr.Doll',
        locationId: 'snowfield-hideout',
        where: 'Beat Kanna at cards in the Snowfield Hideout.',
        summary: 'Amplifies Ether power for spellcasters.',
    },
    {
        id: 'acc_mermaid_ring',
        kind: 'char_acc',
        code: 140,
        label: 'Mermaid Ring',
        locationId: 'snowfield-hideout',
        where: 'A designer in the Snowfield Hideout makes it from the Mermaid Tear.',
        needs: ['key_mermaid_tear'],
        summary: 'Provides elite water/Ether defense and agility.',
    },
    {
        id: 'acc_combo_star',
        kind: 'char_acc',
        code: 141,
        label: 'Combo Star',
        summary: 'Raises maximum AP banking for extended multi-Deathblow Combo chains.',
    },
    {
        id: 'acc_momento_chain',
        kind: 'char_acc',
        code: 143,
        label: 'MomentoChain',
        locationId: 'nortune-kislev',
        where: 'In a locked room in Nortune’s Central District.',
        summary: 'Boosts defensive resilience against status ailments.',
    },
    {
        id: 'part_frame_hp90',
        kind: 'gear_part',
        code: 94,
        label: 'Frame HP90',
        locationId: 'snowfield-hideout',
        where: 'Sold in the Snowfield Hideout’s Gear shop for 2,500 G.',
        summary:
            'Restores nearly all of a Gear’s maximum HP per Charge command in combat at a high Fuel cost—essential sustain against Deus and its four pillars.',
    },
    {
        id: 'part_deathblower_1',
        kind: 'gear_part',
        code: 96,
        label: 'DeathBlower1',
        locationId: 'ft-jasper',
        where: 'In a chest at Ft. Jasper. Another is under the Zeboim Lighthouse.',
        summary: 'Unlocks Gear Attack Level 1 X-button finisher combos immediately without waiting an extra turn.',
    },
    {
        id: 'part_deathblower_2',
        kind: 'gear_part',
        code: 97,
        label: 'DeathBlower2',
        locationId: 'sargasso-gate-caves',
        where: 'In a chest in the undersea caves on the way to the third gate.',
        summary: 'Unlocks Gear Attack Level 2 X-button finisher combos for rapid Hyper Mode buildup.',
    },
    {
        id: 'part_deathblower_3',
        kind: 'gear_part',
        code: 98,
        label: 'DeathBlower3',
        locationId: 'soylent-krelian-lab',
        where: 'In a chest in the Soylent System.',
        summary: 'Unlocks Gear Attack Level 3 X-button finishers.',
    },
    {
        id: 'part_gnrs50',
        kind: 'gear_part',
        code: 100,
        label: 'GNRS50',
        locationId: 'zeboim-dig-site',
        where: 'Sold by Big Joe under the Zeboim Lighthouse for 65,000 G. A Battle Points prize at Nortune’s arena too.',
        summary:
            'Substantially increases Gear engine output (physical attack power)—stacking multiple GNRS50 units turns Fenrir, Weltall-2, and Xenogears into boss-shredders.',
    },
    {
        id: 'part_x_charger',
        kind: 'gear_part',
        code: 103,
        label: 'X Charger',
        locationId: 'zeboim-dig-site',
        where: 'Sold by Big Joe under the Zeboim Lighthouse for 30,000 G. A Battle Points prize at Nortune’s arena too.',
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
        label: 'Children’s Game Badges (RPS, Hide & Seek & Tag → Trade in Shevat)',
        locationId: 'shevat',
    },
    {
        id: 'sq_nisan_ether_doubler',
        label: 'Nisan Pre-Solaris EtherDoubler Stockpile',
        locationId: 'nisan-sanctuary',
    },
    {
        id: 'sq_shevat_stepping_stones',
        label: 'Shevat’s Three Rocks & the Hidden Room',
        locationId: 'shevat',
    },
    {
        id: 'sq_zeboim_lighthouse',
        label: 'Zeboim Lighthouse & Big Joe’s Shop',
        locationId: 'zeboim-dig-site',
    },
    {
        id: 'sq_duneman_isle',
        label: 'Duneman Isle — the Sword & Both Chests',
        locationId: 'dazil-desert',
    },
    {
        id: 'sq_snowfield_gear_tuning',
        label: 'Best Gear Parts — GNRS50 & Frame HP90',
        locationId: 'snowfield-hideout',
    },
];

/*
 * The rows left with no Where (FACTS-05): each line they had named two places or none ("A / B",
 * "late-game", "Rare desert trophy item."), and no guide source in this repo says which. A row
 * comes off this list in the change that gives it a sourced Where.
 */
export const XG_NO_SOURCE_WHERE: Readonly<Record<string, string>> = {
    gear_xenogears: 'named two places: "Bethlehem / Snowfield"',
    acc_combo_star: 'named the arena’s prize counter, whose script has none; no field script on either disc gives one',
};
