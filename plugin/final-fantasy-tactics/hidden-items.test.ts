import fs from 'node:fs';
import path from 'node:path';
import {
    evaluate,
    isPinCollected,
    spoilerView,
    type GameState,
    type MapLandmark,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    FFT_ADDR_ITEM_LOCATION_FLAGS,
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_SCRIPT_MAP_ID,
    FFT_ITEM_TABLE_COUNT,
    FFT_US_BUILD,
} from './addresses.js';
import {
    FFT_BATTLE_MAP_COUNT,
    fftHiddenItemFound,
    fftHiddenItemPins,
    parseFftHiddenItems,
    readFftHiddenItems,
    readFftItemNames,
} from './hidden-items.js';
import { FFT_LEGENDARY_ARMS } from './items.js';
import { buildFftBattleLocationMap } from './map.js';
import { seedFftBattleConsole } from './source.fixtures.js';
import { fftSource } from './source.js';
import { parseFftTacticalGrid, readFftBattleMapTitles, type FftTacticalGrid } from './terrain.js';

/* Hand-made: four tiles, their flags, and items 1 to 5 of the names below */
const NAMES = ['', 'Sword', 'Potion', 'Shield', 'Ether', 'Robe'];
type Entry = readonly [tile: number, flags: number, rare: number, common: number];
const record = (...entries: readonly Entry[]) => Uint8Array.from(entries.flat());
const FOUR = record([0x35, 0x10, 1, 2], [0xa0, 0x04, 3, 3], [0x07, 0x20, 4, 2], [0x11, 0x11, 5, 2]);

function pinAt(pins: readonly MapLandmark[], i: number): MapLandmark {
    const pin = pins[i];
    if (!pin) throw new Error(`no pin ${i}`);
    return pin;
}

function battleWithFound(bytes: Readonly<Record<number, number>>): GameState {
    const psx = seedFftBattleConsole();
    for (const [i, v] of Object.entries(bytes)) {
        psx.write(FFT_ADDR_ITEM_LOCATION_FLAGS + Number(i), 1, v);
    }
    const state = fftSource.createSession(psx.memory)?.poll();
    if (!state) throw new Error('expected a state');
    return state;
}

