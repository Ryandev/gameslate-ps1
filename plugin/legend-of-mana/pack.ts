/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import type { Catalogue, Condition, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { LOM_CHESTS_SET } from './addresses.js';
import { LOM_ARTIFACTS, LOM_DIARY_IDS, LOM_EVENTS, LOM_MANA_SPIRITS, lomSpiritItemId } from './items.js';
import { LOM_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { LOM_LANDS, lomLocationName } from './places.js';
import { LOM_GAME_ID } from './source.js';

const catalogue: Catalogue = {
    items: [
        /* an Artifact is named alone, one way everywhere; the Land it makes is in its Ref entry (FACTS-04) */
        ...LOM_ARTIFACTS.map(art => ({
            id: art.id,
            label: art.label,
            short: art.short,
            icon: art.iconId,
            category: 'Artifact',
        })),
        ...LOM_MANA_SPIRITS.map(spirit => ({
            id: lomSpiritItemId(spirit),
            label: spirit.name,
            icon: spirit.iconId,
            category: 'Mana Spirit',
        })),
    ],
    counters: [
        { id: 'hp', label: 'Hero HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Hero Max HP' },
        { id: 'level', label: 'Hero Level', max: 99, amount: true },
        { id: 'exp', label: 'Experience' },
        /* the Status screen's "EXP 300 -> 150": what follows the arrow (LOM-11) */
        { id: 'expToNext', label: 'EXP to Next Level', amount: true },
        { id: 'expStep', label: 'EXP This Level Takes', amount: true },
        { id: 'stGauge', label: 'ST Gauge (%)', max: 100, amount: true },
        { id: 'weaponPower', label: 'Weapon Power' },
        { id: 'power', label: 'Power', max: 99, amount: true },
        { id: 'skill', label: 'Skill', max: 99, amount: true },
        { id: 'defense', label: 'Defense', max: 99, amount: true },
        { id: 'magic', label: 'Magic', max: 99, amount: true },
        { id: 'con', label: 'Constitution', max: 99, amount: true },
        { id: 'spirit', label: 'Spirit', max: 99, amount: true },
        { id: 'charm', label: 'Charm', max: 99, amount: true },
        { id: 'luck', label: 'Luck', max: 99, amount: true },
        { id: 'guestHp', label: 'Partner HP', max: 'guestMaxHp', amount: true },
        { id: 'guestMaxHp', label: 'Partner Max HP' },
        { id: 'guestLevel', label: 'Partner Level', max: 99, amount: true },
        { id: 'companionHp', label: 'Pet / Golem HP', max: 'companionMaxHp', amount: true },
        { id: 'companionMaxHp', label: 'Pet / Golem Max HP' },
        { id: 'companionLevel', label: 'Pet / Golem Level', max: 99, amount: true },
        { id: 'lucre', label: 'Lucre' },
        { id: 'landsPlaced', label: 'Lands Placed', max: 26 },
        { id: 'artifactsObtained', label: 'Artifacts Found', max: 26 },
        { id: 'artifactsInBag', label: 'Artifacts Ready to Place' },
        { id: 'eventsCompleted', label: 'Events Completed', max: 68 },
        { id: 'eventsActive', label: 'Active Events' },
        { id: 'eventsFailed', label: 'Missed Events' },
        { id: 'cactusDiaries', label: 'Cactus Diaries', max: LOM_DIARY_IDS.length },
        { id: 'techniquesLearned', label: 'Weapon Techniques' },
        { id: 'abilitiesLearned', label: 'Abilities Learned', max: 88 },
        { id: 'corralPets', label: 'Monster Corral Pets', max: 5, amount: true },
        { id: 'ownedGolems', label: 'Workshop Golems', max: 3, amount: true },
        { id: 'enemiesInRoom', label: 'Foes in Battle' },
        { id: 'enemiesDefeated', label: 'Total Enemies Defeated' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    /* LOM-11 */
    levelProgress: { toNext: 'expToNext', step: 'expStep', level: 'level' },
    flagSets: [LOM_CHESTS_SET],
    counterRow: [
        { kind: 'count', counter: 'landsPlaced', label: 'Lands' },
        { kind: 'count', counter: 'eventsCompleted', label: 'Events' },
        { kind: 'count', counter: 'lucre', label: 'Lucre' },
        { kind: 'count', counter: 'level', label: 'Lv' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'hero_vitals',
            title: 'Hero Vitals & Stats',
            counters: [
                'hp',
                'level',
                'expToNext',
                'stGauge',
                'weaponPower',
                'power',
                'skill',
                'defense',
                'magic',
                'con',
                'spirit',
                'charm',
                'luck',
            ],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'party_and_battle',
            title: 'Companions, Crafts & Progress',
            counters: [
                'guestHp',
                'guestLevel',
                'companionHp',
                'companionLevel',
                'enemiesInRoom',
                'landsPlaced',
                'artifactsInBag',
                'eventsCompleted',
                'eventsActive',
                'cactusDiaries',
                'techniquesLearned',
                'abilitiesLearned',
                'corralPets',
                'ownedGolems',
                'lucre',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'fadiel_artifacts',
            title: 'Land Make Artifacts (26)',
            columns: 7,
            slots: LOM_ARTIFACTS.map(art => art.id),
        },
    ],
    missions: LOM_EVENTS.map(ev => {
        /* the game's own Event List has it: a title ahead of time can give a tale away */
        const isListed: Condition = { any: [{ flag: ev.activeFlagId }, { flag: ev.doneFlagId }, { flag: ev.failedFlagId }] };
        return {
            id: ev.id,
            title: ev.fallbackTitle,
            group: 'main',
            done: { flag: ev.doneFlagId },
            failed: { flag: ev.failedFlagId },
            availableWhen: isListed,
            /* on the title screen no Event is read, and an unread one is offered unless this holds it back */
            revealWhen: isListed,
        };
    }),
    collectibles: [
        {
            id: 'lands_placed',
            title: 'Lands',
            noun: 'Land',
            icon: 'lom_artifact_0',
            counter: 'landsPlaced',
            entries: LOM_ARTIFACTS.map(art => ({
                id: `land_${art.id}`,
                name: art.landName,
                where: `On the World Map, where you place the ${art.label}.`,
                collectedBy: { flag: `placed_${art.id}` },
            })),
        },
    ],
    pinCategories: [
        { id: PIN_CATEGORIES.chests, label: 'Treasure Chests', shownByDefault: true, icon: 'bonus' },
        { id: PIN_CATEGORIES.exits, label: 'Doorways', shownByDefault: true, icon: 'door' },
    ],
    reference: [
        {
            id: 'land_make_and_mana',
            title: 'Land Make & Mana Levels',
            defaultOpen: false,
            entries: [
                {
                    id: 'land_make_basics',
                    title: 'Placing Artifacts on the 6x6 Grid',
                    summary:
                        'Every Artifact you place onto the Fa\'Diel grid turns into a playable Land and radiates elemental Mana to adjacent tiles. Lands placed farther from Home raise monster levels, shop tiers, and rare material drops.',
                },
                {
                    id: 'lil_cactus_diaries',
                    title: "Li'l Cactus & Teardrop Crystal",
                    summary:
                        "After completing an Event, return to your upstairs bedroom in Home and talk to Li'l Cactus so he writes it into the Cactus Diary.",
                },
            ],
        },
        {
            /* each spirit by its own picture (PICS-02) */
            id: 'mana_spirits',
            title: 'The 8 Mana Spirits',
            defaultOpen: false,
            slots: { columns: 4 },
            entries: LOM_MANA_SPIRITS.map(spirit => ({
                id: lomSpiritItemId(spirit),
                title: spirit.name,
                item: lomSpiritItemId(spirit),
                summary: `${spirit.element} Mana`,
            })),
        },
        {
            id: 'fadiel_lands',
            title: "Fa'Diel Lands & Artifacts",
            defaultOpen: false,
            entries: LOM_ARTIFACTS.map(art => ({
                id: art.id,
                title: art.label,
                item: art.id,
                uses: [`Placed on the Land Make map, it becomes ${art.landName}.`],
            })),
        },
        {
            id: 'all_locations',
            title: 'Mapped Locations',
            defaultOpen: false,
            entries: LOM_LANDS.map(land => ({ id: land.id, title: land.name })),
        },
        /* the game's manual, after the pack's own sections (manual.ts) */
        ...LOM_MANUAL,
    ],
    chips: [
        {
            id: 'place_artifact',
            label: 'Where should I place my Artifact?',
            prompt: "In Legend of Mana I have {counter:artifactsInBag} unplaced Artifact(s) ready for Land Make ({counter:landsPlaced}/26 Lands placed). How should I place my next Artifact to keep key quests and Mana levels accessible?",
            when: { counter: 'artifactsInBag', gte: 1 },
        },
        {
            id: 'active_event_help',
            label: 'Help with my active Event',
            prompt: 'In Legend of Mana I am in {location} (Lv {counter:level}, {counter:eventsCompleted}/68 Events completed, {counter:eventsActive} active). Without spoiling later story arcs, what should I look for next here?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'battle_tips',
            label: 'Combat & ST tips',
            prompt: 'I am fighting in {location} in Legend of Mana (HP {counter:hp}/{counter:maxHp}, ST {counter:stGauge}%). What movement, Special Technique, or companion tips help here?',
            when: { flag: 'inBattle' },
        },
    ],
    pinRules: [],
    variants: [],
};

function buildLomStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const right = state.flags.inBattle
        ? 'Battle'
        : state.locationId === 'world-map'
          ? 'Land Make'
          : c.landsPlaced !== undefined
            ? `Lands ${c.landsPlaced}/26`
            : undefined;
    const hpSegment =
        c.hp !== undefined
            ? `HP ${c.hp}/${c.maxHp ?? '?'}`
            : c.maxHp !== undefined
              ? `Max HP ${c.maxHp}`
              : undefined;
    const detailParts = [
        c.level !== undefined ? `Lv ${c.level}` : '',
        hpSegment ?? '',
        c.eventsCompleted !== undefined ? `Events ${c.eventsCompleted}/68` : '',
    ].filter(Boolean);
    const shortParts = [
        c.hp !== undefined ? `HP ${c.hp}` : '',
        c.level !== undefined ? `Lv ${c.level}` : '',
    ].filter(Boolean);
    return {
        label: lomLocationName(state.locationId),
        ...(detailParts.length > 0 ? { detail: detailParts.join(' · ') } : {}),
        ...(shortParts.length > 0 ? { detailShort: shortParts.join(' · ') } : {}),
        ...(right !== undefined ? { right } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

export const lomPack: GamePack = {
    /* Fa'Diel storybook watercolor: twilight mulberry plum, Mana blossom rose & warm rose-vellum paper */
    theme: psxTheme({
        base: '#211022',
        accent: '#f28ca6',
        page: ['#f6e6ea', '#d9bac3'],
        tabIcons: {
            map: 'lom_artifact_0', // Home Mailbox
            inventory: 'lom_icon_sword',
            missions: 'lom_icon_sunburst',
            reference: 'lom_artifact_5', // Tome of Magic
            chat: 'lom_icon_heart',
        },
    }),
    id: LOM_GAME_ID,
    title: 'Legend of Mana',
    world: { unitsPerMeter: 32, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildLomStatusStrip,
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const unplacedArtifacts = LOM_ARTIFACTS.filter(
            art => state.inventory?.includes(art.id) && !state.flags[`placed_${art.id}`],
        ).map(art => `${art.label} (${art.landName})`);
        const placedLands = LOM_ARTIFACTS.filter(art => state.flags[`placed_${art.id}`]).map(
            art => art.landName,
        );
        const activeEventNums = LOM_EVENTS.filter(ev => state.flags[ev.activeFlagId]).map(
            ev => ev.fallbackTitle,
        );

        const hpFact =
            c.hp !== undefined
                ? `HP ${c.hp}/${c.maxHp ?? '?'}`
                : c.maxHp !== undefined
                  ? `Max HP ${c.maxHp}`
                  : undefined;
        const stFact = c.stGauge !== undefined ? `, ST ${c.stGauge}%` : '';

        return [
            `in ${lomLocationName(state.locationId)}${state.position?.roomId !== undefined ? ` (scene ${state.position.roomId})` : ''}${state.flags.inBattle ? ', in battle' : ''}`,
            `Hero Lv ${c.level ?? '?'}${c.expToNext !== undefined ? ` (${c.expToNext} EXP to the next level)` : ''}${hpFact ? `, ${hpFact}` : ''}${stFact}, Weapon Power ${c.weaponPower ?? '?'}, Lucre ${c.lucre ?? '?'}`,
            `${c.landsPlaced ?? '?'}/26 Lands placed, ${c.eventsCompleted ?? '?'}/68 Events completed (${c.eventsActive ?? '?'} active), ${c.cactusDiaries ?? '?'}/${LOM_DIARY_IDS.length} Cactus Diaries, ${c.techniquesLearned ?? '?'} techniques & ${c.abilitiesLearned ?? '?'} abilities learned`,
            ...(unplacedArtifacts.length > 0
                ? [`unplaced Artifacts in bag: ${unplacedArtifacts.join(', ')}`]
                : []),
            ...(placedLands.length > 0 ? [`placed Lands: ${placedLands.join(', ')}`] : []),
            ...(activeEventNums.length > 0 ? [`active Events: ${activeEventNums.join(', ')}`] : []),
        ];
    },
};
