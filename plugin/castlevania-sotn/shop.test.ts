import fs from 'node:fs';
import path from 'node:path';
import { CollectibleEntrySchema, evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SOTN_HAND_ITEM_COUNT, SOTN_LIB_PATH } from './addresses.js';
import { equipName } from './enemies.js';
import { SOTN_SPELLS } from './items.js';
import {
    readShopStock,
    shopLevel,
    SOTN_EQUIP_OWNED_SET,
    SOTN_SHOP_LEVEL_COUNTER,
    sotnShopEntries,
    type SotnShopProgress,
} from './shop.js';

/* Nothing here comes from the game: a made-up LIB.BIN, its items named "Made-up <id>". */

const STOCK_OFF = 0x134c;
const SCROLL_SPELLS_OFF = 0x1510;
const SCROLL_LEVELS_OFF = 0x151c;
const madeUpName = (equipId: number) => `Made-up ${equipId}`;

type Row = [category: number, level: number, itemId: number, price: number];
/* a row of each rule: a relic until owned, hand items at tiers 0 and 3, a worn piece, the map, a scroll */
const ROWS: Row[] = [
    [5, 0xff, 0, 111],
    [0, 0, 7, 222],
    [0, 3, 9, 333],
    [2, 1, 4, 444],
    [6, 0x80, 0, 555],
    [6, 0x83, 3, 666],
];
const SCROLL_SPELL = SOTN_SPELLS[2];

function madeUpLib(rows: Row[] = ROWS): Uint8Array {
    const buf = new Uint8Array(0x1600);
    const view = new DataView(buf.buffer);
    /* the rows not given stock a plain hand item at tier 0, the last row a decoy past the list */
    for (let i = 0; i < 49; i++) {
        const [category, level, itemId, price] = rows[i] ?? (i === 48 ? [6, 0, 10, 999_999] : [0, 0, 1, 10]);
        view.setUint8(STOCK_OFF + i * 8, category);
        view.setUint8(STOCK_OFF + i * 8 + 1, level);
        view.setUint16(STOCK_OFF + i * 8 + 2, itemId, true);
        view.setUint32(STOCK_OFF + i * 8 + 4, price, true);
    }
    for (let i = 0; i < 5; i++) {
        view.setUint16(SCROLL_SPELLS_OFF + i * 2, SOTN_SPELLS[i]?.spellIndex ?? 0, true);
        view.setUint16(SCROLL_LEVELS_OFF + i * 2, [0, 1, 4, 5, 6][i] ?? 0, true);
    }
    return buf;
}

function stateWith(opts: { stock?: number; flags?: Record<string, boolean>; inventory?: string[]; owned?: number[] }): GameState {
    const owned = new Array<number>(169 + 90).fill(0);
    for (const i of opts.owned ?? []) owned[i] = 1;
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'long-library',
        position: null,
        inventory: opts.inventory ?? [],
        objectives: {},
        flags: opts.flags ?? {},
        counters: opts.stock === undefined ? {} : { [SOTN_SHOP_LEVEL_COUNTER]: opts.stock },
        flagSets: { [SOTN_EQUIP_OWNED_SET]: owned },
    };
}

const shown = (e: { when?: Condition }, state: GameState) => (e.when ? evaluate(e.when, state) : 'met');

