import { append } from '@mabelguide/sdk';
import { CT_SCRIPT } from './addresses.js';

/*
 * What a room's own script says about the things in it that hold something for the player (CT-18).
 *
 * A room's script is a count of its objects, sixteen u16 entry points for each (counted from the
 * byte after the count), then their code. An object's first entry sets it up as the room opens, its
 * second runs when the player examines it. The game keeps the script as the disc has it, so the
 * same reading works on the disc and in memory, and an object's number is its slot in the field's
 * table of things.
 */

/** A bit of the game's script flags: its byte times eight, plus the bit. */
export type CtFlag = number;

export type CtPickupLook = 'sealed' | 'ground';

export interface CtPickup {
    /** the object's number in its room */
    readonly object: number;
    readonly look: CtPickupLook;
    /** the flag its set-up tests, and examining it sets as it hands over what it holds */
    readonly flag: CtFlag;
    /** in the game's pixels */
    readonly pixelX: number;
    readonly pixelY: number;
    /** every lot it can hand over, by raw item id: one lot, or one for each way it can go */
    readonly lots: readonly (readonly number[])[];
    /** another chest's flag that takes this one away too, once set */
    readonly goneBy: readonly CtFlag[];
    /** what its set-up wants of other flags before it's there at all */
    readonly thereWhen: readonly { readonly flag: CtFlag; readonly isSet: boolean }[];
    /** the flags taking it sets, its own included */
    readonly sets: readonly CtFlag[];
}

export const ctFlagBit = (flag: CtFlag): { index: number; mask: number } => ({
    index: flag >>> 3,
    mask: 1 << (flag & 7),
});

/* How long each instruction is, by the game's own handlers; the few not here vary (`stepBytes`) */
const OPS_BY_BYTES: Readonly<Record<number, readonly number[]>> = {
    1: [
        0x00, 0x01, 0x08, 0x09, 0x0f, 0x17, 0x1b, 0x1d, 0x2a, 0x2b, 0x32, 0x57, 0x5c, 0x62, 0x68,
        0x6a, 0x6c, 0x6d, 0x7e, 0x90, 0x91, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3, 0xb4, 0xb9, 0xba,
        0xbc, 0xbd, 0xda, 0xed, 0xee, 0xf2, 0xf3, 0xf8, 0xf9, 0xfa,
    ],
    2: [
        0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x10, 0x11, 0x19, 0x1e, 0x1f, 0x20, 0x25, 0x26, 0x29, 0x2d,
        0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3b, 0x3c, 0x3f, 0x40, 0x41, 0x42,
        0x43, 0x44, 0x47, 0x55, 0x5a, 0x71, 0x72, 0x73, 0x75, 0x76, 0x77, 0x7c, 0x7d, 0x7f, 0x80,
        0x81, 0x82, 0x84, 0x87, 0x89, 0x8a, 0x8e, 0x8f, 0x94, 0x95, 0x9e, 0x9f, 0xa6, 0xa7, 0xa8,
        0xa9, 0xaa, 0xab, 0xac, 0xad, 0xb5, 0xb6, 0xbb, 0xc1, 0xc2, 0xc7, 0xc8, 0xca, 0xcb, 0xd0,
        0xd1, 0xd3, 0xd4, 0xd6, 0xe2, 0xe3, 0xe8, 0xea, 0xf0, 0xf4,
    ],
    3: [
        0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x18, 0x1a, 0x1c, 0x23, 0x24, 0x27, 0x28, 0x2c, 0x2f,
        0x4f, 0x51, 0x52, 0x5b, 0x5d, 0x5e, 0x5f, 0x61, 0x63, 0x64, 0x65, 0x66, 0x67, 0x69, 0x6b,
        0x6f, 0x83, 0x8b, 0x8c, 0x92, 0x96, 0x97, 0x98, 0x99, 0x9c, 0x9d, 0xa0, 0xa1, 0xb7, 0xc0,
        0xc3, 0xc4, 0xc9, 0xcd, 0xce, 0xcf, 0xd2, 0xd5, 0xd7, 0xd8, 0xe7, 0xeb,
    ],
    4: [0x21, 0x22, 0x50, 0x53, 0x54, 0x56, 0x58, 0x59, 0x60, 0x7a, 0x9a, 0xb8, 0xcc, 0xec],
    5: [
        0x12, 0x14, 0x15, 0x16, 0x48, 0x49, 0x4a, 0x4c, 0x4d, 0x7b, 0x8d, 0xdc, 0xdd, 0xde, 0xdf,
        0xe0, 0xe1, 0xe6,
    ],
    6: [0x13, 0x4b],
    7: [0xd9],
    8: [0xe4, 0xe5],
    18: [0xfe],
};
const OP_BYTES: ReadonlyMap<number, number> = new Map(
    Object.entries(OPS_BY_BYTES).flatMap(([bytes, ops]) => ops.map(op => [op, Number(bytes)] as const)),
);

