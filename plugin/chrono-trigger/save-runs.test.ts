import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { CT_CHAR_OFF, CT_LEVEL_EXP_BY_OVERLAY, CT_RAM, CT_US_BUILD } from './addresses.js';
import { CT_CHESTS_SET, CT_DUAL_PAIRS, CT_TRIPLE_TRIOS } from './checklists.js';
import { CT_CHARACTERS, CT_ELEMENTAL_ROCKS, CT_KEY_ITEMS } from './items.js';
import { CT_SCRIPT_FLAGS_SET } from './pickups.js';
import { ctSource } from './source.js';

/*
 * Shared memory-card saves, loaded with a boot recipe followed blind (README, "Shared-save runs").
 * Each folder of `CT_SAVE_RUNS` holds one run:
 *   card.mcr   the raw 128 KiB card it started from
 *   save.txt   the FILE number it loads (1..12)
 *   shots.txt  "<frame> <label>": `play` is the first frame of play, before any press; a walk's
 *              label is the button held just before it (`wd`, `d`: Down)
 *   snapshots/<frame>/ram.bin
 * Every expectation comes from the card at test time: the file list's own line at the head of the
 * save (chapter, clock, gold), and the copy of the game's memory behind it.
 */
const CARD_BLOCK_BYTES = 0x2000;
const CARD_DIR_ENTRY_BYTES = 0x80;
/* the file list's line */
const HEAD_CHAPTER = 0x100;
const HEAD_HOURS = 0x102;
const HEAD_MINUTES = 0x103;
const HEAD_GOLD = 0x104;
/* The save keeps two copies of 0x80020400..; a file saved once has one of them blank, and one
   saved over has the older visit in the other. Each holds its gold and, last, the storyline step
   and the chests. */
const COPIES = [0xc00, 0x200] as const;
const COPY_RAM = CT_RAM.inventoryIdsBase;
const COPY_GOLD = 0x5e0;
const COPY_STORYLINE = 0x603;
const COPY_CHESTS = 0x604;
/* the game's script flags, from the storyline step on: chests and all */
const SCRIPT_FLAG_BYTES = 0x200;

function ctSave(card: Buffer, file: number): Buffer {
    const want = `BASLUS-01363-${String(file).padStart(5, '0')}`;
    for (let slot = 1; slot < 16; slot++) {
        const name = card.subarray(slot * CARD_DIR_ENTRY_BYTES + 10, slot * CARD_DIR_ENTRY_BYTES + 30);
        if (name.toString('latin1').startsWith(want))
            return card.subarray(slot * CARD_BLOCK_BYTES, (slot + 1) * CARD_BLOCK_BYTES);
    }
    throw new Error(`the card holds no Chrono Trigger file ${file}`);
}

const popcount = (n: number) => n.toString(2).replace(/0/g, '').length;

