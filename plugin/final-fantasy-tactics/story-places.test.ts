import fs from 'node:fs';
import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    goalPinMarked,
    goalPinVisible,
    guardNotNull,
    type GameState,
} from '@mabelguide/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { FFT_ADDR_SCRIPT_VARS, FFT_ADDR_WORLD_PLACES } from './addresses.js';
import { FFT_LEGENDARY_ARMS, FFT_STORY_MILESTONES, FFT_ZODIAC_STONES } from './items.js';
import { buildFftIvaliceWorldMap } from './map.js';
import { fftPack } from './pack.js';
import { fftLocationForBattleMap, FFT_WORLD_NODES } from './places.js';

/*
 * FFT-25: where the story waits at each story value, as the World Map's own scripts have it: the
 * place a scene or a battle starts at while the value stands. The disc test below reads them again.
 */
const WAITS_AT: Readonly<Record<number, string>> = {
    1: 'magic-city-gariland', 2: 'mandalia-plains', 3: 'igros-castle', 4: 'sweegy-woods',
    5: 'dorter-trade-city', 6: 'zeklaus-desert', 7: 'igros-castle', 8: 'thieves-fort',
    9: 'igros-castle', 10: 'mandalia-plains', 11: 'lenalia-plateau', 12: 'fovoham-plains',
    13: 'fort-zeakden', 15: 'dorter-trade-city', 16: 'araguay-woods', 17: 'zirekile-falls',
    18: 'zaland-fort-city', 19: 'zaland-fort-city', 20: 'bariaus-hill', 21: 'lionel-castle',
    22: 'zigolis-swamp', 23: 'goug-machine-city', 24: 'goug-machine-city', 25: 'warjilis-trade-city',
    26: 'warjilis-trade-city', 27: 'bariaus-valley', 28: 'golgorand-execution-site', 29: 'lionel-castle',
    31: 'goland-coal-city', 32: 'lesalia-imperial-capital', 33: 'lesalia-imperial-capital',
    34: 'orbonne-monastery', 35: 'dorter-trade-city', 36: 'dorter-trade-city', 37: 'grog-hill',
    38: 'yardow-fort-city', 39: 'yuguo-woods', 40: 'riovanes-castle', 41: 'doguola-pass',
    42: 'bervenia-free-city', 43: 'finath-river', 44: 'zeltennia-castle', 45: 'bed-desert',
    46: 'bethla-garrison', 47: 'germinas-peak', 48: 'poeskas-lake', 49: 'limberry-castle',
    50: 'limberry-castle', 51: 'igros-castle', 52: 'murond-holy-place',
};
/* a scene that plays as the player leaves the place they are in, or passes Mandalia on the way from
 * Igros: Next already names where they go */
const ON_THE_WAY_OUT: Readonly<Record<number, string>> = {
    1: 'mandalia-plains', 10: 'lenalia-plateau', 19: 'bariaus-hill', 26: 'bariaus-valley',
    36: 'grog-hill', 50: 'igros-castle',
};

/*
 * The stones, by the event that hands each over, as the disc has it. Where that scene plays
 * elsewhere, `wonIn` is an event of the battle it follows (or, for the shed in Goug, comes after).
 */
interface StoneEvent {
    readonly event: number;
    readonly wonIn?: number;
    readonly place: string;
}
const STONE_EVENTS: Readonly<Record<string, StoneEvent>> = {
    stone_taurus: { event: 0xaa, wonIn: 0xa8, place: 'goug-machine-city' },
    stone_scorpio: { event: 0xc9, wonIn: 0xc7, place: 'lionel-castle' },
    stone_aries: { event: 0x12a, place: 'riovanes-castle' },
    stone_pisces: { event: 0x12a, place: 'riovanes-castle' },
    stone_libra: { event: 0x178, place: 'bethla-garrison' },
    stone_gemini: { event: 0x1ab, place: 'limberry-castle' },
    stone_sagittarius: { event: 0x1ab, place: 'limberry-castle' },
    stone_capricorn: { event: 0x1b8, place: 'igros-castle' },
    stone_aquarius: { event: 0x1e3, place: 'goland-coal-city' },
    stone_cancer: { event: 0x1e7, place: 'nelveska-temple' },
    /* the ending's own event, which sets 99, after the last battle */
    stone_leo: { event: 0x147, wonIn: 0x145, place: 'murond-death-city' },
    stone_virgo: { event: 0x147, wonIn: 0x145, place: 'murond-death-city' },
};
/* the last battle's place is reached from the World Map only by going below the monastery */
const ENTERED_AT: Readonly<Record<string, string>> = { 'murond-death-city': 'orbonne-monastery' };

