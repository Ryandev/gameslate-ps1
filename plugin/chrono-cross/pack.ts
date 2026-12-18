import {
    noLabelsContext,
    type Catalogue,
    type GamePack,
    type GameState,
    type PackViewContext,
    type StatusStripView,
} from '@gameslate/sdk';
import { psxTheme } from '../psx-theme.js';
import { CC_CHARACTERS, characterNameForSlot, LYNX_MODEL_ID, LYNX_SPEC } from './characters.js';
import { CC_CONSUMABLES, CC_KEY_ITEMS, CC_MATERIALS } from './items.js';
import { activeMissionForScenario, CC_MISSIONS } from './missions.js';
import { CC_MAP_LOCATIONS, locationNameOf } from './places.js';
import { GAME_ID, gearNameOf } from './source.js';

/*
 * Chrono Cross GamePack:
 * - El Nido deep sea-teal & warm parchment menu theme (WCAG >= 4.5:1 verified)
 * - Active party vitals, Star Level & unspent Summon Stars, Gold, play time, 56 Key Items,
 *   11 stackable Consumable Elements, 22 Smithing Materials, 45 Recruited Party Members,
 *   and 27 `SCENARIO`-driven main story chapters.
 */

const catalogue: Catalogue = {
    items: [
        ...CC_KEY_ITEMS.map(k => ({
            id: k.id,
            label: k.label,
            short: k.short,
            icon: k.id,
            category: 'Key Item',
        })),
        ...CC_CONSUMABLES.map(c => ({
            id: c.id,
            label: c.label,
            short: c.short,
            category: 'Consumable Element',
            count: c.countId,
        })),
        ...CC_MATERIALS.map(m => ({
            id: m.id,
            label: m.label,
            short: m.short,
            category: 'Smithing Material',
            count: m.countId,
        })),
        ...CC_CHARACTERS.map(ch => ({
            id: ch.id,
            label: ch.name,
            short: ch.short,
            icon: ch.id,
            category: `${ch.innate} Innate`,
        })),
        {
            id: LYNX_SPEC.id,
            label: LYNX_SPEC.name,
            short: LYNX_SPEC.short,
            icon: LYNX_SPEC.id,
            category: `${LYNX_SPEC.innate} Innate`,
        },
    ],
    counters: [
        { id: 'hp', label: 'Leader HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Leader Max HP' },
        { id: 'str', label: 'Strength' },
        { id: 'res', label: 'Resilience' },
        { id: 'mag', label: 'Magic' },
        { id: 'mres', label: 'Magic Def.' },
        { id: 'dex', label: 'Accuracy %' },
        { id: 'agl', label: 'Evade %' },
        { id: 'p2Hp', label: 'Ally 2 HP', max: 'p2MaxHp', amount: true },
        { id: 'p2MaxHp', label: 'Ally 2 Max HP' },
        { id: 'p2Str', label: 'Ally 2 Strength' },
        { id: 'p2Mag', label: 'Ally 2 Magic' },
        { id: 'p3Hp', label: 'Ally 3 HP', max: 'p3MaxHp', amount: true },
        { id: 'p3MaxHp', label: 'Ally 3 Max HP' },
        { id: 'p3Str', label: 'Ally 3 Strength' },
        { id: 'p3Mag', label: 'Ally 3 Magic' },
        { id: 'stars', label: 'Star Level' },
        { id: 'starsAvailable', label: 'Summon Stars', max: 'stars', amount: true },
        { id: 'gold', label: 'Gold (G)' },
        { id: 'recruitedCount', label: 'Recruited' },
        { id: 'scenario', label: 'Scenario' },
        { id: 'disc', label: 'Disc' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
        { id: 'party1Slot', label: 'Leader Slot' },
        { id: 'party1Weapon', label: 'Leader Weapon ID' },
        { id: 'party1Armor', label: 'Leader Armor ID' },
        { id: 'party2Slot', label: 'Ally 2 Slot' },
        { id: 'party3Slot', label: 'Ally 3 Slot' },
        { id: 'battleEnemies', label: 'Enemies Alive' },
        { id: 'battleGroupId', label: 'Encounter Group' },
        { id: 'enemyHp', label: 'Lead Enemy HP', max: 'enemyMaxHp', amount: true },
        { id: 'enemyMaxHp', label: 'Lead Enemy Max HP' },
        ...CC_CONSUMABLES.map(c => ({ id: c.countId, label: `${c.label} held` })),
        ...CC_MATERIALS.map(m => ({ id: m.countId, label: `${m.label} held` })),
    ],
    flagSets: ['scriptVars'],
    counterRow: [
        { kind: 'count', counter: 'stars', label: 'Stars' },
        { kind: 'count', counter: 'starsAvailable', label: 'Summons' },
        { kind: 'count', counter: 'gold', label: 'Gold' },
        { kind: 'count', counter: 'recruitedCount', label: 'Party' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'leader_vitals',
            title: 'Party Leader',
            counters: ['hp', 'str', 'res', 'mag', 'mres', 'dex', 'agl'],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'allies_vitals',
            title: 'Active Allies & Battle',
            counters: ['p2Hp', 'p2Str', 'p2Mag', 'p3Hp', 'p3Str', 'p3Mag', 'battleEnemies', 'enemyHp'],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'journey_progress',
            title: 'Journey',
            counters: ['stars', 'starsAvailable', 'gold', 'recruitedCount', 'playtimeMs', 'disc'],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'consumables',
            title: 'Consumable Elements',
            columns: 6,
            slots: CC_CONSUMABLES.map(c => c.id),
        },
        {
            kind: 'slotGrid',
            id: 'key_items',
            title: 'Key Items',
            columns: 8,
            slots: CC_KEY_ITEMS.map(k => k.id),
        },
        {
            kind: 'slotGrid',
            id: 'materials',
            title: 'Smithing Materials',
            columns: 6,
            slots: CC_MATERIALS.map(m => m.id),
        },
        {
            kind: 'slotGrid',
            id: 'roster',
            title: 'Recruited Roster',
            columns: 9,
            slots: [...CC_CHARACTERS.map(ch => ch.id), LYNX_SPEC.id],
        },
    ],
    missions: CC_MISSIONS.map(m => ({
        id: m.id,
        title: m.title,
        group: 'main',
        location: m.location,
        done: { counter: 'scenario', gte: m.doneScenario },
    })),
    collectibles: [],
    reference: [
        {
            id: 'element_affinities',
            title: 'Element Colors & Field Effect',
            defaultOpen: false,
            entries: [
                {
                    id: 'opposing_pairs',
                    title: 'Opposing Color Pairs',
                    summary:
                        'White opposes Black, Red opposes Blue, and Yellow opposes Green. Attacks and Elements deal bonus damage against their opposite innate color.',
                },
                {
                    id: 'field_effect',
                    title: 'Field Effect & Star Summons',
                    summary:
                        'The 3-ring Field Effect tracks the last three Elements cast. Turning all three rings one color boosts that color, weakens its opposite, and unlocks Level 7/8 Star Summons (consuming 1 unspent Summon Star; rest at an Inn to restore spent stars).',
                },
                {
                    id: 'stamina_and_elements',
                    title: 'Stamina & Element Grid',
                    summary:
                        'Weak (1), Medium (2), and Strong (3) fierce attacks build Element charge levels while spending 1, 2, or 3 Stamina. Casting an Element spends 7.0 Stamina and drops that slot until the battle ends.',
                },
            ],
        },
        {
            id: 'places',
            title: 'El Nido Locations',
            defaultOpen: false,
            entries: CC_MAP_LOCATIONS.map(loc => ({ id: loc.id, title: loc.name })),
        },
    ],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Chrono Cross I am at {location} (Star Level {counter:stars}). Where should I head next in the story without spoiling late-game twists?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'battle_tactics',
            label: 'Battle help',
            prompt: 'I am in a battle in Chrono Cross at {location} (Leader HP {counter:hp}/{counter:maxHp}). What Element colors and stamina tactics should I focus on here?',
            when: { flag: 'inBattle' },
        },
        {
            id: 'low_hp',
            label: 'Low party HP',
            prompt: 'My party leader is down to {counter:hp}/{counter:maxHp} HP at {location} in Chrono Cross. How can I heal between fights or find the nearest rest spot?',
            when: { all: [{ not: { at: 'menus' } }, { counter: 'hp', lte: 60 }] },
        },
    ],
    pinRules: [],
    variants: [],
};

