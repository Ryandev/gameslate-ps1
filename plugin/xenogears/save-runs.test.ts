import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    openXgDiscFs,
    parseXgChapterRuns,
    XG_DISC_DIRS,
    XG_US_CD1_BUILD,
    XG_US_CD2_BUILD,
    type XgDiscFs,
} from './addresses.js';
import { XG_FIGHTERS } from './checklists.js';
import { XG_HEROES, XG_KEY_ITEMS, XG_RARE_EQUIP } from './items.js';
import { findXgLocationForField, XG_WORLD_MAP_ID } from './places.js';
import { readXgRaw, xenogearsSource } from './source.js';

/*
 * Shared memory-card saves, loaded with a boot recipe followed blind (README, "Shared-save runs").
 * Each folder of `XG_SAVE_RUNS` holds one run:
 *   card.mcr   the raw 128 KiB card it started from
 *   save.txt   which Xenogears save on the card it loads, counted from 0 in the card's directory
 *   shots.txt  "<frame> <label>": `play` is the first frame of play, before any press
 *   snapshots/<frame>/ram.bin
 * Every expectation comes from the card at test time: the save keeps its game state from the
 * character records to the inventory, so what the pack says once the save has loaded is held up
 * against the bytes the game wrote.
 */
const CARD_BLOCK_BYTES = 0x2000;
const CARD_DIR_ENTRY_BYTES = 0x80;
/* Where the save's block holds each field: written out, not taken from the addresses under test. */
const SAVE = {
    characters: 0x390, // 11 records of 0xa4 bytes
    characterStride: 0xa4,
    hp: 0x4c, maxHp: 0x4e, ep: 0x50, maxEp: 0x52, nextLv: 0x44, level: 0x62, worn: 0x74,
    deathblows: 0xfc4, // 11 rows of 0x20 bytes
    deathblowStride: 0x20,
    gold: 0x1228,
    scenario: 0x1234,
    roster: 0x1634,
    party: 0x1638,
    /* bags: a count a slot, then an id a slot */
    accessories: { counts: 0x1704, ids: 0x17cc, slots: 200 },
    items: { counts: 0x1894, ids: 0x192a, slots: 150 },
    gearParts: { counts: 0x1a88, ids: 0x1b1e, slots: 150 },
    field: 0x1c1e,
} as const;

function xgSaves(card: Buffer): Buffer[] {
    const saves: Buffer[] = [];
    for (let slot = 1; slot < 16; slot++) {
        const name = card.subarray(slot * CARD_DIR_ENTRY_BYTES + 10, slot * CARD_DIR_ENTRY_BYTES + 30);
        if (name.toString('latin1').startsWith('BASLUS-0066'))
            saves.push(card.subarray(slot * CARD_BLOCK_BYTES, (slot + 1) * CARD_BLOCK_BYTES));
    }
    return saves;
}

function xgSave(card: Buffer, nth: number): Buffer {
    const save = xgSaves(card)[nth];
    if (!save) throw new Error(`the card holds no Xenogears save ${nth}`);
    return save;
}

/** The save's title ("XENOGEARS/No.08  <chapter>"), its full-width letters made plain. */
function saveTitle(save: Buffer): string {
    const text = new TextDecoder('shift_jis').decode(save.subarray(4, 68));
    return text.normalize('NFKC').replace(/\0/g, '').replace(/\s+/g, ' ').trim();
}

/** How many the bag holds of each id, as the pack counts a bag. */
function bagCounts(save: Buffer, bag: { counts: number; ids: number; slots: number }): Map<number, number> {
    const counts = new Map<number, number>();
    for (let i = 0; i < bag.slots; i++) {
        const [n, id] = [save.readUInt8(bag.counts + i), save.readUInt8(bag.ids + i)];
        if (n > 0 && id > 0) counts.set(id, (counts.get(id) ?? 0) + n);
    }
    return counts;
}

function heldIn(save: Buffer, bag: { counts: number; ids: number; slots: number }): Set<number> {
    const held = new Set<number>();
    for (let i = 0; i < bag.slots; i++)
        if (save.readUInt8(bag.counts + i) > 0) held.add(save.readUInt8(bag.ids + i));
    return held;
}