describe('SOTN-28: the Librarian’s shop', () => {
    it('reads 48 rows, not the decoy past them', () => {
        const rows = readShopStock(madeUpLib());
        expect(rows).toHaveLength(48);
        expect(rows[1]).toEqual({ category: 0, level: 0, itemId: 7, price: 222 });
        expect(rows.some(r => r.price === 999_999)).toBe(false);
    });

    it('names each row, and its Where gives the price', () => {
        const entries = sotnShopEntries(madeUpLib(), madeUpName);
        for (const e of entries) CollectibleEntrySchema.parse(e);
        expect(entries.slice(0, 6).map(e => e.name)).toEqual([
            'Jewel of Open',
            'Made-up 7',
            'Made-up 9',
            `Made-up ${SOTN_HAND_ITEM_COUNT + 4}`,
            'Castle Map',
            `Magic Scroll: ${SCROLL_SPELL?.title}`,
        ]);
        expect(entries[1]?.where).toBe('Long Library, the Librarian sells it for 222 gold');
        expect(entries.every(e => JSON.stringify(e.revealWhen) === JSON.stringify({ flag: 'metLibrarian' }))).toBe(true);
    });

    it.each<[string, number, Parameters<typeof stateWith>[0], 'met' | 'unmet']>([
        /* row, its index, the state, on sale? */
        ['the relic, not owned', 0, {}, 'met'],
        ['the relic, owned: gone', 0, { inventory: ['relic_jewel_of_open'] }, 'unmet'],
        ['a tier-0 item, always', 1, { stock: 0 }, 'met'],
        ['a tier-3 item at stock 2', 2, { stock: 2 }, 'unmet'],
        ['a tier-3 item at stock 3', 2, { stock: 3 }, 'met'],
        ['the map, not bought', 4, { flags: { boughtCastleMap: false } }, 'met'],
        ['the map, bought: gone', 4, { flags: { boughtCastleMap: true } }, 'unmet'],
        /* scroll 3 (0x83) teaches SOTN_SPELLS[2] at the made-up levels' 4 */
        ['a scroll below its tier', 5, { stock: 3, flags: { [SCROLL_SPELL?.flagId ?? '']: false } }, 'unmet'],
        ['a scroll at its tier', 5, { stock: 4, flags: { [SCROLL_SPELL?.flagId ?? '']: false } }, 'met'],
        ['a scroll whose spell is learnt: gone', 5, { stock: 8, flags: { [SCROLL_SPELL?.flagId ?? '']: true } }, 'unmet'],
    ])('%s', (_name, index, opts, expected) => {
        const entry = sotnShopEntries(madeUpLib(), madeUpName)[index];
        if (!entry) throw new Error(`no row ${index}`);
        expect(shown(entry, stateWith(opts))).toBe(expected);
    });

    it('ticks a piece owned by its own byte: hand items first, worn pieces after them', () => {
        const entries = sotnShopEntries(madeUpLib(), madeUpName);
        const ticked = (i: number, owned: number[]) => evaluate(entries[i]?.collectedBy ?? { flag: 'none' }, stateWith({ owned }));
        expect(ticked(1, [7])).toBe('met');
        expect(ticked(1, [8])).toBe('unmet');
        /* the worn piece 4 is byte 169 + 4, not 4 */
        expect(ticked(3, [4])).toBe('unmet');
        expect(ticked(3, [SOTN_HAND_ITEM_COUNT + 4])).toBe('met');
    });

    it.each<[string, Row[], RegExp]>([
        ['a tier past the rule', [[0, 9, 1, 1]], /the stock rule doesn't name/],
        ['a category past the rule', [[7, 0, 1, 1]], /the stock rule doesn't name/],
        ['a hand item past its table', [[0, 0, SOTN_HAND_ITEM_COUNT, 1]], /past its table/],
    ])('throws on %s', (_name, rows, error) => {
        expect(() => sotnShopEntries(madeUpLib(rows), madeUpName)).toThrow(error);
    });

    it('throws on a file too short for its tables', () => {
        expect(() => readShopStock(new Uint8Array(0x1500))).toThrow(/truncated/);
    });

    const none: SotnShopProgress = {
        metMariaAfterHippogryph: false,
        richterSceneAfterMinotaurWerewolf: false,
        ownsSoulOfBat: false,
        metMariaInCen: false,
        invertedCastleUnlocked: false,
        deathFightScene: false,
        galamothBeaten: false,
        gameCleared: false,
    };
    it.each<[string, Partial<SotnShopProgress>, number]>([
        ['nothing yet', {}, 0],
        ...(Object.keys(none) as Array<keyof SotnShopProgress>)
            .filter(k => k !== 'gameCleared')
            .map((k): [string, Partial<SotnShopProgress>, number] => [k, { [k]: true }, 1]),
        ['three of them', { ownsSoulOfBat: true, metMariaInCen: true, galamothBeaten: true }, 3],
        ['the game beaten, whatever else', { gameCleared: true }, 8],
    ])('stock level: %s', (_name, held, level) => {
        expect(shopLevel({ ...none, ...held })).toBe(level);
    });

    const decomp = process.env.SOTN_DECOMP;
    it.skipIf(!decomp)('the decomp’s table has the 48 rows and the decoy, and its rule counts what shopLevel does', () => {
        const shop = fs.readFileSync(path.join(decomp ?? '', 'src/st/lib/e_shop.c'), 'utf8');
        const table = /InventoryItem D_us_8018134C\[\] = \{([\s\S]*?)\n\};/.exec(shop)?.[1] ?? '';
        expect(table.match(/\{ INVENTORY_/g)).toHaveLength(49);
        const rule = /u16 func_us_801B29C4\(void\) \{([\s\S]*?)itemCount = 0;/.exec(shop)?.[1] ?? '';
        for (const reads of [
            'g_CastleFlags[MET_MARIA_AFTER_HIPPOGRYPH]',
            'g_CastleFlags[RICHTER_CS_AFTER_M_AND_W]',
            'g_Status.relics[RELIC_SOUL_OF_BAT] & 1',
            'g_CastleFlags[MET_MARIA_IN_CEN]',
            'g_CastleFlags[INVERTED_CASTLE_UNLOCKED]',
            'g_CastleFlags[DEATH_FIGHT_CS]',
            'TIMEATTACK_EVENT_GALAMOTH_DEFEAT',
            'unlockLevel = 8',
        ])
            expect(rule, reads).toContain(reads);
        expect(rule.match(/unlockLevel\+\+/g)).toHaveLength(Object.keys(none).length - 1);
    });

    const rom = process.env.SOTN_ROM;
    it.skipIf(!rom)(
        'from the retail disc: every row named, tier-0 rows always listed, the rest gated',
        () => {
            const fd = fs.openSync(rom ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                const read = (file: string) => {
                    const e = disc.findFile(file);
                    if (!e) throw new Error(`${file} missing`);
                    return disc.readRange(e.lba, e.size);
                };
                const lib = read(SOTN_LIB_PATH);
                const dra = read('DRA.BIN');
                const rows = readShopStock(lib);
                const entries = sotnShopEntries(lib, id => equipName(dra, id));
                expect(entries).toHaveLength(rows.length);
                for (const e of entries) CollectibleEntrySchema.parse(e);
                expect(new Set(entries.map(e => e.name)).size).toBe(entries.length);
                /* listed from the start: the tier-0 rows, the relic and the map */
                const start = stateWith({ stock: 0, flags: { boughtCastleMap: false } });
                expect(entries.filter(e => shown(e, start) === 'met')).toHaveLength(
                    rows.filter(r => r.level === 0 || r.level === 0xff || r.level === 0x80).length,
                );
                /* everything, the game beaten, nothing owned or learnt */
                const all = stateWith({ stock: 8, flags: { boughtCastleMap: false, ...Object.fromEntries(SOTN_SPELLS.map(s => [s.flagId, false])) } });
                expect(entries.filter(e => shown(e, all) === 'met')).toHaveLength(rows.length);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