function expectMatchesSave(state: GameState, save: Buffer, at: string) {
    const gold = save.readUIntLE(HEAD_GOLD, 3);
    const chestsIn = (c: number) => [...save.subarray(c + COPY_CHESTS, c + COPY_CHESTS + CT_RAM.chestFlagsBytes)];
    const opened = (c: number) => chestsIn(c).reduce((n, b, i) => n + popcount(i === 31 ? b & 1 : b), 0);
    /* a chest never shuts, so the copy with more of them open is the later */
    const [copy] = COPIES.filter(c => save.readUIntLE(c + COPY_GOLD, 3) === gold && save.readUInt8(c) !== 0)
        .sort((a, b) => opened(b) - opened(a));
    if (copy === undefined) throw new Error(`${at}: neither copy holds the listed gold`);
    const u8 = (ram: number) => save.readUInt8(copy + ram - COPY_RAM);
    const u16 = (ram: number) => save.readUInt16LE(copy + ram - COPY_RAM);
    const sum = (n: number, f: (i: number) => number) =>
        Array.from({ length: n }, (_, i) => f(i)).reduce((a, b) => a + b, 0);

    /* the party's nine slots: a hero who left is in none of them */
    const slots = Array.from({ length: CT_RAM.partySlotCount }, (_, i) => u8(CT_RAM.partySlot1 + i));
    const joined = (...who: number[]) => who.every(c => slots.includes(c));
    const lead = CT_RAM.charStatsBase + u8(CT_RAM.partySlot1) * 0x50;
    expect(state.counters, at).toMatchObject({
        chapter: save.readUInt8(HEAD_CHAPTER),
        storyline: save.readUInt8(copy + COPY_STORYLINE),
        gold,
        hp: u16(lead + CT_CHAR_OFF.hp),
        maxHp: u16(lead + CT_CHAR_OFF.maxHp),
        mp: u16(lead + CT_CHAR_OFF.mp),
        maxMp: u16(lead + CT_CHAR_OFF.maxMp),
        level: u8(lead + CT_CHAR_OFF.level),
        expToNext: u16(lead + CT_CHAR_OFF.nextLevelExp),
        techsLearned:
            sum(7, i => (joined(i) ? popcount(u8(CT_RAM.singleTechMaskBase + i)) : 0)) +
            sum(15, i => (joined(...(CT_DUAL_PAIRS[i] ?? [])) ? popcount(u8(CT_RAM.doubleTechMaskBase + i) & 0xe0) : 0)) +
            sum(15, i => (joined(...(CT_TRIPLE_TRIOS[i]?.who ?? [])) ? popcount(u8(CT_RAM.tripleTechMaskBase + i) & 0x80) : 0)),
        chestsOpened: opened(copy),
    });
    expect(state.flagSets?.[CT_CHESTS_SET], at).toEqual(chestsIn(copy));
    expect(state.flagSets?.[CT_SCRIPT_FLAGS_SET], at).toEqual([
        ...save.subarray(copy + COPY_STORYLINE, copy + COPY_STORYLINE + SCRIPT_FLAG_BYTES),
    ]);
    const savedMs = (save.readUInt8(HEAD_HOURS) * 60 + save.readUInt8(HEAD_MINUTES)) * 60_000;
    expect(state.counters?.['playtimeMs'], at).toBeGreaterThanOrEqual(savedMs);
    expect(state.counters?.['playtimeMs'], at).toBeLessThan(savedMs + 120_000);

    for (const c of CT_CHARACTERS)
        expect(state.inventory?.includes(c.id), `${at} ${c.id}`).toBe(joined(c.charIndex));
    const held = new Set<number>();
    for (let i = 0; i < CT_RAM.inventorySlots; i++)
        if (u8(CT_RAM.inventoryQtysBase + i) > 0) held.add(u8(CT_RAM.inventoryIdsBase + i));
    /* and what each hero wears: helm, armour, weapon, accessory */
    for (let c = 0; c < 7; c++)
        for (let k = 0; k < 4; k++) held.add(u8(CT_RAM.charStatsBase + c * 0x50 + CT_CHAR_OFF.helmId + k));
    const carried = (item: { itemId: number; alsoItemIds?: readonly number[] }) =>
        [item.itemId, ...(item.alsoItemIds ?? [])].some(id => held.has(id));
    for (const rock of CT_ELEMENTAL_ROCKS)
        expect(state.inventory?.includes(rock.id), `${at} ${rock.id}`).toBe(carried(rock));
    /* a key item the story used up is still listed (CT-23): anything else only while carried */
    for (const item of CT_KEY_ITEMS)
        if (carried(item) || item.usedUp === undefined)
            expect(state.inventory?.includes(item.id), `${at} ${item.id}`).toBe(carried(item));
}

/* the way the leader faces after each walk, from the button its label names */
const FACES: Readonly<Record<string, number>> = {
    wd: 180, d: 180, wl: 270, l: 270, wu: 0, u: 0, up: 0, u1: 0, u2: 0, wr: 90, r: 90,
    west: 270, east: 90,
};

/** Degrees between a heading and the way the party moved, or null when they barely did. */
function offCourse(a: GameState['position'], b: GameState['position']): number | null {
    if (!a || !b || b.headingDeg === undefined) return null;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    if (Math.hypot(dx, dz) < 8) return null;
    const moved = (Math.atan2(dx, dz) * 180) / Math.PI;
    return Math.abs(((moved - b.headingDeg + 540) % 360) - 180);
}

/*
 * What each staged save (README, "Staged-save runs") has behind it, written down from which quests its
 * maker had just done and from the game's ITEM pages, not from the pack: `quests`, and key items found
 * though no longer carried. New Game + brings the Rainbow and leaves both Masamunes behind.
 */
