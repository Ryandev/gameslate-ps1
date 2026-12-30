/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { evaluate, type Catalogue, type GamePack, type GameState, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import {
    VS_ABILITIES_KEY,
    VS_ABILITY_IDS,
    VS_ACTIONS_SET,
    VS_AREAS_SET,
    VS_ART_IDS,
    VS_ART_WEAPONS,
    VS_ARTS_KEY,
    VS_CHECKLISTS_FILE,
    VS_COUNTED_ROOM_IDS,
    VS_ROOMS_KEY,
    VS_ROOMS_SET,
    VS_SPELL_IDS,
    VS_SPELLS_KEY,
    vsArtKills,
} from './checklists.js';
import { VS_BOSS_MISSIONS, VS_KEYS, VS_SIGILS } from './items.js';
import { VS_MANUAL } from './manual.js';
import { VS_AREAS, vsLocationName } from './places.js';
import { VS_GAME_ID } from './source.js';
import { VS_WALKTHROUGH } from './walkthrough.js';

const catalogue: Catalogue = {
    items: [
        ...VS_KEYS.map(k => ({
            id: k.id,
            label: k.label,
            short: k.short,
            icon: 'vs_icon_key',
            category: 'Key',
        })),
        ...VS_SIGILS.map(s => ({
            id: s.id,
            label: s.label,
            short: s.short,
            icon: 'vs_icon_sigil',
            category: 'Sigil',
        })),
    ],
    counters: [
        { id: 'hp', label: 'HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Max MP' },
        { id: 'risk', label: 'RISK', max: 100, amount: true },
        { id: 'str', label: 'STR' },
        { id: 'int', label: 'INT' },
        { id: 'agl', label: 'AGL' },
        { id: 'weaponDp', label: 'Weapon DP', max: 'weaponMaxDp', amount: true },
        { id: 'weaponMaxDp', label: 'Weapon Max DP' },
        { id: 'weaponPp', label: 'Weapon PP', max: 'weaponMaxPp', amount: true },
        { id: 'weaponMaxPp', label: 'Weapon Max PP' },
        { id: 'roomsVisited', label: 'Rooms Visited', max: VS_COUNTED_ROOM_IDS.length },
        { id: 'chestsOpened', label: 'Chests Opened' },
        { id: 'spellsLearned', label: 'Grimoire Spells', max: VS_SPELL_IDS.length },
        { id: 'breakArtsLearned', label: 'Break Arts', max: VS_ART_IDS.length },
        { id: 'battleAbilitiesLearned', label: 'Chain & Defense Arts', max: VS_ABILITY_IDS.length },
        { id: 'maxChain', label: 'Best Chain' },
        { id: 'storyProgress', label: 'Story Step' },
        { id: 'routeProgress', label: 'Route Step' },
        { id: 'enemiesInRoom', label: 'Foes in Room' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
        ...VS_ART_WEAPONS.map(w => ({
            id: vsArtKills(w.category),
            label: `${w.name} kills towards Break Arts`,
        })),
    ],
    flagSets: [VS_ACTIONS_SET, VS_ROOMS_SET, VS_AREAS_SET],
    counterRow: [
        { kind: 'count', counter: 'risk', label: 'RISK' },
        { kind: 'count', counter: 'roomsVisited', label: 'Rooms' },
        { kind: 'count', counter: 'chestsOpened', label: 'Chests' },
        { kind: 'count', counter: 'maxChain', label: 'Max Chain' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'ashley_vitals',
            title: 'Ashley Riot',
            counters: ['hp', 'mp', 'risk', 'str', 'int', 'agl'],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'equipped_blade',
            title: 'Equipped Weapon, Arts & Exploration',
            counters: [
                'weaponDp',
                'weaponPp',
                'spellsLearned',
                'breakArtsLearned',
                'battleAbilitiesLearned',
                'enemiesInRoom',
                'roomsVisited',
                'chestsOpened',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'lea_monde_keys',
            title: 'Keys',
            columns: 8,
            slots: VS_KEYS.map(k => k.id),
        },
        {
            kind: 'slotGrid',
            id: 'lea_monde_sigils',
            title: 'Sigils in Hand',
            columns: 8,
            slots: VS_SIGILS.map(s => s.id),
            /* a sigil is used up on its door, so there is no full set to count to */
            count: false,
        },
    ],
    missions: VS_BOSS_MISSIONS.map(b => ({
        id: b.id,
        title: b.title,
        group: 'main',
        location: vsLocationName(b.location),
        done: b.done,
    })),
    walkthrough: VS_WALKTHROUGH,
    /* what each count opens (design rule 12), built from the player's disc (checklists.ts) */
    collectibles: [
        {
            id: 'grimoire_spells',
            title: 'Grimoire Spells',
            noun: 'Spell',
            counter: 'spellsLearned',
            localSource: { file: VS_CHECKLISTS_FILE, key: VS_SPELLS_KEY },
        },
        {
            id: 'break_arts',
            title: 'Break Arts',
            noun: 'Break Art',
            counter: 'breakArtsLearned',
            localSource: { file: VS_CHECKLISTS_FILE, key: VS_ARTS_KEY },
        },
        {
            id: 'battle_abilities',
            title: 'Chain & Defense Arts',
            noun: 'Ability',
            counter: 'battleAbilitiesLearned',
            localSource: { file: VS_CHECKLISTS_FILE, key: VS_ABILITIES_KEY },
        },
        {
            id: 'rooms',
            title: 'Rooms',
            noun: 'Room',
            counter: 'roomsVisited',
            localSource: { file: VS_CHECKLISTS_FILE, key: VS_ROOMS_KEY },
            rows: 'left',
        },
    ],
    reference: [
        {
            id: 'combat_mechanics',
            title: 'RISK, Affinity & DP/PP',
            defaultOpen: false,
            entries: [
                {
                    id: 'risk_meter',
                    title: 'Managing RISK (0–100)',
                    summary:
                        'Chaining attacks raises RISK rapidly. High RISK lowers physical accuracy and defense while raising critical rate and spell/healing potency; sheathing your weapon (Peace Mode) or using Vera items drains RISK.',
                },
                {
                    id: 'damage_types',
                    title: 'Blade Types, Class & Affinity',
                    summary:
                        'Damage depends on Blade Type (Edged, Blunt, Piercing), Enemy Class (Human, Beast, Undead, Phantom, Dragon, Evil), and Elemental Affinity. Keep separate blades tuned to complementary classes rather than hitting everything with one sword.',
                },
                {
                    id: 'dp_and_pp',
                    title: 'Damage Points (DP) & Phantom Points (PP)',
                    summary:
                        'Low DP weakens a blade until repaired at a Workshop; full PP boosts attack power until drained by Break Arts or hits.',
                },
            ],
        },
        {
            id: 'lea_monde_areas',
            title: 'Lea Monde Areas',
            defaultOpen: false,
            entries: VS_AREAS.map(a => ({ id: a.id, title: a.name })),
        },
        /* the game's manual, after the pack's own sections (manual.ts; manual.test.ts holds it) */
        ...VS_MANUAL,
    ],
    chips: [
        {
            id: 'high_risk',
            label: 'My RISK is high',
            prompt: 'In Vagrant Story my RISK is {counter:risk}/100 at {location} (HP {counter:hp}/{counter:maxHp}). Should I lower it now, and what is the safest way?',
            when: { counter: 'risk', gte: 50 },
        },
        {
            id: 'where_next',
            label: 'Where do my keys/sigils lead?',
            prompt: 'In Vagrant Story I am in {location}. Based on the keys and sigils I hold, which locked doors or areas can I open next?',
            when: { not: { at: 'menus' } },
        },
    ],
    pinRules: [],
    variants: [],
};

function buildVsStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const stance = state.flags.battleMode ? 'Battle' : 'Peace';
    const riskText = c.risk !== undefined ? `${c.risk}` : '?';
    return {
        label: vsLocationName(state.locationId),
        detail: `HP ${c.hp ?? '?'}/${c.maxHp ?? '?'} · MP ${c.mp ?? '?'}/${c.maxMp ?? '?'} · RISK ${riskText}`,
        detailShort: `HP ${c.hp ?? '?'} · RISK ${riskText}`,
        right: stance,
        tone:
            (c.risk !== undefined && c.risk >= 60) ||
            (c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp)
                ? 'warning'
                : 'normal',
    };
}

export const vsPack: GamePack = {
    /* Lea Monde's carved sandstone, aged vellum & crimson-gold Rood crest */
    theme: psxTheme({
        base: '#16110d',
        accent: '#e0b36a',
        page: ['#e8dcc4', '#c5b08b'],
        tabIcons: {
            map: 'vs_icon_rood',
            inventory: 'vs_icon_bag',
            missions: 'vs_icon_blades',
            reference: 'vs_icon_notice',
            chat: 'vs_icon_eye',
        },
    }),
    id: VS_GAME_ID,
    title: 'Vagrant Story',
    world: { unitsPerMeter: 128, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildVsStatusStrip,
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const beaten = VS_BOSS_MISSIONS.filter(b => evaluate(b.done, state) === 'met').length;
        const heldKeys = VS_KEYS.filter(k => state.inventory?.includes(k.id)).map(k => k.label);
        const heldSigils = VS_SIGILS.filter(s => state.inventory?.includes(s.id)).map(s => s.label);
        return [
            `in ${vsLocationName(state.locationId)} (room ${state.position?.roomId ?? '?'}, ${state.flags.battleMode ? 'weapon drawn' : 'weapon sheathed'})`,
            `HP ${c.hp ?? '?'}/${c.maxHp ?? '?'}, MP ${c.mp ?? '?'}/${c.maxMp ?? '?'}, RISK ${c.risk ?? '?'}/100, STR ${c.str ?? '?'}, INT ${c.int ?? '?'}, AGL ${c.agl ?? '?'}`,
            `weapon DP ${c.weaponDp ?? '?'}/${c.weaponMaxDp ?? '?'}, PP ${c.weaponPp ?? '?'}/${c.weaponMaxPp ?? '?'}, ${c.spellsLearned ?? '?'} spells / ${c.breakArtsLearned ?? '?'} break arts / ${c.battleAbilitiesLearned ?? '?'} chain-defense arts learned, ${beaten}/${VS_BOSS_MISSIONS.length} tracked bosses defeated, ${c.roomsVisited ?? '?'}/${VS_COUNTED_ROOM_IDS.length} rooms visited`,
            ...(heldKeys.length > 0 ? [`keys: ${heldKeys.join(', ')}`] : []),
            ...(heldSigils.length > 0 ? [`sigils: ${heldSigils.join(', ')}`] : []),
        ];
    },
};
