import fs from 'node:fs';
import { evaluate, slotItemIds, type GameState, resolveNamedConditions } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    SOTN_ACCESSORY_DEF,
    SOTN_BODY_ITEM_COUNT,
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_EQUIP_DEF,
    SOTN_HAND_ITEM_COUNT,
} from './addresses.js';
import { equipName } from './enemies.js';
import { handsHolding, ownedCount, SOTN_BAG_GRIDS, SOTN_BAG_ITEMS, SOTN_TWO_HANDED, type SotnBagGroup } from './equipment.js';
import { extractEquipSheetIcon, extractSotnIcons, readEquipDefFields, sotnEquipIconOutput } from './icons.js';
import { SOTN_KEY_GEAR } from './items.js';
import { sotnPack } from './pack.js';
import { SOTN_SAVE_READ } from './weapons.js';

/* as the app reads it */
const catalogue = resolveNamedConditions(sotnPack.catalogue);
const NOTHING: GameState = {
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'castle-entrance',
    position: null,
    inventory: [],
    objectives: {},
    flags: {},
    counters: { level: 1 },
};

describe('SOTN-47: what Alucard carries', () => {
    it('gives every piece its own counter, and leaves the key gear to its own grid', () => {
        const ids = SOTN_BAG_ITEMS.map(b => b.countId);
        expect(new Set(ids).size).toBe(ids.length);
        const key = new Set(SOTN_KEY_GEAR.map(g => `${g.kind}:${g.tableIndex}`));
        expect(SOTN_BAG_ITEMS.filter(b => key.has(`${b.kind}:${b.tableIndex}`))).toEqual([]);
        const slots = new Set(SOTN_BAG_ITEMS.map(b => `${b.kind}:${b.tableIndex}`));
        expect(slots.size).toBe(ids.length);
        expect(SOTN_BAG_ITEMS.filter(b => b.tableIndex >= (b.kind === 'hand' ? SOTN_HAND_ITEM_COUNT : SOTN_BODY_ITEM_COUNT))).toEqual([]);
    });

    it('gives each piece a slot of its group’s list, only while he owns it, with its picture and count, and the list no total', () => {
        for (const { group, title } of SOTN_BAG_GRIDS) {
            const list = catalogue.inventoryLayouts?.find(l => l.id === `bag_${group}`);
            if (list?.kind !== 'slotGrid') throw new Error(`no ${group} list`);
            expect(list.title).toBe(title);
            expect(list.count).toBe(false);
            const of = SOTN_BAG_ITEMS.filter(b => b.group === group);
            expect(list.slots.flatMap(slotItemIds)).toEqual(of.map(b => b.id));
            for (const slot of list.slots) {
                if (typeof slot === 'string' || !('when' in slot)) throw new Error(`${JSON.stringify(slot)} is always drawn`);
                const drawn = (inventory: string[], flags = {}) =>
                    evaluate(slot.when, { ...NOTHING, inventory, flags: { richterGame: false, ...flags } });
                expect(drawn([slot.id]), slot.id).toBe('met');
                expect(drawn([]), slot.id).toBe('unmet');
                expect(drawn([slot.id], { richterGame: true }), slot.id).toBe('unmet');
            }
        }
        for (const b of SOTN_BAG_ITEMS) {
            expect(catalogue.counters.find(c => c.id === b.countId), b.countId).toEqual({
                id: b.countId,
                label: b.label,
                icon: b.iconId,
                amount: true,
                revealWhen: SOTN_SAVE_READ,
            });
            /* named once a save is read, so no piece's name masks another text it stands in */
            expect(catalogue.items.find(i => i.id === b.id), b.id).toMatchObject({
                label: b.label,
                icon: b.iconId,
                count: b.countId,
                revealWhen: SOTN_SAVE_READ,
            });
        }
        for (const g of SOTN_KEY_GEAR) expect(catalogue.items.find(i => i.id === g.id)?.count, g.id).toBe(`held_${g.id}`);
    });

    it('gives every counter its own label: the AI reads the counts keyed by label', () => {
        const labels = catalogue.counters.map(c => c.label);
        expect(labels.filter((l, i) => labels.indexOf(l) !== i)).toEqual([]);
    });

    it.each([
        ['one hand', 19, 19, 7, 1],
        ['both hands, two one-handed weapons', 19, 19, 19, 2],
        ['both hands, one two-handed weapon', 98, 98, 98, 1],
        ['neither hand', 5, 3, 4, 0],
    ])('counts a piece in %s', (_, id, left, right, want) => {
        expect(handsHolding(id, left, right)).toBe(want);
    });

    it('reads a hand def and a worn def at their own fields, and throws past the file', () => {
        const dra = new Uint8Array(SOTN_DRA_ACCESSORY_DEFS_OFF + 2 * SOTN_DRA_ACCESSORY_STRIDE);
        const v = new DataView(dra.buffer);
        const hand = SOTN_DRA_EQUIP_DEFS_OFF + 2 * SOTN_DRA_EQUIP_STRIDE;
        v.setUint8(hand + SOTN_EQUIP_DEF.itemCategory, 5);
        v.setUint16(hand + SOTN_EQUIP_DEF.icon, 111, true);
        v.setUint16(hand + SOTN_EQUIP_DEF.iconPalette, 222, true);
        const body = SOTN_DRA_ACCESSORY_DEFS_OFF + SOTN_DRA_ACCESSORY_STRIDE;
        v.setUint16(body + SOTN_ACCESSORY_DEF.equipType, 3, true);
        v.setUint16(body + SOTN_ACCESSORY_DEF.icon, 333, true);
        v.setUint16(body + SOTN_ACCESSORY_DEF.iconPalette, 444, true);
        expect(readEquipDefFields(dra, { kind: 'hand', tableIndex: 2 })).toEqual({ category: 5, icon: 111, palette: 222 });
        expect(readEquipDefFields(dra, { kind: 'body', tableIndex: 1 })).toEqual({ category: 3, icon: 333, palette: 444 });
        expect(() => readEquipDefFields(dra, { kind: 'body', tableIndex: 2 })).toThrow(/truncated/);
    });

    it.each([
        ['a hand item at its index', { kind: 'hand', tableIndex: 3 }, 30],
        ['a worn piece after the hand items', { kind: 'body', tableIndex: 1 }, 50],
    ] as const)('reads the owned count of %s', (_, piece, want) => {
        const owned = Array.from({ length: 6 }, (_, i) => 10 * i);
        expect(ownedCount(owned, 4, piece)).toBe(want);
    });

    it('throws on a count not read rather than call it none', () => {
        expect(() => ownedCount([1, 2], 2, { kind: 'body', tableIndex: 0 })).toThrow(/no owned count/);
    });

    const rom = process.env.SOTN_ROM;
    it.skipIf(!rom)(
        "from the retail disc: each piece's name and grid are its def's, every piece but the empties and the key gear is listed, each picture builds",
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
                const entry = disc.findFile('DRA.BIN');
                if (!entry) throw new Error('DRA.BIN missing');
                const dra = disc.readRange(entry.lba, entry.size);
                const name = (kind: 'hand' | 'body', i: number) => equipName(dra, kind === 'hand' ? i : SOTN_HAND_ITEM_COUNT + i);
                /* `ItemCategory` (hand) and `equipType` (worn) to the bag's grids */
                const HAND: Readonly<Record<number, SotnBagGroup>> = {
                    0: 'weapon', 1: 'weapon', 2: 'weapon', 3: 'weapon', 4: 'weapon', 5: 'weapon',
                    6: 'food', 7: 'thrown', 8: 'thrown', 9: 'shield', 10: 'usable',
                };
                const BODY: Readonly<Record<number, SotnBagGroup>> = { 0: 'head', 1: 'armor', 2: 'cloak', 3: 'accessory' };
                for (const b of SOTN_BAG_ITEMS) {
                    expect(b.label, b.countId).toBe(name(b.kind, b.tableIndex));
                    const { category } = readEquipDefFields(dra, b);
                    expect((b.kind === 'hand' ? HAND : BODY)[category], b.countId).toBe(b.group);
                }
                /* the rest: each kind's empty entry and the key gear */
                const listed = new Set([...SOTN_BAG_ITEMS, ...SOTN_KEY_GEAR].map(b => `${b.kind}:${b.tableIndex}`));
                const left = [
                    ...Array.from({ length: SOTN_HAND_ITEM_COUNT }, (_, i) => ['hand', i] as const),
                    ...Array.from({ length: SOTN_BODY_ITEM_COUNT }, (_, i) => ['body', i] as const),
                ].filter(([kind, i]) => !listed.has(`${kind}:${i}`));
                /* the empties: the hand table's first entry, and each worn kind's first */
                const bodyKind = (i: number) => readEquipDefFields(dra, { kind: 'body', tableIndex: i }).category;
                const bodyIndices = Array.from({ length: SOTN_BODY_ITEM_COUNT }, (_, i) => i);
                const firsts = Object.keys(BODY)
                    .map(k => bodyIndices.find(i => bodyKind(i) === Number(k)) ?? -1)
                    .sort((a, b) => a - b);
                expect(left.map(([kind, i]) => `${kind}:${i}`)).toEqual(['hand:0', ...firsts.map(i => `body:${i}`)]);
                /* the key gear's pictures, written down before the defs were read, are its defs' */
                for (const g of SOTN_KEY_GEAR) {
                    const def = readEquipDefFields(dra, g);
                    expect([def.icon, def.palette], g.id).toEqual([g.draIconIndex, g.draPaletteIndex]);
                }
                /* the two-handed set is the hand items `ITEM_TWOHAND` (5) files */
                const twoHanded = Array.from({ length: SOTN_HAND_ITEM_COUNT }, (_, i) => i).filter(
                    i => readEquipDefFields(dra, { kind: 'hand', tableIndex: i }).category === 5,
                );
                expect(twoHanded).toEqual([...SOTN_TWO_HANDED].sort((a, b) => a - b));
                const built = new Map(extractSotnIcons(disc).map(o => [o.id, o]));
                expect(SOTN_BAG_ITEMS.filter(b => !built.has(b.iconId)).map(b => b.countId)).toEqual([]);
                /* a picture cut by its def is the one the key gear's written-down indices cut */
                for (const g of SOTN_KEY_GEAR)
                    expect(sotnEquipIconOutput(dra, g.iconId, g), g.id).toEqual(built.get(g.iconId));
                /* each piece's picture is the sheet's at its def's own icon and colour table, read
                 * here at the decomp-checked fields (a swap or a constant fails) */
                const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
                for (const b of SOTN_BAG_ITEMS) {
                    const at = b.kind === 'hand' ? SOTN_DRA_EQUIP_DEFS_OFF + b.tableIndex * SOTN_DRA_EQUIP_STRIDE : SOTN_DRA_ACCESSORY_DEFS_OFF + b.tableIndex * SOTN_DRA_ACCESSORY_STRIDE;
                    const fields = b.kind === 'hand' ? SOTN_EQUIP_DEF : SOTN_ACCESSORY_DEF;
                    const want = extractEquipSheetIcon(dra, b.iconId, view.getUint16(at + fields.icon, true), view.getUint16(at + fields.iconPalette, true));
                    expect(built.get(b.iconId), b.countId).toEqual(want);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