function openDisc(file: string, fd: number): XgDiscFs {
    const disc = openPsxDisc({
        name: file,
        size: fs.fstatSync(fd).size,
        read(offset: number, length: number) {
            const b = new Uint8Array(length);
            return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
        },
    });
    if (!disc) throw new Error('failed to open XG_CD1_ROM');
    return openXgDiscFs(disc);
}

const popcount = (n: number) => n.toString(2).replace(/0/g, '').length;

function expectMatchesSave(state: GameState, save: Buffer, at: string) {
    const record = (slot: number) => SAVE.characters + slot * SAVE.characterStride;
    const lead = record(save.readUInt8(SAVE.party));
    expect(state.counters, at).toMatchObject({
        hp: save.readInt16LE(lead + SAVE.hp),
        maxHp: save.readInt16LE(lead + SAVE.maxHp),
        ep: save.readInt16LE(lead + SAVE.ep),
        maxEp: save.readInt16LE(lead + SAVE.maxEp),
        level: save.readUInt8(lead + SAVE.level),
        expToNext: save.readUInt32LE(lead + SAVE.nextLv),
        gold: save.readUInt32LE(SAVE.gold),
        storyProgress: save.readUInt16LE(SAVE.scenario),
    });

    const bits = save.readUInt16LE(SAVE.roster);
    const joined = (slots: readonly number[]) => slots.filter(s => ((bits >> s) & 1) === 1);
    for (const hero of XG_HEROES)
        expect(state.inventory?.includes(hero.id), `${at} ${hero.id}`).toBe(joined(hero.slots).length > 0);

    const items = heldIn(save, SAVE.items);
    for (const key of XG_KEY_ITEMS)
        expect(state.inventory?.includes(key.id), `${at} ${key.id}`).toBe(items.has(key.itemCode));

    const accessories = heldIn(save, SAVE.accessories);
    for (const slot of joined(Array.from({ length: 11 }, (_, i) => i)))
        for (let k = 0; k < 3; k++) accessories.add(save.readUInt8(record(slot) + SAVE.worn + k));
    const gearParts = heldIn(save, SAVE.gearParts);
    for (const eq of XG_RARE_EQUIP) {
        const has = state.inventory?.includes(eq.id);
        if (eq.kind === 'char_acc') expect(has, `${at} ${eq.id}`).toBe(accessories.has(eq.code));
        /* what the Gears wear is packed another way in the save: the bag alone here */
        else if (gearParts.has(eq.code)) expect(has, `${at} ${eq.id}`).toBe(true);
    }

    const learned = XG_FIGHTERS.map(f => {
        const slot = joined(f.slots).at(-1);
        if (slot === undefined) return 0;
        /* the bits a fighter has Deathblows for: the top ones */
        return popcount(save.readUInt16LE(SAVE.deathblows + slot * SAVE.deathblowStride) >> (16 - f.deathblows));
    });
    expect(state.counters?.['deathblowsLearned'], at).toBe(learned.reduce((a, b) => a + b, 0));

    const savedField = save.readUInt16LE(SAVE.field) & 0x3ff;
    expect(savedField, at).toBeLessThan(730);
    expect(state.flags['onWorldMap'], at).toBe(savedField === 0);
    expect(state.locationId, at).toBe(
        savedField === 0 ? XG_WORLD_MAP_ID : findXgLocationForField(savedField),
    );
    expect(state.position, at).not.toBeNull();
}

/** Degrees between a heading and the way the party moved, or null when they barely did. */
function offCourse(a: GameState['position'], b: GameState['position']): number | null {
    if (!a || !b || a.roomId !== b.roomId || b.headingDeg === undefined) return null;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    if (Math.hypot(dx, dz) < 30) return null;
    const moved = (Math.atan2(dx, dz) * 180) / Math.PI;
    return Math.abs(((moved - b.headingDeg + 540) % 360) - 180);
}

