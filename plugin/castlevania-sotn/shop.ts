import type { CollectibleEntry, Condition } from '@mabelguide/sdk';
import { SOTN_BODY_ITEM_COUNT, SOTN_HAND_ITEM_COUNT } from './addresses.js';
import { SOTN_RELICS, SOTN_SPELLS } from './items.js';
import { sotnLocationName } from './places.js';

/*
 * The Librarian's shop (SOTN-28): what he sells and when, from the player's `ST/LIB/LIB.BIN`,
 * by the rule `func_us_801B29C4` (`st/lib/e_shop.c`) stocks his counter with. Names and prices
 * are read on the player's PC and never committed.
 */

export const SOTN_SHOP_SET = 'librarian_shop';
export const SHOP_ASSET_ID = 'shop';
export const SOTN_SHOP_FILE = 'notes/shop.json';
export const SOTN_SHOP_KEY = 'stock';
/** the counter the stock rule counts up (`unlockLevel` in `e_shop.c`), computed by the source */
export const SOTN_SHOP_LEVEL_COUNTER = 'librarianStock';
/** every tier's rule held: `g_GameClearFlag` sets it to this */
export const SOTN_SHOP_TOP_LEVEL = 8;
/** each hand item's owned count, then each other piece's (`g_Status.equipHandCount`, `equipBodyCount`), held or worn counted */
export const SOTN_EQUIP_OWNED_SET = 'equipOwned';

/* `D_us_8018134C`: `InventoryItem { u8 category, u8 unlockLevel, u16 itemId, u32 price }`; the
 * last row isn't stocked (`LEN - 1`). The scroll rows' spells and tiers follow it. */
const STOCK_OFF = 0x134c;
const STOCK_ROWS = 48;
const STOCK_STRIDE = 8;
const SCROLL_SPELLS_OFF = 0x1510;
const SCROLL_LEVELS_OFF = 0x151c;
const SCROLL_COUNT = 5;

/* `InventoryCategory`: hand, the four worn kinds (the accessory table), a relic, a document */
const CATEGORY_HAND = 0;
const CATEGORY_ACCESSORY_LAST = 4;
const CATEGORY_RELIC = 5;
const CATEGORY_DOCUMENT = 6;
/* `unlockLevel`'s special rows: a relic shown until owned, the map until bought, scrolls 1..5 */
const LEVEL_UNTIL_OWNED = 0xff;
const LEVEL_UNTIL_BOUGHT = 0x80;
const LEVEL_FIRST_SCROLL = 0x81;
const SHOP_PLACE = 'long-library';
/* the shop's one relic row (`e_shop.c`: "special case: Jewel of Open") */
const SHOP_RELIC_ID = 'relic_jewel_of_open';

export interface SotnShopRow {
    readonly category: number;
    readonly level: number;
    readonly itemId: number;
    readonly price: number;
}

export function readShopStock(lib: Uint8Array): SotnShopRow[] {
    const end = SCROLL_LEVELS_OFF + SCROLL_COUNT * 2;
    if (lib.length < end) throw new RangeError(`LIB.BIN truncated (${lib.length} < ${end})`);
    const view = new DataView(lib.buffer, lib.byteOffset, lib.byteLength);
    return Array.from({ length: STOCK_ROWS }, (_, i) => {
        const at = STOCK_OFF + i * STOCK_STRIDE;
        return {
            category: view.getUint8(at),
            level: view.getUint8(at + 1),
            itemId: view.getUint16(at + 2, true),
            price: view.getUint32(at + 4, true),
        };
    });
}

const stockAtLeast = (level: number): Condition | undefined =>
    level === 0 ? undefined : { counter: SOTN_SHOP_LEVEL_COUNTER, gte: level };

/** the owned bit of a hand item, or of a worn piece (indexed after the hand items) */
export function equipOwned(category: number, itemId: number): Condition {
    const index = category === CATEGORY_HAND ? itemId : SOTN_HAND_ITEM_COUNT + itemId;
    const limit = category === CATEGORY_HAND ? SOTN_HAND_ITEM_COUNT : SOTN_BODY_ITEM_COUNT;
    if (itemId >= limit) throw new RangeError(`shop item ${itemId} past its table of ${limit}`);
    return { bit: { set: SOTN_EQUIP_OWNED_SET, index, mask: 0xff } };
}

interface RowFacts {
    readonly name: string;
    readonly collectedBy: Condition;
    readonly when?: Condition;
}

