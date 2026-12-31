import { Bytes, guardNotNull, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import * as known from './addresses.js';
import { SrArchive } from './bigfile.js';
import { DISC, openDisc, wholeDisc } from './disc.fixtures.js';
import { srFinds } from './finds.js';
import { layOutSrLevels } from './layout.js';
import { readSrLevel } from './level.js';
import { srPlaceOutputs } from './map.js';
import { upwardOf } from './spots.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { srPack } from './pack.js';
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
        /* where the game's world comes back elsewhere */
        expect(seamed.sort()).toEqual([
            'abbey: aluka19 aluka20', 'abbey: aluka20 aluka22', 'abbey: aluka28 aluka4', 'abbey: aluka34 aluka41', 'cathedral: cathy13 cathy18',
            'cathedral: cathy51 cathy8', 'citadel: tower3 tower4', 'far-caves: oracle3 oracle6', 'forge: fire5 fire9', 'necropolis: out5 out9',
            'ruined-city: stone5 stone6', 'ruins: nighta11 nighta4', 'ruins: nighta4 nighta6', 'tomb: conect1 tomb1', 'tunnels: pisaira1 pisairb1',
        ]);
    }, wholeDisc);

    it.runIf(DISC)('SR-14: each thing to find has a number of its own that the game keeps a mark for', () => {
        const archive = new SrArchive(openDisc());
        const pins = SR_PLACES.flatMap(place => srFinds(layOutSrLevels(place.levels.map(name => readSrLevel(archive.level(name)))).placed));
        const marks = pins.flatMap(p => (p.collectedBy ? [JSON.stringify(p.collectedBy)] : []));
        /* as many as the guides count (README) */
        expect(Object.values(PIN_CATEGORIES).map(c => pins.filter(p => p.category === c).length)).toEqual([15, 5, 14]);
        expect(new Set(marks).size).toBe(marks.length);
    }, wholeDisc);

    it.runIf(DISC)('SR-18: each entry of a list is on the Map of the place it names, ticked by the same mark, and none is left out', () => {
        const archive = new SrArchive(openDisc());
        const onMap = SR_PLACES.flatMap(place => srFinds(layOutSrLevels(place.levels.map(name => readSrLevel(archive.level(name)))).placed).map(pin => ({ ...pin, place: place.id })));
        const pinned = srPack.catalogue.collectibles.flatMap(({ entries = [] }) => entries).filter(e => e.pinId !== undefined);
        expect(pinned.map(e => e.pinId).sort()).toEqual(onMap.map(p => p.id).sort());
        const wrong = pinned.filter(entry => !onMap.some(pin => {
            const isSame = pin.id === entry.pinId && pin.place === entry.locationId;
            return isSame && (pin.collectedBy === undefined || JSON.stringify(pin.collectedBy) === JSON.stringify(entry.collectedBy));
        }));
        expect(wrong.map(e => e.id)).toEqual([]);
        const stepPins = (srPack.catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps).filter(s => s.pinId !== undefined);
        expect(stepPins.filter(s => !onMap.some(p => p.id === s.pinId && p.place === s.locationId)).map(s => s.id)).toEqual([]);
    }, wholeDisc);

    it.runIf(DISC)('SR-15: the app takes every drawing of every place', () => {
        const archive = new SrArchive(openDisc());
        const refused = SR_PLACES.flatMap(place => srPlaceOutputs(place, place.levels.map(name => readSrLevel(archive.level(name))), name => archive.pictures(name))
            .flatMap(o => (isValidAssetOutput(o) ? [] : [`${place.id}: ${o.kind}`])));
        expect(refused).toEqual([]);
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