/* each main mission: the value before its last battle, and the event that sets the one it ticks at */
const MISSIONS: ReadonlyArray<readonly [id: string, before: number, after: number, event: number]> = [
    ['ch1_gariland', 0, 1, 0xc], ['ch1_mandalia_sweegy', 4, 5, 0x20], ['ch1_dorter_slums', 5, 6, 0x26],
    ['ch1_thieves_fort', 12, 13, 0x4d], ['ch1_fort_zeakden', 13, 15, 0x75], ['ch2_dorter_araguay', 16, 17, 0x7f],
    ['ch2_zirekile_zaland', 18, 19, 0x93], ['ch2_goug_bariaus', 23, 25, 0xaa], ['ch2_golgorand_lionel', 28, 29, 0xbe],
    ['ch2_queklain', 29, 31, 0xcb], ['ch3_goland_lesalia', 32, 34, 0xe7], ['ch3_orbonne_vaults', 34, 35, 0xf9],
    ['ch3_yardow', 38, 39, 0x10e], ['ch3_riovanes_velius', 40, 41, 0x12a], ['ch4_bethla_orlandu', 46, 47, 0x178],
    ['ch4_limberry_zalera', 49, 50, 0x1ab], ['ch4_igros_adramelk', 51, 52, 0x1b8], ['ch4_murond_temple', 52, 53, 0x1c9],
    ['ch4_altima_victory', 53, 99, 0x147],
];

const cat = fftPack.catalogue;
function stateAt(storyProgress: number): GameState {
    return {
        phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'ivalice-world-map',
        position: null, inventory: [], objectives: {}, flags: {}, counters: { storyProgress },
    };
}
function nextPlace(value: number): string | undefined {
    const state = stateAt(value);
    guardNotNull(cat.walkthrough, 'no walkthrough');
    return findNextStep(cat.walkthrough, state, createEvaluationContext(cat, state))?.step.locationId;
}

describe("FFT-30: Next's place is marked on the World Map", () => {
    const nodes = FFT_WORLD_NODES.map((n, i) => ({ nodeId: n.nodeId, x: i * 4 - 80, y: i * 2 - 40 }));
    const pins = (buildFftIvaliceWorldMap({ nodes, routes: [] }).location.map?.layers ?? []).flatMap(l => l.landmarks);

    it.each(Object.keys(WAITS_AT))('FFT-30: at story value %s, one pin has the mark: the place Next names', value => {
        const state = stateAt(Number(value));
        guardNotNull(cat.walkthrough, 'no walkthrough');
        const step = findNextStep(cat.walkthrough, state, createEvaluationContext(cat, state))?.step;
        guardNotNull(step?.locationId, 'no place for the step');
        guardNotNull(step.pinId, 'no pin for the step');
        const next = { locationId: step.locationId, pinId: step.pinId };
        expect(pins.filter(p => goalPinMarked(p, next)).map(p => p.id)).toEqual([`wld_${nextPlace(Number(value))}`]);
    });

    it('FFT-30: every place stays on the World Map whatever Next is, and none is marked without one', () => {
        expect(pins).toHaveLength(FFT_WORLD_NODES.length);
        expect(pins.filter(p => !goalPinVisible(p, null) || goalPinMarked(p, null))).toEqual([]);
    });
});

