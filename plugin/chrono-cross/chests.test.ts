import fs from 'node:fs';
import path from 'node:path';
import { isPinCollected, type GameState, type MapLandmark } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { END, ifAnyBit, scriptAt, u16, type Script } from '../gift-flag.fixtures.js';
import { ADDR, CC_CHEST_FLAGS, CC_CHESTS_SET, OVERLAY, SCRIPT_VARS_BYTES, SUBMODE } from './addresses.js';
import { CC_US_CD1_BUILD } from './assets.js';
import { withDisc } from './disc.fixtures.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { isTakenPin } from '../treasure-pins.js';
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

const LID = [0x3c, 0x03, 0x80, 0xc4, 0xfb];
const give = (code: number) => [0xbb, 0x00, ...u16(0x8000 | code)];
const setPacked = (byte: number, bit: number, mode = 0x80) => [0x71, ...u16((byte << 4) | bit), mode];
const setBit = (byte: number, bit: number, mode = 0x40) => [0x15, ...u16(byte), ...u16(bit), mode];
const callEntity0 = (slot: number, op = 0x09, entity = 0) => [op, entity, 0x40 | slot];
const chestScript = (code: number, ...record: number[][]) => [give(code), LID, ...record, END].flat();

type Slots = Readonly<Record<number, Script>>;

