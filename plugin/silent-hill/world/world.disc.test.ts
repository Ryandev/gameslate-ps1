import fs from 'node:fs';
import path from 'node:path';
import { guardNotNull, isValidAssetOutput, meshProblem } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { consolePsx } from '../../fake-psx.js';
import { SH_BUILDS } from '../addresses.js';
import { CONSTANTS } from '../decomp-addresses.js';
import { readShMaps } from '../map-tables.js';
import { shSheetsFinder, type ShMaps } from '../map-sheets.js';
import { isShPlace, SH_PLACED_MAPS, shPlaceOf } from '../places.js';
import { openedDisc } from '../disc.fixtures.js';
import { shSheetsOf } from '../sheet-numbers.js';
import { shSource } from '../source.js';
import { openShWorld, shSquareId, type ShWorld } from './block-sets.js';
import { shFloorId, shSpotsIn, shWorldFloors, type ShWorldFloor } from './floors.js';
import { shBesideRoom, shRoomDoors } from './nowhere.js';
import { shPlaced, shPlacer, shSquareOf } from './placing.js';
import { shDrawnWorld, shFloorLayer, shInFlag } from './world-map.js';
import { hasShPaper, SH_SHARED_WORLDS, shMapsOf, shTogether, shWorldOf } from './worlds.js';

