import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES, CT_FIELD_KIND, CT_OVERLAY, CT_RAM, CT_SCRIPT } from './addresses.js';
import { ctPickupPins, type CtPickupPinSpec } from './pickups.js';
import { CT_FIELD_LOCATIONS, ctRoomTitle, getCtPlaceForMapId } from './places.js';
import { CT_ENDGAME_QUESTS } from './items.js';
import { CT_STORY_PLACE_ID } from './rooms.js';
import { findCtPickups, isCtScript } from './scripts.js';
import { parseCtDiscMetadata, parseCtFieldRoomGrid, readCtRoomPackage } from './terrain.js';

/*
 * The pins held against the player's own disc (`CT_ROM`), what guides name, and the shared saves
 * (`CT_SAVE_RUNS`). Which treasure is in which room is as the guides say, and the two rooms
 * with a thing left over were read off the disc; no position is written here.
 */
const [rom = '', saveRuns = ''] = [process.env['CT_ROM'], process.env['CT_SAVE_RUNS']];

/*
 * Gamer Corner Guides' list (guides.gamercorner.net/ct/sealed-treasures), and for the Northern Ruins
 * Brady's Final Fantasy Chronicles guide: the age, the room and the treasure
 */
const SEALED_IN_GUIDES: Readonly<Record<string, readonly string[]>> = {
    'Truce Inn': ['Sealed chest (1000 A.D.): Blue Mail or Blue Vest'],
    'Truce Inn, upstairs': ['Sealed chest (600 A.D.): Blue Vest'],
    "King's Tower": ['Sealed chest (600 A.D.): Red Vest', 'Sealed chest (1000 A.D.): Red Mail or Red Vest'],
    "Porre Elder's House": ['Sealed chest (600 A.D.): White Vest', 'Sealed chest (600 A.D.): Black Vest'],
    "Porre Mayor's Manor, upstairs": [
        'Sealed chest (1000 A.D.): White Mail or White Vest',
        'Sealed chest (1000 A.D.): Black Mail or Black Vest',
    ],
    'Northern Ruins Broken Halls': [
        'Sealed chest (600 A.D.): Nova Armor',
        'Sealed chest (1000 A.D.): Moon Armor or Nova Armor',
    ],
    'Northern Ruins Terraces': [
        'Sealed chest (600 A.D.): Kali Blade',
        'Sealed chest (1000 A.D.): Shiva Edge or Kali Blade',
        'Sealed chest (600 A.D.): Siren',
        'Sealed chest (1000 A.D.): Valkerye or Siren',
    ],
    'Guardia Forest Clearing': ['Sealed chest: Power Ring'],
    'Guardia Forest': ['Sealed chest: Speed Tab'],
    'Forest Ruins': ['Sealed chest: Safe Helm', 'Sealed chest: Swallow'],
    'Heckran Cave Passages': ['Sealed chest: Wall Ring and Dash Ring'],
    'Magic Cave': ['Sealed chest: Magic Ring'],
};

/* The ones Brady's walkthrough sends the player to by name; the rest it lists only as treasures */
const GROUND_IN_GUIDE: readonly (readonly [string, string])[] = [
    ['Guardia Forest', 'Power Tab'],
    ['Cathedral Cell', 'Power Tab'],
    ['Death Peak Entrance', 'Power Tab'],
    ["Medina Elder's House, downstairs", 'Speed Tab'],
    ["Medina Elder's House, upstairs", 'Magic Tab'],
    ['Kajar Magic Lab', 'Speed Tab'],
    ['Arris Dome Sealed Room', 'Power Tab'],
    ['Trann Dome Sealed Room', 'Magic Tab'],
    ["Keeper's Dome Corridor", 'Magic Tab'],
    ['Last Village Shop', 'Magic Tab'],
    ['Geno Dome Labs', 'Speed Tab'],
    ['Geno Dome Mainframe', 'Magic Tab'],
    ["Hero's Grave", 'Magic Tab'],
    ['Northern Ruins Small Room', 'Power Tab'],
    /* "Giant's Claw: Power Tab (3)" */
    ["Giant's Claw Caverns", 'Power Tab'],
    ['Buried Lair Entrance', 'Power Tab'],
    ['Buried Lair Traps', 'Power Tab'],
];

