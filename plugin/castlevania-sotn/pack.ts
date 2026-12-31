import { guard, guardNotNull } from '@mabelguide/sdk';
import type {
    Catalogue,
    CatalogueCounter,
    CatalogueMission,
    CatalogueSlot,
    CollectibleSet,
    Condition,
    GamePack,
    ReferenceEntry,
    Walkthrough,
} from '@mabelguide/sdk';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { SOTN_ALUCARDS_EVENTS, SOTN_GAME_ID, SOTN_HEART_ICON_ID, SOTN_RICHTER_ELIMINATED_EVENTS } from './addresses.js';
import {
    inSecondCastle,
    SOTN_KEY_GEAR,
    SOTN_MILESTONES,
    SOTN_RELICS,
    SOTN_SPELLS,
    SOTN_SUBWEAPONS,
    familiarExpCounter,
    familiarLevelCounter,
    metFlagId,

    SOTN_FAMILIARS,
    type SotnMilestoneSpec,
} from './items.js';
import { keyGearCountId, SOTN_BAG_GRIDS, SOTN_BAG_ITEMS } from './equipment.js';
import { SOTN_NPCS } from './npcs.js';
import { getPieceConditions, sotnPieceGuide } from './piece-guide.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SOTN_SWITCH_SET } from './switches.js';
import { sotnFaceIconId } from './portraits.js';
import { fightNamedWhen, findBossPinId, SOTN_BOSSES } from './bosses.js';
import { sotnLocationName } from './places.js';
import { SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { SOTN_ENEMY_FILTERS } from './enemy-areas.js';
import { SOTN_ENEMY_NOTES_FILE } from './enemies.js';
import {
    SOTN_MAX_UP_SETS,
    SOTN_PICKUP_ITEMS_KEY,
    SOTN_PICKUP_SET,
    SOTN_PICKUPS_FILE,
    SOTN_ROOM_ITEMS_SET,
    sotnMaxUpEntries,
} from './pickups.js';
import { SOTN_ROOMS_FILE, SOTN_ROOMS_KEY } from './rooms.js';
import {
    SOTN_EQUIP_OWNED_SET,
    SOTN_SHOP_FILE,
    SOTN_SHOP_KEY,
    SOTN_SHOP_LEVEL_COUNTER,
    SOTN_SHOP_SET,
    SOTN_SHOP_TOP_LEVEL,
} from './shop.js';
import {
    placeReachedWhen,
    SECOND_CASTLE_OPEN,
    SOTN_ENEMY_LIST_SET,
    SOTN_RARE_DROP_SET,
    SOTN_MAP_COVERAGE_COUNTER,
    SOTN_ROOMS_SET,
} from './story.js';
import { bossClearTimes, buildSotnStatusStrip, describeSotnState } from './views.js';
import { chapterChips } from './guide/chips.js';
import { NOT_RICHTER } from './guide/conditions.js';
import { guideReference } from './guide/reference.js';
import { relicsSection, SOTN_MANUAL, SOTN_MANUAL_PAGES } from './manual.js';
import { QUEST_PICTURES, STEP_PICTURES, withStepPictures } from './guide/step-pictures.js';
import { walkthrough } from './guide/walkthrough.js';
import { SOTN_SAVE_READ, sotnWeaponsSection } from './weapons.js';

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
    ...sotnPieceGuide(),
];

