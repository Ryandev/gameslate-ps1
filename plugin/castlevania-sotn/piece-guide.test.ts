import { createEvaluationContext, evaluate, resolveNamedConditions, unseenNames, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_HAND_ITEM_COUNT,
    SOTN_PICKUP_FLAG_BYTES,
} from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { equipName, readSotnEnemyDefs, readSotnEnemyList } from './enemies.js';
import { SOTN_BAG_ITEMS, type SotnBagItem } from './equipment.js';
import { sotnPack } from './pack.js';
import { findSotnPickups, pickupId, SOTN_PICKUP_SET, SOTN_PICKUP_STAGES } from './pickups.js';
import { pickupsOf, sourcesOf, SOTN_PIECE_GIFTS } from './piece-guide.js';
import { foodHeals, pieceText, SOTN_WORN_FACTS, type SotnAmount } from './piece-text.js';
import { SOTN_ZONES } from './places.js';
import { readShopStock, SOTN_EQUIP_OWNED_SET, SOTN_SHOP_LEVEL_COUNTER, SOTN_SHOP_TOP_LEVEL } from './shop.js';
import { placeReachedWhen, zoneSeenFlag } from './story.js';
import { getWeaponText, SOTN_WEAPONS_SECTION_ID } from './weapons.js';

/* as the app reads it */
const catalogue = resolveNamedConditions(sotnPack.catalogue);

interface Reach {
    /** the zones whose name card has shown */
    readonly seen?: readonly string[];
    readonly secondCastle?: boolean;
    readonly metLibrarian?: boolean;
    readonly stock?: number;
    /** the room pickups taken, by id */
    readonly taken?: readonly string[];
}
const FIRST_CASTLE = SOTN_ZONES.filter(z => !z.inverted).map(z => z.id);
const EVERYWHERE: Reach = { seen: FIRST_CASTLE, secondCastle: true, metLibrarian: true, stock: SOTN_SHOP_TOP_LEVEL };

const BIT_OF = new Map(SOTN_PICKUP_STAGES.flatMap(s => s.items.map(i => [pickupId(s, i), s.base + i] as const)));
function pickupBytes(taken: readonly string[]): number[] {
    const bytes = Array.from({ length: SOTN_PICKUP_FLAG_BYTES }, () => 0);
    for (const id of taken) {
        const bit = BIT_OF.get(id);
        if (bit === undefined) throw new Error(`no pickup ${id}`);
        bytes[bit >> 3] = (bytes[bit >> 3] ?? 0) | (1 << (bit & 7));
    }
    return bytes;
}

/** a save, one minute in unless told more, that owns every piece named */
const save = (r: Reach, ...owned: SotnBagItem[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'castle-entrance',
    position: null,
    inventory: owned.map(p => p.id),
    objectives: {},
    counters: { level: 1, roomsExplored: 1, [SOTN_SHOP_LEVEL_COUNTER]: r.stock ?? 0 },
    flags: {
        ...Object.fromEntries(FIRST_CASTLE.map(z => [zoneSeenFlag(z), r.seen?.includes(z) ?? false])),
        invertedCastleUnlocked: r.secondCastle ?? false,
        metLibrarian: r.metLibrarian ?? false,
        cenOpen: false,
        warpRoomsEntered: false,
        richterGame: false,
    },
    flagSets: {
        [SOTN_PICKUP_SET]: pickupBytes(r.taken ?? []),
        [SOTN_EQUIP_OWNED_SET]: Array.from({ length: SOTN_HAND_ITEM_COUNT + 90 }, () => 0),
    },
});

