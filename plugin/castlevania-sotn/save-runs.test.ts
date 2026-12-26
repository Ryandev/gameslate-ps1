import fs from 'node:fs';
import path from 'node:path';
import { createEvaluationContext, evaluate, findNextStep, GameManifestSchema, GameStateSchema, listedManualSections, manualSectionRevealed, reachedAreas, variantShuffling } from '@gameslate/sdk';
import type { GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { SOTN_ADDR_BOSSES_MET, SOTN_ADDR_SETTINGS, SOTN_FAMILIAR, SOTN_FAMILIAR_EXP_PER_LEVEL, SOTN_FAMILIAR_STRIDE, SOTN_MAX_LEVEL, SOTN_STATUS, SOTN_US_BUILD } from './addresses.js';
import {
    familiarExpCounter,
    familiarLevelCounter,
    hasMetStep,
    metFlagId,
    SOTN_FAMILIARS,
    SOTN_KEY_GEAR,
    SOTN_MILESTONES,
    SOTN_RELICS,
    SOTN_SPELLS,
} from './items.js';
import { SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { twiceDrawn } from './manual.fixtures.js';
import { sotnPack } from './pack.js';
import { sotnSource } from './source.js';
import { castleFlagsToState, placeReachedWhen } from './story.js';

/*
 * Shared memory-card saves, loaded with a boot recipe (`verify/castlevania-sotn-load-save.steps`)
 * and replayed in BizHawk (`gameslate drive tas`, an idle movie whose SaveRAM is the card). Each
 * folder of `SOTN_SAVE_RUNS` holds one save's run:
 *   card.mcr        the raw 128 KiB card the run started from
 *   shots.txt       "<frame> <label>" for each screen the recipe opened (`# shot <label>`)
 *   snapshots/<frame>/ram.bin
 * Every expectation comes from the card and the recipe at test time: the card's own `SaveData`
 * (sotn-decomp `include/game.h`: `SaveInfo` at 0x200, `PlayerStatus` at 0x238, `GameSettings` at
 * 0x5B8, whose `timeAttackRecords` sit at +0x30) is what the game copies into `g_Status` and
 * `g_Settings` when the file loads, and its `castleFlags` and `castleMap` (after `GameSettings`)
 * are what it copies into `g_CastleFlags` and `g_CastleMap`.
 */
const CARD_BYTES = 128 * 1024;
const CARD_BLOCK_BYTES = 0x2000;
const CARD_DIR_ENTRY_BYTES = 0x80;
const CARD_DIR_IN_USE_FIRST = 0x51;
const SAVE_ROOMS_EXPLORED = 0x200 + 0x2a; /* SaveInfo.nRoomsExplored, u16 */
const SAVE_STATUS = 0x238;
const SAVE_SETTINGS = 0x5b8;
const SAVE_TIME_ATTACK = SAVE_SETTINGS + 0x30;
const SOTN_SETTINGS_BOSSES_MET = SOTN_ADDR_BOSSES_MET - SOTN_ADDR_SETTINGS;
const SAVE_CASTLE_FLAGS = 0x6c8; /* u8[0x300] */
const SAVE_CASTLE_MAP = 0x9c8; /* u8[0x800], right after the flags */
const SOTN_SAVE_NAME = 'BASLUS-00067DRAX';

/** The first SotN save block on a raw card: the file the recipe loads (file 1). */
function firstSotnSave(card: Buffer): Buffer {
    expect(card.length).toBe(CARD_BYTES);
    for (let slot = 1; slot < 16; slot++) {
        const entry = card.subarray(slot * CARD_DIR_ENTRY_BYTES, (slot + 1) * CARD_DIR_ENTRY_BYTES);
        const name = entry.subarray(10, 30).toString('latin1');
        if (entry.readUInt32LE(0) === CARD_DIR_IN_USE_FIRST && name.startsWith(SOTN_SAVE_NAME))
            return card.subarray(slot * CARD_BLOCK_BYTES, (slot + 1) * CARD_BLOCK_BYTES);
    }
    throw new Error('the card holds no Castlevania: Symphony of the Night (US) save');
}

function decode(ramFile: string): GameState {
    const psx = consolePsx(SOTN_US_BUILD);
    psx.ram.set(fs.readFileSync(ramFile));
    const state = sotnSource.createSession(psx.memory)?.poll();
    expect(state, ramFile).not.toBeNull();
    if (!state) throw new Error(`null state at ${ramFile}`);
    expect(GameStateSchema.safeParse(state).success, `schema ${ramFile}`).toBe(true);
    return state;
}

/** What the loaded file must show, read from the card's `PlayerStatus` and time-attack table. */
function expectMatchesSave(state: GameState, save: Buffer, at: string) {
    const status = (field: keyof typeof SOTN_STATUS, i = 0) =>
        save.readInt32LE(SAVE_STATUS + SOTN_STATUS[field] + i * 4);
    expect(state.flags?.isRichter, at).toBe(false);
    expect(state.counters, at).toMatchObject({
        hp: status('hp'),
        maxHp: status('hpMax'),
        hearts: status('hearts'),
        maxHearts: status('heartsMax'),
        maxMp: status('mpMax'),
        level: status('level'),
        exp: status('exp'),
        gold: status('gold'),
        kills: status('killCount'),
        str: status('statsBase', 0) + status('statsEquip', 0),
        con: status('statsBase', 1) + status('statsEquip', 1),
        int: status('statsBase', 2) + status('statsEquip', 2),
        lck: status('statsBase', 3) + status('statsEquip', 3),
        attRight: status('attackHands', 0),
        attLeft: status('attackHands', 1),
        def: status('defenseEquip'),
        roomsExplored: save.readUInt16LE(SAVE_ROOMS_EXPLORED),
        /* File Select's own sum (sotn-decomp `select.c`), in tenths */
        mapCoverage: Math.floor((save.readUInt16LE(SAVE_ROOMS_EXPLORED) * 1000) / 942),
    });
    /* SOTN-54: a saved level has its EXP already, so NEXT is 0 only where there's no level left */
    const toNext = state.counters?.expToNext;
    if (status('level') === SOTN_MAX_LEVEL) expect(toNext, `${at} NEXT`).toBe(0);
    else expect(toNext, `${at} NEXT`).toBeGreaterThan(0);
    /* and no more is left of a level than it takes; the last level has no step */
    if (status('level') === 99) expect(state.counters, `${at} step`).not.toHaveProperty('expStep');
    else expect(state.counters?.expStep, `${at} step`).toBeGreaterThanOrEqual(state.counters?.expToNext ?? NaN);
    /* MP refills while the game runs; it never passes its maximum */
    expect(state.counters?.mp, at).toBeGreaterThanOrEqual(status('mp'));
    expect(state.counters?.mp, at).toBeLessThanOrEqual(status('mpMax'));
    const savedMs =
        ((status('timerHours') * 60 + status('timerMinutes')) * 60 + status('timerSeconds')) * 1000;
    expect(state.counters?.playtimeMs, at).toBeGreaterThanOrEqual(savedMs);
    for (const relic of SOTN_RELICS) {
        const saved = save.readUInt8(SAVE_STATUS + SOTN_STATUS.relics + relic.relicIndex);
        expect(state.flags?.[`owned_${relic.id}`], `${at} ${relic.id}`).toBe((saved & 1) !== 0);
        /* RELIC_FLAG_ACTIVE: the Relics screen's ON/OFF */
        expect(state.flags?.[`active_${relic.id}`], `${at} ${relic.id} on`).toBe((saved & 3) === 3);
    }
    /* SOTN-26: the Familiars screen's LEVEL and EXP, each familiar's own row */
    for (const f of SOTN_FAMILIARS) {
        const card = SOTN_RELICS.find(r => r.id === f.cardRelicId);
        if (!card) throw new Error(`no relic ${f.cardRelicId}`);
        if ((save.readUInt8(SAVE_STATUS + SOTN_STATUS.relics + card.relicIndex) & 1) === 0) {
            expect(state.counters?.[familiarLevelCounter(f)], `${at} ${f.id} without its card`).toBeUndefined();
            continue;
        }
        const row = SAVE_STATUS + SOTN_STATUS.statsFamiliars + f.statsIndex * SOTN_FAMILIAR_STRIDE;
        expect(state.counters?.[familiarLevelCounter(f)], `${at} ${f.id}`).toBe(save.readInt32LE(row + SOTN_FAMILIAR.level));
        expect(state.counters?.[familiarExpCounter(f)], `${at} ${f.id} exp`).toBe(
            save.readInt32LE(row + SOTN_FAMILIAR.exp) % SOTN_FAMILIAR_EXP_PER_LEVEL,
        );
    }
    const spells = save.readUInt32LE(SAVE_STATUS + SOTN_STATUS.spellsLearnt);
    for (const spell of SOTN_SPELLS)
        expect(state.flags?.[spell.flagId], `${at} ${spell.flagId}`).toBe(
            ((spells >>> spell.spellIndex) & 1) !== 0,
        );
    /* SOTN-27: g_Settings.D_8003CB00, as the card holds it (the loaded file's bits OR those before) */
    const met = save.readUInt32LE(SAVE_SETTINGS + SOTN_SETTINGS_BOSSES_MET);
    for (const ms of SOTN_MILESTONES.filter(hasMetStep))
        expect(state.flags?.[metFlagId(ms)], `${at} ${metFlagId(ms)}`).toBe(((met >>> ms.eventIndex) & 1) !== 0);
    for (const ms of SOTN_MILESTONES) {
        const record = save.readInt32LE(SAVE_TIME_ATTACK + ms.eventIndex * 4);
        expect(state.flags?.[ms.flagId], `${at} ${ms.flagId}`).toBe(record > 0);
        expect(state.counters?.[`clear_${ms.flagId}`], `${at} clear_${ms.flagId}`).toBe(
            record > 0 ? record : undefined,
        );
    }
    const castleFlags = castleFlagsToState(save.subarray(SAVE_CASTLE_FLAGS, SAVE_CASTLE_FLAGS + 0x300));
    expect(Object.keys(castleFlags).length, at).toBeGreaterThan(0);
    expect(state.flags, at).toMatchObject(castleFlags);
    /* SOTN-03: the place he stands in is one he has reached */
    const reached = placeReachedWhen(state.locationId ?? '');
    if (reached) expect(evaluate(reached, state), `${at} ${state.locationId}`).toBe('met');
    /* idle in the save room, the player enters no new cell */
    const castleMap = [...save.subarray(SAVE_CASTLE_MAP, SAVE_CASTLE_MAP + 0x800)];
    expect(state.flagSets?.[SOTN_CASTLE_MAP_SET], at).toEqual(castleMap);
    /* the low bit of each cell's pair is the one `g_RoomCount` counts (`func_800F2014`) */
    const entered = castleMap.reduce(
        (n, byte) => n + [0, 2, 4, 6].filter(shift => ((byte >> shift) & 1) !== 0).length,
        0,
    );
    expect(entered, at).toBe(state.counters?.roomsExplored);
    /* the save room the file loads in is one of this stage's entered cells */
    const { roomsHere, roomsHereTotal } = state.counters ?? {};
    expect(roomsHere, at).toBeGreaterThanOrEqual(1);
    expect(roomsHere, at).toBeLessThanOrEqual(roomsHereTotal ?? 0);
    const worn = [0, 1, 2, 3, 4].map(i => status('wornEquipment', i));
    const hands = [0, 1].map(i => status('equipment', i));
    /* SOTN-28: each piece's owned count as the card holds it, one more where held or worn */
    const owned = state.flagSets?.equipOwned ?? [];
    for (let i = 0; i < 169; i++)
        expect(owned[i], `${at} hand ${i}`).toBe(
            Math.min(0xff, save.readUInt8(SAVE_STATUS + SOTN_STATUS.equipHandCount + i) + (hands.includes(i) ? 1 : 0)),
        );
    for (let i = 0; i < 90; i++)
        expect(owned[169 + i], `${at} worn ${i}`).toBe(
            Math.min(0xff, save.readUInt8(SAVE_STATUS + SOTN_STATUS.equipBodyCount + i) + worn.filter(w => w === i).length),
        );
    for (const gear of SOTN_KEY_GEAR) {
        const counts = gear.kind === 'hand' ? SOTN_STATUS.equipHandCount : SOTN_STATUS.equipBodyCount;
        const held = (gear.kind === 'hand' ? hands : worn).includes(gear.tableIndex);
        const owned = save.readUInt8(SAVE_STATUS + counts + gear.tableIndex) > 0 || held;
        expect(state.inventory?.includes(gear.id), `${at} ${gear.id}`).toBe(owned);
    }
}

/* what each screen the recipe opened must read as */
const SCREEN_PHASES: Readonly<Record<string, { phase: GameState['phase']; map: boolean }>> = {
    loaded: { phase: 'in_stage', map: false },
    unpaused: { phase: 'in_stage', map: false },
    unmapped: { phase: 'in_stage', map: false },
    map: { phase: 'paused', map: true },
};
const PAUSE_SCREEN = { phase: 'paused', map: false } as const;

describe('Castlevania: SotN shared saves', () => {
    const runsDir = process.env.SOTN_SAVE_RUNS;
    it.runIf(Boolean(runsDir))(
        'decodes every snapshot of every save run, as the card and the recipe say',
        () => {
            const runs = fs
                .readdirSync(runsDir ?? '')
                .filter(r => fs.existsSync(path.join(runsDir ?? '', r, 'card.mcr')));
            expect(runs.length).toBeGreaterThan(0);
            for (const run of runs) {
                const dir = path.join(runsDir ?? '', run);
                const save = firstSotnSave(fs.readFileSync(path.join(dir, 'card.mcr')));
                const shots = new Map(
                    fs
                        .readFileSync(path.join(dir, 'shots.txt'), 'utf8')
                        .trim()
                        .split('\n')
                        .map(l => l.split(' '))
                        .map(([frame, label]) => [Number(frame), label ?? '']),
                );
                const frames = fs
                    .readdirSync(path.join(dir, 'snapshots'))
                    .filter(f => /^\d+$/.test(f))
                    .map(Number)
                    .sort((a, b) => a - b);
                const loadedAt = [...shots].find(([, label]) => label === 'loaded')?.[0];
                expect(loadedAt, `${run}: the recipe's "loaded" shot`).toBeDefined();
                for (const frame of shots.keys()) expect(frames, `${run} ${frame}`).toContain(frame);
                for (const frame of frames) {
                    const at = `${run} ${frame}`;
                    const state = decode(path.join(dir, 'snapshots', String(frame).padStart(6, '0'), 'ram.bin'));
                    if (frame < (loadedAt ?? Infinity)) continue;
                    expectMatchesSave(state, save, at);
                    const label = shots.get(frame);
                    if (label === undefined) continue;
                    const want = SCREEN_PHASES[label] ?? PAUSE_SCREEN;
                    expect(state.phase, `${at} ${label}`).toBe(want.phase);
                    expect(state.flags?.inMapScreen, `${at} ${label}`).toBe(want.map);
                }
            }
        },
        /* not a budget: about 500 snapshots of 2 MiB each take 10 s on an idle machine and two
         * minutes beside other agents' builds */
        600_000,
    );
});

/*
 * SOTN-100, SOTN-101, SOTN-102 on real saves: a new one, one well into the first castle, and those in
 * the second, up to a map all but full. What each must show is worked out from its own flags.
 */
describe('Ref’s pages, the next step and the areas reached, on the shared saves', () => {
    const runsDir = process.env.SOTN_SAVE_RUNS ?? '';
    const { catalogue } = sotnPack;
    const { locations } = GameManifestSchema.parse(
        JSON.parse(fs.readFileSync(new URL('../registry/games/castlevania-sotn/manifest.json', import.meta.url), 'utf8')),
    );
    const framesOf = (dir: string) =>
        fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d+$/.test(f)).sort((a, b) => Number(a) - Number(b)) : [];
    const childrenOf = (dir: string) => fs.readdirSync(dir).map(name => path.join(dir, name));
    /* the shared-save runs' snapshots, and every `gameslate drive` run recorded beside SOTN_SNAPSHOTS */
    const tasRun = process.env.SOTN_SNAPSHOTS ?? '';
    const snapshotDirs = [
        ...(runsDir === '' ? [] : childrenOf(runsDir).map(run => path.join(run, 'snapshots'))),
        ...(tasRun === '' ? [] : childrenOf(path.dirname(path.resolve(tasRun)))),
    ].filter(dir => framesOf(dir).length > 0);
    /* a run may end back on the title, where no save is read: the save is its last frame in the castle, if it has one */
    const lastState = (dir: string): GameState | undefined => {
        for (const frame of framesOf(dir).reverse()) {
            const state = decode(path.join(dir, frame, 'ram.bin'));
            if (state.phase !== 'title' && state.inventory !== undefined) return state;
        }
        return undefined;
    };

    it.runIf(snapshotDirs.length > 0)('SOTN-100, SOTN-101, SOTN-102: each save, from its own records', () => {
        const stages = new Set<string>();
        for (const run of snapshotDirs) {
            const state = lastState(run);
            /* no save was loaded in it, or it's Richter's own game, which `source.test.ts` checks frame by frame */
            if (!state || state.flags?.richterGame === true) continue;
            const ctx = createEvaluationContext(catalogue, state);
            const second = state.flags?.invertedCastleUnlocked === true;
            const beaten = state.flags?.ta_28 === true;
            stages.add(!second && (state.counters?.roomsExplored ?? 0) < 100 ? 'new' : second ? 'second castle' : 'first castle');

            const holds = (c: Parameters<typeof evaluate>[0] | undefined) => !c || evaluate(c, state, ctx) !== 'unmet';
            const pages = listedManualSections(catalogue.manual, catalogue.reference ?? [], { shown: e => holds(e.when), actorCount: 146, whenHolds: holds })
                .filter(p => manualSectionRevealed(p, { result: p.revealWhen ? evaluate(p.revealWhen, state, ctx) : 'unknown', showsAll: false }))
                .map(p => p.id);
            const always = ['story', 'characters', 'controls', 'on_screen', 'how_to_play', 'weapons', 'spells', 'enemies', 'castle', 'librarian'];
            for (const page of always) expect(pages, run).toContain(page);
            expect(pages.includes('relics'), `${run} relics`).toBe(SOTN_RELICS.some(r => r.group !== 'extra' && state.flags?.[`owned_${r.id}`]));
            expect(pages.includes('second_castle'), `${run} second castle`).toBe(second);
            expect(pages.includes('endings'), `${run} endings`).toBe(second || beaten);

            const next = findNextStep(catalogue.walkthrough ?? { chapters: [] }, state, ctx);
            const storyLeft = (catalogue.walkthrough?.chapters ?? []).some(
                c => !c.optional && c.steps.some(st => !st.done || evaluate(st.done, state, ctx) !== 'met'),
            );
            expect(Boolean(next?.chapter.optional), `${run} next: ${next?.step.id}`).toBe(!storyLeft && next !== null && next !== undefined);

            /* SOTN-119: Alucard's Next is drawn as before; SOTN-120: no person or thing twice */
            expect(variantShuffling(state, catalogue), run).toBe('plain');
            expect(twiceDrawn(catalogue, state), run).toEqual([]);
            /* SOTN-118: a person's line from the story is told exactly where the story's part is */
            const reads = (c: Parameters<typeof evaluate>[0] | undefined) => c !== undefined && evaluate(c, state, ctx) === 'met';
            const entryOf = (sec: string, id: string) => catalogue.reference?.find(r => r.id === sec)?.entries.find(e => e.id === id);
            for (const [person, label, stage] of [
                ['richter', 'In the Colosseum', 'lord'],
                ['richter', 'In the Keep', 'throne-room'],
                ['maria', 'In the Marble Gallery', 'maria'],
                ['maria', 'Her gift', 'glasses'],
                ['maria', 'After the Keep', 'throne-room'],
                ['dracula', 'His remains', 'remains'],
            ] as const) {
                const row = entryOf('people', `person_${person}`)?.rows?.find(r => r.label === label);
                expect(row, `${person}/${label}`).toBeDefined();
                expect(reads(row?.revealWhen), `${run} ${person}/${label}`).toBe(reads(entryOf('story_so_far', `story_${stage}`)?.revealWhen));
            }

            const reached = reachedAreas(locations, state, ctx);
            for (const [id] of Object.entries(locations)) {
                const want = id === 'castle-entrance' || state.flags?.[`seen_${id}`] === true || (id === 'center-cube' && state.flags?.cenOpen === true) || (id === 'castle-warp' && state.flags?.warpRoomsEntered === true);
                if (!/^reverse|necromancy|black-marble|forbidden|death-wing|anti-chapel|^cave$|floating/.test(id)) expect(reached.includes(id), `${run} ${id}`).toBe(want);
                else expect(reached.includes(id), `${run} ${id}`).toBe(second);
            }
        }
        expect([...stages].sort()).toEqual(['first castle', 'new', 'second castle']);
    }, 600_000);
});