/* The player's own disc: every square of every map is read, and the rooms the game's numbers put together meet at their doors. */
const file = process.env.SH_ROM;
/** Shots of shared saves (`save-runs.test.ts`). */
const runs = process.env.SH_SAVE_RUNS;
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

    it('SH1-27: names the floor on a line’s right first, on every line of a floor that has lines all round', () => {
        const wrong: string[] = [];
        let lines = 0;
        for (const set of new Map(SH_PLACED_MAPS.map(map => [world.setOf(map).name, world.setOf(map)])).values())
            for (const square of set.squares) {
                const { floors, edges } = set.block(square);
                floors.forEach((_, floor) => {
                    const own = edges.filter(({ sides }) => sides[0] !== sides[1] && sides.includes(floor));
                    const ends = new Set<string>();
                    for (const end of own.flatMap(({ from, to }) => [from.join(), to.join()])) if (!ends.delete(end)) ends.add(end);
                    if (own.length === 0 || ends.size > 0) return;
                    lines += own.length;
                    /* what is round it by the way its lines go: more than nothing only where its inside is on the side they say */
                    const area = own.reduce((sum, { from, to, sides }) => sum + (to[0] * from[1] - from[0] * to[1]) * (sides[0] === floor ? 1 : -1), 0);
                    if (area < 0) wrong.push(`${set.name} ${shSquareId(square)} floor ${floor}`);
                });
            }
        expect(lines).toBeGreaterThan(0);
        expect(wrong).toEqual([]);
    }, SWEEP_MS);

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
        expect([...new Set(floors.map(f => f.sheet))]).toEqual(hasShPaper(shared) ? shSheetsOf(place) : [0]);
        expect(new Set(floors.map(shFloorId)).size).toBe(floors.length);
        for (const floor of floors) {
            const outputs = draw(floor);
            expect(outputs.map(o => o.kind)).toEqual(shared.isOutlineOnly ? ['floorplan'] : ['image', 'floorplan', 'mesh']);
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

    /** Every square the disc has of a map with paper that a door or an event of the game's is in, with what is drawn of it. */
    const visited = () => SH_SHARED_WORLDS.filter(hasShPaper).flatMap(shared => {
        const all = shMapsOf(shared);
        const [first] = all;
        guardNotNull(first, 'a world has a map');
        const { squares: onDisc } = world.setOf(first.map);
        const floors = shWorldFloors(shared, onDisc, world.program, maps);
        return all.flatMap(({ map }) => {
            const at = shPlacer(world.program, { map, together: all.map(m => m.map), events: maps.get(map) ?? [] });
            const spots = shSpotsIn(maps, map);
            const comesTo = new Set(spots.map(spot => shSquareId(shSquareOf(spot))));
            return onDisc.filter(square => comesTo.has(shSquareId(square))).map(square => ({
                name: `${map} ${shSquareId(square)}`,
                map,
                live: at(square),
                spots: spots.filter(spot => shSquareId(shSquareOf(spot)) === shSquareId(square)),
                drawn: floors.flatMap(({ sheet, squares: own }) => own.filter(s => shSquareId(s.square) === shSquareId(square)).map(({ placing }) => ({ sheet, placing }))),
            }));
        });
    });
    /* a scene with the town's sheet up, and the game has no arrow for the room: he has no place on the Map in it either */
    const WAKES_IN = `${CONSTANTS.MapIdx_MAP3_S02} 3:3`;

    it('SH1-28: draws every square where the running game’s own map has it, whichever of a world’s maps he is in', () => {
        const all = visited();
        expect(all.length).toBeGreaterThan(200);
        expect(all.filter(v => v.live === null || v.drawn.length === 0).map(v => v.name)).toEqual([WAKES_IN]);
        const off = all.flatMap(({ name, live, drawn }) => drawn.flatMap(({ placing }) => (live && (live.quarters !== placing.quarters || Math.hypot(live.x - placing.x, live.z - placing.z) > 0.01) ? [`${name}: ${Math.hypot(live.x - placing.x, live.z - placing.z).toFixed(1)} m, ${Math.abs(live.quarters - placing.quarters)} turns`] : [])));
        /* the roof's own door is a step to one side of the one that leads to it, and one roof is drawn */
        expect(off).toEqual([`${CONSTANTS.MapIdx_MAP4_S05} -3:2: 1.0 m, 0 turns`]);
    });

    it('SH1-29: draws a room on every floor the game’s doors can have him on in it', () => {
        const sheetsAt = shSheetsFinder(maps);
        const without = visited().filter(v => v.name !== WAKES_IN).flatMap(({ name, map, spots, drawn }) => {
            const on = new Set(drawn.map(d => d.sheet));
            return [...new Set(spots.flatMap(spot => sheetsAt(map, spot)))].filter(sheet => !on.has(sheet)).map(sheet => `${name}: not on sheet ${sheet}`);
        });
        expect(without).toEqual([]);
    });

    it('SH1-33: turns the next room by the way he faces in its door as the game’s own arrow does, wherever it has one', () => {
        let same = 0;
        for (const map of [CONSTANTS.MapIdx_MAP1_S00, CONSTANTS.MapIdx_MAP1_S02, CONSTANTS.MapIdx_MAP3_S00, CONSTANTS.MapIdx_MAP3_S03]) {
            const place = shPlaceOf(map);
            const shared = place === undefined ? undefined : shWorldOf(place);
            guardNotNull(shared, 'a world');
            const at = shPlacer(world.program, { map, together: shTogether(map).map(m => m.map), events: maps.get(map) ?? [] });
            for (const door of shRoomDoors(shared, maps)) {
                const [from, into] = [at(shSquareOf(door.from)), at(shSquareOf(door.to))];
                if (!from || !into || from.isByDoor || into.isByDoor) continue;
                expect(shBesideRoom(door, from).quarters, `${map}: ${shSquareId(shSquareOf(door.to))}`).toBe(into.quarters);
                same++;
            }
        }
        expect(same).toBeGreaterThan(100);
    });

    it.runIf(runs)('SH1-29, SH1-30: has him on a floor that is drawn, in its frame, in every shot of the saves', () => {
        const drawn = new Map<string, readonly ShWorldFloor[]>();
        const seen = new Set<string>();
        for (const shot of fs.globSync('*/*/ram.bin', { cwd: runs ?? '' })) {
            const psx = consolePsx(SH_BUILDS[0]?.id ?? '');
            psx.ram.set(fs.readFileSync(path.join(runs ?? '', shot)));
            const state = shSource.createSession(psx.memory)?.poll();
            const place = state?.locationId;
            if (!state?.position || place === undefined || !isShPlace(place)) continue;
            const shared = shWorldOf(place);
            guardNotNull(shared, place);
            const floors = drawn.get(shared.id) ?? shDrawnWorld(world, shared, maps).floors;
            drawn.set(shared.id, floors);
            const { x, z, roomId } = state.position;
            const on = floors.filter(floor => shFloorLayer(floor, { place, name: '', isHeld: { flag: '' }, landmarks: [] }).rooms.includes(roomId ?? -1));
            expect(on.length, shot).toBe(1);
            for (const { affine: [a, b, left, c, d, top], frame, squares } of on) {
                expect(squares.some(s => state.flags[shInFlag(shared, s.square)]), shot).toBe(true);
                const [across, down] = [a * x + b * z + left, c * x + d * z + top];
                expect(across > 0 && across < frame.width && down > 0 && down < frame.height, shot).toBe(true);
            }
            seen.add(place);
        }
        expect(seen.size).toBeGreaterThan(10);
    }, SWEEP_MS);
});
