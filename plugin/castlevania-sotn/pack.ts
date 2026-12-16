import type {
    Catalogue,
    CollectibleSet,
    GamePack,
    GameState,
    ReferenceEntry,
    StatusStripView,
    Walkthrough,
} from '@gameslate/sdk';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { SOTN_GAME_ID } from './addresses.js';
import {
    SOTN_KEY_GEAR,
    SOTN_MILESTONES,
    SOTN_RELICS,
    SOTN_SPELLS,
    SOTN_SUBWEAPONS,
} from './items.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SOTN_ZONES, sotnLocationName } from './places.js';

const OBTAINABLE_RELICS = SOTN_RELICS.filter(r => r.group !== 'extra');
const MOVEMENT_AND_ABILITY_RELICS = OBTAINABLE_RELICS.filter(
    r => r.group === 'movement' || r.group === 'ability',
);
const FAMILIAR_RELICS = OBTAINABLE_RELICS.filter(r => r.group === 'familiar');
const VLAD_RELICS = OBTAINABLE_RELICS.filter(r => r.group === 'vlad');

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
        }),
    ),
    ...SOTN_KEY_GEAR.map(
        (g): ReferenceEntry => ({
            id: g.id,
            title: g.label,
            item: g.id,
            ...specToGuideFacts(g),
            uses: usesOf(g.summary),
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

const walkthrough: Walkthrough = {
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
                    title: 'Win Form of Mist in Colosseum',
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
            title: 'The Two Rings & Holy Glasses',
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
                    title: 'Defeat Succubus for the Gold Ring',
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
                    text: 'Equip Spike Breaker and Form of Mist at the top-left of Royal Chapel to walk past the spike hallway and claim Maria’s Silver Ring.',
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
                    title: 'Shatter Shaft’s Orb in Castle Keep',
                    text: 'Equip Holy Glasses before entering Castle Keep’s throne room, then strike the floating green orb above Richter Belmont to break Shaft’s spell and unveil the Inverted Castle.',
                    done: { flag: 'ta_14' },
                    needs: ['gear_holy_glasses'],
                    locationId: 'castle-keep',
                },
            ],
        },
        {
            id: 'inverted_castle_and_vlad',
            title: 'Inverted Castle & Five Relics of Vlad',
            locationId: 'reverse-center',
            steps: [
                {
                    id: 'collect_ring_of_vlad',
                    title: 'Defeat Darkwing Bat for Ring of Vlad',
                    text: 'Cross Reverse Clock Tower and defeat Darkwing Bat for Ring of Vlad.',
                    done: { has: 'relic_ring_of_vlad' },
                    locationId: 'reverse-clock-tower',
                },
                {
                    id: 'collect_heart_of_vlad',
                    title: 'Defeat Medusa for Heart of Vlad',
                    text: 'Descend Anti-Chapel and slay Medusa to recover Heart of Vlad.',
                    done: { has: 'relic_heart_of_vlad' },
                    locationId: 'anti-chapel',
                },
                {
                    id: 'collect_tooth_of_vlad',
                    title: 'Defeat The Creature for Tooth of Vlad',
                    text: 'Enter Reverse Outer Wall’s boss chamber and defeat The Creature for Tooth of Vlad.',
                    done: { has: 'relic_tooth_of_vlad' },
                    locationId: 'reverse-outer-wall',
                },
                {
                    id: 'collect_rib_of_vlad',
                    title: "Defeat Akmodan II for Rib of Vlad",
                    text: "Explore Death Wing's Lair and defeat Akmodan II for Rib of Vlad.",
                    done: { has: 'relic_rib_of_vlad' },
                    locationId: 'death-wings-lair',
                },
                {
                    id: 'collect_eye_of_vlad',
                    title: 'Defeat Death in Cave for Eye of Vlad',
                    text: 'Climb Cave and defeat Death to secure Eye of Vlad, completing all five Relics.',
                    done: { has: 'relic_eye_of_vlad' },
                    locationId: 'cave',
                },
                {
                    id: 'defeat_shaft_and_dracula',
                    title: 'Confront Shaft & Dracula in Reverse Castle Center',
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
        title: 'Castle Relics (28)',
        noun: 'Relic',
        icon: 'sotn_relic_0',
        counter: 'relicsFound',
        entries: OBTAINABLE_RELICS.map(r => ({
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
        id: 'vlad_relics',
        title: 'Relics of Vlad (5)',
        noun: 'Relic of Vlad',
        icon: 'sotn_relic_25',
        counter: 'vladRelics',
        entries: VLAD_RELICS.map(r => ({
            id: `vlad_${r.id}`,
            name: r.label,
            ...specToChecklistFacts(r),
            locationId: r.locationId,
            locationName: sotnLocationName(r.locationId),
            collectedBy: { has: r.id },
        })),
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
        })),
    ],
    counters: [
        { id: 'hp', label: 'HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Max MP' },
        { id: 'hearts', label: 'Hearts', max: 'maxHearts' },
        { id: 'maxHearts', label: 'Max Hearts' },
        { id: 'level', label: 'Level', max: 99 },
        { id: 'exp', label: 'Experience' },
        { id: 'gold', label: 'Gold' },
        { id: 'str', label: 'STR' },
        { id: 'con', label: 'CON' },
        { id: 'int', label: 'INT' },
        { id: 'lck', label: 'LCK' },
        { id: 'attRight', label: 'Right Hand ATT' },
        { id: 'attLeft', label: 'Left Hand ATT' },
        { id: 'def', label: 'DEF', role: 'armor' },
        { id: 'relicsFound', label: 'Relics Found', max: 28, icon: 'sotn_relic_0' },
        { id: 'vladRelics', label: 'Relics of Vlad', max: 5, icon: 'sotn_relic_25' },
        { id: 'spellsKnown', label: 'Spells Learned', max: 8 },
        { id: 'familiarLevel', label: 'Active Familiar Lv', max: 99 },
        { id: 'roomsExplored', label: 'Rooms Explored', max: 1890 },
        { id: 'mapCoveragePct', label: 'Castle Coverage (%)' },
        { id: 'bossesDefeated', label: 'Bosses Defeated', max: 23 },
        { id: 'enemiesInRoom', label: 'Enemies in Room' },
        { id: 'kills', label: 'Total Kills' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    flagSets: [],
    counterRow: [
        { kind: 'count', counter: 'relicsFound', label: 'Relics' },
        { kind: 'count', counter: 'vladRelics', label: 'Vlad' },
        { kind: 'count', counter: 'mapCoveragePct', label: 'Map %' },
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
                'mapCoveragePct',
                'relicsFound',
                'vladRelics',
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
            title: 'Relics of Vlad (5)',
            columns: 5,
            slots: VLAD_RELICS.map(r => r.id),
        },
        {
            kind: 'slotGrid',
            id: 'movement_ability_relics_grid',
            title: 'Form, Movement & Ability Relics (18)',
            columns: 6,
            slots: MOVEMENT_AND_ABILITY_RELICS.map(r => r.id),
        },
        {
            kind: 'slotGrid',
            id: 'familiar_cards_grid',
            title: 'Familiar Cards (5)',
            columns: 5,
            slots: FAMILIAR_RELICS.map(r => r.id),
        },
        {
            kind: 'slotGrid',
            id: 'key_gear_grid',
            title: 'Progression Rings, Glasses & Alucard Heirlooms',
            columns: 5,
            slots: SOTN_KEY_GEAR.map(g => g.id),
        },
    ],
    missions: SOTN_MILESTONES.map(ms => ({
        id: ms.id,
        title: ms.title,
        location: sotnLocationName(ms.locationId),
        group: ms.group,
        section:
            ms.group === 'main'
                ? 'Castle Progression & Guardians'
                : 'Optional Castle Bosses',
        done: { flag: ms.flagId },
    })),
    missionSections: [
        {
            section: 'Castle Progression & Guardians',
            note: 'Key bosses and story milestones from the prologue through Reverse Castle Center.',
        },
        {
            section: 'Optional Castle Bosses',
            note: 'Optional castle guardians, including Galamoth at the summit of Floating Catacombs.',
        },
    ],
    collectibles,
    itemGuide,
    walkthrough,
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
            title: 'Metroidvania Gates & True Castle Unlocks',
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
                    id: 'gate_inverted_castle',
                    title: 'Unlocking the Inverted Castle (200.6% Route)',
                    summary: 'Wear Gold Ring and Silver Ring in Marble Gallery’s clock chamber to receive Holy Glasses, then equip Holy Glasses during the Richter fight in Castle Keep and destroy the green orb.',
                    done: { flag: 'ta_14' },
                    needs: ['gear_gold_ring', 'gear_silver_ring', 'gear_holy_glasses'],
                },
            ],
        },
        {
            id: 'richter_moves',
            title: 'Richter Belmont Secret Techniques',
            defaultOpen: false,
            entries: [
                {
                    id: 'ric_blade_dash',
                    title: 'Air / Ground Blade Dash',
                    summary: '↑, ↓, ↘, → + Whip — invincible horizontal lunge usable repeatedly in mid-air to reach any ceiling in the castle without Relics.',
                },
                {
                    id: 'ric_uppercut',
                    title: 'High Jump Uppercut',
                    summary: '↓, ↑ + Jump — launches Richter straight upward through vertical shafts with full startup invincibility.',
                },
                {
                    id: 'ric_slide_crash',
                    title: 'Slide Kick & Item Crash',
                    summary: '↓ + Jump slides through low passages (tap Jump again for a vaulting kick); press Triangle to unleash your sub-weapon’s Item Crash.',
                },
            ],
        },
        {
            id: 'castle_zones_ref',
            title: 'Normal & Inverted Castle Zones',
            defaultOpen: false,
            entries: SOTN_ZONES.map(z => ({
                id: `zone_${z.id}`,
                title: `${z.name}${z.inverted ? ' (Inverted Castle)' : ''}`,
            })),
        },
    ],
    chips: [
        {
            id: 'sotn_where_next',
            label: 'Where can my Relics take me next?',
            prompt: 'In Castlevania: Symphony of the Night I am in {location} ({counter:roomsExplored} rooms, {counter:relicsFound}/28 Relics, {counter:vladRelics}/5 Vlad Relics). Based on the Relics and Rings I currently hold, what newly unlocked gate or boss should I head to next?',
            when: { all: [{ not: { at: 'menus' } }, { not: { flag: 'isRichter' } }] },
        },
        {
            id: 'sotn_holy_glasses_ready',
            label: 'How do I unlock the Inverted Castle?',
            prompt: 'I have both the Gold Ring and Silver Ring in Castlevania: Symphony of the Night! Walk me through opening Castle Center from {location} and saving Richter without spoiling the Inverted Castle.',
            when: {
                all: [
                    { has: 'gear_gold_ring' },
                    { has: 'gear_silver_ring' },
                    { not: { flag: 'ta_14' } },
                ],
            },
        },
        {
            id: 'sotn_vlad_hunt',
            label: 'Remaining Relics of Vlad',
            prompt: 'I am exploring the Inverted Castle in {location} with {counter:vladRelics}/5 Relics of Vlad. Which Vlad Relic guardians am I still missing and which Inverted zone holds the nearest one?',
            when: { all: [{ flag: 'inInvertedCastle' }, { not: { flag: 'isRichter' } }] },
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
    ],
};

function buildSotnStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const isRichter = Boolean(state.flags.isRichter);
    const pct =
        c.roomsExplored !== undefined
            ? `${((c.roomsExplored * 100) / 942).toFixed(1)}%`
            : undefined;

    const rightParts: string[] = [];
    if (isRichter) {
        rightParts.push('Richter');
    } else if (state.flags.inInvertedCastle) {
        if (c.vladRelics !== undefined) rightParts.push(`Vlad ${c.vladRelics}/5`);
    } else if (c.relicsFound !== undefined) {
        rightParts.push(`Relics ${c.relicsFound}/28`);
    }
    if (pct !== undefined) rightParts.push(pct);

    const detailParts: string[] = [];
    const shortParts: string[] = [];
    if (isRichter) {
        if (c.hp !== undefined && c.maxHp !== undefined) {
            detailParts.push(`HP ${c.hp}/${c.maxHp}`);
            shortParts.push(`HP ${c.hp}`);
        }
        if (c.hearts !== undefined) {
            detailParts.push(`Hearts ${c.hearts}`);
            shortParts.push(`♥ ${c.hearts}`);
        }
    } else {
        if (c.level !== undefined) detailParts.push(`Lv ${c.level}`);
        if (c.hp !== undefined && c.maxHp !== undefined) {
            detailParts.push(`HP ${c.hp}/${c.maxHp}`);
            shortParts.push(`HP ${c.hp}`);
        }
        if (c.mp !== undefined && c.maxMp !== undefined) {
            detailParts.push(`MP ${c.mp}/${c.maxMp}`);
            shortParts.push(`MP ${c.mp}`);
        }
    }

    return {
        label: sotnLocationName(state.locationId),
        ...(detailParts.length > 0 ? { detail: detailParts.join(' · ') } : {}),
        ...(shortParts.length > 0 ? { detailShort: shortParts.join(' · ') } : {}),
        ...(rightParts.length > 0 ? { right: rightParts.join(' · ') } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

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
            missions: 'sotn_relic_25', // Heart of Vlad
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
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const isRichter = Boolean(state.flags.isRichter);
        const pct =
            c.roomsExplored !== undefined
                ? `${((c.roomsExplored * 100) / 942).toFixed(1)}%`
                : undefined;
        const ownedRelics = OBTAINABLE_RELICS.filter(r => state.inventory?.includes(r.id)).map(
            r => r.label,
        );
        const activeSub = SOTN_SUBWEAPONS.find(s => state.inventory?.includes(s.id))?.label;
        const ailments: string[] = [];
        if (state.flags.poisoned) ailments.push('Poisoned');
        if (state.flags.cursed) ailments.push('Cursed');
        if (state.flags.petrified) ailments.push('Petrified');
        const form = state.flags.formBat
            ? ' (Bat form)'
            : state.flags.formWolf
              ? ' (Wolf form)'
              : state.flags.formMist
                ? ' (Mist form)'
                : '';

        if (isRichter) {
            const lines = [
                `playing as Richter Belmont in ${sotnLocationName(state.locationId)}${state.flags.inInvertedCastle ? ' (Inverted Castle)' : ''}`,
            ];
            const vitals: string[] = [];
            if (c.hp !== undefined && c.maxHp !== undefined) vitals.push(`HP ${c.hp}/${c.maxHp}`);
            if (c.hearts !== undefined && c.maxHearts !== undefined) {
                vitals.push(`Hearts ${c.hearts}/${c.maxHearts}`);
            }
            if (activeSub) vitals.push(`Sub-weapon: ${activeSub}`);
            if (vitals.length > 0) lines.push(vitals.join(', '));

            const progress: string[] = [];
            if (c.roomsExplored !== undefined && pct !== undefined) {
                progress.push(`${c.roomsExplored} rooms explored (${pct})`);
            }
            if (c.bossesDefeated !== undefined) {
                progress.push(`${c.bossesDefeated} bosses defeated`);
            }
            if (progress.length > 0) lines.push(progress.join(', '));
            return lines;
        }

        const lines = [
            `playing as Alucard${form} in ${sotnLocationName(state.locationId)}${state.flags.inInvertedCastle ? ' (Inverted Castle)' : ''}`,
        ];
        const vitals: string[] = [];
        if (c.level !== undefined) vitals.push(`Lv ${c.level}`);
        if (c.hp !== undefined && c.maxHp !== undefined) vitals.push(`HP ${c.hp}/${c.maxHp}`);
        if (c.mp !== undefined && c.maxMp !== undefined) vitals.push(`MP ${c.mp}/${c.maxMp}`);
        if (c.hearts !== undefined && c.maxHearts !== undefined) {
            vitals.push(`Hearts ${c.hearts}/${c.maxHearts}`);
        }
        if (c.attRight !== undefined && c.attLeft !== undefined) {
            vitals.push(`ATT ${c.attRight}/${c.attLeft}`);
        }
        if (c.def !== undefined) vitals.push(`DEF ${c.def}`);
        if (c.gold !== undefined) vitals.push(`Gold ${c.gold}`);
        if (activeSub) vitals.push(`Sub-weapon: ${activeSub}`);
        if (vitals.length > 0) lines.push(vitals.join(', '));

        const progress: string[] = [];
        if (c.roomsExplored !== undefined && pct !== undefined) {
            progress.push(`${c.roomsExplored} rooms explored (${pct})`);
        }
        if (c.relicsFound !== undefined) {
            const vladNote =
                c.vladRelics !== undefined ? ` (${c.vladRelics}/5 Vlad Relics)` : '';
            progress.push(`${c.relicsFound}/28 Relics${vladNote}`);
        }
        if (c.spellsKnown !== undefined) progress.push(`${c.spellsKnown}/8 Spells`);
        if (c.bossesDefeated !== undefined) progress.push(`${c.bossesDefeated} bosses defeated`);
        if (progress.length > 0) lines.push(progress.join(', '));

        if (ownedRelics.length > 0) lines.push(`owned Relics: ${ownedRelics.join(', ')}`);
        if (ailments.length > 0) lines.push(`status ailments: ${ailments.join(', ')}`);
        return lines;
    },
};
