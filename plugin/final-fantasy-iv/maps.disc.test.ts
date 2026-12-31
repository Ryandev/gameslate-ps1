import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFfivPart, ffivParts } from './assets.js';
import { openMaps, ROM, wholeGame } from './disc.fixtures.js';
import { FFIV_CHEST_SQUARES, FFIV_KIND, FFIV_SIZE, isFfivOpen, readFfivField } from './field.js';
import { FFIV_LISTS_ASSET } from './lists.js';
import { together } from './map.js';
import { findFfivThing } from './names.js';
import { FFIV_FILMS, FFIV_LEFT_OUT, FFIV_PLACES, FFIV_WORLDS, ffivPlaceOf } from './places.js';
import { readFfivCalls } from './script.fixtures.js';
import { FFIV_STEPS } from './story.js';
import { findFfivWayIn } from './ways-in.js';
import { FFIV_TOWER_DOOR, FFIV_WAY_DOWN, readFfivWorld } from './world.js';

/* The maps held to the player's own disc. */
const FLOORS = FFIV_PLACES.flatMap(p => p.floors.map(f => f.map));

describe('the disc’s own maps', () => {
    it.runIf(ROM)('FF4-04: every part is built', () => {
        const maps = openMaps();
        const failed = ffivParts().flatMap(({ id }) => {
            try {
                return buildFfivPart(id, maps).length > (id === FFIV_LISTS_ASSET ? 0 : 1) ? [] : [id];
            } catch (error) {
                return [`${id}: ${String(error)}`];
            }
        });
        expect(failed).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('FF4-08: each chest has a mark of its own and holds something the game has', () => {
        const maps = openMaps();
        const chests = FLOORS.flatMap(map => maps.happensOn(map).chests.map(chest => ({ map, ...chest })));
        expect(new Set(chests.map(c => c.mark)).size).toBe(chests.length);
        expect(chests).toHaveLength(401);
        expect(chests.filter(({ holds }) => ('item' in holds ? !findFfivThing(holds.item) : holds.gil === 0)).map(c => c.map)).toEqual([]);
        /* what is drawn as a shut chest and does something is one of them, and none is drawn open */
        const squares = FLOORS.flatMap(map => {
            const { front, kindAt } = readFfivField(maps.cartridge, map);
            return [...front].flatMap((square, i) => (square === FFIV_CHEST_SQUARES.shut && (kindAt(i % FFIV_SIZE, Math.floor(i / FFIV_SIZE)) & FFIV_KIND.acts) !== 0 ? [`${map} ${i % FFIV_SIZE} ${Math.floor(i / FFIV_SIZE)}`] : []));
        });
        /* a shop has its wares in one behind the counter; one in the tower stands where nobody comes */
        const [SHOPS, NOBODY] = [new Set([0x08, 0x09, 0x45, 0x46, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe9, 0xea]), 0x11e];
        const known = new Set(chests.map(c => `${c.map} ${c.x} ${c.y}`));
        expect(squares.filter(s => !known.has(s)).map(s => Number.parseInt(s, 10)).filter(map => !SHOPS.has(map))).toEqual([NOBODY]);
    });

    it.runIf(ROM)('FF4-07: no way in the game leads to a map that is left out', () => {
        const maps = openMaps();
        const led = new Set(FLOORS.flatMap(map => maps.happensOn(map).ways.flatMap(way => (way.to === 'map' ? [way.map] : []))));
        for (const world of FFIV_WORLDS.keys()) for (const door of readFfivWorld(maps.cartridge, world).doors) led.add(door.map);
        expect(led.size).toBeGreaterThan(250);
        expect([...led].filter(map => FFIV_LEFT_OUT.has(map) || FFIV_FILMS.has(map)).map(m => m.toString(16))).toEqual([]);
        expect([...led].filter(map => !ffivPlaceOf(map))).toEqual([]);
    });

    it.runIf(ROM)('FF4-10: every way into a place that Next or Missions names is a pin of its World Map, and leads there', () => {
        const maps = openMaps();
        const pins = new Map<string, string | undefined>(FFIV_WORLDS.flatMap(({ id }) => buildFfivPart(id, maps).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []).flatMap(l => l.landmarks) : [])).map(pin => [`${id} ${pin.id}`, pin.area] as const)));
        const named = FFIV_PLACES.flatMap(({ id }) => {
            const way = findFfivWayIn(id);
            return way ? [[id, pins.get(`${way.locationId} ${way.pinId}`)]] : [];
        });
        expect(named.length).toBeGreaterThan(25);
        expect(named.filter(([place, leads]) => place !== leads)).toEqual([]);
        /* Next marks one pin for each step's place, but for those with no way in from a World Map */
        const opens = FFIV_WORLDS.flatMap(({ id }) => buildFfivPart(id, maps).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []).flatMap(l => l.landmarks) : [])));
        const marks = (place: string): number => opens.filter(pin => pin.opensPlace === place || pin.standsFor?.includes(place)).length;
        const steps = [...new Set(FFIV_STEPS.map(s => s.at))].filter(place => !FFIV_WORLDS.some(w => w.id === place));
        expect(steps.filter(place => marks(place) !== 1)).toEqual(['zot', 'giant']);
        /* two ways out that go to the same say which is which */
        const cave = buildFfivPart('mist-cave', maps).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : [])).flatMap(l => l.landmarks).filter(pin => pin.kind === 'exit');
        expect(cave.map(pin => pin.label)).toEqual(['To the World Map, southwest', 'To the World Map, northeast']);
        /* the lower tower's door is a scene's */
        const [shut] = readFfivCalls(maps.cartridge, 'spot', FFIV_TOWER_DOOR.event);
        expect(shut).toEqual({ script: 0, needs: [FFIV_TOWER_DOOR.shutBy], without: [] });
    });

    it.runIf(ROM)('FF4-10: the way down is one place, and its square nowhere else', () => {
        const { wayDown, squares } = readFfivWorld(openMaps().cartridge, 0);
        expect(together(wayDown, () => true)).toHaveLength(1);
        expect(squares.includes(FFIV_WAY_DOWN.square)).toBe(false);
    });

    it.runIf(ROM)('FF4-10: no file here holds the place of a door of the World Maps, which only the player’s disc gives', () => {
        const maps = openMaps();
        const text = fs.readdirSync(__dirname).filter(file => /\.(ts|json|md)$/.test(file)).map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
        const spots = [...FFIV_WORLDS.keys()].flatMap(world => {
            const { doors, events, wayDown } = readFfivWorld(maps.cartridge, world);
            return [...doors, ...events, ...wayDown];
        });
        expect(spots.length).toBeGreaterThan(80);
        const written = spots.filter(({ x, y }) => new RegExp(`(?<![\\w.])(x: ?)?${x}(_|, ?|, ?y: ?)${y}(?![\\w.])`).test(text));
        expect(written).toEqual([]);
    });

    it.runIf(ROM)('FF4-09: one comes out of a door on open ground', () => {
        const maps = openMaps();
        const inWalls = FLOORS.flatMap(map => maps.happensOn(map).ways.flatMap(way => (way.to === 'map' && !isFfivOpen(readFfivField(maps.cartridge, way.map).kindAt(way.arrives.x, way.arrives.y)) ? [`${map.toString(16)} to ${way.map.toString(16)}`] : [])));
        expect(inWalls).toEqual([]);
    });
});