/** Instructions that go on or skip ahead, and which of their bytes says how far. */
const SKIP_BYTE: ReadonlyMap<number, number> = new Map([
    [0x10, 1], [0x12, 4], [0x13, 5], [0x14, 4], [0x15, 4], [0x16, 4], [0x18, 2], [0x1a, 2],
    [0x27, 2], [0x28, 2], [0x2d, 1], [0x30, 1], [0x31, 1], [0x34, 1], [0x35, 1], [0x36, 1],
    [0x37, 1], [0x38, 1], [0x39, 1], [0x3b, 1], [0x3c, 1], [0x3f, 1], [0x40, 1], [0x41, 1],
    [0x42, 1], [0x43, 1], [0x44, 1], [0xc9, 2], [0xcc, 3], [0xcf, 2], [0xd2, 2],
]);

const OP = {
    return: 0x00,
    skipAhead: 0x10,
    goBack: 0x11,
    testMemory: 0x16,
    setFlag: 0x65,
    clearFlag: 0x66,
    loadCharacter: [0x57, 0x5c, 0x62, 0x68, 0x6a, 0x6c, 0x6d, 0x80, 0x81],
    loadThing: 0x82,
    loadFoe: 0x83,
    placeOnTile: 0x8b,
    placeOnPixel: 0x8d,
    showObject: 0x7c,
    show: 0x90,
    hide: 0x91,
    wait: 0xb2,
    giveItem: 0xca,
} as const;

/* `testMemory`: any of these bits set; the top bit picks the second page of flags */
const TEST_ANY_BIT = 6;
const SECOND_PAGE = 0x80;

function stepBytes(script: Uint8Array, at: number): number | undefined {
    const op = script[at] ?? 0;
    const mode = script[at + 1] ?? 0;
    const u16 = (off: number): number => (script[off] ?? 0) | ((script[off + 1] ?? 0) << 8);
    switch (op) {
        case 0x2e:
            return mode >>> 4 === 8 ? u16(at + 3) + 3 : 6;
        case 0x4e:
            return u16(at + 4) + 4;
        case 0x88:
            return [2, undefined, 4, 4, 5, 5, undefined, undefined, u16(at + 2) + 2][mode >>> 4];
        case 0xf1:
            return mode === 0 ? 2 : 3;
        case 0xff:
            return mode === 0x90 || mode === 0x97 ? 4 : 2;
        default:
            return OP_BYTES.get(op);
    }
}

interface Place {
    readonly pixelX: number;
    readonly pixelY: number;
}

/** One way through an entry's code, from its first instruction to its return. */
interface Way {
    readonly at: number;
    /** flags as this way found them, before it changed any */
    readonly found: ReadonlyMap<CtFlag, boolean>;
    readonly now: ReadonlyMap<CtFlag, boolean>;
    readonly given: readonly number[];
    readonly things: readonly number[];
    readonly hasBody: boolean;
    readonly isHidden: boolean;
    readonly place?: Place;
}

/*
 * An object's set-up and answer are a few dozen instructions with a handful of ways through; code
 * that loops, or branches past all following, is given up on: a scene's can, and the decoder reads
 * this as the game runs. The pinned ones take under 200.
 */
const MAX_STEPS_AN_OBJECT = 500;

/** What's left of an object's steps: its set-up and every way of taking it share them. */
interface Budget {
    stepsLeft: number;
}

const flagOf = (byte: number, bit: number, isSecondPage: boolean): CtFlag =>
    (byte + (isSecondPage ? 0x100 : 0)) * 8 + bit;

/** The one flag a `testMemory` asks about, if it asks about just one. */
function testedFlag(script: Uint8Array, at: number): CtFlag | undefined {
    const how = script[at + 3] ?? 0;
    const mask = script[at + 2] ?? 0;
    if ((how & 0x7f) !== TEST_ANY_BIT || mask === 0 || (mask & (mask - 1)) !== 0) return undefined;
    return flagOf(script[at + 1] ?? 0, 31 - Math.clz32(mask), (how & SECOND_PAGE) !== 0);
}