/** what a tap draws, as the app picks it: the first of the piece's entries whose `when` holds, its rows revealed */
function card(piece: SotnBagItem, r: Reach): { entry: ReferenceEntry; rows: Map<string, string>; text: string } {
    const state = save(r, piece);
    const ctx = createEvaluationContext(catalogue, state);
    const entry = (catalogue.itemGuide ?? [])
        .filter(e => !e.when || evaluate(e.when, state, ctx) !== 'unmet')
        .find(e => e.item === piece.id);
    if (!entry || entry.revealWhen) throw new Error(`${piece.label} opens nothing`);
    const drawn = (entry.rows ?? []).filter(row => !row.revealWhen || evaluate(row.revealWhen, state, ctx) === 'met');
    const rows = new Map(drawn.map(row => [row.label, row.detail]));
    /* the app keys a card's rows by label */
    expect(rows.size, `${piece.label} draws a label twice`).toBe(drawn.length);
    return { entry, rows, text: [entry.summary ?? '', ...(entry.notes ?? []), entry.droppedBy ?? '', ...drawn.flatMap(x => [x.label, x.detail])].join(' ') };
}
const piece = (label: string): SotnBagItem => {
    const p = SOTN_BAG_ITEMS.find(b => b.label === label);
    if (!p) throw new Error(`no piece ${label}`);
    return p;
};
const NOWHERE_YET = 'Not from any place you’ve been to yet.';

/* the reaches the sweeps try: from a first minute to everything, each part alone between */
const REACHES: readonly Reach[] = [
    {},
    { metLibrarian: true },
    { metLibrarian: true, stock: SOTN_SHOP_TOP_LEVEL },
    ...FIRST_CASTLE.map(z => ({ seen: [z] })),
    { seen: FIRST_CASTLE },
    { ...EVERYWHERE, metLibrarian: false },
    EVERYWHERE,
    { ...EVERYWHERE, taken: [...BIT_OF.keys()] },
];

describe('SOTN-140: a tap on a piece says what it does', () => {
    it('for every piece, in every reach, with no number of the game’s table', () => {
        for (const p of SOTN_BAG_ITEMS)
            for (const r of REACHES) {
                const { entry } = card(p, r);
                expect(entry.title).toBe(p.label);
                expect(entry.summary, p.label).toMatch(/^[A-Z].*\.$/);
            }
        for (const e of catalogue.itemGuide ?? [])
            if (e.item?.startsWith('piece_')) expect(`${e.summary} ${e.notes?.join(' ') ?? ''}`.replace(/\d+:00/g, ''), e.title).not.toMatch(/\d/);
    });

    it('says of each potion and medicine what that one does', () => {
        const minute = 'for about a minute.';
        const familiar = 'The right familiar takes it from the bag and uses it for him.';
        const does: Readonly<Record<string, string>> = {
            'Heart Refresh': 'Gives him hearts, enough to fill them up.',
            Antivenom: 'His poison ends, and his hits are back to full strength.',
            Uncurse: 'His curse ends: weapons, shields and food work again.',
            'Life apple': `Brings him back when he dies. ${familiar}`,
            Hammer: `Frees him when he’s turned to stone. ${familiar}`,
            'Str. potion': `STR goes up ${minute}`,
            'Luck potion': `LCK goes up ${minute}`,
            'Smart potion': `INT goes up ${minute}`,
            'Attack potion': `ATT goes up ${minute}`,
            'Shield potion': `DEF goes up ${minute}`,
            'Resist fire': `Fire attacks hurt half as much ${minute}`,
            'Resist thunder': `Thunder attacks hurt half as much ${minute}`,
            'Resist ice': `Ice attacks hurt half as much ${minute}`,
            'Resist stone': `He can’t be turned to stone ${minute}`,
            'Resist holy': `Holy attacks hurt half as much ${minute}`,
            'Resist dark': `Dark attacks hurt half as much ${minute}`,
            Potion: 'Part of his HP comes back the moment he uses it.',
            'High potion': 'Heals twice what a Potion does, at once.',
            Elixir: 'Fills his HP.',
            'Manna prism': 'Fills his MP.',
            'Library card': 'Takes him straight to the shop. Use it on the ground.',
        };
        expect(Object.fromEntries(SOTN_BAG_ITEMS.filter(p => p.group === 'usable').map(p => [p.label, pieceText(p).summary]))).toEqual(does);
    });

    it('says of a weapon, shield or thrown item just what Ref’s Weapons says', () => {
        const ref = catalogue.reference.find(s => s.id === SOTN_WEAPONS_SECTION_ID)?.entries ?? [];
        const pieces = SOTN_BAG_ITEMS.filter(p => ['weapon', 'shield', 'thrown'].includes(p.group));
        expect(pieces.length).toBeGreaterThan(100);
        for (const p of pieces) {
            const there = ref.find(e => e.id === `weapon_${p.tableIndex}`);
            const { entry } = card(p, EVERYWHERE);
            expect(there, p.label).toMatchObject(getWeaponText(p.tableIndex));
            expect([entry.summary, entry.notes], p.label).toEqual([there?.summary, there?.notes]);
            expect(entry.rows?.slice(0, there?.rows?.length ?? 0), p.label).toEqual(there?.rows ?? []);
        }
    });
});

