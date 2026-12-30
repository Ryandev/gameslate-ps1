import fs from 'node:fs';
import path from 'node:path';
import { ConditionSchema, isPinCollected, isPinHidden, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { END, ifAnyBit, scriptAt, u16, type Script } from '../gift-flag.fixtures.js';
import { ADDR, CC_CHEST_FLAGS, CC_CHESTS_SET, OVERLAY, SCRIPT_ROOM, SCRIPT_VARS_BYTES, SUBMODE } from './addresses.js';
import { CC_US_CD1_BUILD } from './assets.js';
import { withDisc } from './disc.fixtures.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { isTakenPin } from '../treasure-pins.js';
import { buildCcLocationMap, type CcLootNameTables } from './map.js';
import { ccPack } from './pack.js';
import { isWorldMapRoom } from './places.js';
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

const OPENS = [0xc6, 0x00, 0x04, 0x81, 0x00, 0x80, 0x3c, 0x02, 0x80];
const SHUTS = [0x3c, 0x03, 0x80, 0xc4, 0xfb];
const LID = [...OPENS, ...SHUTS];
const give = (code: number) => [0xbb, 0x00, ...u16(0x8000 | code)];
const setPacked = (byte: number, bit: number, mode = 0x80) => [0x71, ...u16((byte << 4) | bit), mode];
const setBit = (byte: number, bit: number, mode = 0x40) => [0x15, ...u16(byte), ...u16(bit), mode];
const callEntity0 = (slot: number, op = 0x09, entity = 0) => [op, entity, 0x40 | slot];
const chestScript = (code: number, ...record: number[][]) => [give(code), LID, ...record, END].flat();

type Slots = Readonly<Record<number, Script>>;

/** A room: entity 0's called slots, then an entity a script, each talked to, or its slots after it's placed. */
function roomWith(entity0: Slots, others: ReadonlyArray<Script | Slots>, roomId = ROOM, isPlaced = true): RoomWalkmesh {
    /* placed at (100 n, 40), and drawn or not by a variable, as whatever can be taken is */
    const placed = (n: number) => [0x25, ...u16(100 * n), 40, 0, 0xc0, 0, 0];
    const drawnByVariable = [0x02, 0x50, 0, 0, 0, 0, 0, 0, 0];
    const slotsOf = (it: Script | Slots, i: number): Slots => {
        const slots: Slots = typeof it === 'function' || it instanceof Array ? { 2: it } : it;
        const [place, then] = [isPlaced ? placed(i + 1) : [], slots[0] ?? drawnByVariable];
        return { 1: END, 3: END, ...slots, 0: at => [...place, ...scriptAt(then, at + place.length)] };
    };
    const entities: Slots[] = [{ 0: END, ...entity0 }, ...others.map(slotsOf)];
    return parseRoomWalkmesh(
        roomId,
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

const everyPinOf = (room: RoomWalkmesh, names?: CcLootNameTables): MapLandmark[] =>
    (buildCcLocationMap({ ...PLACE, ...(names ? { lootNames: names } : {}) }, [room]).location.map?.layers ?? [])
        .flatMap(l => l.landmarks)
        .filter(p => p.id.startsWith('chest_'));
const pinsOf = (room: RoomWalkmesh, names?: CcLootNameTables): MapLandmark[] => everyPinOf(room, names).filter(p => !isTakenPin(p));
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
        expect(chestOf(entity0, chestScript(1, record))).toMatchObject({ lootCodes: [1], kind: 'chest', opened });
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
            expect(chestOf(entity0, chestScript(1, record)), record.join(' ')).toMatchObject({ kind: 'chest', opened: null });
        const [pin] = pinsOf(roomWith({}, [chestScript(1)]), NAMES);
        expect(saidBy(pin)).toEqual(['Treasure chest', 'Holds Bone.']);
        expect(pin?.collectedBy).toBeUndefined();
    });

    it('CC-08: a pin says chest only for one whose lid lifts, item for what lies there, and gift for whoever else gives', () => {
        const bit = setPacked(404, 1);
        const speaks = [0xe3, 0x05, ...u16(0), 0x00];
        const model = [0x0f, 0x01, 0x80];
        const unseen = [0x34, 0x01];
        const goneIfTaken: Script = at => [0x73, ...u16((404 << 4) | 1), 0x80, ...u16(at + 9), 0x36, 0x00, 0xfb, 0x00];
        const setUp = (...ops: number[][]): Script => at => [...ops.flat(), ...scriptAt(goneIfTaken, at + ops.flat().length)];
        const takes = [give(2), bit, END].flat();
        const labelled: Array<[string, Slots, string]> = [
            ['a chest', { 2: chestScript(2, bit) }, 'Treasure chest'],
            ['a chest gone once opened', { 0: setUp(model), 2: [OPENS, give(2), bit, END].flat() }, 'Treasure chest'],
            ['a lid with no sound', { 2: [OPENS.slice(6), give(2), bit, END].flat() }, 'Item'],
            ['the sound of a lid that only shuts', { 2: [OPENS.slice(0, 6), SHUTS, give(2), bit, END].flat() }, 'Item'],
            ['a spot with no body', { 2: takes }, 'Item'],
            ['a spot that hides its body', { 0: [model, unseen, END].flat(), 2: takes }, 'Item'],
            ['a body that shows again', { 0: [model, [0x34, 0x00], END].flat(), 2: takes }, 'Gift'],
            ['a body that goes as it is taken', { 0: setUp(model), 2: takes }, 'Item'],
            ['a body that stays', { 0: [model, END].flat(), 2: takes }, 'Gift'],
            ['a spot where somebody speaks', { 2: [speaks, takes].flat() }, 'Gift'],
            ['a spot walked into', { 0: setUp(), 3: takes }, 'Gift'],
        ];
        for (const [what, slots, label] of labelled)
            expect(pinsOf(roomWith({}, [slots]), NAMES).map(saidBy), what).toEqual([[label, 'Holds Ivory Helmet.']]);
        /* a chest is opened; what's picked up or given is found. All of it shows until the player says otherwise */
        for (const [what, slots, label] of labelled)
            for (const pin of everyPinOf(roomWith({}, [slots]), NAMES)) {
                const kind = ccPack.catalogue.pinCategories?.find(c => c.id === pin.category);
                expect(kind, what).toMatchObject({ shownByDefault: true });
                expect(kind?.doneWord ?? 'Opened', what).toBe(label === 'Treasure chest' ? 'Opened' : 'Found');
            }
        /* a blank entry in the game's table is no name */
        expect(saidBy(pinsOf(roomWith({}, [[give(0x200), bit, END].flat()]), NAMES)[0])).toEqual(['Item', undefined]);
        expect(pinsOf(roomWith({}, [chestScript(1, bit)])).map(saidBy)).toEqual([['Treasure chest', undefined]]);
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

    const setVariable = (word: number, value: number) => [0x10, ...u16(word), ...u16(value), 0x40];
    const giveVariable = (word: number) => [0xbb, 0x00, ...u16(word)];

    it('CC-16: whatever gives once is pinned, in whichever part of its script it gives, and wherever it keeps its item', () => {
        const bit = { byteIndex: 206, mask: 0x01 };
        const once = (...gives: number[][]): Script => ifAnyBit(206, 1, END, [...gives, setBit(206, 0), END].flat());
        const inASub: Script = at => {
            const test = [0x02, ...u16(206), ...u16(1), 0x49, ...u16(at + 9), 0x00];
            const main = [0x05, ...u16(at + 9 + 4), 0x00];
            return [...test, ...main, ...give(2), ...setBit(206, 0), 0x0d];
        };
        const callsItself = [0x09, 0xfb, 0x40 | 5, 0x00];
        const found: Array<[string, Slots, Slots]> = [
            ['as it is talked to', {}, { 2: once(give(2)) }],
            ['in a sub', {}, { 2: inASub }],
            ['in a slot of its own that it calls', {}, { 2: callsItself, 5: once(give(2)) }],
            ["an item in the room's variable", { 0: [setVariable(1030, 2), END].flat() }, { 2: once(giveVariable(1030)) }],
            ["an item in its own variable, over the room's", { 0: [setVariable(1030, 1), END].flat() }, { 0: [setVariable(1030, 2), END].flat(), 2: once(giveVariable(1030)) }],
        ];
        for (const [where, entity0, slots] of found)
            expect(roomWith(entity0, [slots]).chests, where).toMatchObject([{ lootCodes: [2], kind: 'thing', opened: bit, absent: [] }]);
        const chest = { 2: callsItself, 5: once(OPENS, give(2)) };
        expect(roomWith({}, [chest]).chests, 'a lid in a slot it calls').toMatchObject([{ kind: 'chest', opened: bit }]);
    });

    it("CC-08: a pin whose script can give more than one thing, or one it can't tell, names none", () => {
        const either = ifAnyBit(300, 2, [give(1), setBit(206, 0), END].flat(), [give(2), setBit(206, 0), END].flat());
        const untold = [give(1), giveVariable(1030), setBit(206, 0), END].flat();
        const same = ifAnyBit(300, 2, [give(1), setBit(206, 0), END].flat(), [give(1), setBit(206, 0), END].flat());
        /* the game keeps some things in two tables, and a chest that gives both */
        const names: CcLootNameTables = { ...NAMES, keyItems: ['', 'Bone'] };
        const twice = [give(1), give(0x401), setBit(206, 0), END].flat();
        const said = (talk: Script) => pinsOf(roomWith({}, [{ 2: ifAnyBit(206, 1, END, talk) }]), names).map(p => p.context);
        expect([either, untold, same, twice].map(said)).toEqual([[undefined], [undefined], ['Holds Bone.'], ['Holds Bone.']]);
    });

    it("CC-16: a pin's id is its entity's, so finding more in a room moves no other's", () => {
        const takes = ifAnyBit(206, 1, END, [give(2), setBit(206, 0), END].flat());
        const idsOf = (first: Script) => pinsOf(roomWith({}, [first, takes])).map(p => p.id);
        const both = idsOf(ifAnyBit(206, 2, END, [give(1), setBit(206, 1), END].flat()));
        expect(both).toHaveLength(2);
        expect(idsOf(END)).toEqual(both.slice(1));
    });

    it('CC-16: a thing its own set-up places by variables is pinned there', () => {
        const place = [setVariable(1030, 300), setVariable(1032, 70), [0x25, ...u16(1030), ...u16(1032), 0, 0, 0], END].flat();
        const takes = ifAnyBit(206, 1, END, [give(2), setBit(206, 0), END].flat());
        const room = roomWith({}, [{ 0: place, 2: takes }], ROOM, false);
        expect(room.chests).toMatchObject([{ position: [300, 0, 70], lootCodes: [2] }]);
    });

    it('CC-16: a chest the World Map places by variables is pinned there', () => {
        const placed = [0x25, ...u16(1030), ...u16(1032), 0, 0, 0];
        const room = parseRoomWalkmesh(
            254,
            packCpt([
                new Uint8Array(0),
                new Uint8Array(0),
                buildZonesSub2([]),
                buildScriptSub3({
                    entrances: [],
                    entitySlots: [
                        { 0: [setVariable(1030, 300), setVariable(1032, 70), setVariable(1034, 2), END].flat(), 4: [setPacked(406, 10), END].flat() },
                        { 0: [placed, [0x02, 0x50, 0, 0, 0, 0, 0, 0, 0]].flat(), 1: END, 2: [giveVariable(1034), LID, callEntity0(4), END].flat(), 3: END },
                    ],
                }),
                buildTrianglesSub4([{ v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 0 }]),
                buildVerticesSub5([[0, 0, 0], [1000, 0, 0], [0, 0, 1000]]),
                buildAttrSub6([0]),
            ]),
        );
        expect(room.chests).toMatchObject([
            { position: [300, 0, 70], lootCodes: [2], kind: 'chest', opened: { byteIndex: 407, mask: 0x04 } },
        ]);
    });

    it("CC-17: a pin waits until the game puts the thing there, stays once it's taken, and never waits for what can't be told", () => {
        const away = [0x36, 0x00, 0xfb];
        const takes = [give(2), setBit(206, 0), END].flat();
        const goneOnceTaken = ifAnyBit(206, 1, [away, END].flat(), END);
        const waits = ifAnyBit(208, 2, goneOnceTaken, [away, END].flat());
        const goes = ifAnyBit(208, 2, [away, END].flat(), goneOnceTaken);
        const never = [away, END].flat();
        /* the chapter, which no bit says */
        const byChapter: Script = at => [0x69, 0x05, 0x80, ...u16(at + 9), ...away, 0x00, ...scriptAt(goneOnceTaken, at + 9)];
        const asksTheSame = ifAnyBit(208, 2, goneOnceTaken, goneOnceTaken);
        const hidden = (setUp: Script, bytes: Readonly<Record<number, number>>, talk: Script = takes) => {
            const psx = seedActiveFieldConsole();
            for (const [byte, value] of Object.entries(bytes)) psx.write(ADDR.SCENARIO + Number(byte), 1, value);
            const state = ccSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('null state');
            return everyPinOf(roomWith({}, [{ 0: setUp, 2: talk }]), NAMES).map(p => isPinHidden(p, [], state));
        };
        /* the pin of one still to take, then the one that says what it was */
        const [NONE, TO_TAKE, TAKEN] = [[true, true], [false, true], [true, false]];
        const [neither, there, taken, both] = [{}, { 208: 2 }, { 206: 1 }, { 206: 1, 208: 2 }];
        const all = [neither, there, taken, both];
        expect(all.map(b => hidden(waits, b)), 'put there').toEqual([NONE, TO_TAKE, TAKEN, TAKEN]);
        expect(all.map(b => hidden(goes, b)), 'gone with the story').toEqual([TO_TAKE, NONE, TAKEN, TAKEN]);
        expect(all.map(b => hidden(goneOnceTaken, b)), 'always there').toEqual([TO_TAKE, TO_TAKE, TAKEN, TAKEN]);
        expect(all.map(b => hidden(byChapter, b)), 'by the chapter').toEqual([TO_TAKE, TO_TAKE, TAKEN, TAKEN]);
        expect(all.map(b => hidden(asksTheSame, b)), 'a bit with no say').toEqual([TO_TAKE, TO_TAKE, TAKEN, TAKEN]);
        const once = ifAnyBit(206, 1, END, takes);
        expect(all.map(b => hidden(never, b, once)), 'brought in by a scene, no bit says when').toEqual([TO_TAKE, TO_TAKE, TAKEN, TAKEN]);
        /* nor for a bit past the ones read, or one the set-up writes itself */
        expect(roomWith({}, [{ 0: ifAnyBit(100, 2, goneOnceTaken, never), 2: takes }]).chests).toMatchObject([{ absent: [] }]);
        /* a bit asked about beside the one that decides isn't named */
        expect(roomWith({}, [{ 0: ifAnyBit(208, 4, waits, waits), 2: takes }]).chests).toMatchObject([
            { absent: [[{ byteIndex: 208, mask: 0x02, isSet: false }]] },
        ]);
        const writesFirst: Script = at => [...setVariable(208, 2), ...scriptAt(waits, at + 6)];
        expect(roomWith({}, [{ 0: writesFirst, 2: takes }]).chests).toMatchObject([{ absent: [] }]);
    });

    it('CC-08: a thing named after a character, whose name the player chose, is left unnamed', () => {
        const names: CcLootNameTables = { ...NAMES, elements: ['-Bloom'], keyItems: ['', '-Keepsake', 'Ship-Bell'] };
        const said = [0x200, 0x401, 0x402].map(code => pinsOf(roomWith({}, [chestScript(code)]), names)[0]?.context);
        expect(said).toEqual([undefined, undefined, 'Holds Ship-Bell.']);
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
        'CC-07, CC-08: on disc %s, every chest but the two with no bit of their own ticks, by a bit in the bytes read, no two of a room by the same',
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
                    others += found.filter(c => c.kind !== 'chest').length;
                    untold.push(...found.filter(c => c.kind === 'chest' && !c.opened).map(c => `${id}/${c.entityIndex}`));
                }
                /* 290's sets five bits, by the story; 450's sets its bit when the bag is too full to give, too */
                expect(untold).toEqual(['290/23', '450/17']);
                expect(ticked).toBeGreaterThan(150);
                expect(others).toBeGreaterThan(0);
            });
        },
        /* not a budget: it reads every room of the disc */
        300_000,
    );

    it.each([['1', cd1], ['2', cd2]].filter(([, file]) => file))(
        'CC-16, CC-17: on disc %s, things lie in rooms, the World Map has chests on the first, some pins wait, and all of them build a map the app takes',
        (disc, file) => {
            withDisc(file ?? '', ({ room }) => {
                const kinds = new Set<string>();
                let [waiting, onTheWorldMap] = [0, 0];
                for (let id = 0; id < 540; id++) {
                    const mesh = room(id);
                    for (const chest of mesh?.chests ?? []) {
                        kinds.add(chest.kind);
                        if (isWorldMapRoom(id)) onTheWorldMap++;
                        if (chest.absent.length > 0) waiting++;
                        for (const { byteIndex } of chest.absent.flat()) {
                            expect(byteIndex, `room ${id}`).toBeGreaterThanOrEqual(CC_CHEST_FLAGS.start);
                            expect(byteIndex, `room ${id}`).toBeLessThan(CC_CHEST_FLAGS.end);
                        }
                    }
                    for (const { hiddenWhen, collectedBy } of mesh ? everyPinOf(mesh) : [])
                        for (const condition of [hiddenWhen, collectedBy])
                            if (condition) expect(ConditionSchema.safeParse(condition).success, `room ${id}`).toBe(true);
                }
                expect([...kinds].sort()).toEqual(['chest', 'gift', 'thing']);
                expect(waiting).toBeGreaterThan(0);
                expect(onTheWorldMap > 0).toBe(disc === '1');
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
                /* through a door, no one has a place until the new room is set up (CC-20) */
                const u16At = (at: number) => psx.memory.read(BigInt(at), 2)?.readUInt16LE(0);
                if (state && !position && u16At(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM) !== u16At(ADDR.TARGET_ROOM_ID)) continue;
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