/** A room: entity 0's called slots, then an entity a script, each talked to, or its slots after it's placed. */
function roomWith(entity0: Slots, others: ReadonlyArray<Script | Slots>): RoomWalkmesh {
    /* placed at (100 n, 40), and drawn or not by a variable, as whatever can be taken is */
    const placed = (n: number) => [0x25, ...u16(100 * n), 40, 0, 0xc0, 0, 0];
    const drawnByVariable = [0x02, 0x50, 0, 0, 0, 0, 0, 0, 0];
    const slotsOf = (it: Script | Slots, i: number): Slots => {
        const slots: Slots = typeof it === 'function' || it instanceof Array ? { 2: it } : it;
        const [place, then] = [placed(i + 1), slots[0] ?? drawnByVariable];
        return { 1: END, 3: END, ...slots, 0: at => [...place, ...scriptAt(then, at + place.length)] };
    };
    const entities: Slots[] = [{ 0: END, ...entity0 }, ...others.map(slotsOf)];
    return parseRoomWalkmesh(
        ROOM,
        packCpt([
            new Uint8Array(0),
            new Uint8Array(0),
            buildZonesSub2([]),
            buildScriptSub3({
                entrances: [],
                entitySlots: entities,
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
        .filter(p => p.id.startsWith('chest_') && !isTakenPin(p));
/* what a pin is, and what its card holds back */
const saidBy = (p: MapLandmark | undefined) => [p?.label, p?.context];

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
        expect(saidBy(pin)).toEqual(['Treasure chest', 'Holds Bone.']);
        expect(pin?.collectedBy).toBeUndefined();
    });

    it('CC-08: whoever else gives something is a gift, called no chest and never ticked while its script tests nothing', () => {
        const bit = setPacked(404, 1);
        const room = roomWith({}, [
            chestScript(1, bit),
            [give(2), bit, END].flat(),
            [give(2), [0x3c, 0x03, 0x80], bit, END].flat(),
            [give(1), give(2), LID, bit, END].flat(),
        ]);
        expect(pinsOf(room, NAMES).map(p => [...saidBy(p), p.collectedBy !== undefined])).toEqual([
            ['Treasure chest', 'Holds Bone.', true],
            ['Gift', 'Holds Ivory Helmet.', false],
            ['Gift', 'Holds Ivory Helmet.', false],
            ['Gift', 'Holds Ivory Helmet.', false],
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
            expect(saidBy(pin), ops.join(' ')).toEqual(['Gift', 'Holds Ivory Helmet.']);
            expect(pin?.collectedBy, ops.join(' ')).toBeUndefined();
        }
        /* a blank entry in the game's table is no name */
        expect(saidBy(pinsOf(roomWith({}, [[give(0x200), bit, END].flat()]), NAMES)[0])).toEqual(['Gift', undefined]);
        expect(pinsOf(room).slice(0, 2).map(saidBy)).toEqual([['Treasure chest', undefined], ['Gift', undefined]]);
    });

    it('CC-08: what a chest holds is named from the table its item code points into', () => {
        const names: CcLootNameTables = {
            equipAndMats: ['', 'Bone'],
            elements: ['Fireball', 'Tablet', 'Capsule'],
            keyItems: ['', 'Astral Amulet'],
            consumableStackRule: { minCode: 0x201, maxCode: 0x201, quantity: 5 },
        };
        const heldBy = (code: number) => pinsOf(roomWith({}, [chestScript(code)]), names)[0]?.context;
        expect([1, 0x200, 0x201, 0x202, 0x401, 0x203].map(heldBy)).toEqual([
            'Holds Bone.',
            'Holds Fireball.',
            'Holds Tablet x5.',
            'Holds Capsule.',
            'Holds Astral Amulet.',
            undefined,
        ]);
    });

    it("CC-14: a gift ticks by the one bit its giver tests, from the save, and a room's other gifts don't", () => {
        const gone = [[0x36, 0x00, 0xfb], END].flat();
        const talk = (bit: number) => [give(2), setPacked(404, bit), END].flat();
        const unlessTaken = (bit: number, then: Script): Script => at => {
            const test = [0x73, ...u16((404 << 4) | bit), 0x80];
            return [...test, ...u16(at + 7), 0x00, ...scriptAt(then, at + 7)];
        };
        const ifTaken = (bit: number): Script => at => [0x73, ...u16((404 << 4) | bit), 0x80, ...u16(at + 6 + gone.length), ...gone, 0x00];
        const pins = pinsOf(
            roomWith({}, [
                unlessTaken(1, talk(1)),
                ifAnyBit(404, 4, END, [give(1), setBit(404, 2), END].flat()),
                { 0: ifTaken(3), 2: talk(3) },
                { 0: ifTaken(4), 3: talk(4) },
                talk(5),
            ]),
            NAMES,
        );
        expect(pins.map(p => p.context)).toEqual(['Ivory Helmet', 'Bone', 'Ivory Helmet', 'Ivory Helmet', 'Ivory Helmet'].map(item => `Holds ${item}.`));
        const ticked = (byte: number) => {
            const psx = seedActiveFieldConsole();
            psx.write(ADDR.SCENARIO + 404, 1, byte);
            const state = ccSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('null state');
            return pins.map(p => (isPinCollected(p, [], state) ? 1 : 0)).join('');
        };
        expect([0, 2, 4, 8, 16, 32].map(ticked)).toEqual(['00000', '10000', '01000', '00100', '00010', '00000']);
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
    it.each([['1', cd1], ['2', cd2]].filter(([, file]) => file))(
        'CC-07, CC-08: on disc %s, every chest but the one with several bits ticks, by a bit in the bytes read, no two of a room by the same',
        (_, file) => {
            withDisc(file ?? '', ({ room }) => {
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

    /* The recipes' runs (verify/chrono-cross-chests.steps, -gifts.steps): the game itself opens each
       chest and gives each gift. Every expectation is read from the disc and the snapshots. */
    const runs = [
        { id: 'CC-07', what: 'opens a chest', run: process.env['CC_CHEST_RUN'] ?? '', least: 3, comesBack: true },
        { id: 'CC-14', what: 'gives a gift', run: process.env['CC_GIFT_RUN'] ?? '', least: 2, comesBack: false },
    ].filter(r => r.run && cd1);
    it.skipIf(runs.length === 0).each(runs)('$id: as the game $what, the pin beside the player ticks, and no other', ({ run, least, comesBack }) => {
        withDisc(cd1, ({ room }) => {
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
            expect(opened.size).toBeGreaterThanOrEqual(least);
            expect(rooms.size).toBeGreaterThanOrEqual(least);
            expect(seenAgain > 0).toBe(comesBack);
        });
        /* not a budget: twenty 2 MiB snapshots, each with its room off the disc */
    }, 300_000);
});
