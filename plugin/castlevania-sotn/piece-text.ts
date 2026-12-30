import { guardNotNull } from '@mabelguide/sdk';
import type { SotnBagItem } from './equipment.js';
import { getWeaponText, type SotnPieceText } from './weapons.js';

/*
 * What each piece of the bag does (SOTN-140), in our own words and with no number: those are the
 * game's table, read on its own Equip screen. A weapon, shield or thrown item takes Ref's text
 * (`weapons.ts`). Facts for the rest from sotn-decomp (AGPL-3.0; facts, not code): `dra/menu.c`
 * (`UpdateEquipStatBonuses`, `CalcDefense`), `dra/5D5BC.c`, `dra/5F60C.c`, `dra/7E4BC.c`
 * (medicine) and `weapon/w_021.c` (food). `piece-guide.test.ts` holds the stats, their size and
 * the elements to the player's disc.
 */

/** how much a worn piece moves a stat; the test holds each word to the disc's own table */
export type SotnAmount = 'little' | 'some' | 'lot';
type Stat = 'ATT' | 'DEF' | 'STR' | 'CON' | 'INT' | 'LCK';
const STATS: readonly Stat[] = ['ATT', 'DEF', 'STR', 'CON', 'INT', 'LCK'];
const AMOUNTS: readonly SotnAmount[] = ['lot', 'some', 'little'];

export interface SotnWornFacts {
    readonly up?: Partial<Record<Stat, SotnAmount>>;
    readonly down?: Partial<Record<Stat, SotnAmount>>;
    readonly resists?: string;
    readonly immune?: string;
    readonly absorbs?: string;
    readonly weakTo?: string;
    readonly note?: string;
}

const LUCKY_SET = 'Luck goes up while the sword, shield and mail of this name are all worn together.';
const GEM = 'Worn, it does nothing. It’s a gem to sell.';
const all = (a: SotnAmount) => ({ STR: a, CON: a, INT: a, LCK: a });

