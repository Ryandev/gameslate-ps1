import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAG, SOTN_CASTLE_FLAGS_BYTES, SOTN_NAME_CARD_FLAG } from './addresses.js';
import { evaluate, getCounterView, packViewsFor, type GameState } from '@gameslate/sdk';
import { sotnPack } from './pack.js';
import { castleFlagsToState, placeReachedWhen, roomsToTenthsOfPercent, SOTN_MAP_COVERAGE_COUNTER } from './story.js';
import { timeAttackToClock } from './views.js';

describe('SOTN-01: the castle flags the story reads', () => {
    it.each(Object.entries(SOTN_CASTLE_FLAG))('%s reads its own byte', (name, index) => {
        const bytes = new Uint8Array(SOTN_CASTLE_FLAGS_BYTES);
        expect(castleFlagsToState(bytes)[name]).toBe(false);
        bytes[index] = 1;
        const flags = castleFlagsToState(bytes);
        expect(flags[name]).toBe(true);
        /* no other story flag shares the byte */
        const others = Object.keys(SOTN_CASTLE_FLAG).filter(n => n !== name && flags[n]);
        expect(others).toEqual([]);
    });

    it.each(Object.entries(SOTN_NAME_CARD_FLAG))('a name card seen in %s sets seen_%s', (zone, index) => {
        const bytes = new Uint8Array(SOTN_CASTLE_FLAGS_BYTES);
        bytes[index] = 1;
        expect(castleFlagsToState(bytes)[`seen_${zone}`]).toBe(true);
    });

    it('takes any non-zero byte as set (the game tests flags for non-zero)', () => {
        const bytes = new Uint8Array(SOTN_CASTLE_FLAGS_BYTES);
        bytes[SOTN_CASTLE_FLAG.invertedCastleUnlocked] = 0x80;
        expect(castleFlagsToState(bytes).invertedCastleUnlocked).toBe(true);
    });

    it('throws on a short read rather than calling the missing flags unset', () => {
        expect(() => castleFlagsToState(new Uint8Array(0x10))).toThrow(RangeError);
    });
});

describe('SOTN-03: the Castle Entrance is reached with the first room of the castle', () => {
    it.each([
        [0, 'unmet'],
        [1, 'met'],
    ])('with %i rooms explored: %s, whatever its name card says', (roomsExplored, expected) => {
        const reached = placeReachedWhen('castle-entrance');
        if (!reached) throw new Error('named from the start');
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: { 'seen_castle-entrance': false },
            counters: { roomsExplored },
        };
        expect(evaluate(reached, state)).toBe(expected);
    });
});

describe('SOTN-06: the percentage as the game shows it', () => {
    const shown = (rooms: number): string | undefined => {
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: {},
            counters: { [SOTN_MAP_COVERAGE_COUNTER.id]: roomsToTenthsOfPercent(rooms) },
        };
        /* the counter the pack ships, not the constant it was built from */
        const counter = sotnPack.catalogue.counters.find(c => c.id === SOTN_MAP_COVERAGE_COUNTER.id);
        if (!counter) throw new Error('no coverage counter in the catalogue');
        return getCounterView(counter, state)?.text;
    };

    /* truncated to tenths as the file screen does: 30 rooms are 3.18%, shown 3.1%, not 3.2% */
    it.each([
        [0, '0.0%'],
        [30, '3.1%'],
        [471, '50.0%'],
        [941, '99.8%'],
        [942, '100.0%'],
        [1890, '200.6%'],
    ])('%i rooms show %s', (rooms, text) => {
        expect(shown(rooms)).toBe(text);
    });

    it('reads the same in the status strip and the AI facts', () => {
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'alchemy-laboratory',
            position: null,
            inventory: [],
            objectives: {},
            flags: { invertedCastleUnlocked: false },
            counters: { roomsExplored: 30, roomsTotal: 942, [SOTN_MAP_COVERAGE_COUNTER.id]: roomsToTenthsOfPercent(30) },
        };
        const views = packViewsFor(sotnPack, state);
        expect(views.statusStrip?.right).toContain('3.1%');
        expect(views.facts.join('\n')).toContain('30 of 942 rooms explored (3.1%)');
    });
});

describe('SOTN-08: time-attack records as a clock', () => {
    it.each([
        [142, '0:01:42'],
        [10_203, '1:02:03'],
        [125_959, '12:59:59'],
    ])('%i reads %s', (record, clock) => {
        expect(timeAttackToClock(record)).toBe(clock);
    });

    it('throws on a record that is no clock', () => {
        expect(() => timeAttackToClock(170)).toThrow(RangeError);
    });
});