const openDisc = (): { disc: NonNullable<ReturnType<typeof openPsxDisc>>; submapLba: number } => {
    const fd = fs.openSync(rom, 'r');
    const disc = openPsxDisc({
        name: 'ct.bin',
        size: fs.fstatSync(fd).size,
        read(offset, length) {
            const buf = Buffer.alloc(length);
            return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
        },
    });
    const submap = disc?.findFile(CT_DISC_FILES.SUBMAP_DAT);
    if (!disc || !submap) throw new Error('not the disc');
    return { disc, submapLba: submap.lba };
};

const isSet = (flags: Uint8Array, flag: number): boolean => ((flags[flag >>> 3] ?? 0) & (1 << (flag & 7))) !== 0;

describe('CT-22: the endgame quests, on the disc', () => {
    /* `0x16 flag mask how skip`: skip ahead unless the flag's bit is set; `how` has 0x80 for the second 256 bytes */
    const asks = (ramVa: number, bitMask: number): number[] => {
        const flag = ramVa - CT_RAM.storyline;
        return [0x16, flag & 0xff, bitMask, 0x06 | (flag > 0xff ? 0x80 : 0)];
    };
    it.runIf(rom !== '')('Gaspar’s room asks about the very bits the pack ticks his six quests by', () => {
        const script = Buffer.from(parseCtDiscMetadata(openDisc().disc).readScript(0x1d0));
        const asked = CT_ENDGAME_QUESTS.filter(q => script.includes(Buffer.from(asks(q.ramVa, q.bitMask))));
        const six = CT_ENDGAME_QUESTS.filter(q => !['questCronoRevived', 'questBlackOmen'].includes(q.flagKey));
        expect(asked.map(q => q.flagKey)).toEqual(expect.arrayContaining(six.map(q => q.flagKey)));
    }, 120_000);
});

describe('CT-32: the marks three steps end by, on the disc', () => {
    /* `0x65 bit flag` sets a mark and `0x66 bit flag` clears it; the bit has 0x80 for the second 256 bytes */
    const [SET, CLEAR, FIGHT, GIVE] = [0x65, 0x66, 0xd8, 0xca];
    it.runIf(rom !== '')('the Chef’s food, the bridge’s last fight and the Clone are marked by the very rooms the pack says', () => {
        const { readScript } = parseCtDiscMetadata(openDisc().disc);
        const rooms = CT_FIELD_LOCATIONS.filter(l => l.id !== CT_STORY_PLACE_ID).flatMap(l => l.mapIds);
        const scripts = new Map(rooms.map(room => [room, Buffer.from(readScript(room))]));
        const having = (...bytes: number[]): number[] => rooms.filter(room => scripts.get(room)?.includes(Buffer.from(bytes)));
        expect(having(SET, 0x04, 0xa9)).toEqual([0x078]);
        expect(having(0x16, 0xa9, 0x10, 0x06)).toEqual(expect.arrayContaining([0x087]));
        expect(having(SET, 0x82, 0x9a)).toEqual([0x087]);
        expect(having(SET, 0x00, 0x5e)).toEqual([0x1b2]);
        /* cleared and the Clone given, one order after the other */
        expect(having(CLEAR, 0x00, 0x5e, GIVE, 0xe2)).toEqual([0x002]);
        /* on the bridge: step 90, then the last fight, then its mark */
        const bridge = scripts.get(0x087) ?? Buffer.alloc(0);
        const step90 = bridge.indexOf(Buffer.from([0x5a, 90]));
        const fight = bridge.indexOf(FIGHT, step90);
        expect(step90).toBeGreaterThan(0);
        expect(fight).toBeGreaterThan(step90);
        expect(bridge.indexOf(Buffer.from([SET, 0x82, 0x9a]))).toBeGreaterThan(fight);
    }, 120_000);
});