/** by index in `g_AccessoryDefs` */
export const SOTN_WORN_FACTS: ReadonlyMap<number, SotnWornFacts> = new Map<number, SotnWornFacts>([
    /* body */
    [1, { up: { DEF: 'little' } }],
    [2, { up: { DEF: 'little' } }],
    [3, { up: { DEF: 'little' } }],
    [4, { up: { DEF: 'some' } }],
    [5, { up: { DEF: 'some' } }],
    [6, { up: { DEF: 'some' } }],
    [7, { up: { DEF: 'some' } }],
    [8, { up: { DEF: 'lot' } }],
    [9, { up: { DEF: 'lot' } }],
    [10, { up: { DEF: 'some' }, resists: 'Fire' }],
    [11, { up: { DEF: 'some' }, resists: 'Thunder' }],
    [12, { up: { DEF: 'some' }, resists: 'Ice' }],
    [13, { up: { DEF: 'little' }, immune: 'Stone' }],
    [16, { up: { DEF: 'some' }, immune: 'Dark', weakTo: 'Holy' }],
    [17, { up: { DEF: 'some' }, note: 'He gets HP back little by little while he walks.' }],
    [18, { up: { DEF: 'lot' }, resists: 'Holy' }],
    [19, { down: { INT: 'some' }, note: 'The more rooms he has been in, the more DEF it gives.' }],
    [20, { up: { DEF: 'lot', INT: 'little' }, note: 'Sub-weapons hit harder.' }],
    [21, { up: { DEF: 'lot', INT: 'little' }, note: 'Spells hit half as hard again.' }],
    [22, { up: { DEF: 'lot', ATT: 'little' }, note: 'Each time he is hurt, DEF goes up more for a few seconds.' }],
    [23, { up: { DEF: 'lot', ATT: 'little', STR: 'little', CON: 'little', INT: 'little' } }],
    [24, { up: { DEF: 'lot', CON: 'little' } }],
    [25, { up: { DEF: 'lot', ATT: 'little' }, immune: 'Stone', note: 'Worn, he becomes an axe lord and fights with its axe alone.' }],
    [89, { up: { DEF: 'little' }, note: LUCKY_SET }],
    /* head */
    [27, { up: { DEF: 'little' }, down: { INT: 'little' } }],
    [28, { up: { DEF: 'little' }, note: 'Fire, thunder, ice, holy, dark and curse attacks hurt a little less.' }],
    [29, { up: { DEF: 'little', INT: 'little' } }],
    [30, { up: { DEF: 'little', INT: 'little' } }],
    [31, { up: { DEF: 'little', INT: 'little' } }],
    [32, { up: { INT: 'some', DEF: 'little' } }],
    [33, { up: { DEF: 'little' } }],
    [35, { up: { DEF: 'little', INT: 'little' } }],
    [36, { up: { INT: 'some', DEF: 'little' } }],
    [37, { up: { INT: 'some' } }],
    [38, { up: { INT: 'some' }, absorbs: 'Holy' }],
    [39, { up: { INT: 'lot' }, absorbs: 'Fire' }],
    [40, { up: { INT: 'lot' }, absorbs: 'Ice' }],
    [41, { up: { INT: 'lot' }, absorbs: 'Poison' }],
    [42, { up: { INT: 'lot' }, absorbs: 'Thunder' }],
    [43, { up: { INT: 'some' }, note: 'Attacks by cats heal him, for twice what they would have hurt.' }],
    [44, { up: { INT: 'some' }, immune: 'Curse' }],
    [46, { up: { INT: 'lot' } }],
    [47, { up: { DEF: 'some', INT: 'some', STR: 'little', CON: 'little' } }],
    /* cloaks */
    [49, { up: { CON: 'little' } }],
    [50, { up: { CON: 'little' }, note: 'While he has it, the System menu can turn it inside out.' }],
    [51, { up: { CON: 'some' } }],
    [52, { up: { CON: 'some' } }],
    [53, { up: { CON: 'some' } }],
    [54, { up: { CON: 'some' }, down: { LCK: 'little' }, note: 'Each hit he takes gives him hearts.' }],
    [55, { up: { CON: 'some' }, note: 'While he has it, the System menu can change its colours.' }],
    /* accessories */
    [58, { note: 'STR, CON, INT and LCK go up by night: from 18:00 to 6:00 on the save’s play time.' }],
    [59, { note: 'STR, CON, INT and LCK go up by day: from 6:00 to 18:00 on the save’s play time.' }],
    [60, { note: 'When enemies’ blood heals him, it heals twice as much.' }],
    [61, { note: 'The cross hits twice as hard, and three times with two of these worn.' }],
    [62, { up: all('little') }],
    [63, { note: GEM }],
    [64, { note: GEM }],
    [65, { note: GEM }],
    [66, { note: GEM }],
    [67, { note: GEM }],
    [68, { note: GEM }],
    [69, { note: GEM }],
    [70, { up: { LCK: 'lot' } }],
    [71, { up: { STR: 'lot' }, down: { DEF: 'lot' } }],
    [74, { up: { ...all('lot'), LCK: 'some', ATT: 'lot', DEF: 'lot' } }],
    [75, { note: 'Enemies drop things more often.' }],
    [76, { note: 'MP comes back faster.' }],
    [77, { note: 'Sub-weapons cost half the hearts, and a third with two of these worn.' }],
    [78, { up: { DEF: 'some' } }],
    [79, { up: { ATT: 'some' } }],
    [80, { note: 'Potions heal half as much again.' }],
    [81, { up: { STR: 'some', CON: 'some', INT: 'some', ATT: 'little', DEF: 'little', LCK: 'little' } }],
    [82, { up: { ATT: 'little', DEF: 'little' } }],
    [83, { note: 'Now and then a hit does nothing to him. More LCK makes that likelier.' }],
    [84, { down: { DEF: 'lot', CON: 'lot', INT: 'lot', LCK: 'lot' }, note: 'What a use would spend is never spent: throw or drink the same one for ever.' }],
    [85, { up: { STR: 'lot' } }],
    [86, { up: { STR: 'lot' } }],
    [87, { up: { DEF: 'lot' } }],
    [88, { note: 'He stands a little taller. That’s all.' }],
]);

const ABOUT_A_MINUTE = 'for about a minute';
const resist = (what: string) => `${what} attacks hurt half as much ${ABOUT_A_MINUTE}.`;
/* `servant/tt_005`: a familiar takes these from the bag; he can't press a button turned to stone, or dead */
const FAMILIAR = 'The right familiar takes it from the bag and uses it for him.';

