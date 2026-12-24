import fs from 'node:fs';
import path from 'node:path';
import { isPinCollected, type GameState, type MapLandmark } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { ADDR, CC_CHEST_FLAGS, CC_CHESTS_SET, OVERLAY, SCRIPT_VARS_BYTES, SUBMODE } from './addresses.js';
import { CC_US_CD1_BUILD } from './assets.js';
import { openCcDiscFs } from './disc-fs.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { buildCcLocationMap, type CcLootNameTables } from './map.js';
import { ccSource } from './source.js';
import {
    buildAttrSub6,
    buildScriptSub3,
    buildTrianglesSub4,
    buildVerticesSub5,
    buildZonesSub2,
    packCpt,
} from './walkmesh.fixtures.js';
import { parseRoomWalkmesh, type RoomWalkmesh } from './walkmesh.js';

const ROOM = 27;
const PLACE = { id: 'arni-village', name: 'Arni Village', discNumber: 1 } as const;

const u16 = (n: number): number[] => [n & 0xff, n >> 8];
const END = [0x00];
const LID = [0x3c, 0x03, 0x80, 0xc4, 0xfb];
const give = (code: number) => [0xbb, 0x00, ...u16(0x8000 | code)];
const setPacked = (byte: number, bit: number, mode = 0x80) => [0x71, ...u16((byte << 4) | bit), mode];
const setBit = (byte: number, bit: number, mode = 0x40) => [0x15, ...u16(byte), ...u16(bit), mode];
const callEntity0 = (slot: number, op = 0x09, entity = 0) => [op, entity, 0x40 | slot];
const chestScript = (code: number, ...record: number[][]) => [give(code), LID, ...record, END].flat();

type Slots = Readonly<Record<number, readonly number[]>>;

/** A room: entity 0's called slots, then an entity a script, each talked to. */
function roomWith(entity0: Slots, talks: ReadonlyArray<readonly number[]>): RoomWalkmesh {
    /* placed at (100 n, 40), and drawn or not by a variable, as whatever can be taken is */
    const init = (n: number) => [0x25, ...u16(100 * n), 40, 0, 0xc0, 0, 0, 0x02, 0x50, 0, 0, 0, 0, 0, 0, 0];
    const entities: Slots[] = [
        { 0: END, ...entity0 },
        ...talks.map((talk, i) => ({ 0: init(i + 1), 1: END, 2: talk, 3: END })),
    ];
    return parseRoomWalkmesh(
        ROOM,
        packCpt([
            new Uint8Array(0),
            new Uint8Array(0),
            buildZonesSub2([]),
            buildScriptSub3({
                entrances: [],
                entitySlots: entities.map(slots =>
                    Object.fromEntries(Object.entries(slots).map(([k, code]) => [k, new Uint8Array(code)])),
                ),
            }),
            buildTrianglesSub4([{ v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 0 }]),
            buildVerticesSub5([[0, 0, 0], [1000, 0, 0], [0, 0, 1000]]),
            buildAttrSub6([0]),
        ]),
    );
}

const pinsOf = (room: RoomWalkmesh, names?: CcLootNameTables): MapLandmark[] =>
    (buildCcLocationMap({ ...PLACE, ...(names ? { lootNames: names } : {}) }, [room]).location.map?.layers ?? [])
        .flatMap(l => l.landmarks)
        .filter(p => p.id.startsWith('chest_'));

const chestOf = (entity0: Slots, talk: readonly number[]) => {
    const chests = roomWith(entity0, [talk]).chests ?? [];
    expect(chests).toHaveLength(1);
    return chests[0];
};

const NAMES: CcLootNameTables = { equipAndMats: ['', 'Bone', 'Ivory Helmet'], elements: [''], keyItems: [] };