function partyMemberLabel(slot: number | undefined, lynxForm: boolean): string | null {
    if (slot === undefined) return null;
    return characterNameForSlot(slot, lynxForm ? LYNX_MODEL_ID : 0);
}

function activePartySummary(state: GameState): string[] {
    const c = state.counters ?? {};
    const lynx = Boolean(state.flags.lynxForm);
    const members: string[] = [];
    const p1Name = partyMemberLabel(c.party1Slot, lynx);
    if (p1Name && c.hp !== undefined && c.maxHp !== undefined) {
        const gear = [gearNameOf(c.party1Weapon ?? 0), gearNameOf(c.party1Armor ?? 0)].filter(
            Boolean,
        );
        const gearSuffix = gear.length > 0 ? ` (${gear.join(', ')})` : '';
        members.push(`${p1Name} ${c.hp}/${c.maxHp} HP${gearSuffix}`);
    }
    const p2Name = partyMemberLabel(c.party2Slot, lynx);
    if (p2Name && c.p2Hp !== undefined && c.p2MaxHp !== undefined) {
        members.push(`${p2Name} ${c.p2Hp}/${c.p2MaxHp} HP`);
    }
    const p3Name = partyMemberLabel(c.party3Slot, lynx);
    if (p3Name && c.p3Hp !== undefined && c.p3MaxHp !== undefined) {
        members.push(`${p3Name} ${c.p3Hp}/${c.p3MaxHp} HP`);
    }
    return members;
}

