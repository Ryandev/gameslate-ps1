import fs from 'node:fs';
import type { Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { XG_CHEST_FLAGS_START, decompressXgLzss, openXgDiscFs, XG_DISC_DIRS } from './addresses.js';
import { reachable, scriptBit, type Step } from '../gift-flag.js';
import { xgOpLength } from './field-script.js';
import { XG_CHAPTER_MISSIONS, XG_KEY_ITEMS, XG_RARE_EQUIP, xgChapterIndexForProgress } from './items.js';
import { XG_ONCE_HAD } from './key-marks.js';
import { XG_FIELD_LOCATIONS, XG_LATE_BEYOND, xgFieldIdsForLocation } from './places.js';
import { readXgScript } from './things.js';
import { parseXgFieldRoom } from './walkmesh.js';

const discs = [process.env['XG_CD1_ROM'], process.env['XG_CD2_ROM']].flatMap(file => (file ? [file] : []));

/* the op that gives an item: its code's high bit says the code is written there, the byte above the id its kind */
const GIVE_OP = 0x8c;
/* the op that sets the scenario value */
const PROGRESS_OP = 0x87;
const STORY_END = XG_CHAPTER_MISSIONS.at(-1)?.endProgress ?? 0;
const LITERAL = 0x8000;
const [ACCESSORY_KIND, GEAR_PART_KIND] = [0x200, 0x400];
const ACTORS_AT = 0x80;
const ENTRIES_AT = 0x84;
const ENTRIES_PER_ACTOR = 32;

/** Every op of a field's scripts with a code written in it (not a variable), read from each script's start as the game does. */
function literalsOf(bundle: Uint8Array, op: number): Set<number> {
    const header = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
    const script = decompressXgLzss(bundle.subarray(header.getUint32(0x144, true)));
    const found = new Set<number>();
    if (script.byteLength < ENTRIES_AT) return found;
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const actors = view.getUint32(ACTORS_AT, true);
    const code = script.subarray(ENTRIES_AT + actors * ENTRIES_PER_ACTOR * 2);
    const starts = new Set<number>();
    for (let i = 0; i < actors * ENTRIES_PER_ACTOR; i++) starts.add(view.getUint16(ENTRIES_AT + i * 2, true));
    const ordered = [...starts].sort((a, b) => a - b);
    ordered.forEach((start, i) => {
        const end = ordered[i + 1] ?? code.length;
        for (let pc = start; pc < end; pc += xgOpLength(code, pc)) {
            const value = (code[pc + 1] ?? 0) | ((code[pc + 2] ?? 0) << 8);
            if (code[pc] === op && (value & LITERAL) !== 0) found.add(value & ~LITERAL);
        }
    });
    return found;
}

/** Every room of both discs, with the place it's listed under. */
function eachRoom(use: (room: { id: number; place: string; bundle: Uint8Array }) => void): void {
    for (const file of discs) {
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
            for (const loc of XG_FIELD_LOCATIONS)
                for (const id of xgFieldIdsForLocation(loc)) {
                    const bundle = xgFs.readFile(XG_DISC_DIRS.field, 184 + id * 2);
                    if (bundle && bundle.byteLength >= 0x190) use({ id, place: loc.id, bundle });
                }
        } finally {
            fs.closeSync(fd);
        }
    }
}

/** For each place, what its rooms give on either disc. */
function givenByPlace(): Map<string, Set<number>> {
    const places = new Map(XG_FIELD_LOCATIONS.map(l => [l.id, new Set<number>()] as const));
    eachRoom(({ id, place, bundle }) => {
        /* a chest's script takes its item from a variable, so those come from the room as the map reads it */
        const inChests = parseXgFieldRoom(id, bundle)?.chests.flatMap(c => c.itemCode ?? []) ?? [];
        for (const item of [...literalsOf(bundle, GIVE_OP), ...inChests]) places.get(place)?.add(item);
    });
    return places;
}

/* sold where their Where says, by BradyGames' guide: a shop's list isn't in a field's script.
   Each with the places a script or a chest gives it too, and the words its Where names them by. */
const SOLD: Readonly<Record<string, ReadonlyArray<readonly [string, RegExp]>>> = {
    acc_ether_doubler: [['anima-dungeon-2', /second Anima Relic dungeon/], ['nortune-kislev', /Nortune’s arena/]],
    part_frame_hp90: [],
    part_gnrs50: [['nortune-kislev', /Nortune’s arena/]],
    part_x_charger: [['nortune-kislev', /Nortune’s arena/]],
};

