import type {
    Catalogue,
    CatalogueCounter,
    CatalogueMission,
    CollectibleSet,
    Condition,
    GamePack,
    ReferenceEntry,
    Walkthrough,
} from '@gameslate/sdk';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { SOTN_GAME_ID } from './addresses.js';
import {
    inSecondCastle,
    SOTN_KEY_GEAR,
    SOTN_MILESTONES,
    SOTN_RELICS,
    SOTN_SPELLS,
    SOTN_SUBWEAPONS,
    familiarExpCounter,
    familiarLevelCounter,
    SOTN_FAMILIARS,
    type SotnMilestoneSpec,
} from './items.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { sotnLocationName } from './places.js';
import { SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { SOTN_ENEMY_NOTES_FILE } from './enemies.js';
import {
    SOTN_MAX_UPS_SET,
    SOTN_PICKUP_ITEMS_KEY,
    SOTN_PICKUP_SET,
    SOTN_PICKUPS_FILE,
    SOTN_ROOM_ITEMS_SET,
    sotnMaxUpEntries,
} from './pickups.js';
import { SOTN_ROOMS_FILE, SOTN_ROOMS_KEY } from './rooms.js';
import {
    placeReachedWhen,
    SECOND_CASTLE_OPEN,
    SOTN_ENEMY_LIST_SET,
    SOTN_MAP_COVERAGE_COUNTER,
    SOTN_ROOMS_SET,
} from './story.js';
import { bossClearTimes, buildSotnStatusStrip, describeSotnState } from './views.js';

const OBTAINABLE_RELICS = SOTN_RELICS.filter(r => r.group !== 'extra');
const MOVEMENT_AND_ABILITY_RELICS = OBTAINABLE_RELICS.filter(
    r => r.group === 'movement' || r.group === 'ability',
);
const FAMILIAR_RELICS = OBTAINABLE_RELICS.filter(r => r.group === 'familiar');
const VLAD_RELICS = OBTAINABLE_RELICS.filter(r => r.group === 'vlad');
export const FIRST_CASTLE_RELICS = OBTAINABLE_RELICS.filter(r => !inSecondCastle(r.locationId));
export const SECOND_CASTLE_RELICS = OBTAINABLE_RELICS.filter(r => inSecondCastle(r.locationId));

/** What the second castle holds stays out of sight until it opens (SOTN-02). */
const revealedWith = (locationId: string): { revealWhen?: Condition } =>
    inSecondCastle(locationId) ? { revealWhen: SECOND_CASTLE_OPEN } : {};

function usesOf(summary: string): string[] {
    return summary
        .split(/(?<=\.)\s+/)
        .map(s => s.replace(/\.$/, ''))
        .filter(s => s.length > 0);
}

const hasStaticOrbPin = (r: (typeof OBTAINABLE_RELICS)[number]): boolean =>
    r.id !== 'relic_jewel_of_open' && r.group !== 'vlad';

const itemGuide: ReferenceEntry[] = [
    ...OBTAINABLE_RELICS.map(
        (r): ReferenceEntry => ({
            id: r.id,
            title: r.label,
            item: r.id,
            ...specToGuideFacts(r),
            uses: usesOf(r.summary),
            ...(hasStaticOrbPin(r) ? { pinId: `pin_${r.id}` } : {}),
            locationId: r.locationId,
            ...revealedWith(r.locationId),
        }),
    ),
    ...SOTN_KEY_GEAR.map(
        (g): ReferenceEntry => ({
            id: g.id,
            title: g.label,
            item: g.id,
            ...specToGuideFacts(g),
            uses: usesOf(g.summary),
            ...revealedWith(g.locationId),
        }),
    ),
    ...SOTN_SUBWEAPONS.map(
        (s): ReferenceEntry => ({
            id: s.id,
            title: s.label,
            item: s.id,
            where: 'Candles across the castle.',
            needs: ['relic_cube_of_zoe'],
            uses: usesOf(s.summary),
        }),
    ),
];

const WALKTHROUGH: Walkthrough = {
    chapters: [
        {
            id: 'prologue_and_entrance',
            title: 'Prologue & Castle Entrance',
            locationId: 'castle-entrance',
            steps: [
                {
                    id: 'beat_prologue_dracula',
                    title: 'Defeat Dracula as Richter in the prologue',
                    text: 'Whip the throne-room pillars for Holy Water or Cross, dodge Dracula’s fireballs, and strike his head until his demon form falls.',
                    done: { flag: 'ta_0' },
                    locationId: 'prologue-bloodlines',
                },
                {
                    id: 'collect_cube_of_zoe',
                    title: 'Claim Cube of Zoe before Alchemy Laboratory',
                    text: 'After Death strips Alucard’s heirloom gear in Castle Entrance, climb to the base of the central shaft and touch the Relic orb so candles drop hearts and sub-weapons.',
                    done: { has: 'relic_cube_of_zoe' },
                    pinId: 'pin_relic_cube_of_zoe',
                    locationId: 'castle-entrance',
                },
                {
                    id: 'beat_slogra_gaibon',
                    title: 'Defeat Slogra & Gaibon in Alchemy Laboratory',
                    text: 'Press up through the laboratory vats and defeat Death’s twin lieutenants to reach Marble Gallery.',
                    done: { flag: 'ta_6' },
                    locationId: 'alchemy-laboratory',
                },
            ],
        },
        {
            id: 'outer_wall_and_library',
            title: 'Marble Gallery, Outer Wall & Long Library',
            locationId: 'long-library',
            steps: [
                {
                    id: 'meet_maria_clock',
                    title: 'Speak with Maria in the Central Clock Chamber',
                    text: 'Cross the long Marble Gallery corridor to the giant pendulum clock to meet Maria Renard, then continue east to the Outer Wall.',
                    done: { flag: 'ta_26' },
                    locationId: 'marble-gallery',
                },
                {
                    id: 'claim_soul_of_wolf',
                    title: 'Defeat Doppleganger10 & take Soul of Wolf',
                    text: 'Defeat your shadow double on the Outer Wall, activate the elevator switch, and ride or climb to the top cage for Soul of Wolf.',
                    done: { has: 'relic_soul_of_wolf' },
                    pinId: 'pin_relic_soul_of_wolf',
                    locationId: 'outer-wall',
                },
                {
                    id: 'buy_jewel_of_open',
                    title: 'Buy Jewel of Open from the Master Librarian',
                    text: 'Enter Long Library from the upper Outer Wall and buy Jewel of Open from the Master Librarian so glowing blue doors across the castle unseal.',
                    done: { has: 'relic_jewel_of_open' },
                    locationId: 'long-library',
                },
            ],
        },
        {
            id: 'mist_and_bat',
            title: 'Double Jump, Form of Mist & Soul of Bat',
            locationId: 'colosseum',
            steps: [
                {
                    id: 'claim_leap_stone',
                    title: 'Climb Royal Chapel to Castle Keep for Leap Stone',
                    text: 'Unseal the blue door in Alchemy Laboratory to enter Royal Chapel, defeat Hippogryph, and grab Leap Stone inside the lower Keep tower for double-jump.',
                    done: { has: 'relic_leap_stone' },
                    needs: ['relic_jewel_of_open'],
                    pinId: 'pin_relic_leap_stone',
                    locationId: 'castle-keep',
                },
                {
                    id: 'claim_form_of_mist',
                    title: 'Take Form of Mist from the Colosseum',
                    text: 'Enter Colosseum via Olrox’s Quarters or Royal Chapel, defeat Minotaur and Werewolf, and collect Form of Mist behind the arena.',
                    done: { has: 'relic_form_of_mist' },
                    pinId: 'pin_relic_form_of_mist',
                    locationId: 'colosseum',
                },
                {
                    id: 'claim_soul_of_bat',
                    title: 'Pass the Library Mist Grate for Soul of Bat',
                    text: 'Return to Long Library, drift through the iron grate in Mist form, and take Soul of Bat to unlock full flight across the castle.',
                    done: { has: 'relic_soul_of_bat' },
                    needs: ['relic_form_of_mist'],
                    pinId: 'pin_relic_soul_of_bat',
                    locationId: 'long-library',
                },
            ],
        },
        {
            id: 'two_rings_and_holy_glasses',
            title: 'The two rings',
            locationId: 'marble-gallery',
            steps: [
                {
                    id: 'claim_echo_of_bat',
                    title: "Defeat Olrox for Echo of Bat",
                    text: "Fly into the upper halls of Olrox's Quarters, defeat Olrox, and claim Echo of Bat so sonar lights up pitch-black rooms.",
                    done: { has: 'relic_echo_of_bat' },
                    needs: ['relic_soul_of_bat'],
                    pinId: 'pin_relic_echo_of_bat',
                    locationId: 'olroxs-quarters',
                },
                {
                    id: 'claim_gold_ring',
                    title: 'Win the Gold Ring',
                    text: 'Enter Underground Caverns, find the rosy save portal into Nightmare, and defeat Succubus for the Gold Ring.',
                    done: { any: [{ has: 'gear_gold_ring' }, { flag: 'ta_9' }] },
                    locationId: 'underground-caverns',
                },
                {
                    id: 'claim_spike_breaker',
                    title: 'Recover Spike Breaker in Catacombs',
                    text: 'Descend through Abandoned Mine into Catacombs and use Echo of Bat across the dark eastern spike corridor to reach Spike Breaker armor.',
                    done: { has: 'gear_spike_breaker' },
                    needs: ['relic_soul_of_bat', 'relic_echo_of_bat'],
                    locationId: 'catacombs',
                },
                {
                    id: 'claim_silver_ring',
                    title: 'Cross Royal Chapel’s Spike Corridor for Silver Ring',
                    text: 'Wear Spike Breaker and take Form of Mist to the top-left of Royal Chapel: walk the spike hallway, pass its door as mist, and claim the Silver Ring.',
                    done: { has: 'gear_silver_ring' },
                    needs: ['gear_spike_breaker', 'relic_form_of_mist'],
                    locationId: 'royal-chapel',
                },
                {
                    id: 'claim_holy_glasses',
                    title: 'Wear Both Rings in the Clock Chamber for Holy Glasses',
                    text: 'Equip Gold Ring and Silver Ring together in Marble Gallery’s central clock room to open the floor into Castle Center, where Maria hands you Holy Glasses.',
                    done: { any: [{ has: 'gear_holy_glasses' }, { flag: 'ta_24' }] },
                    needs: ['gear_gold_ring', 'gear_silver_ring'],
                    locationId: 'center-cube',
                },
                {
                    id: 'free_richter_belmont',
                    title: 'The Keep’s throne room',
                    text: 'Equip Holy Glasses before entering Castle Keep’s throne room, then strike the floating green orb above Richter Belmont to break Shaft’s spell and unveil the Inverted Castle.',
                    done: { flag: 'ta_14' },
                    needs: ['gear_holy_glasses'],
                    locationId: 'castle-keep',
                },
            ],
        },
        {
            id: 'inverted_castle_and_vlad',
            revealWhen: SECOND_CASTLE_OPEN,
            title: 'Beyond the throne room',
            locationId: 'reverse-center',
            steps: [
                {
                    id: 'collect_ring_of_vlad',
                    title: 'Defeat Darkwing Bat',
                    text: 'Cross Reverse Clock Tower and defeat Darkwing Bat for Ring of Vlad.',
                    done: { has: 'relic_ring_of_vlad' },
                    locationId: 'reverse-clock-tower',
                },
                {
                    id: 'collect_heart_of_vlad',
                    title: 'Defeat Medusa',
                    text: 'Descend Anti-Chapel and slay Medusa to recover Heart of Vlad.',
                    done: { has: 'relic_heart_of_vlad' },
                    locationId: 'anti-chapel',
                },
                {
                    id: 'collect_tooth_of_vlad',
                    title: 'Defeat The Creature',
                    text: 'Enter Reverse Outer Wall’s boss chamber and defeat The Creature for Tooth of Vlad.',
                    done: { has: 'relic_tooth_of_vlad' },
                    locationId: 'reverse-outer-wall',
                },
                {
                    id: 'collect_rib_of_vlad',
                    title: 'Defeat Akmodan II',
                    text: "Explore Death Wing's Lair and defeat Akmodan II for Rib of Vlad.",
                    done: { has: 'relic_rib_of_vlad' },
                    locationId: 'death-wings-lair',
                },
                {
                    id: 'collect_eye_of_vlad',
                    title: 'Defeat Death',
                    text: 'Climb Cave and defeat Death to secure Eye of Vlad, completing all five Relics.',
                    done: { has: 'relic_eye_of_vlad' },
                    locationId: 'cave',
                },
                {
                    id: 'defeat_shaft_and_dracula',
                    title: 'The last chamber',
                    text: 'Bring all five Relics of Vlad to the central clock chamber of Black Marble Gallery to unseal Reverse Castle Center and defeat Shaft and Dracula.',
                    done: { flag: 'ta_28' },
                    needs: [
                        'relic_heart_of_vlad',
                        'relic_tooth_of_vlad',
                        'relic_rib_of_vlad',
                        'relic_ring_of_vlad',
                        'relic_eye_of_vlad',
                    ],
                    locationId: 'reverse-center',
                },
            ],
        },
    ],
};

const collectibles: CollectibleSet[] = [
    {
        id: 'castle_relics',
        title: 'Castle Relics',
        noun: 'Relic',
        icon: 'sotn_relic_0',
        counter: 'relicsFound',
        entries: FIRST_CASTLE_RELICS.map(r => ({
            id: r.id,
            name: r.label,
            ...specToChecklistFacts(r),
            locationId: r.locationId,
            locationName: sotnLocationName(r.locationId),
            ...(hasStaticOrbPin(r) ? { pinId: `pin_${r.id}` } : {}),
            collectedBy: { has: r.id },
        })),
    },
    {
        id: 'second_castle_relics',
        revealWhen: SECOND_CASTLE_OPEN,
        title: 'Inverted Castle Relics',
        noun: 'Relic',
        icon: 'sotn_relic_9',
        counter: 'secondCastleRelics',
        entries: SECOND_CASTLE_RELICS.map(r => ({
            id: `second_${r.id}`,
            name: r.label,
            ...specToChecklistFacts(r),
            locationId: r.locationId,
            locationName: sotnLocationName(r.locationId),
            ...(hasStaticOrbPin(r) ? { pinId: `pin_${r.id}` } : {}),
            collectedBy: { has: r.id },
        })),
    },
    {
        /* Rooms Explored opens what's left (design rule 12, SOTN-22), built from the disc */
        id: SOTN_ROOMS_SET,
        title: 'Rooms',
        noun: 'Room',
        counter: 'roomsExplored',
        localSource: { file: SOTN_ROOMS_FILE, key: SOTN_ROOMS_KEY },
        rows: 'left',
    },
    {
        /* Life and Heart Max-Ups, ticked by the game's bit for each (SOTN-25, design rule 12) */
        id: SOTN_MAX_UPS_SET,
        title: 'Max-Ups',
        noun: 'Max-Up',
        counter: 'lifeMaxUps',
        entries: sotnMaxUpEntries(),
    },
    {
        /* every other fixed item in a room, named from the player's disc (SOTN-25) */
        id: SOTN_ROOM_ITEMS_SET,
        title: 'Items in Rooms',
        noun: 'Item',
        counter: 'roomItems',
        localSource: { file: SOTN_PICKUPS_FILE, key: SOTN_PICKUP_ITEMS_KEY },
        rows: 'left',
    },
    {
        id: 'alucard_spells',
        title: 'Alucard Spells (8)',
        noun: 'Spell',
        counter: 'spellsKnown',
        entries: SOTN_SPELLS.map(s => ({
            id: s.id,
            name: s.title,
            collectedBy: { flag: s.flagId },
        })),
    },
];

/**
 * In the Keep, before its throne-room fight, without the Holy Glasses: the fight there can end
 * the game early (SOTN-05). Richter's own game has no such fight.
 */
export const BAD_ENDING_RISK: Condition = {
    all: [
        { at: 'castle-keep' },
        { not: { flag: 'ta_14' } },
        { not: { has: 'gear_holy_glasses' } },
        { not: { flag: 'isRichter' } },
    ],
};

/** Richter's own moves: once he's played, or the game is beaten and his mode is open (SOTN-02). */
const RICHTER_PLAYED: Condition = { any: [{ flag: 'isRichter' }, { flag: 'ta_28' }] };


/* a step names the boss or the find of its place, so it waits for the place as its quest does */
function withStepReveals(w: Walkthrough): Walkthrough {
    return {
        ...w,
        chapters: w.chapters.map(c => ({
            ...c,
            steps: c.steps.map(st => {
                const reveal = st.locationId ? placeReachedWhen(st.locationId) : undefined;
                return reveal ? { ...st, revealWhen: reveal } : st;
            }),
        })),
    };
}

function milestoneToMission(ms: SotnMilestoneSpec): CatalogueMission {
    const reachedWhen = placeReachedWhen(ms.locationId);
    return {
        id: ms.id,
        title: ms.title,
        location: sotnLocationName(ms.locationId),
        group: ms.group,
        section: ms.group === 'main' ? 'Castle Progression & Guardians' : 'Optional Castle Bosses',
        done: { flag: ms.flagId },
        ...(reachedWhen ? { revealWhen: reachedWhen } : {}),
    };
}

const catalogue: Catalogue = {
    variants: [
        { id: 'alucard', label: 'Alucard' },
        { id: 'richter', label: 'Richter Belmont' },
    ],
    items: [
        ...SOTN_RELICS.map(r => ({
            id: r.id,
            label: r.label,
            short: r.short,
            icon: r.iconId,
            category: 'Relic',
            source: r.where,
            ...revealedWith(r.locationId),
        })),
        ...SOTN_SUBWEAPONS.map(s => ({
            id: s.id,
            label: s.label,
            short: s.short,
            icon: s.iconId,
            category: 'Sub-Weapon',
        })),
        ...SOTN_KEY_GEAR.map(g => ({
            id: g.id,
            label: g.label,
            short: g.short,
            icon: g.iconId,
            category: 'Heirloom & Key Gear',
            source: g.where,
            ...revealedWith(g.locationId),
        })),
    ],
    counters: [
        { id: 'hp', label: 'HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Max MP' },
        { id: 'hearts', label: 'Hearts', max: 'maxHearts', amount: true },
        { id: 'maxHearts', label: 'Max Hearts' },
        { id: 'level', label: 'Level', max: 99, amount: true },
        { id: 'exp', label: 'Experience' },
        { id: 'gold', label: 'Gold' },
        { id: 'str', label: 'STR' },
        { id: 'con', label: 'CON' },
        { id: 'int', label: 'INT' },
        { id: 'lck', label: 'LCK' },
        { id: 'attRight', label: 'Right Hand ATT' },
        { id: 'attLeft', label: 'Left Hand ATT' },
        { id: 'def', label: 'DEF', role: 'armor' },
        {
            id: 'relicsFound',
            label: 'Castle Relics',
            max: FIRST_CASTLE_RELICS.length,
            icon: 'sotn_relic_0',
        },
        {
            id: 'secondCastleRelics',
            label: 'Inverted Castle Relics',
            revealWhen: SECOND_CASTLE_OPEN,
            max: SECOND_CASTLE_RELICS.length,
            icon: 'sotn_relic_9',
        },
        {
            id: 'vladRelics',
            label: 'Relics of Vlad',
            max: VLAD_RELICS.length,
            icon: 'sotn_relic_25',
            revealWhen: SECOND_CASTLE_OPEN,
            /* Vlad's relics are among the second castle's (design rule 12) */
            opens: { checklist: 'second_castle_relics' },
        },
        { id: 'spellsKnown', label: 'Spells Learned', max: 8 },
        /* SOTN-26: each familiar as its menu shows it, once its card is held */
        ...SOTN_FAMILIARS.flatMap((f): CatalogueCounter[] => [
            { id: familiarLevelCounter(f), label: `${f.label} Lv`, max: 99, amount: true, revealWhen: { has: f.cardRelicId } },
            {
                id: familiarExpCounter(f),
                label: `${f.label} EXP`,
                max: 100,
                amount: true,
                revealWhen: { has: f.cardRelicId },
            },
        ]),
        { id: 'lifeMaxUps', label: 'Life Max-Ups', max: 'lifeMaxUpsTotal' },
        { id: 'lifeMaxUpsTotal', label: 'Life Max-Ups to Find' },
        {
            id: 'heartMaxUps',
            label: 'Heart Max-Ups',
            max: 'heartMaxUpsTotal',
            opens: { checklist: SOTN_MAX_UPS_SET },
        },
        { id: 'heartMaxUpsTotal', label: 'Heart Max-Ups to Find' },
        { id: 'roomItems', label: 'Items Found', max: 'roomItemsTotal' },
        { id: 'roomItemsTotal', label: 'Items to Find' },
        { id: 'familiarLevel', label: 'Active Familiar Lv', max: 99, amount: true },
        { id: 'roomsExplored', label: 'Rooms Explored', max: 'roomsTotal' },
        { id: 'roomsTotal', label: 'Rooms to Explore' },
        {
            id: 'roomsHere',
            label: 'Rooms Explored Here',
            max: 'roomsHereTotal',
            opens: { checklist: SOTN_ROOMS_SET },
        },
        { id: 'roomsHereTotal', label: 'Rooms Here' },
        SOTN_MAP_COVERAGE_COUNTER,
        { id: 'bossesDefeated', label: 'Bosses Defeated' },
        { id: 'enemiesInRoom', label: 'Enemies in Room' },
        { id: 'kills', label: 'Total Kills' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    flagSets: [SOTN_CASTLE_MAP_SET, SOTN_ENEMY_LIST_SET, SOTN_PICKUP_SET],
    counterRow: [
        { kind: 'count', counter: 'relicsFound', label: 'Relics' },
        /* the counter row draws whatever is read, revealWhen or not (sdk 0.6.0), so the second
         * castle's counts stay in the Items cards, which honour it */
        { kind: 'count', counter: SOTN_MAP_COVERAGE_COUNTER.id, label: 'Map' },
        { kind: 'count', counter: 'hearts', label: 'Hearts' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'alucard_vitals',
            title: 'Vitals & Attributes',
            counters: [
                'hp',
                'mp',
                'hearts',
                'level',
                'str',
                'con',
                'int',
                'lck',
                'attRight',
                'attLeft',
                'def',
                'familiarLevel',
            ],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'castle_progress',
            title: 'Castle Exploration & Records',
            counters: [
                'roomsExplored',
                'roomsHere',
                SOTN_MAP_COVERAGE_COUNTER.id,
                'relicsFound',
                'secondCastleRelics',
                'vladRelics',
                'lifeMaxUps',
                'heartMaxUps',
                'roomItems',
                'spellsKnown',
                'bossesDefeated',
                'enemiesInRoom',
                'gold',
                'exp',
                'kills',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'subweapon_slot',
            title: 'Current Sub-Weapon',
            columns: 9,
            pick: 'one',
            slots: SOTN_SUBWEAPONS.map(s => s.id),
        },
        {
            kind: 'slotGrid',
            id: 'vlad_relics_grid',
            title: 'Relics of Vlad',
            revealWhen: SECOND_CASTLE_OPEN,
            columns: 5,
            slots: VLAD_RELICS.map(r => r.id),
        },
        {
            kind: 'slotGrid',
            id: 'movement_ability_relics_grid',
            title: 'Form, Movement & Ability Relics',
            columns: 6,
            slots: MOVEMENT_AND_ABILITY_RELICS.map(r => r.id),
        },
        {
            kind: 'slotGrid',
            id: 'familiar_cards_grid',
            title: 'Familiar Cards',
            columns: 5,
            slots: FAMILIAR_RELICS.map(r => r.id),
        },
        {
            kind: 'counters',
            id: 'familiars',
            title: 'Familiars',
            counters: SOTN_FAMILIARS.flatMap(f => [familiarLevelCounter(f), familiarExpCounter(f)]),
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'key_gear_grid',
            title: 'Progression Rings, Glasses & Alucard Heirlooms',
            columns: 5,
            slots: SOTN_KEY_GEAR.map(g => g.id),
        },
    ],
    missions: SOTN_MILESTONES.map(milestoneToMission),
    missionSections: [
        {
            section: 'Castle Progression & Guardians',
            note: 'Key bosses and story milestones from the prologue to the end.',
        },
        {
            section: 'Optional Castle Bosses',
            note: 'Bosses the story doesn’t need you to beat.',
        },
    ],
    collectibles,
    itemGuide,
    walkthrough: withStepReveals(WALKTHROUGH),
    reference: [
        {
            id: 'spells_commands',
            title: 'Alucard Spells & Button Inputs',
            intro: 'Cast any spell directly with its directional motion + Attack at any point in the game; performing one automatically records it in your Spells menu.',
            defaultOpen: true,
            entries: SOTN_SPELLS.map(sp => ({
                id: `ref_${sp.id}`,
                title: sp.title,
                summary: sp.effect,
                sequence: [...sp.sequence],
                ...(sp.needs ? { needs: [...sp.needs] } : {}),
                ...(sp.needsText ? { needsText: sp.needsText } : {}),
                ...(sp.castNote ? { notes: [sp.castNote] } : {}),
                done: { flag: sp.flagId },
            })),
        },
        {
            id: 'movement_gates',
            title: 'Gates',
            defaultOpen: false,
            entries: [
                {
                    id: 'gate_blue_doors',
                    title: 'Glowing Blue Magic Doors',
                    summary: 'Purchase Jewel of Open from the Master Librarian’s shop in Long Library.',
                    done: { has: 'relic_jewel_of_open' },
                },
                {
                    id: 'gate_iron_grates',
                    title: 'Iron Mist Grates',
                    summary: 'Win Form of Mist in Colosseum; add Power of Mist from Castle Keep for sustained flight through long grates.',
                    done: { has: 'relic_form_of_mist' },
                },
                {
                    id: 'gate_vertical_shafts',
                    title: 'High Ceilings & Vertical Chasms',
                    summary: 'Leap Stone grants double-jump, Gravity Boots add the ↓, ↑ + Jump super-jump, and Soul of Bat unlocks full flight.',
                    done: { has: 'relic_soul_of_bat' },
                },
                {
                    id: 'gate_dark_spikes',
                    title: 'Catacombs & Royal Chapel Spike Corridors',
                    summary: 'Use Echo of Bat to see in Catacombs’ pitch-black maze for Spike Breaker armor, then wear Spike Breaker through Royal Chapel’s spike hall for Silver Ring.',
                    done: { has: 'gear_silver_ring' },
                    needs: ['relic_echo_of_bat', 'gear_spike_breaker'],
                },
                {
                    /* the throne room's secret waits for the glasses (SOTN-02) */
                    id: 'gate_inverted_castle',
                    title: 'Holy Glasses in the Keep',
                    summary: 'Wear the Holy Glasses for the fight in Castle Keep, and strike what they let you see instead of Richter: the castle has more to show you after.',
                    done: { flag: 'ta_14' },
                    needs: ['gear_holy_glasses'],
                    revealWhen: { has: 'gear_holy_glasses' },
                },
            ],
        },
        {
            id: 'richter_moves',
            title: 'Richter’s Moves',
            defaultOpen: false,
            entries: [
                {
                    id: 'ric_blade_dash',
                    title: 'Air / Ground Blade Dash',
                    summary: '↑, ↓, ↘, → + Whip — invincible horizontal lunge usable repeatedly in mid-air to reach any ceiling in the castle without Relics.',
                    revealWhen: RICHTER_PLAYED,
                },
                {
                    id: 'ric_uppercut',
                    title: 'High Jump Uppercut',
                    summary: '↓, ↑ + Jump — launches Richter straight upward through vertical shafts with full startup invincibility.',
                    revealWhen: RICHTER_PLAYED,
                },
                {
                    id: 'ric_slide_crash',
                    title: 'Slide Kick & Item Crash',
                    summary: '↓ + Jump slides through low passages (tap Jump again for a vaulting kick); press Triangle to unleash your sub-weapon’s Item Crash.',
                    revealWhen: RICHTER_PLAYED,
                },
            ],
        },
    ],
    chips: [
        {
            id: 'sotn_where_next',
            label: 'Where can my Relics take me next?',
            prompt: 'In Castlevania: Symphony of the Night I am in {location} ({counter:roomsExplored} rooms explored, {counter:relicsFound} Castle Relics). Based on the Relics and Rings I currently hold, what newly unlocked gate or boss should I head to next? Name nothing I haven’t seen yet.',
            when: { all: [{ not: { at: 'menus' } }, { not: { flag: 'isRichter' } }] },
        },
        {
            id: 'sotn_holy_glasses_ready',
            label: 'We have both rings: what now?',
            prompt: 'I have both the Gold Ring and the Silver Ring in Castlevania: Symphony of the Night and I am in {location}. What should I do with them? Name nothing I haven’t seen yet.',
            when: {
                all: [
                    { has: 'gear_gold_ring' },
                    { has: 'gear_silver_ring' },
                    { not: { has: 'gear_holy_glasses' } },
                ],
            },
        },
        {
            /* the bad ending's guard: the Keep before its fight, without the glasses (SOTN-05) */
            id: 'sotn_before_throne_room',
            label: 'Anything to do before the throne room?',
            prompt: 'In Castlevania: Symphony of the Night I am in Castle Keep and haven’t been through its throne room yet. Is there anything I should do or find first? Answer as a gentle nudge and name nothing I haven’t seen yet.',
            when: BAD_ENDING_RISK,
        },
        {
            id: 'sotn_vlad_hunt',
            label: 'Remaining Relics of Vlad',
            prompt: 'I am exploring the Inverted Castle in {location} with {counter:vladRelics}/5 Relics of Vlad. Which Vlad Relic guardians am I still missing and which Inverted zone holds the nearest one?',
            when: { all: [SECOND_CASTLE_OPEN, { flag: 'inInvertedCastle' }, { not: { flag: 'isRichter' } }] },
        },
        {
            id: 'sotn_richter_route',
            label: 'Richter all-bosses routing tips',
            prompt: 'I am playing as Richter Belmont in {location} (HP {counter:hp}/{counter:maxHp}, Hearts {counter:hearts}, {counter:bossesDefeated} bosses defeated). Which movement combos or sub-weapon Item Crashes work best here?',
            when: { all: [{ flag: 'isRichter' }, { not: { at: 'menus' } }] },
        },
    ],
    pinRules: [],
    pinCategories: [
        { id: PIN_CATEGORIES.relics, label: 'Relics', shownByDefault: true, icon: 'powerup' },
        { id: PIN_CATEGORIES.saves, label: 'Save Rooms', shownByDefault: true, icon: 'health' },
        { id: PIN_CATEGORIES.warps, label: 'Warp Rooms', shownByDefault: true, icon: 'switch' },
        { id: PIN_CATEGORIES.exits, label: 'Zone Exits', shownByDefault: true, icon: 'exit' },
        { id: PIN_CATEGORIES.maxUps, label: 'Max-Ups', shownByDefault: true, icon: 'bonus' },
        { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item' },
        {
            id: PIN_CATEGORIES.unexplored,
            label: 'Rooms Not Explored',
            shownByDefault: false,
            icon: 'secret',
        },
    ],
    /* the game's own enemy table, read from the player's disc (MAP-20, `enemies.ts`) */
    actorNotes: {
        file: SOTN_ENEMY_NOTES_FILE,
        /* QUEST-09, SOTN-23: the game's own Enemy List, named as its list names them */
        reference: {
            id: 'enemies',
            title: 'Enemies',
            intro: "The Master Librarian's Enemy List, in its order, read from your disc. An enemy is named here once the game's list names it.",
        },
    },
};

export const sotnPack: GamePack = {
    /* Nocturnal moonlit castle keep: deep midnight indigo, silver-periwinkle trim & pale moonstone vellum */
    theme: psxTheme({
        base: '#0e1024',
        accent: '#8fa4ff',
        page: ['#e2e6f7', '#b4bce0'],
        tabTitles: { inventory: 'Relics', reference: 'Grimoire' },
        tabIcons: {
            map: 'sotn_relic_15', // Faerie Scroll
            inventory: 'sotn_gear_alucard_sword',
            missions: 'sotn_relic_10', // Cube of Zoe
            reference: 'sotn_subwpn_5', // Bible
            chat: 'sotn_relic_20', // Faerie Card
        },
    }),
    id: SOTN_GAME_ID,
    title: 'Castlevania: Symphony of the Night',
    world: { unitsPerMeter: 32, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildSotnStatusStrip,
        timelines: bossClearTimes,
    },
    describeState: state => describeSotnState(state, catalogue),
};
