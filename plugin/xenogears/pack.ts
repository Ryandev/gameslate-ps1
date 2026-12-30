import type {
    Catalogue,
    CollectibleSet,
    Condition,
    GamePack,
    GameState,
    ReferenceEntry,
    StatusStripView,
    Walkthrough,
} from '@gameslate/sdk';
import {
    XG_CHECKLISTS_FILE,
    XG_DEATHBLOWS_KEY,
    XG_DEATHBLOWS_SET,
    XG_DEATHBLOW_COUNT,
} from './checklists.js';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { withWaysIn } from '../ways-in.js';
import { XG_CHESTS_SET, XG_CHEST_FLAGS_START, XG_GAME_ID } from './addresses.js';
import {
    XG_CHAPTER_MISSIONS,
    XG_GEARS,
    XG_HEROES,
    XG_KEY_ITEMS,
    XG_RARE_EQUIP,
    XG_SIDE_QUESTS,
    type XgActSection,
    type XgFactSpec,
} from './items.js';
import { XG_MANUAL } from './manual.js';
import { xgGearIconId } from './gears.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { XG_ON_DISC_2, XG_SHIP_FLIES, XG_WAYS_IN, xgLocationName } from './places.js';

/* The shared spec helpers want a Where; an entry no source places has none (FACTS-05), so its
 * row and details leave the line out rather than show a guess. */
function checklistFacts(s: XgFactSpec) {
    const { where, ...rest } = specToChecklistFacts({ ...s, where: s.where ?? '' });
    return s.where === undefined ? rest : { where, ...rest };
}

function guideFacts(s: XgFactSpec) {
    const { where, ...rest } = specToGuideFacts({ ...s, where: s.where ?? '' });
    return s.where === undefined ? rest : { where, ...rest };
}

function usesOf(summary: string): string[] {
    return summary
        .split(/(?<=\.)\s+/)
        .map(s => s.replace(/\.$/, ''))
        .filter(s => s.length > 0);
}

const SECTION_LABELS: Readonly<Record<XgActSection, string>> = {
    act1_ignas_aveh: 'Act I — Lahan, Aveh Desert & Nisan (Disc 1)',
    act2_kislev_nortune: 'Act II — Nortune, Sewers & Goliath Factory (Disc 1)',
    act3_aquvy_babel: 'Act III — Aquvy, Zeboim & Babel Tower (Disc 1)',
    act4_shevat_solaris: 'Act IV — Sky City Shevat & the Assault on Solaris (Disc 1)',
    act5_disc2_anima: 'Act V — Omnigears, Anima Relics & Mahanon (Disc 2)',
    act6_merkava_deus: 'Act VI — Merkava, Snowfield & the Last Battle (Disc 2)',
};
/* Chapters (from 0) whose title on the disc tells a turn of the story: a "?" until reached (#12). */
const XG_TELLING_CHAPTERS: ReadonlySet<number> = new Set([4, 15, 27, 28, 31, 32, 42, 43, 48, 50, 52, 55]);
/** A bit of the save's field variables, by its byte there as the field scripts name it. */
const savedBit = (byteIndex: number, mask: number): Condition => ({
    bit: { set: XG_CHESTS_SET, index: byteIndex - XG_CHEST_FLAGS_START, mask },
});

const SIDE_QUEST_SECTION = 'Side Quests, Relics & Hangar Upgrades';

const itemGuide: ReferenceEntry[] = [
    ...XG_HEROES.map(
        (h): ReferenceEntry => ({
            id: h.id,
            title: h.label,
            item: h.id,
            ...guideFacts(h),
            rows: [{ label: 'Gear', detail: h.defaultGear }],
            uses: usesOf(h.summary),
            locationId: h.locationId,
        }),
    ),
    ...XG_GEARS.map(
        (g): ReferenceEntry => ({
            id: g.id,
            title: g.label,
            item: g.id,
            ...guideFacts(g),
            uses: usesOf(g.summary),
            locationId: g.locationId,
        }),
    ),
    ...XG_KEY_ITEMS.map(
        (k): ReferenceEntry => ({
            id: k.id,
            title: k.label,
            item: k.id,
            ...guideFacts(k),
            uses: usesOf(k.summary),
            locationId: k.locationId,
        }),
    ),
    ...XG_RARE_EQUIP.map(
        (eq): ReferenceEntry => ({
            id: eq.id,
            title: eq.label,
            item: eq.id,
            ...guideFacts(eq),
            uses: usesOf(eq.summary),
            ...(eq.locationId === undefined ? {} : { locationId: eq.locationId }),
        }),
    ),
];