describe('CT-35: North Cape can be left for later, by the rooms’ own scripts', () => {
    /* `0x5a n` sets the story's step to n; `0x18 n skip` asks whether it is below n */
    const [SET_STORY, IS_BELOW] = [0x5a, 0x18];
    const [EPOCH_BACK, NORTH_CAPE] = [210, 211];
    it.runIf(rom !== '')('only its own scene sets the step after the Epoch’s, and other times are open before it', () => {
        const { readScript } = parseCtDiscMetadata(openDisc().disc);
        const rooms = CT_FIELD_LOCATIONS.flatMap(l => l.mapIds);
        const having = (...bytes: number[]) => rooms.filter(room => Buffer.from(readScript(room)).includes(Buffer.from(bytes)));
        expect(having(SET_STORY, NORTH_CAPE)).toEqual([0x1ac]);
        expect(having(SET_STORY, EPOCH_BACK)).toContain(0x1a8);
        /* Fiona's desert in 600 A.D. opens with the Epoch; landing in 1999 A.D. has words for those who come at just that step */
        expect(having(IS_BELOW, EPOCH_BACK)).toEqual(expect.arrayContaining([0x9e, 0x1d8]));
        expect(having(IS_BELOW, NORTH_CAPE)).toContain(0x1d8);
        /* and Gaspar's room, where the Time Egg is given, never asks for the cape's */
        expect(having(IS_BELOW, NORTH_CAPE)).not.toContain(0x1d0);
    }, 120_000);
});