describe('Xenogears shared saves', () => {
    const runsDir = process.env['XG_SAVE_RUNS'] ?? '';
    const cd1 = process.env['XG_CD1_ROM'] ?? '';
    it.runIf(runsDir !== '')(
        'XG-02, XG-06, XG-07, XG-14: every run reads as its card says, and turns the way it walks',
        () => {
            const runs = fs.readdirSync(runsDir).filter(r => fs.existsSync(path.join(runsDir, r, 'card.mcr')));
            expect(runs.length).toBeGreaterThan(0);
            const seen = { discs: new Set<number>(), worldMap: 0, worldMapBattles: 0, straightWalks: 0, worldMapWalks: 0 };
            for (const run of runs) {
                const file = (...p: string[]) => path.join(runsDir, run, ...p);
                const nth = Number(fs.readFileSync(file('save.txt'), 'utf8'));
                const save = xgSave(fs.readFileSync(file('card.mcr')), nth);
                const shots = fs.readFileSync(file('shots.txt'), 'utf8').trim().split('\n').map(l => l.split(' '));
                let last: GameState | undefined;
                let playing = false;
                for (const [frame = '', label = ''] of shots) {
                    const at = `${run} ${label}`;
                    const ram = fs.readFileSync(file('snapshots', frame, 'ram.bin'));
                    const disc = ram.readUInt16LE(0x1807c);
                    const psx = consolePsx(disc === 2 ? XG_US_CD2_BUILD : XG_US_CD1_BUILD);
                    psx.ram.set(ram);
                    const state = xenogearsSource.createSession(psx.memory)?.poll();
                    if (!state) throw new Error(`null state at ${at}`);
                    expect(GameStateSchema.safeParse(state).success, at).toBe(true);
                    if (label === 'play') {
                        playing = true;
                        expectMatchesSave(state, save, at);
                        const raw = readXgRaw(psx.memory);
                        expect(raw?.itemCounts, at).toEqual(bagCounts(save, SAVE.items));
                        expect(raw?.charAccCounts, at).toEqual(bagCounts(save, SAVE.accessories));
                        expect(raw?.gearPartCounts, at).toEqual(bagCounts(save, SAVE.gearParts));
                    }
                    /* a room or a battle loading in shows no save values */
                    if (!playing || state.phase === 'loading') continue;
                    seen.discs.add(state.counters?.['disc'] ?? 0);
                    if (last) {
                        /* neither the clock nor the story runs back */
                        for (const id of ['playtimeMs', 'storyProgress'])
                            expect(state.counters?.[id], `${at} ${id}`).toBeGreaterThanOrEqual(last.counters?.[id] ?? Infinity);
                        const off = offCourse(last.position, state.position);
                        /* a walk that slid along a wall or turned a corner isn't one straight line */
                        if (off !== null && off < 10) {
                            if (state.flags['onWorldMap'] && last.flags['onWorldMap']) seen.worldMapWalks++;
                            else seen.straightWalks++;
                        }
                    }
                    if (state.flags['onWorldMap']) seen.worldMap++;
                    if (state.flags['onWorldMap'] && state.flags['inBattle']) {
                        seen.worldMapBattles++;
                        expect(state.position, at).not.toBeNull();
                    }
                    last = state;
                }
                expect(playing, `${run}: a "play" shot`).toBe(true);
            }
            expect([...seen.discs].sort()).toEqual([1, 2]);
            expect(seen.worldMap).toBeGreaterThan(0);
            expect(seen.worldMapBattles).toBeGreaterThan(0);
            expect(seen.straightWalks).toBeGreaterThan(10);
            expect(seen.worldMapWalks).toBeGreaterThan(5);
        },
        /* not a budget: hundreds of 2 MiB snapshots beside other agents' builds */
        600_000,
    );

    it.runIf(runsDir !== '' && cd1 !== '')(
        'XG-02: the scenario value falls in the chapter each save is titled with',
        () => {
            const fd = fs.openSync(cd1, 'r');
            try {
                const raw = openDisc(cd1, fd).readFile(XG_DISC_DIRS.textTables, 1);
                if (!raw) throw new Error('no chapter titles on the disc');
                const chapters = parseXgChapterRuns(raw);
                const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
                for (const run of fs.readdirSync(runsDir)) {
                    const card = path.join(runsDir, run, 'card.mcr');
                    if (!fs.existsSync(card)) continue;
                    const nth = Number(fs.readFileSync(path.join(runsDir, run, 'save.txt'), 'utf8'));
                    const save = xgSave(fs.readFileSync(card), nth);
                    const progress = save.readUInt16LE(SAVE.scenario);
                    const chapter = chapters.find(c => progress >= c.startProgress && progress <= c.endProgress);
                    expect(plain(saveTitle(save)), `${run} at ${progress}`).toContain(plain(chapter?.title ?? '?'));
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
