import fs from 'node:fs';
import { CollectibleEntrySchema, evaluate, type Condition, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { caveatAbout, readReadme } from '../readme-sections.js';
import {
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_EXE_JOB_REQUIREMENTS_OFF,
    FFT_PARTY_STRIDE,
    FFT_PARTY_UNIT,
    FFT_WLDCORE_BAR_JOBS_OFF,
} from './addresses.js';
import { fftExtractor } from './assets.js';
import {
    FFT_BAR_TREASURES,
    FFT_CHECKLISTS_ASSET_ID,
    FFT_CHECKLISTS_FILE,
    FFT_JOB_ENTRIES,
    FFT_LAND_COUNT,
    FFT_LAND_JOB_COUNT,
    FFT_LANDS_KEY,
    FFT_RAMZA_JOBS,
    FFT_TREASURE_JOB_COUNT,
    FFT_TREASURES_KEY,
    fftChecklistsFile,
} from './checklists.js';
import { FFT_GENERIC_JOBS, FFT_LEGENDARY_ARMS, FFT_SCRIPTURES_AND_NOVELS, FFT_ZODIAC_STONES } from './items.js';
import { fftPack } from './pack.js';
import { seedFftBattleConsole } from './source.fixtures.js';
import { fftSource } from './source.js';
import { readFftTextSection } from './terrain.js';

const { catalogue } = fftPack;
const names = {
    treasures: Array.from({ length: 31 }, (_, i) => `Treasure ${i}`),
    lands: Array.from({ length: 16 }, (_, i) => `Land ${i}`),
};
const lists = fftChecklistsFile(names);
const listOf = (key: string) => lists[key] ?? [];

function poll(memory: Parameters<typeof fftSource.createSession>[0]): GameState {
    const state = fftSource.createSession(memory)?.poll();
    if (!state) throw new Error('expected a state');
    return state;
}

const ticked = (rows: ReadonlyArray<{ id: string; collectedBy?: Condition | undefined }>, state: GameState) =>
    rows.filter(r => r.collectedBy && evaluate(r.collectedBy, state) === 'met').map(r => r.id);

describe("Final Fantasy Tactics' checklists (design rule 12)", () => {
    it('FFT-06, FFT-07, FFT-08: each count opens its own list, as long as its maximum', () => {
        const size = (counter: string) => {
            const set = catalogue.collectibles.find(s => s.counter === counter);
            const max = catalogue.counters.find(c => c.id === counter)?.max;
            if (set?.localSource) expect(set.localSource.file).toBe(FFT_CHECKLISTS_FILE);
            return [max, set?.entries?.length ?? listOf(set?.localSource?.key ?? '').length];
        };
        expect(size('unlockedJobs')).toEqual([19, 19]);
        expect(size('rareTreasures')).toEqual([27, 27]);
        expect(size('unexploredLands')).toEqual([16, 16]);
        for (const row of [...Object.values(lists).flat(), ...FFT_JOB_ENTRIES]) {
            expect(CollectibleEntrySchema.safeParse(row).success, row.id).toBe(true);
            expect(row.where && row.locationName && row.collectedBy, row.id).toBeTruthy();
        }
    });

    it('FFT-06: the jobs leave out Dancer, which no man can be, and tick from Ramza’s own bits', () => {
        expect(FFT_JOB_ENTRIES.map(j => j.name)).not.toContain('Dancer');
        expect(FFT_GENERIC_JOBS.filter(j => !FFT_RAMZA_JOBS.includes(j)).map(j => j.name)).toEqual(['Dancer']);

        const psx = seedFftBattleConsole();
        const jobsAt = FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.unlockedJobs;
        /* Squire is the top bit: Archer (3) and Mime (19), and a Dancer bit (18) that counts nothing */
        psx.write(jobsAt, 1, 0x80 | 0x40 | (0x80 >> 3));
        psx.write(jobsAt + 1, 1, 0);
        psx.write(jobsAt + 2, 1, (0x80 >> 2) | (0x80 >> 3));
        const state = poll(psx.memory);
        expect(ticked(FFT_JOB_ENTRIES, state)).toEqual(['job_0', 'job_1', 'job_3', 'job_19']);
        expect(state.counters?.['unlockedJobs']).toBe(4);
    });

    it('FFT-06: finds Ramza by his sprite set, whatever slot he is in, and says nothing with no Ramza', () => {
        const psx = seedFftBattleConsole();
        const unit = (slot: number) => FFT_ADDR_PARTY_UNITS + slot * FFT_PARTY_STRIDE;
        psx.write(unit(0) + FFT_PARTY_UNIT.spriteSet, 1, 0x80);
        const none = poll(psx.memory);
        expect(none.counters?.['partySize']).toBe(1);
        expect(none.counters?.['unlockedJobs']).toBeUndefined();
        expect(none.flags['job_0']).toBeUndefined();

        psx.write(unit(2) + FFT_PARTY_UNIT.spriteSet, 1, 3);
        psx.write(unit(2) + FFT_PARTY_UNIT.partyId, 1, 2);
        psx.write(unit(2) + FFT_PARTY_UNIT.unlockedJobs, 1, 0xe0);
        expect(poll(psx.memory).counters?.['unlockedJobs']).toBe(3);
        /* an emptied slot keeps its old record: only its party id says it's empty */
        psx.write(unit(2) + FFT_PARTY_UNIT.partyId, 1, 0xff);
        expect(poll(psx.memory).counters?.['unlockedJobs']).toBeUndefined();
    });

    it('FFT-07: a treasure is ticked by its own bit, the Sound Novels left to their own list', () => {
        const psx = seedFftBattleConsole();
        for (const [at, value] of [[0, 1 << 1], [1, 1 << 0], [2, 1 << 1 | 1 << 2], [3, 1 << 7], [4, 0], [5, 0]] as const) {
            psx.write(FFT_ADDR_TREASURE_BITS + at, 1, value);
        }
        const state = poll(psx.memory);
        /* bit t + 1: 0, 7, 16, 30, and novel 17 */
        expect(ticked(listOf(FFT_TREASURES_KEY), state)).toEqual(['treasure_0', 'treasure_7', 'treasure_16', 'treasure_30']);
        expect(state.counters?.['rareTreasures']).toBe(4);
        expect(state.counters?.['scripturesAndNovels']).toBe(1);
        expect(listOf(FFT_TREASURES_KEY).map(r => r.name)).not.toContain('Treasure 17');
    });

    it('FFT-08: a land is ticked by its own bit, in both bytes', () => {
        const psx = seedFftBattleConsole();
        psx.write(FFT_ADDR_UNEXPLORED_LANDS, 2, (1 << 0) | (1 << 9) | (1 << 15));
        const state = poll(psx.memory);
        expect(ticked(listOf(FFT_LANDS_KEY), state)).toEqual(['land_0', 'land_9', 'land_15']);
        expect(state.counters?.['unexploredLands']).toBe(3);
    });

    it('FFT-07, FFT-08: every row says a bar job gives it at random, and names no job for it', () => {
        for (const key of [FFT_TREASURES_KEY, FFT_LANDS_KEY]) {
            for (const row of listOf(key)) expect(row.where, row.id).toMatch(/^Any bar job .* at random\./);
        }
        for (const novel of FFT_SCRIPTURES_AND_NOVELS.filter(n => n.id.startsWith('novel_'))) {
            expect(novel.where, novel.id).toMatch(/^Any bar job that finds treasure, at random/);
        }
    });

    it('refuses a disc that names too few', () => {
        expect(() => fftChecklistsFile({ ...names, lands: names.lands.slice(1) })).toThrow(RangeError);
        expect(() => fftChecklistsFile({ ...names, treasures: ['', ...names.treasures.slice(1)] })).toThrow(RangeError);
    });

    it('FFT-09: the guests are those with you now, an amount that opens no list', () => {
        const guests = catalogue.counters.find(c => c.id === 'guestsInCompany');
        expect(guests).toMatchObject({ label: 'Guests with You', amount: true });
        const psx = seedFftBattleConsole();
        const guest = FFT_ADDR_PARTY_UNITS + 16 * FFT_PARTY_STRIDE;
        psx.write(guest + FFT_PARTY_UNIT.spriteSet, 1, 30);
        psx.write(guest + FFT_PARTY_UNIT.partyId, 1, 16);
        expect(poll(psx.memory).counters?.['guestsInCompany']).toBe(1);
        psx.write(guest + FFT_PARTY_UNIT.partyId, 1, 0xff);
        expect(poll(psx.memory).counters?.['guestsInCompany']).toBe(0);
    });

    it('HONEST-01: each value no screen has shown is marked (untested) in Caveats', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        for (const topic of ['The Brave Story’s lists', 'Legendary Arms', 'The company and Ramza’s record']) {
            expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        }
    });

    it('an arm in the stock counts as owned from the shipped source', () => {
        const psx = seedFftBattleConsole();
        psx.write(FFT_ADDR_ITEM_QUANTITIES + 35, 1, 0);
        expect(poll(psx.memory).inventory).not.toContain('item_excalibur');
        psx.write(FFT_ADDR_ITEM_QUANTITIES + 35, 1, 1);
        expect(poll(psx.memory).inventory).toContain('item_excalibur');
    });
});