/** What one instruction does to the things followed here. */
function applyStep(script: Uint8Array, way: Way): Partial<Way> {
    const { at } = way;
    const op = script[at] ?? 0;
    const a = script[at + 1] ?? 0;
    const b = script[at + 2] ?? 0;
    switch (op) {
        case OP.setFlag:
        case OP.clearFlag: {
            const flag = flagOf(b, a & 7, (a & SECOND_PAGE) !== 0);
            return { now: new Map(way.now).set(flag, op === OP.setFlag) };
        }
        case OP.giveItem:
            return { given: [...way.given, a] };
        case OP.loadThing:
            return { things: [...way.things, a], hasBody: true };
        case OP.loadFoe:
            return { hasBody: true };
        case OP.placeOnTile:
            return { place: { pixelX: a * 16 + 8, pixelY: b * 16 + 8 } };
        case OP.placeOnPixel: {
            /* where its feet are: a thing on a tile stands at the tile's lower edge */
            const pixelX = (a | (b << 8)) >>> 4;
            const feetY = ((script[at + 3] ?? 0) | ((script[at + 4] ?? 0) << 8)) >>> 4;
            return { place: { pixelX, pixelY: feetY - 8 } };
        }
        case OP.show:
            return { isHidden: false };
        case OP.hide:
            return { isHidden: true };
        default:
            return OP.loadCharacter.some(load => load === op) ? { hasBody: true } : {};
    }
}

/** Where the code can go from here: on, past what a test guards, or both. */
function nextSteps(script: Uint8Array, way: Way): Way[] {
    const { at } = way;
    const op = script[at] ?? 0;
    const bytes = stepBytes(script, at);
    if (bytes === undefined) return [];
    if (op === OP.goBack) return [{ ...way, at: at + 1 - (script[at + 1] ?? 0) }];
    const on = { ...way, ...applyStep(script, way), at: at + bytes };
    const skipByte = SKIP_BYTE.get(op);
    if (skipByte === undefined) return [on];
    const past = { ...on, at: at + skipByte + (script[at + skipByte] ?? 0) };
    if (op === OP.skipAhead) return [past];
    const flag = op === OP.testMemory ? testedFlag(script, at) : undefined;
    if (flag === undefined) return [on, past];
    const known = way.now.get(flag);
    if (known !== undefined) return [known ? on : past];
    const knowing = (isSet: boolean): Pick<Way, 'found' | 'now'> => ({
        found: new Map(way.found).set(flag, isSet),
        now: new Map(way.now).set(flag, isSet),
    });
    return [
        { ...on, ...knowing(true) },
        { ...past, ...knowing(false) },
    ];
}

/** Every way through the code from `start`, given what's known of the flags. */
function followCode(
    script: Uint8Array,
    start: number,
    budget: Budget,
    known: ReadonlyMap<CtFlag, boolean> = new Map(),
): Way[] {
    const done: Way[] = [];
    const open: Way[] = [
        { at: start, found: new Map(), now: known, given: [], things: [], hasBody: false, isHidden: false },
    ];
    for (let way = open.pop(); way; way = open.pop()) {
        if (--budget.stepsLeft < 0) return [];
        const op = script[way.at];
        if (op === OP.return || op === OP.wait) done.push(way);
        else if (op !== undefined) append(open, nextSteps(script, way).reverse());
    }
    return done;
}

function lookOf(setUp: readonly Way[]): CtPickupLook | undefined {
    const things = new Set(setUp.flatMap(w => w.things));
    if (things.has(CT_SCRIPT.sealedChestThing)) return 'sealed';
    /* two lie there with nothing drawn at all */
    return things.has(CT_SCRIPT.sparkleThing) || !setUp.some(w => w.hasBody) ? 'ground' : undefined;
}

const flagsFound = (way: Way, isSet: boolean): CtFlag[] =>
    [...way.found].filter(([, found]) => found === isSet).map(([flag]) => flag);

/** The flags every one of these ways found that way. */
const allFound = (ways: readonly Way[], isSet: boolean): CtFlag[] => {
    const [first, ...rest] = ways.map(w => flagsFound(w, isSet));
    return (first ?? []).filter(flag => rest.every(flags => flags.includes(flag)));
};

/** The flags another object of the room tests before it shows this one: just the test and the showing. */
function flagsThatShow(script: Uint8Array, object: number): CtFlag[] {
    const flags: CtFlag[] = [];
    for (let at = 0; at + 6 < script.length; at++) {
        if (script[at] !== OP.testMemory || script[at + 4] !== 3) continue;
        if (script[at + 5] !== OP.showObject || script[at + 6] !== object * 2) continue;
        const flag = testedFlag(script, at);
        if (flag !== undefined) flags.push(flag);
    }
    return flags;
}