function scrollFacts(lib: DataView, row: SotnShopRow): RowFacts {
    const n = row.level - LEVEL_FIRST_SCROLL;
    const spellIndex = lib.getUint16(SCROLL_SPELLS_OFF + n * 2, true);
    const spell = SOTN_SPELLS.find(s => s.spellIndex === spellIndex);
    if (!spell) throw new RangeError(`shop scroll ${n + 1} teaches spell ${spellIndex}, which the pack doesn't list`);
    const learnt: Condition = { flag: spell.flagId };
    const tier = stockAtLeast(lib.getUint16(SCROLL_LEVELS_OFF + n * 2, true));
    /* a scroll leaves the shop once its spell is learnt */
    return {
        name: `Magic Scroll: ${spell.title}`,
        collectedBy: learnt,
        when: tier ? { all: [{ not: learnt }, tier] } : { not: learnt },
    };
}

function rowFacts(lib: DataView, row: SotnShopRow, equipName: (equipId: number) => string): RowFacts {
    if (row.category === CATEGORY_RELIC && row.level === LEVEL_UNTIL_OWNED) {
        const relic = SOTN_RELICS.find(r => r.id === SHOP_RELIC_ID);
        if (!relic) throw new RangeError(`the pack lists no ${SHOP_RELIC_ID}`);
        const owned: Condition = { has: relic.id };
        return { name: relic.label, collectedBy: owned, when: { not: owned } };
    }
    if (row.category === CATEGORY_DOCUMENT && row.level === LEVEL_UNTIL_BOUGHT) {
        const bought: Condition = { flag: 'boughtCastleMap' };
        return { name: 'Castle Map', collectedBy: bought, when: { not: bought } };
    }
    if (row.category === CATEGORY_DOCUMENT && row.level >= LEVEL_FIRST_SCROLL && row.level < LEVEL_FIRST_SCROLL + SCROLL_COUNT)
        return scrollFacts(lib, row);
    if (row.category > CATEGORY_ACCESSORY_LAST || row.level > SOTN_SHOP_TOP_LEVEL)
        throw new RangeError(`shop row (category ${row.category}, level 0x${row.level.toString(16)}) the stock rule doesn't name`);
    const equipId = row.category === CATEGORY_HAND ? row.itemId : SOTN_HAND_ITEM_COUNT + row.itemId;
    const when = stockAtLeast(row.level);
    return { name: equipName(equipId), collectedBy: equipOwned(row.category, row.itemId), ...(when ? { when } : {}) };
}

/** Each row the Librarian can stock: listed while he stocks it, ticked once owned. */
export function sotnShopEntries(lib: Uint8Array, equipName: (equipId: number) => string): CollectibleEntry[] {
    const view = new DataView(lib.buffer, lib.byteOffset, lib.byteLength);
    const place = sotnLocationName(SHOP_PLACE);
    return readShopStock(lib).map((row, i) => {
        const facts = rowFacts(view, row, equipName);
        return {
            id: `shop_${i}`,
            name: facts.name,
            locationId: SHOP_PLACE,
            locationName: place,
            where: `${place}, the Librarian sells it for ${row.price} gold`,
            collectedBy: facts.collectedBy,
            /* named once he's met, as his pin is */
            revealWhen: { flag: 'metLibrarian' },
            ...(facts.when ? { when: facts.when } : {}),
        };
    });
}

/** what `func_us_801B29C4` counts, each a rule it adds one for; `g_GameClearFlag` makes it 8 */
export interface SotnShopProgress {
    readonly metMariaAfterHippogryph: boolean;
    readonly richterSceneAfterMinotaurWerewolf: boolean;
    readonly ownsSoulOfBat: boolean;
    readonly metMariaInCen: boolean;
    readonly invertedCastleUnlocked: boolean;
    readonly deathFightScene: boolean;
    readonly galamothBeaten: boolean;
    readonly gameCleared: boolean;
}

export function shopLevel(p: SotnShopProgress): number {
    if (p.gameCleared) return SOTN_SHOP_TOP_LEVEL;
    return [
        p.metMariaAfterHippogryph,
        p.richterSceneAfterMinotaurWerewolf,
        p.ownsSoulOfBat,
        p.metMariaInCen,
        p.invertedCastleUnlocked,
        p.deathFightScene,
        p.galamothBeaten,
    ].filter(Boolean).length;
}

export const sotnShopFile = (lib: Uint8Array, equipName: (equipId: number) => string): Record<string, CollectibleEntry[]> => ({
    [SOTN_SHOP_KEY]: sotnShopEntries(lib, equipName),
});