/** by index in `g_EquipDefs` */
const USABLE_TEXT: ReadonlyMap<number, string> = new Map([
    [142, 'Gives him hearts, enough to fill them up.'],
    [144, 'His poison ends, and his hits are back to full strength.'],
    [145, 'His curse ends: weapons, shields and food work again.'],
    [146, `Brings him back when he dies. ${FAMILIAR}`],
    [147, `Frees him when he’s turned to stone. ${FAMILIAR}`],
    [148, `STR goes up ${ABOUT_A_MINUTE}.`],
    [149, `LCK goes up ${ABOUT_A_MINUTE}.`],
    [150, `INT goes up ${ABOUT_A_MINUTE}.`],
    [151, `ATT goes up ${ABOUT_A_MINUTE}.`],
    [152, `DEF goes up ${ABOUT_A_MINUTE}.`],
    [153, resist('Fire')],
    [154, resist('Thunder')],
    [155, resist('Ice')],
    [156, `He can’t be turned to stone ${ABOUT_A_MINUTE}.`],
    [157, resist('Holy')],
    [158, resist('Dark')],
    [159, 'Part of his HP comes back the moment he uses it.'],
    [160, 'Heals twice what a Potion does, at once.'],
    [161, 'Fills his HP.'],
    [162, 'Fills his MP.'],
    [166, 'Takes him straight to the shop. Use it on the ground.'],
]);

/** the least a food must heal to be told as healing some, and a lot; the test holds each to the disc */
export type SotnFoodHeals = SotnAmount;
const FOOD_SOME: ReadonlySet<number> = new Set([37, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 59, 60, 61, 63, 66]);
const FOOD_LOT: ReadonlySet<number> = new Set([35, 62, 67, 68, 69]);
export const foodHeals = (tableIndex: number): SotnFoodHeals =>
    FOOD_LOT.has(tableIndex) ? 'lot' : FOOD_SOME.has(tableIndex) ? 'some' : 'little';
const HEALS: Record<SotnFoodHeals, string> = {
    little: 'Heals a little HP.',
    some: 'Heals some HP.',
    lot: 'Heals a lot of HP.',
};
const PEANUTS = 35;
const TOADSTOOL = 36;
export const SOTN_MEAL_TICKET = 70;
const EAT_IT = 'It drops to the floor when used: touch it to eat it.';

function foodText(tableIndex: number): string {
    if (tableIndex === TOADSTOOL) return 'Don’t eat it: it poisons him.';
    if (tableIndex === SOTN_MEAL_TICKET) return `Use it and it turns into a food, any one of them. ${EAT_IT}`;
    if (tableIndex === PEANUTS) return `${HEALS[foodHeals(tableIndex)]} He has to catch it just over his head as it falls.`;
    return `${HEALS[foodHeals(tableIndex)]} ${EAT_IT}`;
}

const listed = (names: readonly string[]): string =>
    names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
const SIZE: Record<SotnAmount, string> = { lot: ' a lot', some: '', little: ' a little' };

/* "DEF goes up a lot. STR and CON go up a little." */
function statLines(stats: SotnWornFacts['up'], way: 'up' | 'down'): string[] {
    return AMOUNTS.flatMap(size => {
        const names = STATS.filter(s => stats?.[s] === size);
        if (names.length === 0) return [];
        return [`${listed(names)} ${names.length === 1 ? 'goes' : 'go'} ${way}${SIZE[size]}.`];
    });
}

function wornText(f: SotnWornFacts): string {
    return [
        ...statLines(f.up, 'up'),
        ...statLines(f.down, 'down'),
        ...(f.resists ? [`${f.resists} attacks hurt half as much.`] : []),
        ...(f.weakTo ? [`${f.weakTo} attacks hurt twice as much.`] : []),
        ...(f.immune === undefined ? [] : [f.immune === 'Stone' ? 'He can’t be turned to stone.' : `${f.immune} attacks can’t hurt him.`]),
        ...(f.absorbs ? [`${f.absorbs} attacks heal him.`] : []),
        ...(f.note ? [f.note] : []),
    ].join(' ');
}

export function pieceText(piece: SotnBagItem): SotnPieceText {
    switch (piece.group) {
        case 'weapon':
        case 'shield':
        case 'thrown':
            return getWeaponText(piece.tableIndex);
        case 'food':
            return { summary: foodText(piece.tableIndex) };
        case 'usable': {
            const text = USABLE_TEXT.get(piece.tableIndex);
            guardNotNull(text, `nothing said of what ${piece.label} does`);
            return { summary: text };
        }
        case 'head':
        case 'armor':
        case 'cloak':
        case 'accessory': {
            const facts = SOTN_WORN_FACTS.get(piece.tableIndex);
            guardNotNull(facts, `nothing said of what ${piece.label} does`);
            return { summary: wornText(facts) };
        }
    }
}