describe('CT-18: sealed chests and things on the ground, on the disc', () => {
    const load = () => {
        const { disc, submapLba } = openDisc();
        const meta = parseCtDiscMetadata(disc);
        const rooms = CT_FIELD_LOCATIONS.filter(l => l.id !== CT_STORY_PLACE_ID).flatMap(l => l.mapIds);
        const pins = rooms.flatMap(mapId =>
            ctPickupPins(mapId, findCtPickups(meta.readScript(mapId)), meta.itemNames).map(pin => ({ ...pin, mapId })),
        );
        return { disc, submapLba, meta, rooms, pins };
    };
    type Pin = CtPickupPinSpec & { readonly mapId: number };
    const sealed = (pins: readonly Pin[]) => pins.filter(p => p.look === 'sealed');

    it.runIf(rom !== '')('finds the sealed chests the guides name, each in its room, and no other', () => {
        const { pins } = load();
        const found: Record<string, string[]> = {};
        for (const pin of sealed(pins)) (found[ctRoomTitle(pin.mapId)] ??= []).push(`${pin.label}: ${pin.contents}`);
        expect(Object.keys(found).sort()).toEqual(Object.keys(SEALED_IN_GUIDES).sort());
        for (const [room, labels] of Object.entries(SEALED_IN_GUIDES))
            expect(found[room]?.sort(), room).toEqual([...labels].sort());
        for (const [room, item] of GROUND_IN_GUIDE)
            expect(pins.some(p => p.look === 'ground' && ctRoomTitle(p.mapId) === room && p.label === 'On the ground' && p.contents === item), `${room}: ${item}`).toBe(true);
    }, 120_000);

    it.runIf(rom !== '')("gives every 600 A.D. chest the one partner its opening empties", () => {
        const { pins } = load();
        const aged = (age: string) => sealed(pins).filter(p => p.label.includes(`(${age})`));
        const later = aged('1000 A.D.');
        const partners = aged('600 A.D.').map(first => {
            const others = first.sets.filter(f => f !== first.flag);
            const hit = later.filter(p => [p.flag, ...p.goneBy].some(f => first.sets.includes(f)));
            expect(hit.map(p => p.label), first.label).toHaveLength(1);
            expect(others.length).toBeGreaterThan(0);
            return hit[0];
        });
        expect(new Set(partners).size).toBe(later.length);
    }, 120_000);

    it.runIf(rom !== '')('reads the script of every room, and gives each thing in it one pin, inside its room', () => {
        const { disc, submapLba, meta, rooms, pins } = load();
        expect(rooms.filter(m => !isCtScript(meta.readScript(m))).map(ctRoomTitle)).toEqual([]);
        expect(new Set(pins.map(p => p.id)).size).toBe(pins.length);
        const drawn = new Set(
            [...new Set(pins.map(p => p.mapId))].flatMap(mapId =>
                parseCtFieldRoomGrid(readCtRoomPackage(disc, submapLba, mapId), mapId, meta).pickups.map(p => p.id),
            ),
        );
        /* two are left over outside the part of their room the game uses, where nobody can stand */
        const leftOver = pins.filter(p => !drawn.has(p.id)).map(p => ctRoomTitle(p.mapId));
        expect(leftOver.sort()).toEqual(['Northern Ruins Paired Rooms', 'Terra Cave Entrance']);
        /* only the two of Forest Ruins share a flag: opening one shuts the other */
        const shared = pins.filter(p => pins.some(o => o !== p && o.flag === p.flag));
        expect(shared.map(p => ctRoomTitle(p.mapId))).toEqual(['Forest Ruins', 'Forest Ruins']);
        /* the unused rooms are copies of these, so they get no pins of their own */
        const unused = CT_FIELD_LOCATIONS.find(l => l.id === CT_STORY_PLACE_ID)?.mapIds ?? [];
        for (const mapId of unused)
            expect(parseCtFieldRoomGrid(readCtRoomPackage(disc, submapLba, mapId), mapId, meta).pickups).toEqual([]);
    }, 120_000);

    it.runIf(rom !== '' && saveRuns !== '')("reads the same script and the same things in the game's memory", () => {
        const { meta } = load();
        const roomsSeen = new Set<number>();
        let things = 0;
        for (const file of fs.globSync(path.join(saveRuns, '*', 'snapshots', '*', 'ram.bin'))) {
            const ram = fs.readFileSync(file);
            const at = (va: number): number => va & 0x1fffff;
            const mapId = ram.readUInt16LE(at(CT_RAM.mapId)) & 0x1ff;
            if (ram[at(CT_RAM.overlayId)] !== CT_OVERLAY.FIELD_KOK || getCtPlaceForMapId(mapId).isOverworld || mapId === 0) continue;
            const script = meta.readScript(mapId);
            const live = ram.subarray(at(CT_SCRIPT.ram), at(CT_SCRIPT.ram) + script.length);
            /* a room still loading holds the last one's */
            if (live[0] !== script[0]) continue;
            if (!roomsSeen.has(mapId)) expect(live.equals(script), ctRoomTitle(mapId)).toBe(true);
            roomsSeen.add(mapId);
            /* an object's number is its slot: what its set-up loads is what stands there */
            for (let slot = 0; slot < (script[0] ?? 0); slot++) {
                const kindAt = at(CT_RAM.fieldEntityKindBase) + slot * 2;
                if (ram[kindAt] !== CT_FIELD_KIND.PERSON) continue;
                const start = 1 + (script[1 + slot * CT_SCRIPT.objectBytes] ?? 0) + ((script[2 + slot * CT_SCRIPT.objectBytes] ?? 0) << 8);
                const setUp = Buffer.from(script.subarray(start, start + 64));
                expect(setUp.includes(Buffer.from([0x82, ram[kindAt + 1] ?? 0])), `${ctRoomTitle(mapId)} ${slot}`).toBe(true);
                things++;
            }
        }
        expect(roomsSeen.size).toBeGreaterThan(3);
        expect(things).toBeGreaterThan(10);
    }, 300_000);

    it.runIf(rom !== '' && saveRuns !== '')('ticks them as the shared saves go by, and never unticks one', () => {
        const { pins } = load();
        const card = fs.readFileSync(path.join(saveRuns, fs.readdirSync(saveRuns).filter(r => r.startsWith('f')).sort()[0] ?? '', 'card.mcr'));
        const saves = readSaves(card);
        const ticked = (flags: Uint8Array) => pins.filter(p => [p.flag, ...p.goneBy].some(f => isSet(flags, f)));
        /* the longest stretch of files that are one play: the clock and the chests only go on */
        const chests = (flags: Uint8Array) => flags.subarray(1, 1 + CT_RAM.chestFlagsBytes);
        const goesOn = (a: CtSave, b: CtSave) =>
            b.minutes >= a.minutes && chests(a.flags).every((byte, i) => (byte & ~(chests(b.flags)[i] ?? 0)) === 0);
        const runs: CtSave[][] = [];
        for (const save of saves) {
            const last = runs.at(-1)?.at(-1);
            if (last && goesOn(last, save)) runs.at(-1)?.push(save);
            else runs.push([save]);
        }
        const play = runs.reduce((best, run) => (run.length > best.length ? run : best));
        expect(play.length).toBeGreaterThan(5);
        const steps = play.slice(1).map((save, i) => {
            const before = ticked(play[i]?.flags ?? save.flags);
            const after = ticked(save.flags);
            expect(before.filter(p => !after.includes(p)).map(p => p.label)).toEqual([]);
            return { save, before: play[i], taken: after.filter(p => !before.includes(p)) };
        });
        const taken = steps.flatMap(s => s.taken);
        expect(taken.length).toBeGreaterThan(1);
        /* one of them is still in the bag it went into, which had none before */
        const inBag = steps.some(s =>
            s.taken.some(p => p.lots.some(lot => lot.some(item => s.save.items.has(item) && !s.before?.items.has(item)))),
        );
        expect(inBag).toBe(true);
        const ever = pins.filter(p => saves.some(s => ticked(s.flags).includes(p)));
        expect(sealed(ever).length).toBeGreaterThan(5);
    }, 120_000);
});