/* no room, drop or shop gives these: a gift or a Meal ticket does. The list only shrinks */
const NO_COMMON_SOURCE = [
    'Orange', 'Pineapple', 'Parfait', 'Pudding', 'Hamburger', 'Omelette', 'Lunch B', 'Curry rice', 'Gyros plate',
    'Spaghetti', 'Grape juice', 'Chinese bun', 'Dim Sum set', 'Sword Familiar', 'Dracula tunic',
];

describe('SOTN-141: a tap on a piece says where it comes from', () => {
    it('for every piece, whatever has been reached: never nothing', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const moves = getMoves(p);
            for (const r of REACHES) {
                const { entry, rows } = card(p, r);
                expect([...[...rows.keys()].filter(l => !moves.has(l)), ...(entry.droppedBy ? ['Dropped by'] : [])], p.label).not.toEqual([]);
            }
            /* with everything reached, a real source: never the line for a place still kept back */
            expect(card(p, EVERYWHERE).text, p.label).not.toContain(NOWHERE_YET);
        }
    });

    it('has a room, a drop or the shop for every piece but these', () => {
        const none = SOTN_BAG_ITEMS.filter(p => Object.keys(sourcesOf(p)).length === 0).map(p => p.label);
        expect(none.sort()).toEqual([...NO_COMMON_SOURCE].sort());
        expect(none.filter(l => !SOTN_PIECE_GIFTS.has(l) && piece(l).group !== 'food')).toEqual([]);
    });

    it('says that a place has one left to take, and that he took what was there', () => {
        const at = (p: SotnBagItem, zone: string, taken: string[]) => card(p, { ...EVERYWHERE, taken }).rows.get(zone);
        const gladius = piece('Gladius');
        expect(at(gladius, 'Outer Wall', [])).toBe('Not taken yet.');
        expect(at(gladius, 'Outer Wall', pickupsOf(gladius).map(p => p.id))).toBe('You took what was here.');
        const peanuts = piece('Peanuts');
        const ids = pickupsOf(peanuts).map(p => p.id);
        expect(ids.length).toBeGreaterThan(2);
        expect(at(peanuts, 'Abandoned Mine', [])).toBe('Some to find here, not all taken yet.');
        for (const id of ids)
            expect(at(peanuts, 'Abandoned Mine', ids.filter(x => x !== id))).toBe('Some to find here, not all taken yet.');
        expect(at(peanuts, 'Abandoned Mine', ids)).toBe('You took what was here.');
    });

    it('of a piece of several places, names only those with one left, and says once that none is', () => {
        const cards = piece('Library card');
        const lying = pickupsOf(cards);
        const rooms = (taken: string[], r: Reach = EVERYWHERE) =>
            [...card(cards, { ...r, taken }).rows.keys()].filter(l => l !== 'The Librarian');
        const zones = lying.map(p => p.zone.name);
        expect(zones.length).toBeGreaterThan(4);
        expect(rooms([])).toEqual(zones);
        expect(rooms(lying.slice(1).map(p => p.id))).toEqual(zones.slice(0, 1));
        const all = lying.map(p => p.id);
        expect(rooms(all)).toEqual(['In rooms']);
        expect(card(cards, { ...EVERYWHERE, taken: all }).rows.get('In rooms')).toBe('You took every one in the places you’ve been to.');
        /* "every one in the places you’ve been to" only once he has been to one */
        expect(rooms([], {})).toEqual(['Elsewhere']);
    });

    it('never says how many are left, or of what: the strictest spoiler level draws the same card', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const gift = SOTN_PIECE_GIFTS.get(p.label);
            for (const r of REACHES) {
                const { entry, rows } = card(p, r);
                const own = getMoves(p);
                expect(entry.title).toBe(p.label);
                for (const [label, detail] of rows)
                    if (detail !== gift?.detail && !own.has(label)) expect(detail, `${p.label}: ${label}`).not.toMatch(/\d|\b(two|three|four|five|both)\b/i);
            }
        }
    });

    it('says of each gift what gives it, and that one is given once', () => {
        expect(Object.fromEntries([...SOTN_PIECE_GIFTS].map(([label]) => [label, [...card(piece(label), EVERYWHERE).rows.values()].join(' ')]))).toEqual({
            'Sword Familiar': 'It gives him this when it reaches level 50. Once only.',
            'Grape juice':
                'In the Royal Chapel, sit in the confessional. If a kind ghost comes, stay seated until it goes: now and then it leaves one. One can turn into this when used.',
            'Dim Sum set': 'Inside the wall that breaks. Once only. One can turn into this when used.',
            'Axe Lord armor': `${CHAIR} It falls after 64 bumps in one visit. Once only.`,
            'Ring of Arcana': `Not taken yet. ${CHAIR} It falls after 16 bumps without landing. Once only.`,
            'Dracula tunic': `${CHAIR} It falls after 24 bumps without landing. Once only.`,
        });
    });
});

