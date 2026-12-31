import { evaluate, guard } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { SR_EVENT, SR_GATE_LIT, SR_MODE, SR_PLANE, SR_PLAYER, SR_RAM, SR_RAZIEL, SR_SAVED, SR_TRACKER, SR_UNITS } from './addresses.js';
import { SR_ALL_GROUPS, SR_TRACKED } from './evidence.js';
import { srFoundWhen } from './finds.js';
import { SR_GATES, SR_ROOMS, srBeen, srGateLit } from './marks.js';
import { srPack } from './pack.js';
import { SR_PLACES, srLevelNumber } from './places.js';
import { readSrRaw } from './raw.js';
import { srHealthOf, srSource, srState } from './source.js';

/* A console with made-up values in it. The level he is in is the second loaded, and has been moved. */
const [HIM, FILE, TERRAIN, TREE, OTHER, SAVE] = [0x80150000, 0x80160000, 0x80161000, 0x80162000, 0x80170000, 0x80180000];
const LEVEL = srLevelNumber('under2');
function seed(plane: number = SR_PLANE.material) {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    const raziel = (at: number, size: 2 | 4, value: number): void => write(SR_RAM.raziel + SR_RAZIEL.from + at, size, value);
    writeU32(SR_RAM.tracker + SR_TRACKER.frames, 500);
    writeU32(SR_RAM.tracker + SR_TRACKER.player, HIM);
    write(SR_RAM.tracker + SR_TRACKER.mode, 2, SR_MODE.playing);
    writeU32(SR_RAM.tracker + SR_TRACKER.unit, 99);
    /* the save in memory: a block of another kind, 12 bytes long and with marks of its own, then the marks */
    writeU32(SR_RAM.saved, SAVE);
    writeU32(SR_RAM.saved + 4, SAVE + 12 + 844 + 4 * 16);
    [[0, 6], [1, 3], [2 + 5, 0xff], [12, SR_SAVED.gone], [13, 211], [12 + 2 + 200, 0b100]].forEach(([at = 0, value = 0]) => write(SAVE + at, 1, value));
    /* what happened in four levels: a gate that is lit, a pit, one the game lists with nothing in it, and one it lists from the start */
    const event = (i: number, level: string, number: number, five: readonly number[]): void => {
        const at = SAVE + 12 + 844 + 16 * i;
        const isWide = five.some(value => value > 127);
        [[0, isWide ? SR_EVENT.wide : SR_EVENT.small], [1, 4]].forEach(([to = 0, value = 0]) => write(at + to, 1, value));
        write(at + SR_EVENT.level, 2, srLevelNumber(level) & 0xffff);
        write(at + SR_EVENT.number, isWide ? 2 : 1, number);
        five.forEach((value, n) => (isWide ? write(at + SR_EVENT.wideValues + 2 * n, 2, value) : write(at + SR_EVENT.smallValues + n, 1, value)));
    };
    event(0, 'hubb4', SR_GATE_LIT.event, [SR_GATE_LIT.value, 0, 0, 0, 0]);
    event(1, SR_ROOMS.pit, 3, [0, 0, 900, 0, 0]);
    event(2, 'oracle1', SR_GATE_LIT.event, [0, 0, 0, 0, 0]);
    event(3, 'out1', 1, [1, 0, 0, 0, 0]);
    const unit = (i: number, id: number, used: number, level: number): void => {
        writeU32(SR_RAM.units + i * SR_UNITS.bytes, id >>> 0);
        write(SR_RAM.units + i * SR_UNITS.bytes + SR_UNITS.used, 2, used);
        writeU32(SR_RAM.units + i * SR_UNITS.bytes + SR_UNITS.level, level);
    };
    /* one still being loaded has the same number, and nothing behind it */
    unit(0, LEVEL, 1, OTHER);
    unit(3, LEVEL, SR_UNITS.loaded, FILE);
    writeU32(FILE, TERRAIN);
    writeU32(TERRAIN + 0x48, TREE);
    [100, 200, 300].forEach((n, i) => write(TREE + 0xc + 2 * i, 2, n));
    writeU32(HIM + SR_PLAYER.unit, LEVEL >>> 0);
    [1100, 1250, 1330].forEach((n, i) => write(HIM + SR_PLAYER.position + 2 * i, 2, n));
    write(HIM + SR_PLAYER.turn, 2, 512);
    raziel(SR_RAZIEL.coils, 2, 2);
    raziel(SR_RAZIEL.pieces, 2, 6);
    raziel(SR_RAZIEL.health, 4, plane === SR_PLANE.material ? 250_000 : 60_000);
    raziel(SR_RAZIEL.abilities, 4, 0x0104_0009);
    raziel(SR_RAZIEL.glyph, 2, 3);
    raziel(SR_RAZIEL.glyphMost, 2, 8);
    raziel(SR_RAZIEL.plane, 4, plane);
    return psx;
}
const stateOf = (psx: ReturnType<typeof seed>) => {
    const raw = readSrRaw(psx.memory);
    return raw && srState(raw, 1, SR_ALL_GROUPS);
};

