import { evaluate, guard } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { SR_EVENT, SR_MODE, SR_PLANE, SR_PLAYER, SR_RAM, SR_RAZIEL, SR_TRACKER } from './addresses.js';
import { seedSrConsole, SR_HIM, SR_SAVE } from './console.fixtures.js';
import { SR_ALL_GROUPS, SR_TRACKED, type SrEvidenceGroup } from './evidence.js';
import { srFoundWhen } from './finds.js';
import { SR_GATES, srBeen, srGateLit } from './marks.js';
import { srPack } from './pack.js';
import { SR_PLACES, srLevelNumber } from './places.js';
import { readSrRaw } from './raw.js';
import { srHealthOf, srSource, srState } from './source.js';

const [HIM, SAVE, LEVEL] = [SR_HIM, SR_SAVE, srLevelNumber('under2')];
const seed = seedSrConsole;
const stateOf = (psx: ReturnType<typeof seed>) => {
    const raw = readSrRaw(psx.memory);
    return raw && srState(raw, 1, SR_ALL_GROUPS);
};

describe('Soul Reaver as it runs', () => {
    it('SR-01: tells nothing until a run has shown it', () => {
        const raw = readSrRaw(seed().memory);
        expect(raw).not.toBeNull();
        expect([...SR_TRACKED]).toEqual([...SR_ALL_GROUPS]);
        expect(raw && srState(raw, 1, new Set())).toBeNull();
        /* the three runs have shown them all */
        expect(raw && srState(raw, 1)).toEqual(raw && srState(raw, 1, SR_ALL_GROUPS));
        /* a group that is off is left out */
        const shown = raw && srState(raw, 1, new Set<SrEvidenceGroup>(['place', 'position']));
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