/**
 * What an object holds, once for each flag it goes by: one object can stand for a chest in two
 * ages, each with a flag of its own.
 */
function pickupsOf(script: Uint8Array, object: number): CtPickup[] {
    const entry = (n: number): number => {
        const at = 1 + object * CT_SCRIPT.objectBytes + n * 2;
        return 1 + ((script[at] ?? 0) | ((script[at + 1] ?? 0) << 8));
    };
    const budget: Budget = { stepsLeft: MAX_STEPS_AN_OBJECT };
    const setUp = followCode(script, entry(0), budget);
    const look = lookOf(setUp);
    if (!look) return [];
    const byFlag = new Map<CtFlag, { place: Place; ways: Way[]; taking: readonly Way[] }>();
    /* the ways that show it first: one kept hidden for a scene may stand elsewhere */
    for (const way of [...setUp.filter(w => !w.isHidden), ...setUp.filter(w => w.isHidden)]) {
        if (!way.place) continue;
        const taking = followCode(script, entry(1), budget, way.now).filter(w => w.given.length > 0);
        const own = flagsFound(way, false).find(
            flag => taking.length > 0 && taking.every(w => w.now.get(flag) === true),
        );
        if (own === undefined) continue;
        const form = byFlag.get(own) ?? { place: way.place, ways: [], taking };
        byFlag.set(own, { ...form, ways: [...form.ways, way] });
    }
    const forms = [...byFlag].map(([flag, form]) => {
        const visible = form.ways.filter(w => !w.isHidden);
        const wantsClear = allFound(visible, false).filter(f => f !== flag);
        /* one that always starts hidden waits for another object to show it */
        const wantsSet = visible.length > 0 ? allFound(visible, true) : flagsThatShow(script, object);
        return { flag, ...form, wantsSet, wantsClear };
    });
    /* the flag that says which age it is: one form wants it set, the other clear */
    const isAge = (flag: CtFlag): boolean => forms.some(f => f.wantsSet.includes(flag));
    return forms.map(({ flag, place, ways, taking, wantsSet, wantsClear }): CtPickup => {
        const lots = new Map(taking.map(w => [w.given.join(), w.given]));
        const already = new Set([...ways, ...taking].flatMap(w => flagsFound(w, true)));
        const sets = taking
            .flatMap(w => [...w.now].filter(([, isSet]) => isSet).map(([f]) => f))
            .filter(f => !already.has(f));
        return {
            object,
            look,
            flag,
            ...place,
            lots: [...lots.values()],
            goneBy: wantsClear.filter(f => !isAge(f)),
            thereWhen: [
                ...wantsSet.map(f => ({ flag: f, isSet: true })),
                ...wantsClear.filter(isAge).map(f => ({ flag: f, isSet: false })),
            ],
            sets: [...new Set(sets)],
        };
    });
}

/** Whether these bytes can be a room's script: the disc's stand-ins are a few bytes, or far too many. */
export function isCtScript(script: Uint8Array): boolean {
    const objects = script[0] ?? 0;
    return (
        objects <= CT_SCRIPT.maxObjects &&
        objects > 0 &&
        script.length > 1 + objects * CT_SCRIPT.objectBytes &&
        script.length <= CT_SCRIPT.maxBytes
    );
}

/** The kinds of foe a room's script loads, read from its first instruction as far as every length is known. */
export function findCtFoeKinds(script: Uint8Array): number[] {
    if (!isCtScript(script)) return [];
    const entries = (script[0] ?? 0) * (CT_SCRIPT.objectBytes / 2);
    const entryAt = (i: number) => (script[1 + i * 2] ?? 0) | ((script[2 + i * 2] ?? 0) << 8);
    const kinds = new Set<number>();
    /* by loop: the sandbox refuses a spread argument */
    let at = script.length;
    for (let i = 0; i < entries; i++) at = Math.min(at, 1 + entryAt(i));
    while (at < script.length) {
        if (script[at] === OP.loadFoe) kinds.add(script[at + 1] ?? 0);
        const bytes = stepBytes(script, at);
        if (bytes === undefined) break;
        at += bytes;
    }
    return [...kinds];
}

/** The sealed chests and the things lying on the ground in a room, or only what `objects` names. */
export function findCtPickups(script: Uint8Array, objects?: readonly number[]): CtPickup[] {
    if (!isCtScript(script)) return [];
    const all = objects ?? Array.from({ length: script[0] ?? 0 }, (_, i) => i);
    return all.filter(o => o < (script[0] ?? 0)).flatMap(o => pickupsOf(script, o));
}
