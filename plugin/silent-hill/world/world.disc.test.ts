import { guardNotNull, isValidAssetOutput, meshProblem } from '@gameslate/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONSTANTS } from '../decomp-addresses.js';
import { readShMaps } from '../map-tables.js';
import type { ShMaps } from '../map-sheets.js';
import { SH_PLACED_MAPS } from '../places.js';
import { openedDisc } from '../disc.fixtures.js';
import { shSheetsOf } from '../sheet-numbers.js';
import { openShWorld, shSquareId, type ShWorld } from './block-sets.js';
import { shPlaced, shPlacer, shSquareOf } from './placing.js';
import { shDrawnWorld } from './world-map.js';
import { SH_SHARED_WORLDS, shMapsOf, shTogether } from './worlds.js';

/* The player's own disc: every square of every map is read, and the rooms the game's numbers put together meet at their doors. */
const file = process.env.SH_ROM;
const SWEEP_MS = 600_000;
/** The two sides of a door are a step or two apart. A stair's are further, and say nothing of where a room lies. */
const AT_DOOR_M = 2.5;

describe.runIf(file)('Silent Hill’s world on a disc', () => {
    let world: ShWorld;
    let maps: ShMaps;
    beforeAll(() => {
        guardNotNull(file, 'SH_ROM is set');
        const disc = openedDisc(file);
        world = openShWorld(disc);
        maps = readShMaps(disc, SH_PLACED_MAPS);
    });

    it('SH1-27: reads every square of every map, and has each piece of its own they place', () => {
        const sets = new Map(SH_PLACED_MAPS.map(map => [world.setOf(map).name, world.setOf(map)]));
        const without: string[] = [];
        let [squares, faces, left] = [0, 0, 0];
        for (const set of sets.values()) {
            const shared = set.shared();
            for (const square of set.squares) {
                const block = set.block(square);
                squares++;
                for (const { name, isShared } of block.placed) {
                    const model = (isShared ? shared : block.pieces)?.models.get(name);
                    if (!model && isShared) left++;
                    else if (!model) without.push(`${set.name} ${square.x}:${square.z} ${name}`);
                    else faces += model.reduce((all, part) => all + part.seeThrough.length, 0);
                }
            }
        }
        expect(squares).toBeGreaterThan(0);
        expect(faces).toBeGreaterThan(squares);
        expect(without).toEqual([]);
        /* the disc has a few names left over from pieces its shared files no longer have */
        expect(left / faces).toBeLessThan(0.001);
    }, SWEEP_MS);

    it('SH1-28: makes one place only of maps with the same squares', () => {
        for (const { places } of SH_SHARED_WORLDS) {
            const names = SH_PLACED_MAPS.filter(map => shTogether(map).some(m => places.some(p => p === m.place))).map(map => world.setOf(map).name);
            expect(new Set(names).size, places.join()).toBe(1);
        }
    });

    it.each([
        ['the streets', CONSTANTS.MapIdx_MAP2_S00],
        ['the school', CONSTANTS.MapIdx_MAP1_S00],
        ['the changed school', CONSTANTS.MapIdx_MAP1_S02],
    ])('SH1-28: has the two sides of %s’s doors at one spot', (_, map) => {
        const events = maps.get(map) ?? [];
        const at = shPlacer(world.program, { map, together: shTogether(map).map(m => m.map), events });
        const gaps = events.flatMap(event => {
            if (event.state !== CONSTANTS.SysState_LoadRoom || !event.at || !event.to) return [];
            const [from, into] = [at(shSquareOf(event.at)), at(shSquareOf(event.to))];
            if (!from || !into) return [];
            const [a, b] = [shPlaced(from, event.at), shPlaced(into, event.to)];
            return [Math.hypot(a.x - b.x, a.z - b.z)];
        });
        expect(gaps.length).toBeGreaterThan(0);
        expect(gaps.filter(gap => gap > AT_DOOR_M).length / gaps.length).toBeLessThan(0.1);
    });

    it.each(SH_SHARED_WORLDS.map(shared => [shared.id, shared] as const))('SH1-29, SH1-31: draws every floor of %s, within what the core takes', (_, shared) => {
        const { floors, draw } = shDrawnWorld(world, shared, maps);
        const [place] = shared.places;
        guardNotNull(place, 'a world has a place');
        expect(floors.map(f => f.sheet)).toEqual(shSheetsOf(place));
        for (const floor of floors) {
            const outputs = draw(floor);
            expect(outputs.map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh']);
            for (const output of outputs) {
                expect(isValidAssetOutput(output), `${output.id}: ${output.kind}`).toBe(true);
                if (output.kind === 'mesh') expect(meshProblem(output.data), output.id).toBeFalsy();
            }
        }
        /* he is always on a floor: every spot his doors and events name is in a square of one, but for those nothing leads to */
        const drawn = new Set(floors.flatMap(f => f.squares.map(s => shSquareId(s.square))));
        const spots = shMapsOf(shared).flatMap(({ map }) => (maps.get(map) ?? []).flatMap(e => (e.state === CONSTANTS.SysState_LoadRoom && e.at ? [e.at] : [])));
        expect(spots.filter(at => !drawn.has(shSquareId(shSquareOf(at))))).toEqual([]);
    }, SWEEP_MS);
});