const SWORD_PARTS = ['item_bent_sword', 'item_bent_hilt', 'item_dreamstone'];
const PALACE_OVER = [...SWORD_PARTS, 'item_ruby_knife', 'item_seed', 'item_jerky'];
const CRONO_BACK = [...PALACE_OVER, 'item_c_trigger', 'item_clone'];
const ALL_SIX = ['questCronoRevived', 'questOzziesFort', 'questFionasForest', 'questRainbowShell', 'questSunStone', 'questNorthernRuins', 'questGenoDome'];
const ALL_SPENT = [...CRONO_BACK, 'item_masamune', 'item_moon_stone', 'item_tools'];
const STAGED: Readonly<Record<string, { quests: readonly string[]; spent: readonly string[]; newGamePlus?: true }>> = {
    's01-truce12': { quests: [], spent: [] },
    'p02-ngplus': { quests: [], spent: [], newGamePlus: true },
    'p05-600ad': { quests: [], spent: [], newGamePlus: true },
    's10-ocean198': { quests: [], spent: [...SWORD_PARTS, 'item_seed', 'item_jerky'] },
    's11-gone210': { quests: [], spent: PALACE_OVER },
    's11-peak212': { quests: [], spent: PALACE_OVER },
    's12-back213': { quests: ['questCronoRevived'], spent: CRONO_BACK },
    's13-trial213': { quests: ['questCronoRevived', 'questOzziesFort', 'questFionasForest', 'questRainbowShell'], spent: CRONO_BACK },
    's14-geno213': { quests: ALL_SIX, spent: ALL_SPENT },
    's15-omen213': { quests: ALL_SIX, spent: ALL_SPENT },
    's16-lavos214': { quests: [...ALL_SIX, 'questBlackOmen'], spent: ALL_SPENT },
    /* the Omen down with Crono never brought back, his egg still carried */
    'p01-nocrono': { quests: ['questBlackOmen'], spent: [...SWORD_PARTS, 'item_ruby_knife', 'item_seed'] },
};