describe('hidden items on the battlefields', () => {
    it('FFT-11: reads a tile, its items and its trap, and skips a tile with nothing buried', () => {
        expect(parseFftHiddenItems(FOUR)).toEqual([
            { index: 0, x: 3, y: 5, rareItemId: 1, commonItemId: 2, trap: null },
            { index: 1, x: 10, y: 0, rareItemId: 3, commonItemId: 3, trap: 'Sleeping Gas' },
            { index: 3, x: 1, y: 1, rareItemId: 5, commonItemId: 2, trap: null },
        ]);
    });

    it.each([
        [0x01, 'Degenerator'],
        [0x02, 'Deathtrap'],
        [0x03, 'Degenerator'],
        [0x04, 'Sleeping Gas'],
        [0x08, 'Steel Needle'],
        [0x00, null],
        [0x18, null],
    ])('FFT-11: trap flags %i are %s', (flags, trap) => {
        const [first] = parseFftHiddenItems(
            record([0x35, flags, 1, 2], [0, 0x10, 1, 2], [1, 0x10, 1, 2], [2, 0x10, 1, 2]),
        );
        expect(first?.trap).toBe(trap);
    });

    it('FFT-11: on a tile named twice only the first counts, and an unused entry is no pin', () => {
        const indexes = (...entries: readonly Entry[]) =>
            parseFftHiddenItems(record(...entries)).map(i => i.index);
        const same: Entry = [0x35, 0x10, 1, 2];
        expect(indexes(same, same, [0x36, 0x10, 1, 2], same)).toEqual([0, 2]);
        /* The game stops at the first even when it holds nothing */
        expect(indexes([0x35, 0x30, 1, 2], same, same, same)).toEqual([]);
        /* One entry four times over is padding, not an item */
        expect(indexes(same, same, same, same)).toEqual([]);
        /* The upper level of a tile is another tile */
        expect(indexes(same, [0x35, 0x90, 1, 2], same, same)).toEqual([0, 1]);
        const unused: Entry = [0, 0x10, 0, 0];
        expect(indexes(unused, [1, 0x10, 0, 2], [2, 0x10, 0, 0], unused)).toEqual([1]);
        expect(() => parseFftHiddenItems(FOUR.subarray(0, 14))).toThrow(/truncated at entry 3/);
    });

    it('FFT-11: a pin is on the tile the units use, and its context says what is there', () => {
        const pins = fftHiddenItemPins(85, parseFftHiddenItems(FOUR), NAMES);
        expect(pins.map(p => p.id)).toEqual(['m85_hidden_0', 'm85_hidden_1', 'm85_hidden_3']);
        expect(pinAt(pins, 0)).toMatchObject({ label: 'Hidden item', world: [350, 0, 550] });
        expect(pins.map(p => p.context)).toEqual([
            "Holds Sword (likelier the lower the unit's Brave) or Potion, once, for a unit with Move-Find Item that ends its move here.",
            'Holds Shield, once, for a unit with Move-Find Item that ends its move here. The Sleeping Gas trap goes off for any other unit, and for every unit once the item is found.',
            "Holds Robe (likelier the lower the unit's Brave) or Potion, once, for a unit with Move-Find Item that ends its move here.",
        ]);
        /* An arm the pack names itself keeps that name: the disc calls both Javelins the same */
        const javelin: Entry = [0x35, 0x10, 106, 2];
        const [arm] = fftHiddenItemPins(85, parseFftHiddenItems(record(javelin, [0, 0x20, 0, 0], [0, 0x20, 0, 0], [0, 0x20, 0, 0])), NAMES);
        expect(arm?.context).toContain('Holds Javelin II (');
        expect(() => fftHiddenItemPins(85, parseFftHiddenItems(FOUR), ['', 'Sword'])).toThrow(
            /names no item/,
        );
    });

    it('FFT-11: each battlefield gets its own pins and no other', () => {
        const grid = (mapId: number): FftTacticalGrid => ({
            mapId,
            title: `Field ${mapId}`,
            width: 12,
            depth: 12,
            tiles: [{ x: 0, y: 0, height: 0, kind: 'low', floors: [] }],
        });
        const pins = new Map([[7, fftHiddenItemPins(7, parseFftHiddenItems(FOUR), NAMES)]]);
        const { location } = buildFftBattleLocationMap(
            { id: 'x', name: 'X' },
            [grid(6), grid(7)],
            pins,
        );
        const ids = location.map?.layers.map(l =>
            l.landmarks.filter(lm => lm.kind !== 'calibration').map(lm => lm.id),
        );
        expect(ids).toEqual([[], ['m7_hidden_0', 'm7_hidden_1', 'm7_hidden_3']]);
    });

    it('FFT-12: a pin names nothing buried until it is found, or the level is Everything', () => {
        const pin = pinAt(fftHiddenItemPins(56, parseFftHiddenItems(FOUR), NAMES), 0);
        for (const name of NAMES.slice(1)) expect(pin.label).not.toContain(name);

        const views = (state: GameState) => {
            const found = isPinCollected(pin, [], state) ? 'met' : 'unmet';
            const reveal = pin.contextRevealWhen;
            const safe = reveal && evaluate(reveal, state);
            return (['found', 'left', 'all'] as const).map(level => ({
                pin: spoilerView(level, { found, kind: 'title' }),
                context: spoilerView(level, { found, safe, kind: 'title' }),
            }));
        };
        const [onlyFound, whatsLeft, everything] = views(battleWithFound({}));
        expect(onlyFound).toEqual({ pin: 'withheld', context: 'withheld' });
        expect(whatsLeft).toEqual({ pin: 'shown', context: 'masked' });
        expect(everything).toEqual({ pin: 'shown', context: 'shown' });
        for (const view of views(battleWithFound({ 28: 0x80 }))) {
            expect(view).toEqual({ pin: 'shown', context: 'shown' });
        }
    });

    it("FFT-13: the save's own bit ticks a pin: a byte for two battlefields, the even one first", () => {
        const found = (state: GameState) =>
            [56, 57, 58].flatMap(mapId =>
                [0, 1, 2, 3]
                    .filter(i => evaluate(fftHiddenItemFound(mapId, i), state) === 'met')
                    .map(i => `${mapId}.${i}`),
            );
        expect(found(battleWithFound({}))).toEqual([]);
        expect(found(battleWithFound({ 28: 0x20 }))).toEqual(['56.2']);
        expect(found(battleWithFound({ 28: 0x81 }))).toEqual(['56.0', '57.3']);
        expect(found(battleWithFound({ 29: 0x40 }))).toEqual(['58.1']);
        /* The last battlefield's last bit is inside the bytes read */
        const last = fftHiddenItemFound(FFT_BATTLE_MAP_COUNT, 3);
        expect(evaluate(last, battleWithFound({ 59: 0x01 }))).toBe('met');
        expect(evaluate(last, battleWithFound({}))).toBe('unmet');
        /* With no save read (the title) it is unknown, never "not found" */
        const { flagSets: _none, ...unread } = battleWithFound({});
        expect(evaluate(last, unread)).toBe('unknown');
    });

    it.each([56, 57])('FFT-12, FFT-13: on map %i each bit ticks and opens its own pin alone', mapId => {
        const pins = fftHiddenItemPins(mapId, parseFftHiddenItems(FOUR), NAMES);
        for (const index of [0, 1, 3]) {
            const state = battleWithFound({ 28: 0x80 >> ((mapId - 56) * 4 + index) });
            const own = [`m${mapId}_hidden_${index}`];
            expect(pins.filter(p => isPinCollected(p, [], state)).map(p => p.id)).toEqual(own);
            expect(
                pins
                    .filter(p => p.contextRevealWhen && evaluate(p.contextRevealWhen, state) === 'met')
                    .map(p => p.id),
            ).toEqual(own);
        }
    });

    /* The recipe's runs (verify/final-fantasy-tactics-move-find.steps): in each the game itself
       finds one item, on the tile its unit moved to. Every expectation is read from the snapshot. */
    const findRuns = process.env.FFT_FIND_SNAPSHOTS?.split(':') ?? [];
    it.skipIf(findRuns.length === 0)(
        'FFT-13: across a real find, no pin is ticked until the stock grows, then only the one stood on',
        () => {
            const CURRENT_TILES = 0x80193910; // g_move_find_current_map_data
            const halves = new Set<number>();
            for (const run of findRuns) {
                const seen: Array<{ stock: number; ticked: string[]; stoodOn: string[] }> = [];
                for (const frame of fs.readdirSync(run).sort()) {
                    const file = path.join(run, frame, 'ram.bin');
                    if (!fs.existsSync(file)) continue;
                    const psx = consolePsx(FFT_US_BUILD);
                    psx.ram.set(fs.readFileSync(file));
                    const state = fftSource.createSession(psx.memory)?.poll();
                    if (!state) throw new Error(`${frame} decodes to nothing`);
                    if (!state.position || !state.flagSets) continue;
                    const { x, z } = state.position;
                    const at = (address: number, length: number) =>
                        psx.ram.subarray(address & 0x1fffff, (address & 0x1fffff) + length);
                    const mapId = at(FFT_ADDR_SCRIPT_MAP_ID, 1)[0] ?? 0;
                    const pins = fftHiddenItemPins(
                        mapId,
                        parseFftHiddenItems(at(CURRENT_TILES, 16)),
                        Array.from({ length: FFT_ITEM_TABLE_COUNT }, (_, i) => `item ${i}`),
                    );
                    seen.push({
                        stock: at(FFT_ADDR_ITEM_QUANTITIES, FFT_ITEM_TABLE_COUNT).reduce(
                            (sum, n) => sum + n,
                            0,
                        ),
                        ticked: pins.filter(p => isPinCollected(p, [], state)).map(p => p.id),
                        stoodOn: pins
                            .filter(p => p.world[0] === x && p.world[2] === z)
                            .map(p => p.id),
                    });
                }
                const last = seen.at(-1);
                halves.add(Number(last?.ticked[0]?.match(/\d+/)?.[0]) & 1);
                const found = seen.findIndex(s => s.ticked.length > 0);
                expect(found, 'the run finds an item').toBeGreaterThan(0);
                expect(last?.ticked).toHaveLength(1);
                expect(last?.ticked).toEqual(last?.stoodOn);
                const stockBefore = seen[found - 1]?.stock ?? NaN;
                for (const s of seen.slice(found)) {
                    expect(s.ticked).toEqual(last?.ticked);
                    expect(s.stock).toBe(stockBefore + 1);
                }
            }
            expect(halves, 'an even and an odd battlefield').toEqual(new Set([0, 1]));
        },
        120_000,
    );

    const romPath = process.env.FFT_ROM;
    it.skipIf(!romPath)(
        'FFT-11: on the disc, every hidden item is on its battlefield',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'FFT.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset, length) {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('FFT_ROM is not a PlayStation disc');
                const names = readFftItemNames(disc);
                /* The names are in the item ids' order: the pack's own arms say so (the game
                   calls its second Javelin and Escutcheon by the first's name) */
                for (const arm of FFT_LEGENDARY_ARMS) {
                    expect(names[arm.itemId], arm.id).toBe(arm.label.replace(/ II$/, ''));
                }
                const titles = readFftBattleMapTitles(disc);
                let pinned = 0;
                for (const [mapId, items] of readFftHiddenItems(disc)) {
                    const grid = parseFftTacticalGrid(disc, mapId, titles);
                    for (const pin of fftHiddenItemPins(mapId, items, names)) {
                        const [x, , z] = pin.world;
                        expect(x, pin.id).toBeLessThan(grid.width * 100);
                        expect(z, pin.id).toBeLessThan(grid.depth * 100);
                        pinned++;
                    }
                }
                expect(pinned).toBeGreaterThan(0);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