describe('FFT-25: Next and the missions follow the World Map', () => {
    it.each(Object.entries(WAITS_AT))('FFT-25: at story value %s, Next is where the story waits', (value, place) => {
        expect(nextPlace(Number(value))).toBe(ON_THE_WAY_OUT[Number(value)] ?? place);
    });

    it('FFT-25: Next starts at Gariland, ends below Orbonne, and is empty once the game is won', () => {
        expect(nextPlace(0)).toBe('magic-city-gariland');
        expect(nextPlace(53)).toBe('orbonne-monastery');
        expect(nextPlace(99)).toBeUndefined();
    });

    it.each(MISSIONS.map(([id, before, after]) => [id, before, after] as const))('FFT-25: %s is open at %i, before its last battle, and ticked at %i', (id, before, after) => {
        const mission = cat.missions.find(m => m.id === id);
        guardNotNull(mission, id);
        const at = (value: number) => evaluate(mission.done, stateAt(value), createEvaluationContext(cat, stateAt(value)));
        expect([at(before), at(after)]).toEqual(['unmet', 'met']);
    });

    it('FFT-25: the table above has every mission', () =>
        expect(MISSIONS.map(([id]) => id)).toEqual(FFT_STORY_MILESTONES.map(m => m.id)));

    it.each(Object.entries(STONE_EVENTS))('FFT-26: %s is where the disc hands it over', (id, { place }) => {
        expect(FFT_ZODIAC_STONES.find(s => s.id === id)?.locationId).toBe(ENTERED_AT[place] ?? place);
    });

    it('FFT-26: the two stones the list loses in Chapter 3 say so in their Where', () => {
        const saying = FFT_ZODIAC_STONES.filter(s => s.where.includes('leaves your Treasure list')).map(s => s.id);
        expect(saying.sort()).toEqual(['stone_scorpio', 'stone_taurus']);
    });

    it('FFT-25: a won game’s Story Step has no whole it would be past', () => {
        expect(cat.counters?.find(c => c.id === 'storyProgress')).not.toHaveProperty('max');
    });

    it('FFT-26: the colliery ticks by Aquarius, the temple by Cancer, and neither by Libra', () => {
        const ticked = (stone: string) => {
            const state = { ...stateAt(53), inventory: [stone] };
            return cat.missions
                .filter(m => m.group === 'side' && evaluate(m.done, state, createEvaluationContext(cat, state)) === 'met')
                .map(m => m.id);
        };
        expect(ticked('stone_aquarius')).toEqual(['side_beowulf_reis_goland']);
        expect(ticked('stone_cancer')).toEqual(['side_nelveska_temple']);
        expect(ticked('stone_libra')).toEqual([]);
    });
});

const romPath = process.env.FFT_ROM ?? '';
/* The World Map's scripts in WORLD/WLDCORE.BIN: a u16 offset a place to its list of blocks, each a
 * run of u16 opcodes with their operands, ended by the request it makes. Facts from the matched decomp. */
const WLDCORE_BASE = 0x80067000;
const SCRIPTS = 0x80097234 - WLDCORE_BASE;
const OPERANDS: Readonly<Record<number, number>> = { 1: 2, 2: 2, 3: 2, 4: 1, 0xe: 1, 0xf: 1, 0x10: 2, 0x11: 2, 0x12: 1, 0x13: 1, 0x1c: 2 };
const VAR_EQUALS = 1;
const LOAD_EVENT = 0x19;
const CHOICE = 0x1a;
const SHOW_PLACE = 0x22;
const PLACE_VARS = 0x200;
const STORY = 0x6e;
const STONE_VARS = 0x321;
/* EVENT/TEST.EVT: 8 KiB an event, the offset of its text first, then its instructions */
const EVENT_BYTES = 0x2000;
const ADD_IMMEDIATE = 0xb0;
const ZERO_VARIABLE = 0xbe;
/* EVENT/ATTACK.OUT: each scene's record, its event first, its map at 2, its units' list at 7 */
const SCENES = 0x10938;
const SCENE_BYTES = 24;
const SCENE_COUNT = 682;
/* BATTLE/ENTD4.ENT: lists 0x180 to 0x1ff of 16 units, 40 bytes each */
const ENTD4_FIRST = 0x180;
const UNIT_BYTES = 40;
const LIST_UNITS = 16;
const UNIT_EQUIPMENT = [0x12, 0x13, 0x14, 0x15, 0x16];
const UNIT_TROPHY = 0x1e;