describe.skipIf(discs.length < 2)('XG-24: where key items and signature gear come from, against both discs', () => {
    it(
        'each is given in the place its row names, but for what a shop sells and what no script gives',
        () => {
            const places = givenByPlace();
            const rows = [
                ...XG_KEY_ITEMS.map(k => ({ id: k.id, code: k.itemCode, place: k.locationId })),
                ...XG_RARE_EQUIP.map(e => ({
                    id: e.id,
                    code: e.code | (e.kind === 'char_acc' ? ACCESSORY_KIND : GEAR_PART_KIND),
                    place: e.locationId,
                })),
            ];
            const elsewhere = rows.filter(r => !(r.place && places.get(r.place)?.has(r.code))).map(r => r.id);
            expect(elsewhere.sort()).toEqual([...Object.keys(SOLD), 'acc_combo_star'].sort());
            for (const [id, given] of Object.entries(SOLD)) {
                const code = rows.find(r => r.id === id)?.code ?? -1;
                const at = [...places].filter(([place, codes]) => place !== 'scenario-chambers' && codes.has(code)).map(([place]) => place);
                expect(at.sort(), id).toEqual(given.map(([place]) => place));
                const where = XG_RARE_EQUIP.find(e => e.id === id)?.where;
                for (const [, words] of given) expect(where, id).toMatch(words);
            }
            /* the debug rooms hand out nearly everything, so they are no source */
            const anywhere = [...places].filter(([id]) => id !== 'scenario-chambers').flatMap(([, codes]) => [...codes]);
            expect(anywhere).not.toContain(0x28d);
            for (const never of [0x50, 0x5d, 0x5f, 0x64, 0x6c]) {
                expect(anywhere).not.toContain(never);
                expect(XG_KEY_ITEMS.map(k => k.itemCode)).not.toContain(never);
            }
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});

/* how far past a give its script still belongs to it: the line that says so, and the mark */
const GIVE_BYTES = 48;
/* the op that puts a number in a variable */
const PUT_OP = 0x35;

/** The marks a condition asks for, as "byte/mask" or "story/value". */
function marksOf(condition: Condition | undefined): string[] {
    if (!condition) return [];
    if ('any' in condition) return condition.any.flatMap(marksOf);
    if ('all' in condition) return condition.all.flatMap(marksOf);
    if ('bit' in condition) return [`${condition.bit.index + XG_CHEST_FLAGS_START}/${condition.bit.mask}`];
    if ('counter' in condition && 'gte' in condition) return [`story/${condition.gte}`];
    throw new Error(`a mark of another kind: ${JSON.stringify(condition)}`);
}

/** The marks an op leaves: the bits it sets or clears, a small number it puts in a variable (as its bits), the story value. */
function marksLeft({ op, pc }: Step, code: Uint8Array, kind: 'set' | 'clear'): string[] {
    const u16 = (at: number) => (code[pc + at] ?? 0) | ((code[pc + at + 1] ?? 0) << 8);
    if (op.kind === kind)
        return Array.from({ length: 16 }, (_, i) => 1 << i)
            .filter(bits => (op.bits & bits) !== 0)
            .map(bits => scriptBit({ word: op.word, bits }))
            .map(b => `${b.byteIndex}/${b.mask}`);
    if (kind === 'clear') return [];
    if (code[pc] === PUT_OP) return [1, 2, 4, 8].filter(m => (u16(3) & m) !== 0).map(m => `${u16(1)}/${m}`);
    return code[pc] === PROGRESS_OP ? [`story/${u16(1) & ~LITERAL}`] : [];
}

describe.skipIf(discs.length < 2)('XG-37: what says a key item was had, against both discs', () => {
    /* marks not set by the script that gives, each with the room that sets it */
    const SET_BY_ANOTHER: Readonly<Record<string, number>> = {
        '706/8': 14 /* who has Lahan's web given */,
        'story/222': 543 /* where the Army Cardkey's scene leads */,
    };

    it(
        'each mark is left as the thing is given, by nothing else, and never taken off',
        () => {
            const wanted = new Map(XG_KEY_ITEMS.map(k => [k.id, marksOf(XG_ONCE_HAD[k.id])] as const));
            const marks = new Set([...wanted.values()].flat());
            const given = new Map(XG_KEY_ITEMS.map(k => [k.id, new Set<string>()] as const));
            const chestMarks = new Map(XG_KEY_ITEMS.map(k => [k.id, new Set<string>()] as const));
            const [setIn, clearedIn] = [new Map<string, Set<number>>(), new Set<string>()];
            const givenIn = new Map(XG_KEY_ITEMS.map(k => [k.id, new Set<number>()] as const));
            const idOf = (code: number) => XG_KEY_ITEMS.find(k => k.itemCode === code)?.id ?? '';
            eachRoom(({ id: room, place, bundle }) => {
                if (place === 'scenario-chambers') return;
                for (const chest of parseXgFieldRoom(room, bundle)?.chests ?? []) {
                    const id = idOf(chest.itemCode ?? -1);
                    if (!chest.opened) continue;
                    chestMarks.get(id)?.add(`${chest.opened.byteIndex}/${chest.opened.mask}`);
                    givenIn.get(id)?.add(room);
                }
                const script = readXgScript(bundle);
                for (const start of new Set(script.slots.flat())) {
                    const steps = start === null ? null : reachable(script, start);
                    if (!steps) continue;
                    for (const step of steps) {
                        for (const mark of marksLeft(step, script.code, 'clear')) clearedIn.add(mark);
                        for (const mark of marksLeft(step, script.code, 'set')) setIn.set(mark, (setIn.get(mark) ?? new Set()).add(room));
                        if (script.code[step.pc] !== GIVE_OP) continue;
                        const id = idOf(((script.code[step.pc + 1] ?? 0) | ((script.code[step.pc + 2] ?? 0) << 8)) & ~LITERAL);
                        givenIn.get(id)?.add(room);
                        /* the mark comes with the gift: just after it, or just before */
                        for (const near of steps.filter(s => Math.abs(s.pc - step.pc) <= GIVE_BYTES))
                            for (const mark of marksLeft(near, script.code, 'set')) given.get(id)?.add(mark);
                    }
                }
            });
            for (const [id, own] of wanted) {
                const left = new Set([...(given.get(id) ?? []), ...(chestMarks.get(id) ?? [])]);
                /* a web in hand is what the Dark Rock comes up with */
                if (id === 'key_spider_web') left.add('716/4');
                expect(own.filter(m => !left.has(m) && !(m in SET_BY_ANOTHER)), `${id}: not left as it is given`).toEqual([]);
                /* every chest that holds one counts */
                expect([...(chestMarks.get(id) ?? [])].filter(m => !own.includes(m)), `${id}: a chest left out`).toEqual([]);
                for (const mark of own) {
                    const rooms = [...(setIn.get(mark) ?? [])].filter(r => !givenIn.get(id)?.has(r) && SET_BY_ANOTHER[mark] !== r);
                    /* the Dark Rock's own room, and the room after the Cardkey's that says the story value again */
                    expect(rooms, `${id}: ${mark} set elsewhere`).toEqual(mark === '716/4' && id === 'key_spider_web' ? [431] : mark === 'story/222' ? [525] : []);
                }
            }
            expect([...marks].filter(m => clearedIn.has(m))).toEqual([]);
            /* the two with none: one's giver leaves nothing behind, the other's bit is taken off again */
            expect([...(given.get('key_spider') ?? [])]).toEqual([]);
            expect([...(given.get('key_dog_food') ?? [])].filter(m => !clearedIn.has(m))).toEqual([]);
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});

describe.skipIf(discs.length < 2)('XG-27: the rooms that move the story on, against both discs', () => {
    /* rooms that set a chapter's progress from another place, each with why; one no longer needed fails */
    const ELSEWHERE: Readonly<Record<number, string>> = {
        20: 'shown between two rooms of Merkava, and back',
        86: 'Nisan, where the party sets out for the gate cave',
        134: 'a scene in Bledavik, as the army fights at the border',
        151: 'a talk in Bledavik between the first gate and the second',
        195: 'Nortune, where the Gear Dock raid is planned',
        200: 'Nortune, where the Gear Dock raid is planned',
        247: 'the sewers, where the people of Nortune shelter',
        248: 'the sewers, where the people of Nortune shelter',
        314: 'the Thames, whose Captain tells the way to the third gate',
        316: 'the Thames, where the dive starts',
        452: 'Shevat, where the party leaves for Solaris',
        453: 'Shevat, where the party leaves for Solaris',
        474: 'Nisan under guard, as the party comes to free it',
        515: 'a scene in Etrenank’s halls',
        579: 'a scene under Solaris that ends its last chapter',
        611: 'a scene of the ship getting out of Solaris',
        618: 'the chair Disc 2 is told from',
        672: 'a memory, told on the way to Mahanon',
    };

    it(
        'each is listed under the chapter it opens or the one it ends, but for those named here and the party’s own ship',
        () => {
            const placeAt = (progress: number) => XG_CHAPTER_MISSIONS[xgChapterIndexForProgress(progress)]?.locationId;
            const wrong = new Set<string>();
            const used = new Set<number>();
            let checked = 0;
            eachRoom(({ id, place, bundle }) => {
                if (place === 'scenario-chambers' || place === 'yggdrasil') return;
                for (const progress of literalsOf(bundle, PROGRESS_OP)) {
                    /* two rooms' bytes read as a value past the story's end: no save can hold it */
                    if (progress > STORY_END) continue;
                    checked++;
                    if (place === placeAt(progress) || place === placeAt(progress - 1)) continue;
                    if (id in ELSEWHERE) used.add(id);
                    else wrong.add(`room ${id} in ${place} sets ${progress}, of ${placeAt(progress)}`);
                }
            });
            expect([...wrong]).toEqual([]);
            expect([...used].sort((a, b) => a - b)).toEqual(Object.keys(ELSEWHERE).map(Number));
            expect(checked).toBeGreaterThan(100);
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});

describe.skipIf(discs.length < 2)('XG-36: the first of two jobs is where the disc ends it, against both discs', () => {
    it(
        'the rooms that set each value between two steps of a chapter are in the first one’s place',
        () => {
            const placesOf = new Map<number, Set<string>>([123, 160, 165, 189, 205].map(value => [value, new Set()]));
            eachRoom(({ place, bundle }) => {
                if (place === 'scenario-chambers') return;
                for (const progress of literalsOf(bundle, PROGRESS_OP)) placesOf.get(progress)?.add(place);
            });
            expect(Object.fromEntries([...placesOf].map(([value, places]) => [value, [...places].join()]))).toEqual({
                123: 'nortune-kislev',
                160: 'ethos-hq',
                165: 'thames-aquvy',
                189: 'nisan-sanctuary',
                205: 'thames-aquvy',
            });
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});

describe.skipIf(discs.length < 2)('XG-34, XG-35: where the doors lead, against both discs', () => {
    it(
        'no room is listed away from every place its doors join it to, and no door names a much later place',
        () => {
            const placeOf = new Map<number, string>();
            const doors: Array<{ from: number; to: number }> = [];
            eachRoom(({ id, place, bundle }) => {
                placeOf.set(id, place);
                /* the debug rooms open on everything, and nothing opens on them */
                if (place === 'scenario-chambers') return;
                for (const d of parseXgFieldRoom(id, bundle)?.doorways ?? []) doors.push({ from: id, to: d.destField });
            });
            expect(doors.length).toBeGreaterThan(500);

            const astray = [...placeOf].filter(([id, place]) => {
                const [out, back] = [doors.filter(d => d.from === id).map(d => d.to), doors.filter(d => d.to === id).map(d => d.from)];
                const around = new Set([...out, ...back].flatMap(r => placeOf.get(r) ?? []));
                return out.some(r => back.includes(r)) && around.size === 1 && !around.has(place);
            });
            expect(astray).toEqual([]);

            const first = (place: string | undefined) => XG_CHAPTER_MISSIONS.find(m => m.locationId === place);
            const late = new Set(
                doors.flatMap(({ from, to }) => {
                    const [own, beyond] = [first(placeOf.get(from)), first(placeOf.get(to))];
                    if (!own || !beyond || own.section === beyond.section || own.startProgress > beyond.startProgress) return [];
                    return [beyond.locationId];
                }),
            );
            /* the ship is Bart's, met long before the one chapter that is set on it */
            late.delete('yggdrasil');
            expect([...late].sort()).toEqual(Object.keys(XG_LATE_BEYOND).sort());
            for (const [place, waits] of Object.entries(XG_LATE_BEYOND))
                expect(waits, place).toEqual({ counter: 'storyProgress', gte: first(place)?.startProgress });
        },
        /* not a budget: it reads every room of both discs */
        300_000,
    );
});
