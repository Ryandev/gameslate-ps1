import { Bytes, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import * as known from './addresses.js';
import { SrArchive } from './bigfile.js';
import { DISC, openDisc, wholeDisc } from './disc.fixtures.js';
import { SR_CATEGORIES, srFinds } from './finds.js';
import { layOutSrLevels } from './layout.js';
import { readSrLevel } from './level.js';
import { srPlaceOutputs } from './map.js';
import { upwardOf } from './spots.js';
import { SR_PLACES, srLevelNumber } from './places.js';

const [GP, FIRST_LOAD] = [28, 0x20];
const { SR_GLOBAL_POINTER: gp, SR_RAM: ram, SR_RAZIEL: raziel, SR_TRACKER: tracker, SR_UNITS: units } = known;

describe('Soul Reaver’s disc', () => {
    it.runIf(DISC)('SR-02: is the US release, whose program loads or keeps each value where it is read', () => {
        const disc = openDisc();
        expect(disc.buildId).toBe(known.SR_BUILD);
        const file = disc.findFile('SLUS_007.08');
        guardNotNull(file, 'no program');
        const program = new Bytes(disc.readRange(file.lba, file.size));
        /* every load and store the program makes from its own global pointer */
        const used = new Set<number>();
        for (let at = 0x800; at + 4 <= program.length; at += 4) {
            const word = program.readUInt32LE(at);
            if (word >>> 26 >= FIRST_LOAD && ((word >>> 21) & 31) === GP) used.add(gp + program.readInt16LE(at));
        }
        const { from, coils, pieces, health, abilities, glyph, glyphMost, plane } = raziel;
        const asked = {
            coils, pieces, health, abilities, glyph, glyphMost, plane,
        };
        const unused = [
            ...Object.entries(asked).filter(([, at]) => !used.has(ram.raziel + from + at)),
            ...Object.entries({ realm: tracker.realm, player: tracker.player, frames: tracker.frames, mode: tracker.mode, unit: tracker.unit }).filter(([, at]) => !used.has(ram.tracker + at)),
        ].map(([name]) => name);
        expect(unused).toEqual([]);
        expect(used.has(ram.raziel + from + 1)).toBe(false);
        expect(units.count * units.bytes).toBe(0x400);
    }, wholeDisc);

    it.runIf(DISC)('SR-04: every level of every place is there, says the number its name makes, and meets the ones beside it', () => {
        const archive = new SrArchive(openDisc());
        const seamed: string[] = [];
        for (const place of SR_PLACES) {
            const levels = place.levels.map(name => readSrLevel(archive.level(name)));
            expect(levels.map(l => l.name)).toEqual(place.levels);
            expect(levels.map(l => l.id)).toEqual(place.levels.map(srLevelNumber));
            const { placed, seams } = layOutSrLevels(levels);
            expect(placed).toHaveLength(levels.length);
            for (const seam of seams) seamed.push(`${place.id}: ${seam}`);
        }
        /* the one place where the game's world comes back elsewhere */
        expect(seamed).toEqual(['necropolis: out5 out9']);
    }, wholeDisc);

    it.runIf(DISC)('SR-14: each thing to find has a number of its own that the game keeps a mark for', () => {
        const archive = new SrArchive(openDisc());
        const pins = SR_PLACES.flatMap(place => srFinds(layOutSrLevels(place.levels.map(name => readSrLevel(archive.level(name)))).placed));
        const marks = pins.flatMap(p => (p.collectedBy ? [JSON.stringify(p.collectedBy)] : []));
        expect(marks.length).toBeGreaterThan(0);
        expect(new Set(marks).size).toBe(marks.length);
        expect(new Set(pins.map(p => p.category))).toEqual(new Set(Object.values(SR_CATEGORIES)));
    }, wholeDisc);

    it.runIf(DISC)('SR-05: every place has ground on both sides, and the two sides differ where the world shifts', () => {
        const archive = new SrArchive(openDisc());
        const still: string[] = [];
        for (const place of SR_PLACES) {
            const levels = place.levels.map(name => readSrLevel(archive.level(name)));
            for (const level of levels) {
                const [here, there] = [level.faces('material'), level.faces('spectral')];
                expect(here).toHaveLength(there.length);
                expect(here.some(f => upwardOf(f.corners) > 0.9)).toBe(true);
                if (JSON.stringify(here) === JSON.stringify(there)) still.push(level.name);
            }
            const plans = srPlaceOutputs(place, levels, name => archive.pictures(name)).flatMap(o => (o.kind === 'floorplan' ? [o.drawing] : []));
            expect(plans).toHaveLength(2);
            for (const { layers } of plans) expect(layers.length).toBeGreaterThan(2);
        }
        /* where the game begins there is one side only; and some passages are alike on both */
        expect(still).toContain('under1');
        expect(still.length).toBeLessThan(SR_PLACES.flatMap(p => p.levels).length / 2);
    }, wholeDisc);
});