describe('Chrono Cross chests', () => {
    it.each<[string, Slots, number[], { byteIndex: number; mask: number }]>([
        ['its own packed bit', {}, setPacked(404, 1), { byteIndex: 404, mask: 0x02 }],
        ['its own bit of a variable', {}, setBit(206, 8), { byteIndex: 207, mask: 0x01 }],
        ['a packed slot of entity 0', { 4: [setPacked(404, 1), END].flat(), 5: [setPacked(404, 10), END].flat() }, callEntity0(5), { byteIndex: 405, mask: 0x04 }],
        ['a slot of entity 0', { 6: [setBit(198, 3), END].flat() }, callEntity0(6), { byteIndex: 198, mask: 0x08 }],
        ['a slot past the fifteenth', { 1: [setBit(198, 4), END].flat(), 17: [setBit(198, 3), END].flat() }, callEntity0(17), { byteIndex: 198, mask: 0x08 }],
        ['the same bit on two branches', {}, [setBit(198, 3), setBit(198, 3)].flat(), { byteIndex: 198, mask: 0x08 }],
        ['a slot called by 0x07', { 6: [setBit(198, 3), END].flat() }, callEntity0(6, 0x07), { byteIndex: 198, mask: 0x08 }],
        ['a slot called by 0x08', { 6: [setBit(198, 3), END].flat() }, callEntity0(6, 0x08), { byteIndex: 198, mask: 0x08 }],
    ])('CC-07: a chest is opened by the one bit its script sets: %s', (_, entity0, record, opened) => {
        expect(chestOf(entity0, chestScript(1, record))).toMatchObject({ lootCode: 1, isChest: true, opened });
    });

    it('CC-08: a chest with no single bit of its own is pinned and never ticked', () => {
        const slot4 = { 4: [setBit(198, 3), END].flat() };
        const two = { 4: [setBit(198, 3), setBit(198, 4), END].flat() };
        const untold: Array<[Slots, number[]]> = [
            [{ 4: END }, callEntity0(4)],
            [slot4, callEntity0(4, 0x09, 1)],
            [two, callEntity0(4)],
            [slot4, [setBit(198, 5), callEntity0(4)].flat()],
            [{}, setPacked(404, 1, 0)],
            [{}, setBit(198, 3, 0)],
            [{}, setBit(198, 16)],
        ];
        for (const [entity0, record] of untold)
            expect(chestOf(entity0, chestScript(1, record)), record.join(' ')).toMatchObject({ isChest: true, opened: null });
        const [pin] = pinsOf(roomWith({}, [chestScript(1)]), NAMES);
        expect(pin?.label).toBe('Chest: Bone');
        expect(pin?.collectedBy).toBeUndefined();
    });

    it('CC-08: whoever else gives something is named by it alone, called no chest and never ticked', () => {
        const bit = setPacked(404, 1);
        const room = roomWith({}, [
            chestScript(1, bit),
            [give(2), bit, END].flat(),
            [give(2), [0x3c, 0x03, 0x80], bit, END].flat(),
            [give(1), give(2), LID, bit, END].flat(),
        ]);
        expect(pinsOf(room, NAMES).map(p => [p.label, p.collectedBy !== undefined])).toEqual([
            ['Chest: Bone', true],
            ['Ivory Helmet', false],
            ['Ivory Helmet', false],
            ['Ivory Helmet', false],
        ]);
        /* a lid is one move (0x3c 0x03 0x80) and, straight after it, its wait (0xc4 0xfb) */
        const notLids = [
            [0x3c, 0x04, 0x80, 0xc4, 0xfb],
            [0x3c, 0x03, 0x00, 0xc4, 0xfb],
            [0x3c, 0x03, 0x80, 0xc4, 0x01],
            [0xc4, 0xfb],
            [0x3c, 0x03, 0x80, ...setBit(206, 0), 0xc4, 0xfb],
        ];
        for (const ops of notLids) {
            const [pin] = pinsOf(roomWith({}, [[give(2), ops, bit, END].flat()]), NAMES);
            expect(pin?.label, ops.join(' ')).toBe('Ivory Helmet');
            expect(pin?.collectedBy, ops.join(' ')).toBeUndefined();
        }
        /* a blank entry in the game's table is no name */
        expect(pinsOf(roomWith({}, [[give(0x200), bit, END].flat()]), NAMES)[0]?.label).toBe('Item');
        expect(pinsOf(room).slice(0, 2).map(p => p.label)).toEqual(['Treasure Chest', 'Item']);
    });

    it('CC-08: a chest is named from the table its item code points into', () => {
        const names: CcLootNameTables = {
            equipAndMats: ['', 'Bone'],
            elements: ['Fireball', 'Tablet', 'Capsule'],
            keyItems: ['', 'Astral Amulet'],
            consumableStackRule: { minCode: 0x201, maxCode: 0x201, quantity: 5 },
        };
        const labelOf = (code: number) => pinsOf(roomWith({}, [chestScript(code)]), names)[0]?.label;
        expect([1, 0x200, 0x201, 0x202, 0x401, 0x203].map(labelOf)).toEqual([
            'Chest: Bone',
            'Chest: Fireball',
            'Chest: Tablet x5',
            'Chest: Capsule',
            'Chest: Astral Amulet',
            'Treasure Chest',
        ]);
    });

    it("CC-07: each chest's bit in the save ticks its own pin, whatever the field's own copy holds", () => {
        const pins = pinsOf(roomWith({}, [
            chestScript(1, setPacked(CC_CHEST_FLAGS.start, 0)),
            chestScript(1, setBit(198, 3)),
            chestScript(1, setPacked(CC_CHEST_FLAGS.end - 2, 15)),
        ]));
        const consoleWith = (byte?: number, mask = 0) => {
            const psx = seedActiveFieldConsole();
            if (byte !== undefined) psx.write(ADDR.SCENARIO + byte, 1, mask);
            for (let i = CC_CHEST_FLAGS.start; i < SCRIPT_VARS_BYTES; i++) psx.write(ADDR.FIELD_SCRIPT_VARS + i, 1, 0xff);
            return psx;
        };
        const ticked = (psx: ReturnType<typeof consoleWith>) => {
            const state = ccSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('null state');
            return pins.map(p => (isPinCollected(p, [], state) ? 1 : 0));
        };
        expect(ticked(consoleWith())).toEqual([0, 0, 0]);
        expect(ticked(consoleWith(CC_CHEST_FLAGS.start, 0x01))).toEqual([1, 0, 0]);
        expect(ticked(consoleWith(198, 0x08))).toEqual([0, 1, 0]);
        expect(ticked(consoleWith(198, 0xf7))).toEqual([0, 0, 0]);
        expect(ticked(consoleWith(CC_CHEST_FLAGS.end - 1, 0x80))).toEqual([0, 0, 1]);
        const battle = consoleWith(198, 0x08);
        battle.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        battle.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        battle.write(ADDR.BATTLE_SLOT_MASK, 2, 0);
        expect(ticked(battle)).toEqual([0, 1, 0]);
    });

    const cd1 = process.env['CC_CD1_ROM'] ?? '';
    const cd2 = process.env['CC_CD2_ROM'] ?? '';
    const withDisc = <T>(file: string, use: (room: (id: number) => RoomWalkmesh | null) => T): T => {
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
            const ccFs = openCcDiscFs(disc);
            return use(id => {
                const bytes = ccFs.readRoomBin(id);
                return bytes ? parseRoomWalkmesh(id, bytes) : null;
            });
        } finally {
            fs.closeSync(fd);
        }
    };

    it.each([['1', cd1], ['2', cd2]].filter(([, file]) => file))(
        'CC-07, CC-08: on disc %s, every chest but the one with several bits ticks, by a bit in the bytes read, no two of a room by the same',
        (_, file) => {
            withDisc(file ?? '', room => {
                const untold: string[] = [];
                let [ticked, others] = [0, 0];
                for (let id = 0; id < 540; id++) {
                    const found = room(id)?.chests ?? [];
                    const bits = found.flatMap(c => (c.opened ? [c.opened] : []));
                    for (const b of bits) {
                        expect(b.byteIndex, `room ${id}`).toBeGreaterThanOrEqual(CC_CHEST_FLAGS.start);
                        expect(b.byteIndex, `room ${id}`).toBeLessThan(CC_CHEST_FLAGS.end);
                    }
                    expect(new Set(bits.map(b => `${b.byteIndex}:${b.mask}`)).size, `room ${id}`).toBe(bits.length);
                    ticked += bits.length;
                    others += found.filter(c => !c.isChest).length;
                    untold.push(...found.filter(c => c.isChest && !c.opened).map(c => `${id}/${c.entityIndex}`));
                }
                expect(untold).toEqual(['290/23']);
                expect(ticked).toBeGreaterThan(150);
                expect(others).toBeGreaterThan(0);
            });
        },
        /* not a budget: it reads every room of the disc */
        300_000,
    );

    /* The recipe's run (verify/chrono-cross-chests.steps): the game itself opens each chest. Every
       expectation is read from the disc and the snapshots. */
    const run = process.env['CC_CHEST_RUN'] ?? '';
    it.skipIf(!run || !cd1)('CC-07: as the game opens a chest, the pin beside the player ticks, and no other', () => {
        withDisc(cd1, room => {
            const opened = new Set<string>();
            const rooms = new Set<number>();
            const here = new Map<number, string[]>();
            let seenAgain = 0;
            let last: { state: GameState; ticked: string[]; room: number } | undefined;
            for (const frame of fs.readdirSync(run).sort()) {
                const file = path.join(run, frame, 'ram.bin');
                if (!fs.existsSync(file)) continue;
                const psx = consolePsx(CC_US_CD1_BUILD);
                psx.ram.set(fs.readFileSync(file));
                const state = ccSource.createSession(psx.memory)?.poll();
                const position = state?.position;
                /* the logos and menus before the first room */
                if (!last && !position) continue;
                if (!state || !position || position.roomId === undefined) throw new Error(`${frame} decodes to no place`);
                const id = position.roomId;
                const mesh = room(id);
                if (!mesh) throw new Error(`room ${id} is not on the disc`);
                const pins = pinsOf(mesh);
                const ticked = pins.filter(p => isPinCollected(p, [], state)).map(p => p.id);
                const before = here.get(id);
                if (before && last?.room !== id) {
                    expect(ticked, `${frame} back`).toEqual(before);
                    seenAgain += before.filter(pin => opened.has(pin)).length;
                }
                if (last?.room === id) {
                    const known = last.ticked;
                    expect(ticked, frame).toEqual(expect.arrayContaining(known));
                    const fresh = ticked.filter(pin => !known.includes(pin));
                    const [was, is] = [last.state, state].map(s => s.flagSets?.[CC_CHESTS_SET] ?? []);
                    /* every other bit read stands still, whether a chest opened or not */
                    const flipped = (is ?? []).flatMap((b, i) => [...((b ^ (was?.[i] ?? NaN)) >>> 0).toString(2)].filter(d => d === '1'));
                    expect(flipped, frame).toHaveLength(fresh.length);
                    if (fresh.length > 0) {
                        const away = (p: MapLandmark) => Math.hypot(p.world[0] - position.x, p.world[2] - position.z);
                        const [nearest] = [...pins].sort((a, b) => away(a) - away(b));
                        expect(fresh, frame).toEqual([nearest?.id]);
                        opened.add(fresh[0] ?? '');
                        rooms.add(id);
                    }
                }
                here.set(id, ticked);
                last = { state, ticked, room: id };
            }
            expect(opened.size).toBeGreaterThanOrEqual(3);
            expect(rooms.size).toBeGreaterThanOrEqual(3);
            expect(seenAgain).toBeGreaterThan(0);
        });
        /* not a budget: twenty 2 MiB snapshots, each with its room off the disc */
    }, 300_000);
});