describe.skipIf(!romPath)('FFT-25, FFT-26: the tables above are the disc’s', () => {
    let fd = 0;
    let disc: PsxDisc;
    const file = (name: string): DataView => {
        const entry = disc.findFile(name);
        guardNotNull(entry, `${name} missing`);
        const bytes = disc.readRange(entry.lba, entry.size);
        return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    };
    beforeAll(() => {
        fd = fs.openSync(romPath, 'r');
        const opened = openPsxDisc({
            name: 'disc.bin',
            size: fs.fstatSync(fd).size,
            read: (offset, length) => {
                const out = new Uint8Array(length);
                return out.subarray(0, fs.readSync(fd, out, 0, length, offset));
            },
        });
        guardNotNull(opened, 'FFT_ROM is no PlayStation disc');
        disc = opened;
    });
    afterAll(() => fs.closeSync(fd));

    it('FFT-25: the World Map waits at these places', () => {
        const v = file('WORLD/WLDCORE.BIN');
        const u16 = (at: number) => v.getUint16(at, true);
        const waits: Record<number, string> = {};
        for (const node of FFT_WORLD_NODES) {
            let list = SCRIPTS + (u16(SCRIPTS + node.nodeId * 2) & 0xfffe);
            for (let block = u16(list); block !== 0; list += 2, block = u16(list)) {
                let at = SCRIPTS + (block & 0xfffe);
                let story: number | undefined;
                let vars = 0;
                while (OPERANDS[u16(at)] !== undefined) {
                    if (u16(at) === VAR_EQUALS) {
                        vars++;
                        if (u16(at + 2) === STORY) story = u16(at + 4);
                    }
                    at += 2 + (OPERANDS[u16(at)] ?? 0) * 2;
                }
                /* one that asks for a side quest's flag as well isn't the story's */
                if (story === undefined || vars > 1 || ![LOAD_EVENT, CHOICE].includes(u16(at))) continue;
                expect(waits[story], `story value ${story}`).toBeUndefined();
                waits[story] = node.id;
            }
        }
        expect(waits).toEqual(WAITS_AT);
    });

    it('FFT-28: a script that puts a place on the map waits for that place’s own bit to be clear', () => {
        const v = file('WORLD/WLDCORE.BIN');
        const u16 = (at: number) => v.getUint16(at, true);
        const shown = new Set<number>();
        for (const node of FFT_WORLD_NODES) {
            let list = SCRIPTS + (u16(SCRIPTS + node.nodeId * 2) & 0xfffe);
            for (let block = u16(list); block !== 0; list += 2, block = u16(list)) {
                let at = SCRIPTS + (block & 0xfffe);
                const clear: number[] = [];
                while (OPERANDS[u16(at)] !== undefined) {
                    if (u16(at) === VAR_EQUALS && u16(at + 4) === 0) clear.push(u16(at + 2));
                    at += 2 + (OPERANDS[u16(at)] ?? 0) * 2;
                }
                if (u16(at) !== SHOW_PLACE) continue;
                expect(clear, `place ${u16(at + 2)}`).toContain(PLACE_VARS + u16(at + 2));
                shown.add(u16(at + 2));
            }
        }
        expect(shown.size).toBeGreaterThan(30);
        /* the variables from 0x80 are bits, the first the lowest of its byte */
        const FIRST_BIT_VAR = 0x80;
        expect(FFT_ADDR_WORLD_PLACES).toBe(FFT_ADDR_SCRIPT_VARS + FIRST_BIT_VAR * 4 + (PLACE_VARS - FIRST_BIT_VAR) / 8);
    });

    /* the game clears a variable, then adds: the pair, one after the other */
    const sets = (v: DataView, event: number, variable: number): number | undefined => {
        const start = event * EVENT_BYTES;
        /* an unused event has no text to end at */
        const end = Math.min(start + v.getUint32(start, true), start + EVENT_BYTES, v.byteLength);
        for (let at = start + 4; at + 8 <= end; at++) {
            if (v.getUint8(at) === ZERO_VARIABLE && v.getUint16(at + 1, true) === variable &&
                v.getUint8(at + 3) === ADD_IMMEDIATE && v.getUint16(at + 4, true) === variable)
                return v.getUint16(at + 6, true);
        }
        return undefined;
    };
    const sceneOf = (event: number): { place: string | null; units: number } => {
        const v = file('EVENT/ATTACK.OUT');
        for (let i = 0; i < SCENE_COUNT; i++) {
            const at = SCENES + i * SCENE_BYTES;
            if (v.getUint16(at, true) !== event) continue;
            return { place: fftLocationForBattleMap(v.getUint8(at + 2)), units: v.getUint16(at + 7, true) & 0x1ff };
        }
        throw new Error(`no scene plays event ${event}`);
    };

    it.each(MISSIONS)('FFT-25: %s: its own event sets the value it ticks at', (id, _before, after, event) => {
        expect(FFT_STORY_MILESTONES.find(m => m.id === id)?.minStoryProgress).toBe(after);
        expect(sets(file('EVENT/TEST.EVT'), event, STORY)).toBe(after);
    });

    it.each(Object.entries(STONE_EVENTS))('FFT-26: %s: its event hands it over, at that place', (id, { event, wonIn, place }) => {
        const stone = FFT_ZODIAC_STONES.find(s => s.id === id);
        guardNotNull(stone, id);
        expect(sets(file('EVENT/TEST.EVT'), event, STONE_VARS + stone.treasureIndex)).toBe(1);
        expect(sceneOf(wonIn ?? event).place).toBe(place);
    });

    it('FFT-26: Taurus and Scorpio leave the list below Orbonne, and Riovanes’ end gives them back', () => {
        const v = file('EVENT/TEST.EVT');
        for (const id of ['stone_taurus', 'stone_scorpio']) {
            const stone = FFT_ZODIAC_STONES.find(s => s.id === id);
            guardNotNull(stone, id);
            expect([0xf9, 0x12a].map(e => sets(v, e, STONE_VARS + stone.treasureIndex)), id).toEqual([0, 1]);
        }
    });

    it('FFT-26: Ragnarok is the spoils of the battle before the last, and Save the Queen comes with a unit at Limberry', () => {
        const v = file('BATTLE/ENTD4.ENT');
        const has = (event: number, armId: string, fields: readonly number[]): boolean => {
            const arm = FFT_LEGENDARY_ARMS.find(a => a.id === armId);
            guardNotNull(arm, armId);
            const list = (sceneOf(event).units - ENTD4_FIRST) * LIST_UNITS * UNIT_BYTES;
            return Array.from({ length: LIST_UNITS }, (_, u) => list + u * UNIT_BYTES).some(at =>
                fields.some(f => v.getUint8(at + f) === arm.itemId),
            );
        };
        /* 0x141 ends one battle and 0x142 begins the last, whose 0x145 leads to the ending */
        expect([0x141, 0x142].map(e => has(e, 'item_ragnarok', [UNIT_TROPHY]))).toEqual([true, false]);
        expect(sceneOf(0x141).place).toBe('murond-death-city');
        expect(sceneOf(0x142).units).toBe(sceneOf(0x145).units);
        expect(has(0x18f, 'item_save_the_queen', UNIT_EQUIPMENT)).toBe(true);
        expect(sceneOf(0x18f).place).toBe('limberry-castle');
    });
});