function buildStatusStrip(
    state: GameState,
    context: PackViewContext = noLabelsContext(catalogue),
): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const lynx = Boolean(state.flags.lynxForm);
    const p1Name = partyMemberLabel(c.party1Slot, lynx) ?? 'Leader';
    const chapter =
        c.scenario !== undefined ? activeMissionForScenario(c.scenario) : undefined;
    const chapterTitle = chapter ? context.missionTitle(chapter.id) : locationNameOf(state.locationId);

    if (state.flags.inBattle) {
        const enemyPart =
            c.enemyHp !== undefined && c.enemyMaxHp !== undefined
                ? ` · Lead Foe ${c.enemyHp}/${c.enemyMaxHp}`
                : '';
        return {
            label: `Battle — ${locationNameOf(state.locationId)}`,
            detail: `${p1Name} ${c.hp ?? '?'}/${c.maxHp ?? '?'} HP${enemyPart}`,
            detailShort: `HP ${c.hp ?? '?'}/${c.maxHp ?? '?'}`,
            right: `★${c.stars ?? '?'}`,
            tone:
                c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                    ? 'warning'
                    : 'normal',
        };
    }

    const hpText =
        c.hp !== undefined && c.maxHp !== undefined ? `${p1Name} ${c.hp}/${c.maxHp} HP` : p1Name;
    const starText =
        c.stars !== undefined
            ? `★${c.starsAvailable ?? c.stars}/${c.stars}`
            : '';
    const right = c.disc !== undefined ? `Disc ${c.disc}` : undefined;
    return {
        label: chapterTitle,
        detail: [hpText, starText, c.gold !== undefined ? `${c.gold} G` : '']
            .filter(Boolean)
            .join(' · '),
        detailShort: [
            c.hp !== undefined && c.maxHp !== undefined ? `HP ${c.hp}/${c.maxHp}` : '',
            c.stars !== undefined ? `★${c.stars}` : '',
        ]
            .filter(Boolean)
            .join(' · '),
        ...(right !== undefined ? { right } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

export const ccPack: GamePack = {
    theme: psxTheme({
        base: '#0c1d24',
        accent: '#5fd4d0',
        page: ['#efe4c8', '#cfb98e'],
        tabIcons: {
            map: 'key_tele_porter',
            inventory: 'key_chrono_cross',
            missions: 'key_time_egg',
            reference: 'key_book_of_poems',
            chat: 'key_astral_amulet',
        },
    }),
    id: GAME_ID,
    title: 'Chrono Cross',
    world: { unitsPerMeter: 100 },
    catalogue,
    ui: {
        statusStrip: buildStatusStrip,
    },
    describeState: (state, context = noLabelsContext(catalogue)) => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const facts: string[] = [];
        const modeNote = state.flags.inBattle
            ? ' (in battle)'
            : state.flags.worldMap
              ? ' (on the World Map)'
              : '';
        const discNote = c.disc !== undefined ? `, Disc ${c.disc}` : '';
        facts.push(
            `at ${locationNameOf(state.locationId)}${modeNote}${discNote}${state.flags.newGamePlus ? ' (New Game+)' : ''}`,
        );
        if (c.scenario !== undefined) {
            const chapter = activeMissionForScenario(c.scenario);
            if (chapter) {
                facts.push(`story chapter: ${context.missionTitle(chapter.id)} (scenario ${c.scenario})`);
            }
        }
        const party = activePartySummary(state);
        if (party.length > 0) {
            facts.push(`active party: ${party.join('; ')}`);
        }
        facts.push(
            `Star Level ${c.stars ?? '?'} (${c.starsAvailable ?? '?'} summon stars available), ${c.gold ?? '?'} G, ${c.recruitedCount ?? '?'} recruited party members`,
        );
        if (state.flags.inBattle && c.battleEnemies !== undefined) {
            const foeHp =
                c.enemyHp !== undefined && c.enemyMaxHp !== undefined
                    ? `, lead enemy ${c.enemyHp}/${c.enemyMaxHp} HP`
                    : '';
            facts.push(`combat: ${c.battleEnemies} active enemies${foeHp}`);
        }
        if (state.inventory) {
            const heldKeys = CC_KEY_ITEMS.filter(k => state.inventory?.includes(k.id)).map(
                k => k.label,
            );
            if (heldKeys.length > 0) {
                facts.push(`key items: ${heldKeys.join(', ')}`);
            }
        }
        return facts;
    },
};