const walkthrough: Walkthrough = {
    chapters: [
        {
            id: 'wt_act1_ignas_aveh',
            title: '1. Lahan Village, Aveh Desert & Nisan (Chapters 1–20)',
            locationId: 'lahan-village',
            steps: [
                {
                    id: 'step_lahan_rps_citan',
                    title: 'Win the Missable RPS Badge in Lahan',
                    text: 'Before climbing Mountain Path, challenge the RPS Champion in Lahan Village and win 5 straight rounds for the missable RPS Badge. The drunk man in the village gives you the Mermaid Tear. Then take the path up to Citan’s house.',
                    done: { counter: 'storyProgress', gte: 10 },
                    locationId: 'lahan-village',
                },
                {
                    id: 'step_citans_house',
                    title: 'Visit Citan’s House',
                    text: 'See Citan and his family, look over the yard for hidden items, then try the music box in the storeroom.',
                    done: { counter: 'storyProgress', gte: 15 },
                    locationId: 'citans-house',
                },
                {
                    id: 'step_back_to_lahan',
                    title: 'Go Back Down to Lahan',
                    text: 'Follow Mountain Path back down to the village. Its Memory Cube is a good place to save.',
                    done: { counter: 'storyProgress', gte: 24 },
                    locationId: 'lahan-village',
                },
                {
                    id: 'step_blackmoon_dazil_bart',
                    title: 'Cross Blackmoon Forest',
                    text: 'Work your way west over the logs and ledges of Blackmoon Forest, and win the battles at its end.',
                    done: { counter: 'storyProgress', gte: 37 },
                    locationId: 'blackmoon-forest',
                },
                {
                    id: 'step_dazil_desert',
                    title: 'Rent a Sand Buggy in Dazil & Cross the Desert',
                    text: 'Look around Dazil, rent the Sand Buggy outside its Rental Shop, then head west into the Aveh Desert and win the battles there.',
                    done: { counter: 'storyProgress', gte: 48 },
                    locationId: 'dazil-desert',
                },
                {
                    id: 'step_stalactite_cave',
                    title: 'Clear Stalactite Cave',
                    text: 'Switch off both Sand Sensors to have the barrier lowered, turn on the generator, and defeat Calamity at the bottom of the cave.',
                    done: { counter: 'storyProgress', gte: 54 },
                    locationId: 'stalactite-cave',
                },
                {
                    id: 'step_hideout',
                    title: 'Get Ready at the Hideout',
                    text: 'Talk to everyone in the hideout past the cave, and hear the plan for Bledavik.',
                    done: { counter: 'storyProgress', gte: 60 },
                    locationId: 'pirates-lair',
                },
                {
                    id: 'step_bledavik_nisan_border',
                    title: 'Infiltrate Bledavik & Rescue Margie',
                    text: 'Win the H&S Badge in Bledavik, then enter the Tournament while Bart infiltrates Fatima Castle to rescue Margie.',
                    done: { counter: 'storyProgress', gte: 75 },
                    locationId: 'bledavik-aveh',
                },
                {
                    id: 'step_nisan_ether_doubler',
                    title: 'Go to Nisan & Buy an EtherDoubler',
                    text: 'Go on to Nisan and see the Cathedral. The town’s Accessory Shop sells the EtherDoubler for 30,000 G.',
                    done: { counter: 'storyProgress', gte: 87 },
                    locationId: 'nisan-sanctuary',
                },
                {
                    id: 'step_kislev_border',
                    title: 'March on the Kislev Border',
                    text: 'Join the operation to recapture Aveh, and fight at the border with Kislev.',
                    done: { counter: 'storyProgress', gte: 99 },
                    locationId: 'kislev-border',
                },
            ],
        },
        {
            id: 'wt_act2_kislev',
            title: '2. Nortune D-Block, Sewers & Goliath Factory (Chapters 21–28)',
            locationId: 'nortune-kislev',
            steps: [
                {
                    id: 'step_nortune_d_block',
                    title: 'Win Your Place in Nortune’s D-Block',
                    text: 'Get to know the prisoners’ block in Kislev’s capital, and win the fights that rank you.',
                    done: { counter: 'storyProgress', gte: 111 },
                    locationId: 'nortune-kislev',
                },
                {
                    id: 'step_nortune_sewers_redrum',
                    title: 'Search the Nortune Sewers',
                    text: 'Claim the Kislev Map, Sewer Keys and Bell Amulet in the sewers, and ring the bell in the murder room to defeat Redrum.',
                    done: { counter: 'storyProgress', gte: 114 },
                    locationId: 'nortune-sewers',
                },
                {
                    id: 'step_battling_arena',
                    title: 'Win the Gear Battling Arena',
                    text: 'Fight your way through the Nortune Battling Arena in Weltall and take the title.',
                    done: { counter: 'storyProgress', gte: 120 },
                    locationId: 'nortune-kislev',
                },
                {
                    id: 'step_gear_dock_plan',
                    title: 'Hear the Plan in D-Block',
                    text: 'Go back to D-Block in Nortune and hear the plan for the Gear Dock.',
                    done: { counter: 'storyProgress', gte: 123 },
                    locationId: 'nortune-kislev',
                },
                {
                    id: 'step_gear_dock_goliath',
                    title: 'Raid the Gear Dock',
                    text: 'Get into the Kislev Gear Dock. Its Master Key is in a cabinet off the air ducts.',
                    done: { counter: 'storyProgress', gte: 126 },
                    locationId: 'gear-dock-goliath',
                },
                {
                    id: 'step_nortune_night',
                    title: 'Win the Gear Battles in Nortune',
                    text: 'Refit at the robot’s automated Gear Shop before you take the elevator up, then win one Gear battle after another in the city.',
                    done: { counter: 'storyProgress', gte: 135 },
                    locationId: 'nortune-kislev',
                },
                {
                    id: 'step_goliath_factory',
                    title: 'Get Out of Kislev Through the Goliath Factory',
                    text: 'Leave Nortune for the Goliath Factory to the north, ride its conveyor belts, and fight your way through to the way out.',
                    done: { counter: 'storyProgress', gte: 139 },
                    locationId: 'gear-dock-goliath',
                },
            ],
        },
        {
            id: 'wt_act3_aquvy_babel',
            title: '3. Aquvy Sea, Zeboim Dig Site & Babel Tower (Chapters 29–40)',
            locationId: 'thames-aquvy',
            steps: [
                {
                    id: 'step_thames_reaper_ship',
                    title: 'Get Your Bearings Aboard the Thames',
                    text: 'Meet the Captain on the bridge and in the Beer Hall, and win the battles at sea.',
                    done: { counter: 'storyProgress', gte: 149 },
                    locationId: 'thames-aquvy',
                },
                {
                    id: 'step_sail_ethos_hq',
                    title: 'Sail to the Ethos H.Q.',
                    text: 'Take the helm of the Yggdrasil II and sail north of the Thames. Land on the beach west of the Ethos H.Q. and walk up.',
                    done: { counter: 'storyProgress', gte: 152 },
                    locationId: 'ethos-hq',
                },
                {
                    id: 'step_orphanage_reaper_ship',
                    title: "Win the Tag Badge at the Orphanage & Clear the Reaper's Ship",
                    text: "Bring the three chickens back to the coop for the Tag Badge, collect Books 1 to 3 for the orphanage's shelf, then clear the Wels-infested Reaper's Ship.",
                    done: { counter: 'storyProgress', gte: 158 },
                    locationId: 'ethos-orphanage',
                },
                {
                    id: 'step_ethos_hq',
                    title: 'Return to the Ethos H.Q.',
                    text: 'Sail back to the Ethos H.Q. and fight your way through it.',
                    done: { counter: 'storyProgress', gte: 160 },
                    locationId: 'ethos-hq',
                },
                {
                    id: 'step_back_to_thames',
                    title: 'Go Back Aboard the Thames',
                    text: 'Leave the Ethos H.Q. and sail back to the Thames: the dive to the ruins starts there.',
                    done: { counter: 'storyProgress', gte: 165 },
                    locationId: 'thames-aquvy',
                },
                {
                    id: 'step_zeboim_babel_tower',
                    title: 'Explore the Ruins Below the Sea',
                    text: 'Dive into the Ethos Dig Site and win the battles in the ruins beneath.',
                    done: { counter: 'storyProgress', gte: 169 },
                    locationId: 'zeboim-dig-site',
                },
                {
                    id: 'step_babel_tower',
                    title: 'Scale Babel Tower',
                    text: 'Climb Babel Tower’s crane and tram shafts to reach Sky City Shevat.',
                    done: { counter: 'storyProgress', gte: 175 },
                    locationId: 'babel-tower',
                },
            ],
        },
        {
            id: 'wt_act4_shevat_solaris',
            title: '4. Sky City Shevat, Three Gates & the Assault on Solaris (Chapters 41–55)',
            locationId: 'shevat',
            steps: [
                {
                    id: 'step_shevat_defense_stones',
                    title: 'Explore Sky City Shevat & Win the Battle There',
                    text: 'Trade the three badges with the Chu-chu beside the display case, and find the Dawn, Dusk and Dark Rocks for the lift to the hidden room. Then go through the emergency hangar to the Gear battle that decides the city’s fate.',
                    done: { counter: 'storyProgress', gte: 187 },
                    locationId: 'shevat',
                },
                {
                    id: 'step_nisan_guards',
                    title: 'Free Nisan from the Guards',
                    text: 'Fly to Nisan and clear the guards from the town.',
                    done: { counter: 'storyProgress', gte: 189 },
                    locationId: 'nisan-sanctuary',
                },
                {
                    id: 'step_three_solaris_gates',
                    title: 'Awaken El-Andvari at Ft. Jasper',
                    text: 'Go down through Nisan’s Mausoleum to Ft. Jasper, and unlock Bart’s Omnigear El-Andvari there.',
                    done: { counter: 'storyProgress', gte: 198 },
                    locationId: 'ft-jasper',
                },
                {
                    id: 'step_first_gate',
                    title: 'Destroy the First Gate in the Cave West of Nisan',
                    text: 'Refuel in Nisan, walk west to the cave on the World Map, and win the battles in it to bring the gate down.',
                    done: { counter: 'storyProgress', gte: 201 },
                    locationId: 'sargasso-gate-caves',
                },
                {
                    id: 'step_second_gate',
                    title: 'Destroy the Second Gate at Babel Tower',
                    text: 'Two parties split up at Babel Tower: turn its mirror so that Ft. Jasper’s cannon can reach the gate, and win the battles there.',
                    done: { counter: 'storyProgress', gte: 204 },
                    locationId: 'babel-tower',
                },
                {
                    id: 'step_third_gate_way',
                    title: 'Ask the Captain of the Thames',
                    text: 'The Captain of the Thames knows the way to the last gate, which is under the sea.',
                    done: { counter: 'storyProgress', gte: 205 },
                    locationId: 'thames-aquvy',
                },
                {
                    id: 'step_third_gate',
                    title: 'Destroy the Third Gate Under the Sea',
                    text: 'Take the Gears down through the undersea caves of Sargasso to the last gate.',
                    done: { counter: 'storyProgress', gte: 208 },
                    locationId: 'sargasso-gate-caves',
                },
                {
                    id: 'step_solaris_krelian_lab',
                    title: 'Infiltrate Solaris Etrenank',
                    text: 'Get the Work Permit in Etrenank’s Third-Class block, take the tickets to the Dedication, and find a way on into the Soylent System.',
                    done: { counter: 'storyProgress', gte: 222 },
                    locationId: 'solaris-etrenank',
                },
                {
                    id: 'step_soylent_laboratory',
                    title: 'Go Through the Laboratory & Get Out Again',
                    text: 'Go on through the Soylent System and the laboratory, then find the way back out through its mazes.',
                    done: { counter: 'storyProgress', gte: 237 },
                    locationId: 'soylent-krelian-lab',
                },
                {
                    id: 'step_out_of_solaris',
                    title: 'Make It Out of Solaris',
                    text: 'Reach the hangar and leave Solaris.',
                    done: { counter: 'storyProgress', gte: 241 },
                    locationId: 'solaris-etrenank',
                },
                {
                    id: 'step_on_from_shevat',
                    title: 'Follow the Story On from Shevat',
                    text: 'What comes next is told mostly in scenes. Save when the game offers it: Disc 2 is close.',
                    done: { counter: 'storyProgress', gte: 249 },
                    locationId: 'shevat',
                },
            ],
        },
        {
            id: 'wt_act5_disc2_anima',
            title: '5. Disc 2 — Weltall-2, Anima Relics & Mahanon (Chapters 56–63)',
            locationId: 'tauras-house-mahanon',
            steps: [
                {
                    id: 'step_weltall2_anima_dungeons',
                    title: 'Set Out from Taura’s House',
                    text: 'Follow the story on from Taura’s House, now with Weltall-2.',
                    done: { counter: 'storyProgress', gte: 263 },
                    locationId: 'tauras-house-mahanon',
                },
                {
                    id: 'step_anima_dungeon_1',
                    title: 'Clear the First Anima Relic Dungeon',
                    text: 'Solve its water-level puzzle to reach the Anima Relic.',
                    done: { counter: 'storyProgress', gte: 281 },
                    locationId: 'anima-dungeon-1',
                },
                {
                    id: 'step_anima_dungeon_2',
                    title: 'Clear the Second Anima Relic Dungeon',
                    text: 'Find the way through its boulders and riddles to the Anima Relic.',
                    done: { counter: 'storyProgress', gte: 285 },
                    locationId: 'anima-dungeon-2',
                },
                {
                    id: 'step_mahanon_golgoda',
                    title: 'Explore Mahanon',
                    text: 'Go through the ruins at Mahanon and win the battles there.',
                    done: { counter: 'storyProgress', gte: 290 },
                    locationId: 'tauras-house-mahanon',
                },
                {
                    id: 'step_golgoda',
                    title: 'Go On to Golgoda',
                    text: 'Follow the story on from Mahanon to Golgoda.',
                    done: { counter: 'storyProgress', gte: 295 },
                    locationId: 'golgoda-merkava',
                },
                {
                    id: 'step_on_from_golgoda',
                    title: 'Follow the Story On from Golgoda',
                    text: 'What comes next is told in scenes.',
                    done: { counter: 'storyProgress', gte: 298 },
                    locationId: 'shevat',
                },
            ],
        },
        {
            id: 'wt_act6_merkava_deus',
            title: '6. Merkava, the Snowfield & the Last Battle (Chapters 64–68)',
            locationId: 'deus',
            steps: [
                {
                    id: 'step_merkava_xenogears_wakes',
                    title: 'Storm Merkava',
                    text: 'Fight your way through Merkava to its center.',
                    done: { counter: 'storyProgress', gte: 310 },
                    locationId: 'golgoda-merkava',
                },
                {
                    id: 'step_snowfield',
                    title: 'Search the Snowfield',
                    text: 'Go on through the Snowfield, and descend into Bethlehem.',
                    done: { counter: 'storyProgress', gte: 340 },
                    locationId: 'snowfield-hideout',
                },
                {
                    id: 'step_sidequests_and_deus',
                    title: 'Finish the Side Quests & Defeat Deus',
                    text: 'Before entering the core of Deus, take Emeralda to the Zeboim Lighthouse, buy GNRS50 parts there and Frame HP90 at the Snowfield Hideout, and visit Duneman Isle: none can be reached from inside. Then dismantle Sundel/Marl/Metatron/Harl before defeating Deus.',
                    done: { counter: 'storyProgress', gte: 353 },
                    locationId: 'deus',
                },
            ],
        },
    ],
};