interface CtSave {
    readonly minutes: number;
    /** 0x80010000.., as saved */
    readonly flags: Uint8Array;
    readonly items: ReadonlySet<number>;
}

/** Every file on a card, in the file list's order: of its two copies, the one further on. */
function readSaves(card: Buffer): CtSave[] {
    const [blockBytes, entryBytes] = [0x2000, 0x80];
    const files: (CtSave & { readonly file: string })[] = [];
    for (let slot = 1; slot < 16; slot++) {
        const file = /^BASLUS-01363-\d+/.exec(card.toString('latin1', slot * entryBytes + 10, slot * entryBytes + 30))?.[0];
        if (!file) continue;
        const save = card.subarray(slot * blockBytes, (slot + 1) * blockBytes);
        const copies = [0xc00, 0x200]
            .filter(at => save.readUIntLE(at + 0x5e0, 3) === save.readUIntLE(0x104, 3) && save[at] !== 0)
            .map(at => save.subarray(at));
        const opened = (copy: Buffer): number =>
            [...copy.subarray(0x604, 0x604 + CT_RAM.chestFlagsBytes)].reduce((n, b) => n + b.toString(2).replace(/0/g, '').length, 0);
        const [copy] = copies.sort((a, b) => opened(b) - opened(a));
        if (!copy) throw new Error(`${file}: neither copy holds the listed gold`);
        const items = new Set<number>();
        for (let i = 0; i < CT_RAM.inventorySlots; i++) if ((copy[0x100 + i] ?? 0) > 0) items.add(copy[i] ?? 0);
        files.push({
            file,
            minutes: (save[0x102] ?? 0) * 60 + (save[0x103] ?? 0),
            flags: copy.subarray(0x603, 0x603 + 0x200),
            items,
        });
    }
    return files.sort((a, b) => a.file.localeCompare(b.file));
}
