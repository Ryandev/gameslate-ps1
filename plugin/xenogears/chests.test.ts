import fs from 'node:fs';
import path from 'node:path';
import { isPinCollected, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { END, ifAnyBit, scriptAt, u16, type Script } from '../gift-flag.fixtures.js';
import { openPsxDisc } from '../psx-iso.js';
import { isTakenPin } from '../treasure-pins.js';
import {
    openXgDiscFs,
    XG_CHEST_FLAGS_START,
    XG_CHESTS_SET,
    XG_DISC_DIRS,
    XG_OVERLAY,
    XG_RAM,
    XG_US_CD1_BUILD,
} from './addresses.js';
import { buildXgFieldLocationMap } from './map.js';
import { XG_FIELD_LOCATIONS, xgFieldIdsForLocation } from './places.js';
import { seedXgFieldConsole } from './source.fixtures.js';
import { readXgRaw, xenogearsSource } from './source.js';
import { parseXgFieldRoom, type XgFieldChest, type XgItemNameTables } from './walkmesh.js';

const HOLD_STILL = [0xfe, 0x54];
const LET_GO = [0xfe, 0x53];
const showItem = (code: number) => [0x35, ...u16(0x1c), ...u16(code), 0x40];
const giveItem = (code: number) => [0x8c, ...u16(0x8000 | code)];
const giveGold = (amount: number) => [0x8f, ...u16(0x8000 | amount)];
const setBit = (byte: number, bit: number) => [0x3a, ...u16(byte), ...u16(bit), 0x40];
const setMask = (byte: number, mask: number, mode = 0x40) => [0x3f, ...u16(byte), ...u16(mask), mode];
const setPackedBit = (byte: number, bit: number) => [0xfe, 0x0a, ...u16((byte << 4) | bit)];
const callActor0 = (slot: number, op = 0x09, actor = 0) => [op, actor, 0x20 | slot];
const chestScript = (code: number, ...record: number[][]) =>
    [HOLD_STILL, showItem(code), ...record, giveItem(code), LET_GO, END].flat();

type Slots = Readonly<Record<number, Script>>;

/** The game's LZSS with nothing repeated: a clear control byte before every eight bytes. */
function storedLzss(bytes: Uint8Array): number[] {
    const out = [...u16(bytes.length & 0xffff), ...u16(bytes.length >> 16)];
    bytes.forEach((b, i) => out.push(...(i % 8 === 0 ? [0, b] : [b])));
    return out;
}

/** One triangle of ground, 1000 a side, and an empty mesh for the camera. */
function walkmesh(): Uint8Array {
    const [materialsAt, trianglesAt, verticesAt] = [0x20, 0x24, 0x34];
    const bytes = new Uint8Array(verticesAt + 3 * 8);
    const view = new DataView(bytes.buffer);
    for (const [at, n] of [[0, 2], [4, 14], [0x14, materialsAt], [0x18, trianglesAt], [0x1c, verticesAt]] as const)
        view.setUint32(at, n, true);
    [0, 1, 2, -1, -1, -1].forEach((n, i) => view.setInt16(trianglesAt + i * 2, n, true));
    [[0, 0, 0], [1000, 0, 0], [0, 0, 1000]].forEach((v, i) =>
        v.forEach((n, k) => view.setInt16(verticesAt + i * 8 + k * 2, n, true)),
    );
    return bytes;
}

/** A field of the disc: actor 0's called slots, then an actor a script, each talked to, or its slots. */
function fieldWith(actor0: Slots, others: ReadonlyArray<Script | Slots>): Uint8Array {
    const slotsOf = (it: Script | Slots): Slots =>
        ({ 0: END, 1: END, ...(typeof it === 'function' || it instanceof Array ? { 2: it } : it) });
    const actors: Slots[] = [{ 0: END, ...actor0 }, ...others.map(slotsOf)];
    const table = new Uint8Array(0x84 + actors.length * 0x40);
    const tableView = new DataView(table.buffer);
    tableView.setUint32(0x80, actors.length, true);
    const code: number[] = [];
    actors.forEach((slots, a) => {
        for (const [slot, script] of Object.entries(slots)) {
            tableView.setUint16(0x84 + a * 0x40 + Number(slot) * 2, code.length, true);
            code.push(...scriptAt(script, code.length));
        }
    });
    const mesh = storedLzss(walkmesh());
    const script = storedLzss(new Uint8Array([...table, ...code]));
    const meshAt = 0x190 + actors.length * 0x10;
    const bundle = new Uint8Array(meshAt + mesh.length + script.length);
    const view = new DataView(bundle.buffer);
    view.setUint32(0x134, meshAt, true);
    view.setUint32(0x144, meshAt + mesh.length, true);
    view.setUint16(0x18c, actors.length, true);
    others.forEach((_, i) => {
        view.setInt16(0x190 + (i + 1) * 0x10 + 8, 100 * (i + 1), true);
        view.setInt16(0x190 + (i + 1) * 0x10 + 12, 50, true);
    });
    bundle.set(mesh, meshAt);
    bundle.set(script, meshAt + mesh.length);
    return bundle;
}

const placeOf = (field: number) => {
    const loc = XG_FIELD_LOCATIONS.find(l => xgFieldIdsForLocation(l).includes(field));
    if (!loc) throw new Error(`no place holds field ${field}`);
    return loc;
};

function chestPins(field: number, bundle: Uint8Array, names?: XgItemNameTables): MapLandmark[] {
    const room = parseXgFieldRoom(field, bundle);
    if (!room) throw new Error(`field ${field} has no ground`);
    const layers = buildXgFieldLocationMap(placeOf(field), [room], names).location.map?.layers ?? [];
    return layers.flatMap(l => l.landmarks).filter(p => p.id.includes('_chest_') && !isTakenPin(p));
}
/* what a pin is, and what its card holds back */
const saidBy = (p: MapLandmark | undefined) => [p?.label, p?.context];

const only = (chests: readonly XgFieldChest[] | undefined): XgFieldChest => {
    expect(chests).toHaveLength(1);
    const [chest] = chests ?? [];
    if (!chest) throw new Error('no chest');
    return chest;
};
const chestOf = (actor0: Slots, talk: Script) =>
    only(parseXgFieldRoom(14, fieldWith(actor0, [talk]))?.chests);

const NAMES: XgItemNameTables = {
    consumablesAndKeys: ['', 'Tonic', 'Tent'],
    charWeapons: [],
    charArmorAndAcc: [],
    gearWeapons: [],
    gearParts: [],
};

describe('Xenogears chests', () => {
    it.each([
        ['its own bit', {}, setBit(226, 14), { byteIndex: 227, mask: 0x40 }],
        ['its own packed bit', {}, setPackedBit(152, 5), { byteIndex: 152, mask: 0x20 }],
        ['its own bit by a mask', {}, setMask(230, 0x4000), { byteIndex: 231, mask: 0x40 }],
        ['a slot of actor 0', { 4: [setBit(514, 1), END].flat(), 5: [setBit(514, 4), END].flat() }, callActor0(5), { byteIndex: 514, mask: 0x10 }],
        ['a slot past the fifteenth', { 1: [setBit(514, 1), END].flat(), 17: [setBit(514, 4), END].flat() }, callActor0(17), { byteIndex: 514, mask: 0x10 }],
        ['a slot called by 0x07', { 5: [setBit(514, 4), END].flat() }, callActor0(5, 0x07), { byteIndex: 514, mask: 0x10 }],
        ['a slot called by 0x08', { 5: [setBit(514, 4), END].flat() }, callActor0(5, 0x08), { byteIndex: 514, mask: 0x10 }],
        ['a packed slot of actor 0', { 4: [setPackedBit(152, 11), END].flat() }, callActor0(4), { byteIndex: 153, mask: 0x08 }],
    ])('XG-09: a chest is opened by the one bit its script sets: %s', (_, actor0, record, opened) => {
        expect(chestOf(actor0, chestScript(1, record))).toMatchObject({ itemCode: 1, isChest: true, opened });
    });

    it('XG-10: a chest with no bit of its own, or one of two by the story, is never ticked', () => {
        expect(chestOf({ 4: END }, chestScript(1, callActor0(4)))).toMatchObject({ isChest: true, opened: null });
        const slot4 = { 4: [setBit(514, 1), END].flat() };
        expect(chestOf(slot4, chestScript(1, callActor0(4, 0x09, 1)))).toMatchObject({ isChest: true, opened: null });
        for (const lost of [[0x3a, ...u16(514), ...u16(1), 0x00], setBit(0x400, 1), setBit(514, 16), setMask(514, 6), setMask(514, 0), setMask(514, 2, 0)])
            expect(chestOf({}, chestScript(1, lost)), lost.join(' ')).toMatchObject({ isChest: true, opened: null });
        const [pin] = chestPins(14, fieldWith({}, [chestScript(1)]), NAMES);
        expect(saidBy(pin)).toEqual(['Treasure chest', 'Holds Tonic.']);
        expect(pin?.collectedBy).toBeUndefined();
        const two = { 4: [setBit(514, 1), setBit(514, 2), END].flat() };
        expect(chestOf(two, chestScript(1, callActor0(4)))).toMatchObject({ isChest: true, opened: null });
    });

    it('XG-10: whoever else gives something is a gift, called no chest and never ticked while its script tests nothing', () => {
        const bit = setBit(705, 7);
        const talks = [
            chestScript(1, bit),
            [showItem(2), bit, giveItem(2), END].flat(),
            [HOLD_STILL, showItem(1), bit, giveItem(2), LET_GO, END].flat(),
            [HOLD_STILL, bit, giveGold(80), END].flat(),
            [HOLD_STILL, [0x35, ...u16(0x20), ...u16(2), 0x40], bit, giveItem(2), LET_GO, END].flat(),
        ];
        const pins = chestPins(14, fieldWith({}, talks), NAMES);
        expect(pins.map(p => [...saidBy(p), p.collectedBy !== undefined])).toEqual([
            ['Treasure chest', 'Holds Tonic.', true],
            ['Gift', 'Holds Tent.', false],
            ['Gift', 'Holds Tent.', false],
            ['Gift', 'Holds 80 G.', false],
            ['Gift', 'Holds Tent.', false],
        ]);
        const unnamed = chestPins(14, fieldWith({}, [chestScript(1, bit), [bit, giveItem(2), END].flat()]));
        expect(unnamed.map(saidBy)).toEqual([['Treasure chest', undefined], ['Gift', undefined]]);
    });

    it('XG-08: the light-blue cubes run the chest script and are no pin', () => {
        expect(chestPins(14, fieldWith({}, [chestScript(0x7700, setBit(514, 1)), chestScript(1)]))).toHaveLength(1);
    });

    it("XG-12: a gift ticks by the one bit its giver tests, from the save, and a field's other gifts don't", () => {
        const [given, gone] = [[HOLD_STILL, giveGold(80), LET_GO, END].flat(), [[0x29, 0xfb], END].flat()];
        const once = (byte: number, bit: number, gift: readonly number[]) =>
            ifAnyBit(byte, 1 << bit, END, [...setBit(byte, bit), ...gift]);
        const pins = chestPins(14, fieldWith({}, [
            once(514, 1, given),
            { 1: once(514, 2, [showItem(2), giveItem(2), END].flat()) },
            { 0: ifAnyBit(514, 8, gone, END), 2: [setBit(514, 3), given].flat() },
            [setBit(514, 4), given].flat(),
        ]), NAMES);
        expect(pins.map(p => p.context)).toEqual(['80 G', 'Tent', '80 G', '80 G'].map(item => `Holds ${item}.`));
        const ticked = (byte: number) => {
            const psx = seedXgFieldConsole();
            psx.write(XG_RAM.fieldVarsBackup + 514, 1, byte);
            const state = xenogearsSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('null state');
            return pins.map(p => (isPinCollected(p, [], state) ? 1 : 0));
        };
        expect([0, 2, 4, 8, 16].map(ticked)).toEqual([[0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0]]);
    });

    it("XG-12: a gift's bit that the field's first script sets is none", () => {
        const gift = ifAnyBit(514, 2, END, [setBit(514, 1), giveGold(80), END].flat());
        const openedAfter = (init: readonly number[]) => chestOf({ 0: init }, gift).opened;
        expect(openedAfter(END)).toEqual({ byteIndex: 514, mask: 0x02 });
        expect(openedAfter([setBit(514, 1), END].flat())).toBeNull();
    });

    it('XG-08: a prize picked as they talk is no pin, and one actor 0 sets is', () => {
        const giveVariable = [0x8c, ...u16(600)];
        const prize = [showItem(2), giveVariable, END].flat();
        expect(chestPins(14, fieldWith({}, [prize]), NAMES)).toEqual([]);
        const room = fieldWith({ 4: [[0x35, ...u16(600), ...u16(2), 0x40], END].flat() }, [prize]);
        expect(chestPins(14, room, NAMES).map(p => p.context)).toEqual(['Holds Tent.']);
    });

    it("XG-09: each chest's bit in the save ticks its own pin, whatever the field's own copy holds", () => {
        const pins = chestPins(423, fieldWith({}, [
            chestScript(1, setBit(XG_CHEST_FLAGS_START, 0)),
            chestScript(1, setBit(514, 4)),
            chestScript(1, setBit(1022, 15)),
        ]));
        const poll = (byte?: number, mask = 0) => {
            const psx = seedXgFieldConsole();
            if (byte !== undefined) psx.write(XG_RAM.fieldVarsBackup + byte, 1, mask);
            /* As a room loads over what a battle left there */
            for (let i = XG_CHEST_FLAGS_START; i < XG_RAM.fieldVarsBytes; i++) psx.write(XG_RAM.fieldVarsLive + i, 1, 0xff);
            return psx;
        };
        const ticked = (psx: ReturnType<typeof poll>) => {
            const state = xenogearsSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('null state');
            return pins.map(p => (isPinCollected(p, [], state) ? 1 : 0));
        };
        expect(ticked(poll())).toEqual([0, 0, 0]);
        expect(ticked(poll(XG_CHEST_FLAGS_START, 0x01))).toEqual([1, 0, 0]);
        expect(ticked(poll(514, 0x10))).toEqual([0, 1, 0]);
        expect(ticked(poll(514, 0xef))).toEqual([0, 0, 0]);
        expect(ticked(poll(1023, 0x80))).toEqual([0, 0, 1]);
        /* The field's copy is gone in a battle; the save's isn't */
        const battle = poll(514, 0x10);
        battle.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.battle);
        expect(ticked(battle)).toEqual([0, 1, 0]);
    });

    const cd1 = process.env['XG_CD1_ROM'] ?? '';
    const cd2 = process.env['XG_CD2_ROM'] ?? '';
    const withDisc = <T>(use: (field: (id: number) => Uint8Array | null) => T, file = cd1): T => {
        const fd = fs.openSync(file, 'r');
        try {
            const disc = openPsxDisc({
                name: 'disc',
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const b = new Uint8Array(length);
                    return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
                },
            });
            if (!disc) throw new Error('not a PlayStation disc');
            const xgFs = openXgDiscFs(disc);
            return use(id => xgFs.readFile(XG_DISC_DIRS.field, 184 + id * 2));
        } finally {
            fs.closeSync(fd);
        }
    };

    /* The fields' chests the game keeps no single bit for: none in 393, either of two in 603 and 604 */
    it.each([
        { disc: 1, file: cd1, untold: [393, 393, 393, 393, 603, 604], atLeast: 150 },
        { disc: 2, file: cd2, untold: [393, 393, 393, 393], atLeast: 40 },
    ].filter(d => d.file))(
        'XG-09, XG-10: on disc $disc, every chest but those with no single bit ticks, by a bit in the bytes read, no two of a room by the same',
        ({ file, untold, atLeast }) => {
            withDisc(field => {
                const never: number[] = [];
                let [ticked, others] = [0, 0];
                for (const id of new Set(XG_FIELD_LOCATIONS.flatMap(xgFieldIdsForLocation))) {
                    const bytes = field(id);
                    const found = (bytes && parseXgFieldRoom(id, bytes)?.chests) ?? [];
                    const bits = found.flatMap(c => (c.opened ? [c.opened] : []));
                    for (const b of bits) expect(b.byteIndex, `field ${id}`).toBeGreaterThanOrEqual(XG_CHEST_FLAGS_START);
                    expect(new Set(bits.map(b => `${b.byteIndex}:${b.mask}`)).size, `field ${id}`).toBe(bits.length);
                    ticked += bits.length;
                    never.push(...found.filter(c => c.isChest && !c.opened).map(() => id));
                    others += found.filter(c => !c.isChest).length;
                }
                expect(never.sort((a, b) => a - b)).toEqual(untold);
                expect(ticked).toBeGreaterThan(atLeast);
                expect(others).toBeGreaterThan(0);
            }, file);
        },
        /* not a budget: it reads every room of the disc */
        300_000,
    );

    /* The recipes' runs (verify/xenogears-chests*.steps, -gifts.steps): the game itself opens each
       chest and gives each gift. Every expectation is read from the disc and the snapshots. */
    const recipes = [
        { id: 'XG-09', what: 'opens a chest', runs: process.env['XG_CHEST_RUNS']?.split(':') ?? [], least: 3, comesBack: true },
        { id: 'XG-12', what: 'gives a gift', runs: process.env['XG_GIFT_RUN']?.split(':') ?? [], least: 2, comesBack: false },
    ].filter(r => r.runs.length > 0 && cd1);
    it.skipIf(recipes.length === 0).each(recipes)('$id: as the game $what, the pin beside the player ticks, and no other', ({ runs, least, comesBack }) => {
        withDisc(field => {
            const opened = new Set<string>();
            let seenAgain = 0;
            for (const run of runs) {
                let last: { state: GameState; ticked: string[]; room: number } | undefined;
                const given = { items: 0, gold: 0 };
                /* the script sets the bit some frames before it gives the item, so count over the run */
                const bags: Array<typeof given> = [];
                const here = new Map<number, string[]>();
                for (const frame of fs.readdirSync(run).sort()) {
                    const file = path.join(run, frame, 'ram.bin');
                    if (!fs.existsSync(file)) continue;
                    const psx = consolePsx(XG_US_CD1_BUILD);
                    psx.ram.set(fs.readFileSync(file));
                    const state = xenogearsSource.createSession(psx.memory)?.poll();
                    if (!state) throw new Error(`${frame} decodes to nothing`);
                    const { position } = state;
                    const room = position?.roomId;
                    const bytes = room === undefined ? null : field(room);
                    if (!position || room === undefined || !bytes) continue;
                    const raw = readXgRaw(psx.memory);
                    if (!raw) throw new Error(`${frame} reads as nothing`);
                    const items = [raw.itemCounts, raw.charAccCounts, raw.gearPartCounts]
                        .flatMap(counts => [...counts.values()])
                        .reduce((sum, n) => sum + n, 0);
                    bags.push({ items, gold: raw.gold });
                    const pins = chestPins(room, bytes);
                    const ticked = pins.filter(p => isPinCollected(p, [], state)).map(p => p.id);
                    /* back in a room: what was open there still is */
                    const before = here.get(room);
                    if (before && last?.room !== room) {
                        expect(ticked, `${frame} back`).toEqual(before);
                        seenAgain += before.filter(id => opened.has(id)).length;
                    }
                    const fresh = last?.room === room ? ticked.filter(id => !last?.ticked.includes(id)) : [];
                    if (last?.room === room) expect(ticked, frame).toEqual(expect.arrayContaining(last.ticked));
                    if (fresh.length > 0) {
                        const away = (p: MapLandmark) => Math.hypot(p.world[0] - position.x, p.world[2] - position.z);
                        const [nearest] = [...pins].sort((a, b) => away(a) - away(b));
                        expect(fresh, frame).toEqual([nearest?.id]);
                        const [was, is] = [last?.state, state].map(s => s?.flagSets?.[XG_CHESTS_SET] ?? []);
                        expect(is?.filter((b, i) => b !== was?.[i]), frame).toHaveLength(1);
                        for (const id of fresh) opened.add(id);
                        const gift = parseXgFieldRoom(room, bytes)?.chests.find(
                            c => c.position[0] === nearest?.world[0] && c.position[2] === nearest.world[2],
                        );
                        given.gold += gift?.goldAmount ?? 0;
                        /* weapons are in no bag the state reads */
                        if ([0, 2, 4].includes((gift?.itemCode ?? NaN) >>> 8) && gift?.itemCode) given.items += 1;
                    }
                    here.set(room, ticked);
                    last = { state, ticked, room };
                }
                const [first, end] = [bags[0], bags.at(-1)];
                expect({ items: (end?.items ?? NaN) - (first?.items ?? NaN), gold: (end?.gold ?? NaN) - (first?.gold ?? NaN) }).toEqual(given);
            }
            expect(opened.size).toBeGreaterThanOrEqual(least);
            expect(seenAgain > 0).toBe(comesBack);
        });
        /* not a budget: dozens of 2 MiB snapshots, each with its room off the disc */
    }, 300_000);
});