const CHAIR = 'Get under his chair and leap up into it, again and again.';
const DROPS_UNLISTED = 'An enemy, now and then.';

/** SOTN_DECOMP: a sotn-decomp checkout */
const decomp = process.env.SOTN_DECOMP;
describe.skipIf(!decomp)('SOTN-141, against sotn-decomp', () => {
    if (!decomp) return;
    const source = (file: string) => fs.readFileSync(path.join(decomp, 'src', file), 'utf8');

    it('gives each gift at the count the game does', () => {
        const chair = source('st/lib/e_shop.c');
        const chairGift = (item: string) => {
            const before = chair.slice(0, chair.indexOf(`NUM_HAND_ITEMS + ITEM_${item}`));
            return /ext\.libraryChair\.(total|consecutive)Hits >= (\d+)(?![\s\S]*Hits >=)/.exec(before)?.slice(1);
        };
        const said = (label: string) => SOTN_PIECE_GIFTS.get(label)?.detail;
        const chairs = [['Axe Lord armor', 'AXE_LORD_ARMOR'], ['Ring of Arcana', 'RING_OF_ARCANA'], ['Dracula tunic', 'DRACULA_TUNIC']] as const;
        for (const [label, item] of chairs) {
            const [kind, hits] = chairGift(item) ?? [];
            expect(kind, label).toBeDefined();
            expect(said(label), label).toContain(`after ${hits} bumps ${kind === 'total' ? 'in one visit' : 'without landing'}.`);
        }
        const level = /level == (\d+)[\s\S]{0,200}?AddToInventory\(ITEM_SWORD_FAMILIAR/.exec(source('servant/tt_004/sword.c'))?.[1];
        expect(level).toBeDefined();
        expect(said('Sword Familiar')).toContain(`level ${level}.`);
    });
});

function getMoves(p: SotnBagItem): Set<string> {
    if (!['weapon', 'shield', 'thrown'].includes(p.group)) return new Set();
    return new Set((getWeaponText(p.tableIndex).rows ?? []).map(r => r.label));
}

describe('SOTN-142: a piece’s card names nothing not reached', () => {
    const secondNames = SOTN_ZONES.filter(z => z.inverted).map(z => z.name);

    it('no place before it is reached, each on its own, and each once it is', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const zones = [...new Map(pickupsOf(p).map(x => [x.zone.id, x.zone])).values()];
            for (const zone of zones) {
                const others = FIRST_CASTLE.filter(z => z !== zone.id);
                /* the entrance is where a save starts */
                if (zone.id !== 'castle-entrance')
                    expect(card(p, { ...EVERYWHERE, seen: others, secondCastle: !zone.inverted }).rows.has(zone.name), `${p.label} ${zone.name}`).toBe(false);
                expect(card(p, zone.inverted ? { secondCastle: true } : { seen: [zone.id] }).rows.has(zone.name), `${p.label} ${zone.name}`).toBe(true);
            }
        }
    });

    it('nothing of the second castle while it is shut, not even that it holds one', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const { rows, text } = card(p, { ...EVERYWHERE, secondCastle: false });
            expect(secondNames.filter(n => rows.has(n)), p.label).toEqual([]);
            expect(text, p.label).not.toMatch(/\b(Reverse|Inverted|second castle)\b/i);
        }
        /* every first-castle place reached: no word of another place */
        const sunstone = card(piece('Sunstone'), { ...EVERYWHERE, secondCastle: false });
        expect([...sunstone.rows.entries()]).toEqual([['Where', NOWHERE_YET]]);
        expect(card(piece('Garnet'), { ...EVERYWHERE, secondCastle: false }).rows.has('Elsewhere')).toBe(false);
    });

    it('each place of the second castle that holds one once it opens, all at once', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const { rows } = card(p, { secondCastle: true });
            expect(secondNames.filter(n => rows.has(n)).sort(), p.label).toEqual(
                /* a gift can lie there too */
                [...new Set([...pickupsOf(p).map(x => x.zone.name), SOTN_PIECE_GIFTS.get(p.label)?.label ?? ''])].filter(n => secondNames.includes(n)).sort(),
            );
        }
    });

    it('a gift only once its place, person or castle is reached', () => {
        const told = (label: string, r: Reach) => {
            const detail = SOTN_PIECE_GIFTS.get(label)?.detail ?? '';
            return card(piece(label), r).text.includes(detail);
        };
        /* by gift, the least that tells it, and each part of that alone taken away */
        const gates: Readonly<Record<string, { least: Reach; without: readonly Reach[] }>> = {
            'Sword Familiar': { least: {}, without: [] },
            'Grape juice': { least: { seen: ['royal-chapel'] }, without: [{ ...EVERYWHERE, seen: FIRST_CASTLE.filter(z => z !== 'royal-chapel') }] },
            'Dim Sum set': { least: { secondCastle: true }, without: [{ ...EVERYWHERE, secondCastle: false }] },
            'Axe Lord armor': { least: { metLibrarian: true }, without: [{ ...EVERYWHERE, metLibrarian: false }] },
            'Ring of Arcana': { least: { metLibrarian: true }, without: [{ ...EVERYWHERE, metLibrarian: false }] },
            'Dracula tunic': {
                least: { metLibrarian: true, secondCastle: true },
                without: [{ ...EVERYWHERE, metLibrarian: false }, { ...EVERYWHERE, secondCastle: false }],
            },
        };
        expect(Object.keys(gates).sort()).toEqual([...SOTN_PIECE_GIFTS.keys()].sort());
        for (const [label, { least, without }] of Object.entries(gates)) {
            expect(told(label, least), label).toBe(true);
            for (const r of without) expect(told(label, r), label).toBe(false);
        }
    });

    it('says one lies somewhere not reached while any of its first-castle places isn’t, and not after', () => {
        const several = SOTN_BAG_ITEMS.map(p => ({ p, zones: [...new Set(pickupsOf(p).flatMap(x => (x.zone.inverted ? [] : [x.zone.id])))] }));
        expect(several.filter(x => x.zones.length > 1).length).toBeGreaterThan(10);
        for (const { p, zones } of several) {
            const told = (seen: string[]) => card(p, { ...EVERYWHERE, seen }).rows.has('Elsewhere');
            expect(told(FIRST_CASTLE), p.label).toBe(false);
            /* a save starts in the entrance */
            for (const zone of zones.filter(z => z !== 'castle-entrance'))
                for (const seen of [FIRST_CASTLE.filter(z => z !== zone), zones.filter(z => z !== zone)]) expect(told(seen), `${p.label} ${zone}`).toBe(true);
        }
    });

    it('without naming the place', () => {
        const { rows, text } = card(piece('Tyrfing'), {});
        expect(rows.get('Elsewhere')).toBe('Found in a place you haven’t been yet.');
        expect(text).not.toContain('Castle Keep');
        expect(card(piece('Tyrfing'), { seen: ['castle-keep'] }).rows.has('Elsewhere')).toBe(false);
    });

    it('the Librarian only once met, for what he ever sells, and never when he sells it', () => {
        for (const p of SOTN_BAG_ITEMS) {
            expect(card(p, { ...EVERYWHERE, metLibrarian: false }).text, p.label).not.toMatch(/Librarian/);
            const said = sourcesOf(p).sold ? 'Sells it at some point. Librarian’s Stock in Items shows what he has now.' : undefined;
            for (const stock of [0, SOTN_SHOP_TOP_LEVEL])
                expect(card(p, { ...EVERYWHERE, stock }).rows.get('The Librarian'), p.label).toBe(said);
        }
        /* the card it points to */
        expect(catalogue.counters.find(c => c.id === SOTN_SHOP_LEVEL_COUNTER)?.label.replace("'", '’')).toBe('Librarian’s Stock');
    });

    it('no enemy by name, whatever is reached', () => {
        for (const p of SOTN_BAG_ITEMS) {
            const { dropped } = sourcesOf(p);
            const said = { listed: 'Enemies, now and then. The Manual names any you’ve met.', unlisted: DROPS_UNLISTED };
            for (const r of REACHES) {
                const { entry, rows } = card(p, r);
                expect(entry.droppedBy, p.label).toBe(dropped && said[dropped]);
                /* said once, on its own line */
                expect(rows.has('Enemies'), p.label).toBe(false);
            }
        }
    });

    it('and a piece not owned holds back no other text: its name masks nothing once a save is read', () => {
        const state = save({});
        const unseen = unseenNames({ catalogue, state, ctx: createEvaluationContext(catalogue, state), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        const names = new Set(JSON.stringify([...unseen]).toLowerCase().match(/[a-z’' ]+/g) ?? []);
        expect(SOTN_BAG_ITEMS.map(p => p.label.toLowerCase()).filter(l => names.has(l))).toEqual([]);
    });
});

describe('SOTN-143: Show on map', () => {
    it('opens the pin in the first place reached that has one, taken or not, else none', () => {
        const zircon = piece('Zircon');
        const lying = pickupsOf(zircon);
        const wall = lying.find(p => p.zone.id === 'outer-wall');
        const chapel = lying.find(p => p.zone.id === 'royal-chapel');
        const pin = (r: Reach) => card(zircon, r).entry.pinId;
        expect(pin({})).toBeUndefined();
        expect(chapel).toBeDefined();
        expect(pin({ seen: ['royal-chapel'] })).toBe(chapel?.id);
        for (const taken of [[], [wall?.id ?? ''], [chapel?.id ?? '']])
            expect(pin({ seen: ['outer-wall', 'royal-chapel'], taken })).toBe(wall?.id);
    });

    it('never names a place not reached, and is there for every piece lying in one that is', () => {
        for (const p of SOTN_BAG_ITEMS)
            for (const r of REACHES) {
                const { entry } = card(p, r);
                const reached = pickupsOf(p).filter(x => evaluate(x.reached, save(r)) === 'met');
                if (reached.length === 0) {
                    expect([entry.pinId, entry.locationId], p.label).toEqual([undefined, undefined]);
                    continue;
                }
                const at = reached.find(x => x.id === entry.pinId);
                expect(at?.zone.id, p.label).toBe(entry.locationId);
                expect(entry.locationId, p.label).toBeDefined();
            }
    });

    it('knows when each place holding a piece is reached', () => {
        for (const p of SOTN_BAG_ITEMS) for (const x of pickupsOf(p)) expect(placeReachedWhen(x.zone.id), x.zone.id).toBeDefined();
    });
});

/** what a phone reads of the pack each time it wakes; raise it only for something worth that */
const MAX_PACK_BYTES = 550_000;
describe('SOTN-144: the pack stays small', () => {
    it('as JSON, under its limit', () => {
        expect(Buffer.byteLength(JSON.stringify(sotnPack))).toBeLessThanOrEqual(MAX_PACK_BYTES);
    });
});

/* the disc's own bits (`Elements`, sotn-decomp `include/game.h`) */
const ELEMENT: Readonly<Record<string, number>> = { Poison: 0x80, Curse: 0x100, Stone: 0x200, Dark: 0x800, Holy: 0x1000, Ice: 0x2000, Thunder: 0x4000, Fire: 0x8000 };
const DEF_AT: Readonly<Record<string, number>> = { ATT: 0x08, DEF: 0x0a };
const STAT_AT: Readonly<Record<string, number>> = { STR: 0x0c, CON: 0x0d, INT: 0x0e, LCK: 0x0f };
const sizeOf = (n: number): SotnAmount => (n >= 10 ? 'lot' : n >= 4 ? 'some' : 'little');

describe.skipIf(!SOTN_ROM_PATH)('SOTN-140 and SOTN-141, on the player’s disc', () => {
    if (!SOTN_ROM_PATH) return;
    const read = openSotnDiscFiles(SOTN_ROM_PATH);
    const dra = read('DRA.BIN');
    const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
    const equipIdOf = (p: SotnBagItem) => (p.kind === 'hand' ? p.tableIndex : SOTN_HAND_ITEM_COUNT + p.tableIndex);

    it('gives a worn piece the stats, sizes and elements its def does, and no other', () => {
        const worn = SOTN_BAG_ITEMS.filter(p => p.kind === 'body');
        expect([...SOTN_WORN_FACTS.keys()].sort((a, b) => a - b)).toEqual(worn.map(p => p.tableIndex).sort((a, b) => a - b));
        for (const p of worn) {
            const at = SOTN_DRA_ACCESSORY_DEFS_OFF + p.tableIndex * SOTN_DRA_ACCESSORY_STRIDE;
            const values = [
                ...Object.entries(DEF_AT).map(([s, off]): [string, number] => [s, view.getInt16(at + off, true)]),
                ...Object.entries(STAT_AT).map(([s, off]): [string, number] => [s, view.getInt8(at + off)]),
            ];
            const moved = (sign: 1 | -1) =>
                Object.fromEntries(values.filter(([, n]) => n * sign > 0).map(([s, n]) => [s, sizeOf(Math.abs(n))]));
            const f = SOTN_WORN_FACTS.get(p.tableIndex);
            expect(f?.up ?? {}, p.label).toEqual(moved(1));
            expect(f?.down ?? {}, p.label).toEqual(moved(-1));
            const mask = (name: string | undefined) => (name === undefined ? 0 : ELEMENT[name]);
            expect([f?.weakTo, f?.resists, f?.immune, f?.absorbs].map(mask), p.label).toEqual(
                [0x10, 0x12, 0x14, 0x16].map(off => view.getUint16(at + off, true)),
            );
        }
    });

    it('calls a food’s healing little, some or a lot by what it heals', () => {
        for (const p of SOTN_BAG_ITEMS.filter(x => x.group === 'food' && !['Toadstool', 'Meal ticket'].includes(x.label))) {
            const heals = view.getInt16(SOTN_DRA_EQUIP_DEFS_OFF + p.tableIndex * SOTN_DRA_EQUIP_STRIDE + 0x08, true);
            expect(foodHeals(p.tableIndex), p.label).toBe(heals >= 50 ? 'lot' : heals > 15 ? 'some' : 'little');
        }
    });

    it('puts every room pickup the disc has under its piece, and no other', () => {
        const found = findSotnPickups(read, id => equipName(dra, id)).filter(x => x.kind === 'item');
        expect(found.length).toBeGreaterThan(250);
        for (const p of SOTN_BAG_ITEMS) {
            const want = found.filter(x => x.name === p.label).map(x => {
                const stage = SOTN_PICKUP_STAGES.find(s => s.stageDir === x.stageDir);
                if (!stage) throw new Error(x.stageDir);
                return pickupId(stage, x.index);
            });
            expect(pickupsOf(p).map(x => x.id).sort(), p.label).toEqual(want.sort());
        }
    });

    it('says the Librarian sells just what his table does', () => {
        const stock = readShopStock(read('ST/LIB/LIB.BIN')).filter(r => r.category <= 4 && r.level < 0x80);
        for (const p of SOTN_BAG_ITEMS) {
            const row = stock.find(r => (r.category === 0 ? r.itemId : SOTN_HAND_ITEM_COUNT + r.itemId) === equipIdOf(p));
            expect(sourcesOf(p).sold ?? false, p.label).toBe(row !== undefined);
        }
    });

    it('says an enemy drops it only when one does, and points to Ref only when the Enemy List has one', () => {
        /* a list entry's card gives its own row's drops (`enemyListActors`) */
        const inList = new Set(readSotnEnemyList(read('ST/LIB/LIB.BIN')));
        for (const p of SOTN_BAG_ITEMS) {
            const by = readSotnEnemyDefs(dra).filter(d => d.pieces.includes(p.label));
            const want = by.length === 0 ? undefined : by.some(d => inList.has(d.id)) ? 'listed' : 'unlisted';
            expect(sourcesOf(p).dropped, p.label).toBe(want);
        }
    });
});