describe('Chrono Trigger shared saves', () => {
    const runsDir = process.env['CT_SAVE_RUNS'] ?? '';
    const staged = Object.entries(STAGED).filter(([run]) => runsDir !== '' && fs.existsSync(path.join(runsDir, run)));
    it.runIf(staged.length > 0)('CT-22, CT-23: each staged save has the quests done and the items used up that were written down for it', () => {
        for (const [run, { quests, spent, newGamePlus }] of staged) {
            const dir = path.join(runsDir, run);
            const frame = /^(\S+) play$/m.exec(fs.readFileSync(path.join(dir, 'shots.txt'), 'utf8'))?.[1] ?? '';
            const psx = consolePsx(CT_US_BUILD);
            psx.ram.set(fs.readFileSync(path.join(dir, 'snapshots', frame, 'ram.bin')));
            const state = ctSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error(`null state at ${run}`);
            expect(Object.keys(state.flags).filter(f => f.startsWith('quest') && state.flags[f]).sort(), run).toEqual([...quests].sort());
            const ids = new Set(psx.ram.subarray(CT_RAM.inventoryIdsBase & 0x1fffff, (CT_RAM.inventoryIdsBase & 0x1fffff) + CT_RAM.inventorySlots));
            for (let c = 0; c < 7; c++) for (let k = 0; k < 4; k++) ids.add(psx.ram[(CT_RAM.charStatsBase & 0x1fffff) + c * 0x50 + CT_CHAR_OFF.helmId + k] ?? 0);
            const gone = CT_KEY_ITEMS.filter(k => ![k.itemId, ...(k.alsoItemIds ?? [])].some(id => ids.has(id)));
            expect(gone.filter(k => state.inventory?.includes(k.id)).map(k => k.id).sort(), run).toEqual([...spent].sort());
            if (newGamePlus) {
                expect(state.inventory, run).toContain('item_rainbow');
                expect(state.inventory?.filter(i => i.startsWith('item_masamune')), run).toEqual([]);
            }
        }
    }, 120_000);

    it.runIf(runsDir !== '')(
        'CT-02, CT-06 to CT-08, CT-10, CT-11, CT-18: every run reads as its card says, and faces the way it walks',
        () => {
            const runs = fs.readdirSync(runsDir).filter(r => fs.existsSync(path.join(runsDir, r, 'card.mcr')));
            expect(runs.length).toBeGreaterThan(0);
            const seen = { walks: 0, battles: 0, chestsOpened: 0, epochFlights: 0, landings: new Set<string>(), overworldSteps: 0, foes: 0, companions: 0, expSteps: 0, expFalls: 0 };
            for (const run of runs) {
                const file = (...p: string[]) => path.join(runsDir, run, ...p);
                const save = ctSave(
                    fs.readFileSync(file('card.mcr')),
                    Number(fs.readFileSync(file('save.txt'), 'utf8')),
                );
                const shots = fs.readFileSync(file('shots.txt'), 'utf8').trim().split('\n').map(l => l.split(' '));
                let last: GameState | undefined;
                for (const [frame = '', label = ''] of shots) {
                    const at = `${run} ${label}`;
                    const psx = consolePsx(CT_US_BUILD);
                    psx.ram.set(fs.readFileSync(file('snapshots', frame, 'ram.bin')));
                    const state = ctSource.createSession(psx.memory)?.poll();
                    if (!state) throw new Error(`null state at ${at}`);
                    expect(GameStateSchema.safeParse(state).success, at).toBe(true);
                    if (label === 'play') expectMatchesSave(state, save, at);
                    const { level = 0, expToNext = NaN, expStep } = state.counters ?? {};
                    if (level > 0 && CT_LEVEL_EXP_BY_OVERLAY[psx.ram[CT_RAM.overlayId & 0x1fffff] ?? 0] !== undefined) {
                        /* NEXT never tops what the level takes, and level 99 takes nothing */
                        if (level === 99) expect([expToNext, expStep], at).toEqual([0, undefined]);
                        else expect(expStep, at).toBeGreaterThanOrEqual(expToNext);
                        seen.expSteps++;
                    }
                    if (label !== 'play' && last === undefined) continue;
                    if (state.phase === 'loading') continue;
                    if (last) {
                        /* the clock and the opened chests never run back */
                        for (const id of ['playtimeMs', 'chestsOpened'])
                            expect(state.counters?.[id], `${at} ${id}`).toBeGreaterThanOrEqual(last.counters?.[id] ?? Infinity);
                        seen.chestsOpened += (state.counters?.['chestsOpened'] ?? 0) - (last.counters?.['chestsOpened'] ?? 0);
                    }
                    if (last?.counters?.['level'] === level && expToNext < (last.counters['expToNext'] ?? 0)) seen.expFalls++;
                    if (state.flags['inBattle']) seen.battles++;
                    if (state.flags['epochFlying']) seen.epochFlights++;
                    const parked = state.npcs?.filter(n => n.id === 'epoch_wings_of_time') ?? [];
                    if (last?.flags['epochFlying'] && !state.flags['epochFlying']) {
                        /* it lands where it was flown to */
                        expect(parked, at).toHaveLength(1);
                        expect([parked[0]?.x, parked[0]?.z], at).toEqual([last.position?.x, last.position?.z]);
                        seen.landings.add(`${parked[0]?.x},${parked[0]?.z}`);
                    }
                    if (state.flags['onOverworld'] && last?.flags['onOverworld'] && last.locationId === state.locationId) {
                        const off = offCourse(last.position, state.position);
                        if (off !== null && off < 10) seen.overworldSteps++;
                    }
                    if (!state.flags['onOverworld'])
                        for (const n of state.npcs ?? []) {
                            if (n.label === 'Foe') seen.foes++;
                            if (/ \(HP [1-9]\d*\/[1-9]\d*\)$/.test(n.label ?? '')) seen.companions++;
                        }
                    const faces = FACES[label];
                    if (faces !== undefined && state.phase === 'in_stage' && !state.flags['inBattle']) {
                        expect(state.position?.headingDeg, `${at} facing`).toBe(faces);
                        seen.walks++;
                    }
                    last = state;
                }
                expect(last, `${run}: a "play" shot`).toBeDefined();
            }
            expect(seen.walks).toBeGreaterThan(20);
            expect(seen.battles).toBeGreaterThan(0);
            expect(seen.expSteps).toBeGreaterThan(0);
            expect(seen.expFalls).toBeGreaterThan(0);
            expect(seen.chestsOpened).toBeGreaterThan(0);
            expect(seen.epochFlights).toBeGreaterThan(0);
            expect(seen.landings.size).toBeGreaterThan(1);
            expect(seen.overworldSteps).toBeGreaterThan(20);
            expect(seen.foes).toBeGreaterThan(0);
            expect(seen.companions).toBeGreaterThan(0);
        },
        /* not a budget: hundreds of 2 MiB snapshots beside other agents' builds */
        600_000,
    );
});