const collectibles: CollectibleSet[] = [
    /* built from the player's disc (checklists.ts) */
    {
        id: 'deathblows',
        title: 'Deathblows',
        noun: 'Deathblow',
        counter: 'deathblowsLearned',
        localSource: { file: XG_CHECKLISTS_FILE, key: XG_DEATHBLOWS_KEY },
    },
    {
        id: 'heroes',
        title: 'Playable Heroes (9)',
        noun: 'Hero',
        icon: 'icon_fei',
        counter: 'heroesRecruited',
        entries: XG_HEROES.map(h => ({
            id: h.id,
            name: h.label,
            ...checklistFacts(h),
            locationId: h.locationId,
            locationName: xgLocationName(h.locationId),
            collectedBy: { has: h.id },
        })),
    },
    {
        id: 'gears',
        title: 'Gears & Omnigears (15)',
        noun: 'Gear',
        icon: 'icon_zohar_emblem',
        counter: 'gearsUnlocked',
        entries: XG_GEARS.map(g => ({
            id: g.id,
            name: g.label,
            icon: xgGearIconId(g.id),
            ...checklistFacts(g),
            locationId: g.locationId,
            locationName: xgLocationName(g.locationId),
            collectedBy: { has: g.id },
        })),
    },
    {
        id: 'key_items',
        title: `Key Items & Badges (${XG_KEY_ITEMS.length})`,
        noun: 'Key Item',
        icon: 'icon_compass_ring',
        counter: 'keyItemsHeld',
        entries: XG_KEY_ITEMS.map(k => ({
            id: k.id,
            name: k.label,
            ...checklistFacts(k),
            locationId: k.locationId,
            locationName: xgLocationName(k.locationId),
            collectedBy: { has: k.id },
        })),
    },
    {
        id: 'rare_equip',
        title: 'Signature Accessories & Gear Parts (16)',
        noun: 'Equipment Piece',
        icon: 'icon_equip_badge_a',
        counter: 'rareEquipHeld',
        entries: XG_RARE_EQUIP.map(eq => ({
            id: eq.id,
            name: eq.label,
            ...checklistFacts(eq),
            ...(eq.locationId === undefined
                ? {}
                : { locationId: eq.locationId, locationName: xgLocationName(eq.locationId) }),
            collectedBy: { has: eq.id },
        })),
    },
];