/* a relic list is Alucard's: Richter's game marks every relic found as it starts, so his would read all ticked (SOTN-112) */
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
            /* SOTN-110 */
            icon: r.iconId,
            ...specToChecklistFacts(r),
            locationId: r.locationId,
            locationName: sotnLocationName(r.locationId),
            ...(hasStaticOrbPin(r) ? { pinId: `pin_${r.id}` } : {}),
            collectedBy: { has: r.id },
            when: NOT_RICHTER,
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
            /* SOTN-110 */
            icon: r.iconId,
            ...specToChecklistFacts(r),
            locationId: r.locationId,
            locationName: sotnLocationName(r.locationId),
            ...(hasStaticOrbPin(r) ? { pinId: `pin_${r.id}` } : {}),
            collectedBy: { has: r.id },
            when: NOT_RICHTER,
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
        /*
         * each card opens its own kind, ticked by the game's bit for each (SOTN-25, SOTN-107, design rule 12). No
         * `counter` here or on the room items: the card's changes once the second castle opens, so the heading counts
         * the rows, every one of them read, and each card names its list (SOTN-155).
         */
        id: SOTN_MAX_UP_SETS.life,
        title: 'Life Max-Ups',
        noun: 'Life Max-Up',
        entries: sotnMaxUpEntries('life'),
    },
    {
        id: SOTN_MAX_UP_SETS.heart,
        title: 'Heart Max-Ups',
        noun: 'Heart Max-Up',
        entries: sotnMaxUpEntries('heart'),
    },
    {
        /* what the Librarian sells now, ticked once owned, from the player's disc (SOTN-28) */
        id: SOTN_SHOP_SET,
        title: "Librarian's Shop",
        noun: 'Shop item',
        localSource: { file: SOTN_SHOP_FILE, key: SOTN_SHOP_KEY },
        revealWhen: { flag: 'metLibrarian' },
    },
    {
        /* every other fixed item in a room, named from the player's disc (SOTN-25) */
        id: SOTN_ROOM_ITEMS_SET,
        title: 'Items in Rooms',
        noun: 'Item',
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



/*
 * A step names the boss or the find of its place, so it waits for the place, or the fight's name, as its quest does.
 * The second castle opens all its places at once, which would name every step ahead: one there waits to be done, and
 * the app shows Next whatever its reveal says (SOTN-03). A step with no reveal at all would always be named.
 */
function withStepReveals(w: Walkthrough): Walkthrough {
    return {
        ...w,
        chapters: w.chapters.map(c => ({
            ...c,
            steps: c.steps.map(st => {
                if (st.revealWhen) return st;
                const fight = SOTN_BOSSES.find(b => findBossPinId(b.eventIndex) === st.pinId);
                const place = st.locationId ? placeReachedWhen(st.locationId) : undefined;
                const named = fight ? fightNamedWhen(fight.eventIndex) : place;
                const reveal = named === SECOND_CASTLE_OPEN ? st.done : named;
                guard(named === undefined || reveal !== undefined, `${st.id}: nothing says it's done, so nothing would name it`);
                return reveal ? { ...st, revealWhen: reveal } : st;
            }),
        })),
    };
}

/* the core's Ref draws up, down, left, right and A as pictures and writes any other key as it's given */
const DIAGONAL_ARROWS: Readonly<Record<string, string>> = { 'up-left': '↖', 'up-right': '↗', 'down-left': '↙', 'down-right': '↘' };

/**
 * An optional boss's row at a glance: what the way takes, ticked once held, then the way, struck through once
 * the fight has begun, and how to win (SOTN-27, SOTN-108). A step done counts its mission as reached, which
 * names it, so the need ticks only where the boss may be named.
 */
function optionalBossSteps(ms: SotnMilestoneSpec, namedWhen: Condition): NonNullable<CatalogueMission['steps']> {
    const { glance } = ms;
    guardNotNull(glance, `${ms.id} has no way there`);
    const need = glance.needs === undefined ? undefined : SOTN_RELICS.find(r => r.id === glance.needs);
    guard(glance.needs === undefined || need !== undefined, `${ms.id} needs ${glance.needs}, which isn't a relic`);
    return [
        /* Richter's game reads the same words */
        ...(need ? [{ id: 'needs', label: `Alucard needs the ${need.label}`, done: { all: [namedWhen, { has: need.id }] } }] : []),
        { id: 'fight_started', label: glance.way, done: { flag: metFlagId(ms) } },
        { id: 'beaten', label: glance.win, done: { flag: ms.flagId } },
    ];
}

/* SOTN-156: a boss of the second castle is kept back as "Not seen yet", so its heading says it is for later */
function missionSection({ group, locationId }: SotnMilestoneSpec): string {
    if (group === 'main') return 'Castle Progression & Guardians';
    return inSecondCastle(locationId) ? 'Optional Bosses, Later in the Game' : 'Optional Castle Bosses';
}

function milestoneToMission(ms: SotnMilestoneSpec): CatalogueMission {
    const namedWhen = fightNamedWhen(ms.eventIndex);
    const pinId = findBossPinId(ms.eventIndex);
    const shows = QUEST_PICTURES[ms.id];
    return {
        id: ms.id,
        title: ms.title,
        location: sotnLocationName(ms.locationId),
        group: ms.group,
        section: missionSection(ms),
        done: { flag: ms.flagId },
        ...(namedWhen ? { revealWhen: namedWhen } : {}),
        /* SOTN-161: what Richter's game hasn't isn't one of his missions. Never `availableWhen`: one that holds counts as
         * reached, and the core then names the boss at once in Alucard's */
        ...([...SOTN_RICHTER_ELIMINATED_EVENTS, ...SOTN_ALUCARDS_EVENTS].includes(ms.eventIndex) ? { when: NOT_RICHTER } : {}),
        ...(ms.group === 'side' && namedWhen ? { steps: optionalBossSteps(ms, namedWhen) } : {}),
        /* SOTN-149: to the fight; the core draws no button on a row still kept back, or done */
        ...(ms.group === 'side' && pinId !== undefined ? { pins: [{ pinId, locationId: ms.locationId }] } : {}),
        ...(shows ? { shows: [...shows] } : {}),
    };
}

/* a grid whose every slot doesn't apply isn't drawn: Richter's game has no relic or heirloom to find (SOTN-121) */
const alucardsSlot = ({ id }: { readonly id: string }): CatalogueSlot => ({ id, when: NOT_RICHTER });

const guide = withStepPictures(withStepReveals(walkthrough), STEP_PICTURES);

const catalogue: Catalogue = {
    /* said by hundreds of slots and cards: by name, so the pack stays small (SOTN-144) */
    conditions: { alucard: NOT_RICHTER, ...getPieceConditions() },
    variants: [
        { id: 'alucard', label: 'Alucard' },
        /* the prologue's; Richter's own game is a variant left out here on purpose (`SOTN_RICHTER_GAME_VARIANT`) */
        { id: 'richter', label: 'Richter Belmont' },
    ],
    /* where a relic or a piece of gear is comes with its itemGuide entry: a `source` would print it twice (SOTN-110) */
    items: [
        ...SOTN_RELICS.map(r => ({
            id: r.id,
            label: r.label,
            short: r.short,
            icon: r.iconId,
            category: 'Relic',
            ...revealedWith(r.locationId),
        })),
        ...SOTN_SUBWEAPONS.map(s => ({
            id: s.id,
            label: s.label,
            short: s.short,
            icon: s.iconId,
            category: 'Sub-Weapon',
            /* the game keeps only the one held, never which he has had, and Ref names all nine (SOTN-103, SOTN-111) */
            revealWhen: { not: { at: 'menus' } },
        })),
        ...SOTN_KEY_GEAR.map(g => ({
            id: g.id,
            label: g.label,
            short: g.short,
            icon: g.iconId,
            category: 'Heirloom & Key Gear',
            count: keyGearCountId(g.id),
            ...revealedWith(g.locationId),
        })),
        /* SOTN-47: named once a save is read, not once held: a name kept back masks every text it
         * stands in, and these are common words of the guide */
        ...SOTN_BAG_ITEMS.map(b => ({
            id: b.id,
            label: b.label,
            icon: b.iconId,
            category: 'Carried',
            count: b.countId,
            revealWhen: SOTN_SAVE_READ,
        })),
    ],
    counters: [
        { id: 'hp', label: 'HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Max MP' },
        { id: 'hearts', label: 'Hearts', max: 'maxHearts', amount: true, icon: SOTN_HEART_ICON_ID }, // the HUD's heart, built from the disc (hud.ts)
        { id: 'maxHearts', label: 'Max Hearts' },
        { id: 'level', label: 'Level', max: 99, amount: true },
        { id: 'exp', label: 'Experience' },
        /* the Status screen's NEXT (SOTN-54) */
        { id: 'expToNext', label: 'To next level' },
        /* the length of the bar toward the next level; no layout lists it (SOTN-58) */
        { id: 'expStep', label: 'EXP this level takes' },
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
        /* the first castle's alone, and in their place, once it opens, both castles' (SOTN-155): the state has one or the other */
        { id: 'lifeMaxUps', label: 'Life Max-Ups', max: 'lifeMaxUpsTotal', opens: { checklist: SOTN_MAX_UP_SETS.life } },
        { id: 'lifeMaxUpsBoth', label: 'Life Max-Ups, both castles', max: 'lifeMaxUpsTotal', opens: { checklist: SOTN_MAX_UP_SETS.life }, revealWhen: SECOND_CASTLE_OPEN },
        { id: 'lifeMaxUpsTotal', label: 'Life Max-Ups to Find' },
        { id: 'heartMaxUps', label: 'Heart Max-Ups', max: 'heartMaxUpsTotal', opens: { checklist: SOTN_MAX_UP_SETS.heart } },
        { id: 'heartMaxUpsBoth', label: 'Heart Max-Ups, both castles', max: 'heartMaxUpsTotal', opens: { checklist: SOTN_MAX_UP_SETS.heart }, revealWhen: SECOND_CASTLE_OPEN },
        { id: 'heartMaxUpsTotal', label: 'Heart Max-Ups to Find' },
        { id: 'roomItems', label: 'Items Found', max: 'roomItemsTotal', opens: { checklist: SOTN_ROOM_ITEMS_SET } },
        { id: 'roomItemsBoth', label: 'Items Found, both castles', max: 'roomItemsTotal', opens: { checklist: SOTN_ROOM_ITEMS_SET }, revealWhen: SECOND_CASTLE_OPEN },
        {
            /* the stock rule's count (SOTN-28): it opens what he sells now */
            id: SOTN_SHOP_LEVEL_COUNTER,
            label: "Librarian's Stock",
            max: SOTN_SHOP_TOP_LEVEL,
            opens: { checklist: SOTN_SHOP_SET },
            revealWhen: { flag: 'metLibrarian' },
        },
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
        { id: 'playtimeMs', label: 'Play Time', format: 'playtime' },
        /*
         * SOTN-47: how many of each piece he owns, held and worn counted, each in state only
         * while owned; last, so the AI's share of the state keeps the progress counts above first.
         * Each is revealed with its piece: with the second castle, or by being held
         */
        ...SOTN_KEY_GEAR.map(g => ({
            id: keyGearCountId(g.id),
            label: g.label,
            amount: true as const,
            revealWhen: { has: g.id },
            ...revealedWith(g.locationId),
        })),
        ...SOTN_BAG_ITEMS.map(b => ({
            id: b.countId,
            label: b.label,
            icon: b.iconId,
            amount: true as const,
            /* as its Ref card's name: a card here is drawn only while he owns one */
            revealWhen: SOTN_SAVE_READ,
        })),
    ],
    flagSets: [SOTN_CASTLE_MAP_SET, SOTN_ENEMY_LIST_SET, SOTN_RARE_DROP_SET, SOTN_PICKUP_SET, SOTN_EQUIP_OWNED_SET, SOTN_SWITCH_SET],
    counterRow: [
        /* the counter row draws whatever is read, revealWhen or not (sdk 0.6.0), so the second
         * castle's counts stay in the Items cards, which honour it, and in the strip; this one is named by
         * its own kind, the list it opens (SOTN-116) */
        { kind: 'count', counter: 'relicsFound', label: 'Castle relics' },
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
                'expToNext',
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
                'lifeMaxUpsBoth',
                'heartMaxUps',
                'heartMaxUpsBoth',
                'roomItems',
                'roomItemsBoth',
                SOTN_SHOP_LEVEL_COUNTER,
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
            id: 'movement_ability_relics_grid',
            title: 'Form, Movement & Ability Relics',
            columns: 6,
            slots: MOVEMENT_AND_ABILITY_RELICS.map(alucardsSlot),
        },
        {
            kind: 'slotGrid',
            id: 'familiar_cards_grid',
            title: 'Familiar Cards',
            columns: 5,
            slots: FAMILIAR_RELICS.map(alucardsSlot),
        },
        {
            /* SOTN-157: no reveal, which would draw a box with no heading: the heading names no twist, and each relic is a "?" by its own */
            kind: 'slotGrid',
            id: 'vlad_relics_grid',
            title: 'Late-Game Relics',
            columns: 5,
            slots: VLAD_RELICS.map(alucardsSlot),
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
            slots: SOTN_KEY_GEAR.map(alucardsSlot),
        },
        /*
         * SOTN-47: what he carries now: the game keeps counts, not a record of having had one, so
         * a piece he doesn't own has no slot at any spoiler level (`has` is unmet, never unknown,
         * once a state has an inventory) and a list has no total. A tap opens its card (SOTN-140)
         */
        ...SOTN_BAG_GRIDS.map(({ group, title }) => ({
            kind: 'slotGrid' as const,
            id: `bag_${group}`,
            title,
            columns: 6,
            slots: SOTN_BAG_ITEMS.filter(b => b.group === group).map(b => ({
                id: b.id,
                when: { all: [{ has: b.id }, { ref: 'alucard' }] },
            })),
            count: false as const,
        })),
    ],
    missions: SOTN_MILESTONES.map(milestoneToMission),
    missionSections: [
        {
            section: 'Castle Progression & Guardians',
            note: 'Key bosses and story milestones from the prologue to the end.',
        },
        {
            section: 'Optional Castle Bosses',
            note: 'Bosses the story doesn’t need you to beat. Main Quests has each one’s route once you’ve reached it.',
        },
        {
            section: 'Optional Bosses, Later in the Game',
            note: 'Met late in the game. The story doesn’t need you to beat these either.',
        },
    ],
    collectibles,
    itemGuide,
    walkthrough: guide,
    reference: [
        {
            id: 'spells_commands',
            title: 'Alucard Spells & Button Inputs',
            intro: 'Each opens once you’ve cast it or bought it. A is an attack button, Square or Circle, and the arrows are for facing right: turn them round when you face left. Most motions work from the start, if you have the MP.',
            defaultOpen: true,
            entries: SOTN_SPELLS.map(sp => ({
                id: `ref_${sp.id}`,
                title: sp.title,
                summary: sp.effect,
                /* drawn with the row closed too (core #628, SOTN-109) */
                sequence: sp.sequence.map(key => DIAGONAL_ARROWS[key] ?? key),
                ...(sp.needs ? { needs: [...sp.needs] } : {}),
                ...(sp.needsText ? { needsText: sp.needsText } : {}),
                ...(sp.castNote ? { notes: [sp.castNote] } : {}),
                done: { flag: sp.flagId },
                /* one rule with How to Play's spells (mabelguide#540) */
                revealWhen: { flag: sp.flagId },
            })),
        },
        sotnWeaponsSection(),
        relicsSection(guide),
        ...guideReference,
        /* the game's manual, after the pack's own sections (manual.ts) */
        ...SOTN_MANUAL,
    ],
    manual: SOTN_MANUAL_PAGES,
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
        ...chapterChips,
    ],
    /* SOTN-48: a person met is drawn on the map as their dialogue portrait's face */
    pinRules: [...new Map(SOTN_NPCS.flatMap(n => (n.face ? [[n.label, n.face] as const] : []))).entries()].map(
        ([label, face]) => ({ id: `face_${face}`, match: { kind: 'npc', label }, icon: sotnFaceIconId(face) }),
    ),
    pinCategories: [
        { id: PIN_CATEGORIES.relics, label: 'Relics', shownByDefault: true, icon: 'powerup', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.saves, label: 'Save Rooms', shownByDefault: true, icon: 'health' },
        { id: PIN_CATEGORIES.warps, label: 'Warp Rooms', shownByDefault: true, icon: 'start' },
        { id: PIN_CATEGORIES.bosses, label: 'Bosses', shownByDefault: true, icon: 'enemy', doneWord: 'Beaten' },
        { id: PIN_CATEGORIES.exits, label: 'Zone Exits', shownByDefault: true, icon: 'exit' },
        /* SOTN-55: the switch glyph is a lever's */
        { id: PIN_CATEGORIES.switches, label: 'Levers & Switches', shownByDefault: true, icon: 'switch', doneWord: 'Activated' },
        { id: PIN_CATEGORIES.elevators, label: 'Elevators', shownByDefault: true, icon: 'door' },
        { id: PIN_CATEGORIES.gates, label: 'Gates & Blocked Ways', shownByDefault: true, icon: 'key', doneWord: 'Opened' },
        { id: PIN_CATEGORIES.hiddenWays, label: 'Hidden Ways', shownByDefault: true, icon: 'secret', doneWord: 'Opened' },
        { id: PIN_CATEGORIES.maxUps, label: 'Max-Ups', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        {
            id: PIN_CATEGORIES.unexplored,
            label: 'Rooms Not Explored',
            shownByDefault: false,
            icon: 'secret',
        },
    ],
    /* the level bar on the Map and in the vitals (SOTN-58) */
    levelProgress: { toNext: 'expToNext', step: 'expStep', level: 'level' },
    /* the game's own enemy table, read from the player's disc (MAP-20, `enemies.ts`) */
    actorNotes: {
        file: SOTN_ENEMY_NOTES_FILE,
        /* QUEST-09, SOTN-23: the game's own Enemy List, named as its list names them */
        reference: {
            id: 'enemies',
            title: 'Enemies',
            intro: "The Master Librarian's Enemy List, in its order, read from your disc. An enemy is named here once the game's list names it; the first Dracula, once he is beaten.",
            /* SOTN-73, SOTN-74 */
            filters: SOTN_ENEMY_FILTERS,
        },
    },
};

export const sotnPack: GamePack = {
    /* Nocturnal moonlit castle keep: deep midnight indigo, silver-periwinkle trim & pale moonstone vellum */
    theme: psxTheme({
        base: '#0e1024',
        accent: '#8fa4ff',
        page: ['#e2e6f7', '#b4bce0'],
        tabTitles: { inventory: 'Relics', reference: 'Manual' },
        logo: 'sotn_title_logo', // the title screen's logo, built from the disc (logo.ts)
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