/* What only the disc can say: gated on the player's own */
const romPath = process.env.FFT_ROM;
describe.skipIf(!romPath)('against the retail disc', () => {
    const open = (): { disc: PsxDisc; file: { name: string; size: number; read(o: number, n: number): Uint8Array } } => {
        const file = localFile(romPath ?? '');
        const disc = openPsxDisc(file);
        if (!disc) throw new Error('not a PlayStation disc');
        return { disc, file };
    };

    it('builds both lists, every name its own', () => {
        const { file } = open();
        const [out] = fftExtractor().buildAsset(FFT_CHECKLISTS_ASSET_ID, [file]);
        if (out?.kind !== 'notes') throw new Error('expected notes');
        const built = JSON.parse(out.json) as Record<string, Array<{ name: string }>>;
        const all = Object.values(built).flat().map(r => r.name);
        expect(all).toHaveLength(FFT_BAR_TREASURES.length + FFT_LAND_COUNT);
        expect(new Set(all).size).toBe(all.length);
        for (const name of all) expect(name).toMatch(/^[A-Z][A-Za-z .'-]+$/);
    });

    it('the names of the stones, scriptures, novels, jobs and arms are the disc’s at their own index', () => {
        const { disc } = open();
        const treasures = readFftTextSection(disc, 28, 47);
        for (const t of [...FFT_ZODIAC_STONES, ...FFT_SCRIPTURES_AND_NOVELS]) {
            expect(t.label.startsWith(treasures[t.treasureIndex] ?? '?'), t.id).toBe(true);
        }
        const jobs = readFftTextSection(disc, 6, 94);
        for (const j of FFT_GENERIC_JOBS) expect(jobs[j.jobId]).toBe(j.name);
        const items = readFftTextSection(disc, 7, 256);
        for (const a of FFT_LEGENDARY_ARMS) expect(a.label.startsWith(items[a.itemId] ?? '?'), a.id).toBe(true);
    });

    it('as many bar jobs find treasure, and a land, as the rows say, one for each to find', () => {
        const { disc } = open();
        const core = disc.findFile('WORLD/WLDCORE.BIN');
        if (!core) throw new Error('no WLDCORE.BIN');
        const bytes = disc.readRange(core.lba, core.size);
        /* 96 rows of 23 bytes; byte 10 says what success finds: 1 a treasure, 2 a land */
        const finds = Array.from({ length: 96 }, (_, i) => bytes[FFT_WLDCORE_BAR_JOBS_OFF + i * 23 + 10]);
        expect(finds.filter(k => k === 1)).toHaveLength(FFT_TREASURE_JOB_COUNT);
        expect(finds.filter(k => k === 2)).toHaveLength(FFT_LAND_JOB_COUNT);
        const novels = FFT_SCRIPTURES_AND_NOVELS.filter(n => n.id.startsWith('novel_'));
        expect(FFT_TREASURE_JOB_COUNT).toBe(FFT_BAR_TREASURES.length + novels.length);
    });

    it('FFT-06: each job’s levels are those the game’s own table asks', () => {
        const { disc } = open();
        for (const job of FFT_GENERIC_JOBS.filter(j => j.careerSlot > 0)) {
            /* ten bytes a job after Squire, one nibble a job, the even one high */
            const row = FFT_EXE_JOB_REQUIREMENTS_OFF + (job.careerSlot - 1) * 10;
            const asked = (slot: number) => {
                const byte = disc.exe.bytes[row + (slot >> 1)] ?? 0;
                return slot % 2 === 0 ? byte >> 4 : byte & 0xf;
            };
            for (const [, name, level] of job.prereq.matchAll(/([A-Z][a-z]+(?: Mage)?) Lv (\d)/g)) {
                const slot = FFT_GENERIC_JOBS.find(j => j.name === name)?.careerSlot;
                expect(asked(slot ?? -1), `${job.name}: ${name}`).toBe(Number(level));
            }
        }
    });
});

function localFile(file: string) {
    const fd = fs.openSync(file, 'r');
    return {
        name: 'disc.bin',
        size: fs.fstatSync(fd).size,
        read(offset: number, length: number): Uint8Array {
            const out = new Uint8Array(length);
            const got = fs.readSync(fd, out, 0, length, offset);
            return out.subarray(0, got);
        },
    };
}