const catalogue: Catalogue = {
    items: [
        ...XG_HEROES.map(h => ({
            id: h.id,
            label: h.label,
            icon: h.iconId,
            category: 'Playable Hero',
            ...(h.where === undefined ? {} : { source: h.where }),
        })),
        ...XG_GEARS.map(g => ({
            id: g.id,
            label: g.label,
            icon: xgGearIconId(g.id),
            category: 'Gear & Omnigear',
            ...(g.where === undefined ? {} : { source: g.where }),
        })),
        ...XG_KEY_ITEMS.map(k => ({
            id: k.id,
            label: k.label,
            category: 'Key Item',
            ...(k.where === undefined ? {} : { source: k.where }),
        })),
        ...XG_RARE_EQUIP.map(eq => ({
            id: eq.id,
            label: eq.label,
            category: eq.kind === 'char_acc' ? 'Rare Accessory' : 'Ultimate Gear Part',
            ...(eq.where === undefined ? {} : { source: eq.where }),
        })),
    ],
    counters: [
        { id: 'hp', label: 'Leader HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Leader Max HP' },
        { id: 'ep', label: 'Leader EP', role: 'magic', max: 'maxEp' },
        { id: 'maxEp', label: 'Leader Max EP' },
        { id: 'level', label: 'Leader Level', max: 99, amount: true },
        /* the menu's own words (XG-14) */
        { id: 'expToNext', label: 'Leader Next LV (Exp)', amount: true },
        { id: 'atk', label: 'Attack', max: 255, amount: true },
        { id: 'def', label: 'Defense', role: 'armor', max: 255 },
        { id: 'agi', label: 'Agility', max: 99, amount: true },
        { id: 'eth', label: 'Ether', max: 255, amount: true },
        { id: 'ethDef', label: 'Ether Defense', max: 255, amount: true },
        { id: 'gearHp', label: 'Lead Gear HP', max: 'gearMaxHp', amount: true },
        { id: 'gearMaxHp', label: 'Lead Gear Max HP' },
        { id: 'gearFuel', label: 'Lead Gear Fuel', max: 'gearMaxFuel', amount: true },
        { id: 'gearMaxFuel', label: 'Lead Gear Max Fuel' },
        { id: 'gold', label: 'Gold (G)' },
        { id: 'disc', label: 'Disc', max: 2, amount: true },
        { id: 'chapter', label: 'Chapter Index', max: 67, amount: true },
        { id: 'storyProgress', label: 'Scenario Progress', max: 353, amount: true },
        { id: 'heroesRecruited', label: 'Playable Heroes', max: 9, icon: 'icon_fei' },
        { id: 'gearsUnlocked', label: 'Gears & Omnigears', max: 15, icon: 'icon_zohar_emblem' },
        { id: 'keyItemsHeld', label: 'Key Items Held', role: 'keys', max: XG_KEY_ITEMS.length, icon: 'icon_compass_ring' },
        { id: 'rareEquipHeld', label: 'Rare Accessories & Parts', max: 16, icon: 'icon_equip_badge_a' },
        { id: 'deathblowsLearned', label: 'Deathblows Learned', max: XG_DEATHBLOW_COUNT },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    flagSets: [XG_CHESTS_SET, XG_DEATHBLOWS_SET],
    counterRow: [
        { kind: 'count', counter: 'level', label: 'Lv' },
        { kind: 'count', counter: 'gold', label: 'Gold' },
        { kind: 'count', counter: 'gearsUnlocked', label: 'Gears' },
        { kind: 'count', counter: 'deathblowsLearned', label: 'Deathblows' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'pilot_and_gear_vitals',
            title: 'Pilot & Lead Gear Vitals',
            counters: [
                'hp',
                'ep',
                'level',
                'expToNext',
                'atk',
                'def',
                'agi',
                'eth',
                'ethDef',
                'gearHp',
                'gearFuel',
                'deathblowsLearned',
            ],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'episode_v_progress',
            title: 'Story Progress & Funds',
            counters: [
                'disc',
                'chapter',
                'storyProgress',
                'heroesRecruited',
                'gearsUnlocked',
                'keyItemsHeld',
                'rareEquipHeld',
                'gold',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'heroes_grid',
            title: 'Playable Heroes (9)',
            columns: 5,
            slots: XG_HEROES.map(h => h.id),
        },
        {
            kind: 'slotGrid',
            id: 'gears_grid',
            title: 'Gears & Omnigears Hangar (15)',
            columns: 5,
            slots: XG_GEARS.map(g => g.id),
        },
        {
            kind: 'slotGrid',
            id: 'key_items_grid',
            title: `Key Items & Badges (${XG_KEY_ITEMS.length})`,
            columns: 6,
            slots: XG_KEY_ITEMS.map(k => k.id),
        },
        {
            kind: 'slotGrid',
            id: 'rare_equip_grid',
            title: 'Signature Accessories & Gear Parts (16)',
            columns: 4,
            slots: XG_RARE_EQUIP.map(eq => eq.id),
        },
    ],
    missions: [
        ...XG_CHAPTER_MISSIONS.map(ch => ({
            id: ch.id,
            title: ch.fallbackTitle,
            group: 'main' as const,
            section: SECTION_LABELS[ch.section],
            ...(XG_TELLING_CHAPTERS.has(ch.index) ? { revealWhen: { counter: 'chapter', gte: ch.index } } : {}),
            done: { counter: 'storyProgress', gte: ch.doneAtProgress },
        })),
        {
            id: 'sq_children_badges',
            title: XG_SIDE_QUESTS[0]?.label ?? 'Children’s Game Badges',
            group: 'side' as const,
            section: SIDE_QUEST_SECTION,
            /* the trade's own bit: the badges are gone once it's done, and never count as "held" again */
            done: savedBit(712, 4),
        },
        {
            id: 'sq_shevat_stepping_stones',
            title: XG_SIDE_QUESTS[1]?.label ?? 'Shevat’s Hidden Room',
            group: 'side' as const,
            section: SIDE_QUEST_SECTION,
            revealWhen: { counter: 'storyProgress', gte: 175 },
            /* set as the hidden room's first gift is taken; the lift takes the three rocks */
            done: savedBit(717, 4),
        },
        {
            id: 'sq_zeboim_lighthouse',
            title: XG_SIDE_QUESTS[2]?.label ?? 'Zeboim Lighthouse',
            group: 'side' as const,
            section: SIDE_QUEST_SECTION,
            revealWhen: XG_ON_DISC_2,
            done: { flag: 'emeraldaAdultUnlocked' },
        },
        {
            id: 'sq_duneman_isle',
            title: XG_SIDE_QUESTS[3]?.label ?? 'Duneman Isle',
            group: 'side' as const,
            section: SIDE_QUEST_SECTION,
            /* an isle to fly to */
            revealWhen: XG_SHIP_FLIES,
            /* the sword drawn, then the two chests of the sand fall */
            done: { all: [savedBit(384, 4), savedBit(385, 1), savedBit(385, 2)] },
        },
    ],
    missionSections: [
        {
            section: SECTION_LABELS.act1_ignas_aveh,
            note: 'From Lahan through Blackmoon Forest, and across the Aveh Desert to Nisan.',
        },
        {
            section: SECTION_LABELS.act2_kislev_nortune,
            note: 'Kislev’s capital Nortune: its D-Block, its sewers and the Goliath Factory.',
        },
        {
            section: SECTION_LABELS.act3_aquvy_babel,
            note: "Sailing Aquvy on the Thames, uncovering Zeboim beneath the sea, and scaling Babel Tower.",
        },
        {
            section: SECTION_LABELS.act4_shevat_solaris,
            note: 'Sky City Shevat, the Three Gates, and the way into Solaris Etrenank.',
        },
        {
            section: SECTION_LABELS.act5_disc2_anima,
            note: 'The two Anima Relic dungeons, and the climb at Mahanon.',
        },
        {
            section: SECTION_LABELS.act6_merkava_deus,
            note: 'Merkava, the Snowfield, and the last battle.',
        },
        {
            section: SIDE_QUEST_SECTION,
            note: 'The three badges can be missed, the first of them in Lahan. The rest open later in the story.',
        },
    ],
    collectibles,
    walkthrough: withWaysIn(walkthrough, XG_WAYS_IN),
    itemGuide,
    reference: [
        {
            id: 'deathblow_system',
            title: 'Character Deathblows & AP Combo Banking',
            defaultOpen: true,
            entries: [
                {
                    id: 'ref_db_learning',
                    title: 'How Deathblows Actually Unlock (Hidden Proficiency Counters)',
                    summary:
                        'Deathblows do NOT unlock strictly by character Level—even once a character reaches the minimum Level for a Deathblow, hidden animation proficiency counters for weak (Triangle), medium (Square), and fierce (X) attacks must fill up. Repeatedly chaining unfinished button sequences like T-T-S or S-T during normal encounters trains multiple hidden counters rapidly.',
                },
                {
                    id: 'ref_db_banking',
                    title: 'Banking up to 28 Combo Points for Boss Burst',
                    summary:
                        'Every unused AP left over at the end of a foot turn banks into your Combo gauge (up to 28 CP). Equipping Speed Shoes or Combo Star lets some fighters, Fei and Citan (Katana) among them, fire 4 consecutive 6- or 7-AP elemental Deathblows in a single turn to bypass boss counter-stances.',
                },
            ],
        },
        {
            id: 'gear_tuning',
            title: 'Gear Fuel, Ether Scaling & Booster Management',
            defaultOpen: false,
            entries: [
                {
                    id: 'ref_gear_ether_doubler',
                    title: 'EtherDoubler + Power Magic for Gears that Fight with Ether',
                    summary:
                        'Equipping an EtherDoubler on a pilot ON FOOT doubles the damage of their Gear’s Ether-based Special Options (Vierge’s Aerod, say) with ZERO extra Fuel cost! Stack Power Magic or E Circuit Gear parts for devastating Aerod bursts.',
                },
                {
                    id: 'ref_gear_fuel_sustain',
                    title: 'Booster, Frame HP Repair & Charger Parts',
                    summary:
                        'Activating Gear Booster speeds up turns at a per-turn Fuel drain; running out of Fuel leaves a Gear unable to attack or repair. Equip Frame HP50 / Frame HP90 for emergency mid-boss healing and pair an S Charger or X Charger so a single Charge command replenishes hundreds of Fuel at once.',
                },
            ],
        },
        {
            id: 'anima_omnigears',
            title: 'Gear Upgrades & Hyper Mode',
            defaultOpen: false,
            entries: [
                {
                    id: 'ref_omnigear_list',
                    title: 'Every Omnigear & Alignment Location',
                    revealWhen: XG_ON_DISC_2,
                    summary:
                        'Brigandier → El-Andvari (Ft. Jasper / Nisan Mausoleum, Disc 1); Weltall → Weltall-2 (Taura’s House, Disc 2) → Xenogears (Bethlehem / Snowfield, Chapter 66); Heimdal → El-Fenrir (Taura’s House, Disc 2); Renmazuo → El-Renmazuo (Anima Relic 1, Disc 2); Stier → El-Stier (Anima Relic 2, Disc 2).',
                },
                {
                    id: 'ref_hyper_mode',
                    title: 'Attack Level 3 & Hyper Mode',
                    revealWhen: XG_ON_DISC_2,
                    summary:
                        'At Attack Level 3, Gears build Hyper Mode probability (indicated by the gold infinity gauge), unlocking three-turn god-tier X-button finishers. Weltall-2 can force Hyper Mode immediately at a heavy Fuel cost, while the awakened Xenogears starts with near-guaranteed innate Hyper Mode activation.',
                },
            ],
        },
        {
            id: 'missables_checklist',
            title: 'Permanent Missables',
            defaultOpen: false,
            entries: [
                {
                    id: 'ref_missable_badges',
                    title: 'Three Children’s Badges (RPS, Hide & Seek, Tag)',
                    summary:
                        '1) RPS Badge: win 5 straight rounds in Lahan Village BEFORE climbing to Citan’s House. 2) H&S Badge: find the boy in each of his hiding places in Bledavik. 3) Tag Badge: bring the three chickens back to the coop at the orphanage in Aquvy. Keep all three: a Chu-chu beside a display case takes them later, still on the first disc, for an A Charger and a Power Ring S.',
                },
                {
                    id: 'ref_missable_etherdoubler',
                    title: 'EtherDoubler from Nisan & Nortune',
                    summary:
                        'Nisan’s Accessory Shop sells the EtherDoubler for 30,000 G. Nortune’s arena gives one once your total Battle Points reach 8,000, if you hold none.',
                },
                {
                    id: 'ref_missable_zeboim_lighthouse',
                    title: 'EtherDoubler & Disc 2 Zeboim Lighthouse',
                    revealWhen: XG_ON_DISC_2,
                    summary:
                        'A chest in the second Anima Relic dungeon holds another EtherDoubler. Before entering Deus, dive to Zeboim Lighthouse with Emeralda in the active party to trigger her permanent Adult awakening and unlock Big Joe’s GNRS50 shop.',
                },
            ],
        },
        /* the game's manual, after the pack's own sections (manual.ts; manual.test.ts holds it) */
        ...XG_MANUAL,
    ],
    chips: [
        {
            id: 'xg_where_next',
            label: 'Next objective & missables here',
            prompt: 'In Xenogears I am on Disc {counter:disc} at {location} (Chapter index {counter:chapter}, scenario progress {counter:storyProgress}, Leader Lv {counter:level} HP {counter:hp}/{counter:maxHp}, {counter:gold} G). Where should I head next, and are there any missable Badges, shop items, or chests nearby?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'xg_gear_and_deathblows',
            label: 'Best Deathblows & Gear tuning now',
            prompt: 'In Xenogears at {location} (Leader Lv {counter:level}, {counter:deathblowsLearned} Deathblows, {counter:gearsUnlocked}/15 Gears, Lead Gear HP {counter:gearHp}/{counter:gearMaxHp} Fuel {counter:gearFuel}/{counter:gearMaxFuel}), which Deathblow combos, Engine/Frame upgrades, and Gear Parts should I run for upcoming bosses?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'xg_disc2_endgame',
            label: 'Omnigear, Lighthouse & Deus prep',
            prompt: 'I am on Disc 2 of Xenogears at {location} (progress {counter:storyProgress}, {counter:gearsUnlocked}/15 Gears, {counter:rareEquipHeld}/16 rare equipment pieces). Which Anima Relic dungeons, Zeboim Lighthouse steps, or Gear parts (GNRS50, Frame HP90) should I finish before entering Deus?',
            when: XG_ON_DISC_2,
        },
    ],
    pinRules: [],
    pinCategories: [
        { id: PIN_CATEGORIES.exits, label: 'Exits & Passages', shownByDefault: true, icon: 'door' },
        { id: PIN_CATEGORIES.chests, label: 'Treasure Chests', shownByDefault: true, icon: 'bonus' },
        { id: PIN_CATEGORIES.save_points, label: 'Memory Cubes', shownByDefault: true, icon: 'secret' },
        { id: PIN_CATEGORIES.towns, label: 'Towns & Sanctuaries', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.dungeons, label: 'Dungeons & Relics', shownByDefault: true, icon: 'enemy' },
    ],
};

function chapterTitleFor(index: number): string {
    return XG_CHAPTER_MISSIONS[index]?.fallbackTitle ?? `Chapter ${index + 1}`;
}

function buildXgStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const label = xgLocationName(state.locationId);
    const chIdx = c['chapter'];
    const right = chIdx !== undefined ? chapterTitleFor(chIdx) : undefined;
    const goldSegment =
        c['gold'] !== undefined ? `${c['gold'].toLocaleString('en-US')} G` : undefined;

    if (
        state.flags['onGear'] &&
        c['gearHp'] !== undefined &&
        c['gearMaxHp'] !== undefined &&
        c['gearMaxHp'] > 0
    ) {
        const gHp = c['gearHp'];
        const gMax = c['gearMaxHp'];
        const fuel = c['gearFuel'];
        const maxFuel = c['gearMaxFuel'];
        const parts = [`Gear HP ${gHp}/${gMax}`];
        const shortParts = [`G-HP ${gHp}/${gMax}`];
        if (fuel !== undefined && maxFuel !== undefined) {
            parts.push(`Fuel ${fuel}/${maxFuel}`);
            shortParts.push(`Fuel ${fuel}`);
        }
        if (goldSegment !== undefined) parts.push(goldSegment);
        const lowHp = gHp * 4 <= gMax;
        const lowFuel =
            fuel !== undefined && maxFuel !== undefined && maxFuel > 0 && fuel * 5 <= maxFuel;
        return {
            label,
            detail: parts.join(' · '),
            detailShort: shortParts.join(' · '),
            ...(right !== undefined ? { right } : {}),
            tone: lowHp || lowFuel ? 'warning' : 'normal',
        };
    }

    if (c['hp'] === undefined || c['maxHp'] === undefined) {
        return {
            label,
            ...(goldSegment !== undefined ? { detail: goldSegment } : {}),
            ...(right !== undefined ? { right } : {}),
            tone: 'normal',
        };
    }

    const hp = c['hp'];
    const maxHp = c['maxHp'];
    const parts: string[] = [];
    const shortParts: string[] = [];
    if (c['level'] !== undefined) {
        parts.push(`Lv ${c['level']}`);
        shortParts.push(`Lv ${c['level']}`);
    }
    parts.push(`HP ${hp}/${maxHp}`);
    shortParts.push(`HP ${hp}/${maxHp}`);
    if (c['ep'] !== undefined && c['maxEp'] !== undefined) {
        parts.push(`EP ${c['ep']}/${c['maxEp']}`);
    }
    if (goldSegment !== undefined) parts.push(goldSegment);

    return {
        label,
        detail: parts.join(' · '),
        detailShort: shortParts.join(' · '),
        ...(right !== undefined ? { right } : {}),
        tone: maxHp > 0 && hp * 4 <= maxHp ? 'warning' : 'normal',
    };
}

export const xenogearsPack: GamePack = {
    /* Zohar Modifier amethyst-violet & dark Solaris cockpit slate */
    theme: psxTheme({
        base: '#171029',
        accent: '#c78dff',
        page: ['#ece0fa', '#c5aee3'],
        tabTitles: { inventory: 'Hangar', reference: 'Zohar' },
        tabIcons: {
            map: 'icon_compass_ring',
            inventory: 'icon_zohar_emblem',
            missions: 'icon_fei',
            reference: 'icon_citan',
            chat: 'icon_elly',
        },
    }),
    id: XG_GAME_ID,
    title: 'Xenogears',
    world: { unitsPerMeter: 64, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildXgStatusStrip,
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const inv = state.inventory ?? [];
        const heroes = XG_HEROES.filter(h => inv.includes(h.id)).map(h => h.label);
        const gears = XG_GEARS.filter(g => inv.includes(g.id)).map(g => g.label);
        const keyItems = XG_KEY_ITEMS.filter(k => inv.includes(k.id)).map(
            k => k.label,
        );

        const mode = state.flags['gameOver']
            ? `party wiped in battle at ${xgLocationName(state.locationId)}`
            : state.flags['inBattle']
              ? `in battle at ${xgLocationName(state.locationId)}`
              : state.flags['inBattlingArena']
                ? 'fighting in the Nortune 3D Gear Battling Arena'
                : state.flags['yggdrasilFlying']
                  ? `piloting the Yggdrasil in flight across ${xgLocationName(state.locationId)}`
                  : state.flags['onYggdrasil']
                    ? `cruising aboard the Yggdrasil across ${xgLocationName(state.locationId)}`
                    : state.flags['onGear']
                      ? `mounted in Gears at ${xgLocationName(state.locationId)}`
                      : `exploring ${xgLocationName(state.locationId)}`;

        const lines: string[] = [];
        const headerParts: string[] = [];
        if (c['disc'] !== undefined) headerParts.push(`Disc ${c['disc']}`);
        if (c['chapter'] !== undefined) {
            const chIdx = c['chapter'];
            const progNote =
                c['storyProgress'] !== undefined ? ` (scenario progress ${c['storyProgress']})` : '';
            headerParts.push(`Chapter ${chIdx + 1}/68${progNote}`);
        }
        headerParts.push(mode);
        lines.push(headerParts.join(', '));

        if (c['hp'] !== undefined && c['maxHp'] !== undefined) {
            const lvText = c['level'] !== undefined ? `Lv ${c['level']}: ` : '';
            const statParts = [`HP ${c['hp']}/${c['maxHp']}`];
            if (c['ep'] !== undefined && c['maxEp'] !== undefined) {
                statParts.push(`EP ${c['ep']}/${c['maxEp']}`);
            }
            if (c['expToNext'] !== undefined) statParts.push(`${c['expToNext']} Exp to the next level`);
            if (c['atk'] !== undefined) statParts.push(`Atk ${c['atk']}`);
            if (c['def'] !== undefined) statParts.push(`Def ${c['def']}`);
            if (c['agi'] !== undefined) statParts.push(`Agi ${c['agi']}`);
            if (c['eth'] !== undefined) statParts.push(`Eth ${c['eth']}`);
            if (c['ethDef'] !== undefined) statParts.push(`EthDef ${c['ethDef']}`);
            if (c['deathblowsLearned'] !== undefined) {
                statParts.push(`${c['deathblowsLearned']} Deathblows`);
            }
            lines.push(`Leader ${lvText}${statParts.join(', ')}`);
        }

        if (
            c['gearHp'] !== undefined &&
            c['gearMaxHp'] !== undefined &&
            c['gearMaxHp'] > 0 &&
            (state.flags['onGear'] || (c['gearsUnlocked'] ?? 0) > 0)
        ) {
            const fuelNote =
                c['gearFuel'] !== undefined && c['gearMaxFuel'] !== undefined
                    ? `, Fuel ${c['gearFuel']}/${c['gearMaxFuel']}`
                    : '';
            lines.push(`Lead Gear: HP ${c['gearHp']}/${c['gearMaxHp']}${fuelNote}`);
        }

        const tallyParts: string[] = [];
        if (c['gold'] !== undefined) tallyParts.push(`${c['gold']} G`);
        if (c['heroesRecruited'] !== undefined) {
            tallyParts.push(`${c['heroesRecruited']}/9 heroes`);
        }
        if (c['gearsUnlocked'] !== undefined) {
            tallyParts.push(`${c['gearsUnlocked']}/15 Gears`);
        }
        if (c['keyItemsHeld'] !== undefined) {
            tallyParts.push(`${c['keyItemsHeld']}/${XG_KEY_ITEMS.length} Key Items`);
        }
        if (tallyParts.length > 0) lines.push(tallyParts.join(', '));

        if (heroes.length > 0) lines.push(`Roster: ${heroes.join(', ')}`);
        if (gears.length > 0) lines.push(`Hangar Gears: ${gears.join(', ')}`);
        if (keyItems.length > 0) lines.push(`Key Items held: ${keyItems.join(', ')}`);
        return lines;
    },
};