describe('Soul Reaver as it runs', () => {
    it('SR-01: tells nothing until a run has shown it', () => {
        const raw = readSrRaw(seed().memory);
        expect(raw).not.toBeNull();
        expect([...SR_TRACKED]).toEqual(['place', 'position']);
        expect(raw && srState(raw, 1, new Set())).toBeNull();
        const shown = raw && srState(raw, 1);
        expect(shown?.position).not.toBeNull();
        expect([shown?.counters, shown?.flagSets]).toEqual([{ level: LEVEL }, {}]);
        expect([...srSource.supportedBuildIds.keys()]).toEqual(['SLUS-00708.3773b4d3']);
    });

    it('SR-02: he is where he is in his own level, however far the game has moved it', () => {
        const state = stateOf(seed());
        expect(state?.locationId).toBe('underworld');
        expect(state?.position).toEqual({ x: 5, y: 5.15, z: -5.25, headingDeg: 135, roomId: LEVEL * 2 });
        expect(stateOf(seed(SR_PLANE.spectral))?.position?.roomId).toBe(LEVEL * 2 + 1);
    });

    it('SR-07: his health is what the spiral shows: the coil that holds him in the material realm isn’t counted', () => {
        expect(stateOf(seed())?.counters).toEqual({ level: LEVEL, health: 150, healthMax: 200, healthCoils: 2, healthPieces: 6, glyph: 3, glyphMax: 8, powers: 2, glyphs: 1, glyphUpgrades: 0, gatesLit: 1 });
        expect(stateOf(seed(SR_PLANE.spectral))?.counters).toMatchObject({ health: 60, healthMax: 100 });
        expect(srHealthOf({ health: 99_000, coils: 1, isSpectral: false }).health).toBe(0);
        expect(stateOf(seed())?.flagSets).toMatchObject({ abilities: [9, 0, 4, 1] });
    });

    it('SR-08: a read that fails, or a value the game doesn’t have, gives no state at all', () => {
        const { memory } = seed();
        const { reads, survivors } = readsThatDontAbort(memory, m => readSrRaw(m));
        expect(reads.length).toBeGreaterThanOrEqual(8);
        expect(survivors).toEqual([]);
        for (const [at, size, value] of [[SR_RAM.tracker + SR_TRACKER.mode, 2, 9], [SR_RAM.tracker + SR_TRACKER.player, 4, 0x1234], [SR_RAM.raziel + SR_RAZIEL.from + SR_RAZIEL.plane, 4, 3], [SR_RAM.raziel + SR_RAZIEL.from, 2, 5], [HIM + SR_PLAYER.unit, 4, 12345]] as const) {
            const psx = seed();
            psx.write(at, size, value);
            expect(readSrRaw(psx.memory)).toBeNull();
        }
    });

    it('SR-14: what he has found is the game’s own mark, by the number of the thing', () => {
        const state = stateOf(seed());
        guard(state !== null, 'a state');
        expect([1601, 1602, 1603, 42].map(number => evaluate(srFoundWhen(number), state))).toEqual(['unmet', 'met', 'unmet', 'unmet']);
        const lost = seed();
        lost.write(SAVE + 12, 1, 9);
        expect(readSrRaw(lost.memory)).toBeNull();
        const endless = seed();
        endless.write(SAVE + 1, 1, 0);
        expect(readSrRaw(endless.memory)).toBeNull();
    });

    it('SR-16: a gate is lit, and a place was visited, when the save says so of its level, or he is in it now', () => {
        const state = stateOf(seed());
        guard(state !== null, 'a state');
        expect(SR_GATES.filter(({ level }) => evaluate(srGateLit(level), state) === 'met').map(g => g.level)).toEqual(['hubb4']);
        expect(SR_PLACES.filter(({ id }) => evaluate(srBeen(id), state) === 'met').map(p => p.id)).toEqual(['underworld', 'lair', 'canyon']);
        expect((['pit', 'throne'] as const).map(room => evaluate(srBeen(room), state))).toEqual(['met', 'unmet']);
        /* another event of a gate's level isn't its gate */
        const other = seed();
        other.write(SAVE + 12 + 844 + SR_EVENT.number, 1, 2);
        expect(stateOf(other)?.counters?.gatesLit).toBe(0);
        /* and a block that runs over the save's end is no save */
        const over = seed();
        over.write(SAVE + 12 + 844 + 48 + 1, 1, 5);
        expect(readSrRaw(over.memory)).toBeNull();
    });

    it('SR-20: before a game is begun it is the title, and nothing is told of him', () => {
        const psx = seed();
        psx.write(SR_RAM.tracker + SR_TRACKER.player, 4, 0);
        const state = stateOf(psx);
        expect(state).toEqual({ phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: 'elsewhere', position: null, objectives: {}, flags: {} });
        expect(state && [srPack.ui?.statusStrip?.(state), srPack.describeState?.(state)]).toEqual([null, []]);
    });

    it('SR-12: says whether he is played, in a menu or paused', () => {
        const phaseIn = (mode: number) => {
            const psx = seed();
            psx.write(SR_RAM.tracker + SR_TRACKER.mode, 2, mode);
            return stateOf(psx)?.phase;
        };
        expect([SR_MODE.playing, SR_MODE.menu, SR_MODE.paused, 3].map(phaseIn)).toEqual(['in_stage', 'menu', 'paused', undefined]);
    });

    it('SR-07: says when his health is low, and which side he is on', () => {
        const strip = (psx: ReturnType<typeof seed>) => { const state = stateOf(psx); return state && srPack.ui?.statusStrip?.(state); };
        expect(strip(seed())).toMatchObject({ label: 'Underworld', detail: 'Material realm', tone: 'normal' });
        const hurt = seed(SR_PLANE.spectral);
        hurt.write(SR_RAM.raziel + SR_RAZIEL.from + SR_RAZIEL.health, 4, 20_000);
        expect(strip(hurt)).toMatchObject({ detail: 'Spectral realm', tone: 'warning' });
    });
});
