import { describe, expect, it } from 'vitest';
import { buildSotnCastleOverview, buildSotnZoneMap, sotnCellCenterToWorld } from './map.js';
import { NOTHING_PLACED } from './npcs.fixtures.js';
import { SOTN_ZONES } from './places.js';
import { room } from './render.fixtures.js';
import type { SotnParsedRoom, SotnParsedZone } from './stage.js';

/* Made-up zones and cells: nothing here comes from the game. */
const zoneSpec = (id: string) => {
    const spec = SOTN_ZONES.find(z => z.id === id);
    if (!spec) throw new Error(`no zone ${id}`);
    return spec;
};
const zone = (id: string, rooms: SotnParsedRoom[]): SotnParsedZone => ({
    spec: zoneSpec(id),
    stageBins: new Map(),
    rooms,
    exits: [],
    relics: [],
});
const cell = (tileX: number, tileY: number) => ({
    tileX,
    tileY,
    kind: 1 as const,
    openTop: true,
    openBottom: true,
    openLeft: true,
    openRight: true,
});

/* an L: a long room 10..14 on row 20 and a tall one at 10, rows 21..23; their cells' middle is
 * 11.25, 20.75, nearest the cell 11,20; the passage at 15 would pull it right */
const library = zone('long-library', [
    room({ left: 10, top: 20, right: 14, bottom: 20 }),
    room({ left: 10, top: 21, right: 10, bottom: 23, roomIndex: 1 }),
    room({ left: 15, top: 20, right: 15, bottom: 20, roomIndex: 2, isTransitionRoom: true }),
]);
const lab = zone('alchemy-laboratory', [room({ left: 2, top: 30, right: 3, bottom: 30 })]);
const warps = zone('castle-warp', [room({ left: 40, top: 2, right: 40, bottom: 2 })]);
const prologue = zone('prologue-bloodlines', [room({ left: 50, top: 50, right: 50, bottom: 50 })]);
const reverse = zone('reverse-entrance', [room({ left: 60, top: 60, right: 60, bottom: 60 })]);
const cells = [cell(10, 20), cell(2, 30), cell(60, 60)];
const npcs = [{ npcId: 'librarian', castleX: 10 * 256 + 40, castleY: 20 * 256 + 100 }];

describe('SOTN-20, MAP-31: each zone named on the whole map', () => {
    const overview = buildSotnCastleOverview(cells, false, [], [library, lab, warps, prologue, reverse]);
    const names = overview.placeNames;

    it("names every zone of the castle on the game's map, and no other", () => {
        /* not the warp rooms, scattered; not the prologue, off the map; not the other castle's */
        expect(names.map(l => l.label)).toEqual(['Long Library', 'Alchemy Laboratory']);
    });

    it('sits over its own rooms, at the cell nearest their middle, passages aside', () => {
        expect(names[0]?.world).toEqual(sotnCellCenterToWorld(11, 20));
        expect(names[1]?.world).toEqual(sotnCellCenterToWorld(2, 30));
    });

    it("isn't pulled away by a room the game's map doesn't have", () => {
        const road = room({ left: 0, top: 60, right: 17, bottom: 60, roomIndex: 3, isOffMap: true });
        const own = buildSotnCastleOverview(cells, false, [], [{ ...library, rooms: [...library.rooms, road] }]).placeNames;
        expect(own[0]?.world).toEqual(sotnCellCenterToWorld(11, 20));
    });

    it('waits, below level 3, for the player to reach the zone, as its own pins do', () => {
        expect(names.map(l => l.area)).toEqual(['long-library', 'alchemy-laboratory']);
    });

    it('is a place name the core draws as text, never a pin it would group into a count', () => {
        expect(overview.landmarks.filter(l => names.some(n => n.label === l.label))).toEqual([]);
        const layers = buildSotnZoneMap(library, overview, { ...NOTHING_PLACED, npcs }).location.map?.layers ?? [];
        expect(layers[1]?.placeNames).toEqual(names);
        expect(layers[0]?.placeNames).toBeUndefined();
    });

    it("names the second castle's zones on its own whole map, over its own rooms", () => {
        const inverted = buildSotnCastleOverview(cells, true, [], [library, reverse]);
        const own = inverted.placeNames;
        expect(own.map(l => [l.label, l.world])).toEqual([['Reverse Entrance', sotnCellCenterToWorld(60, 60)]]);
    });

    it('fails a zone with only passages to name it by', () => {
        const passages = zone('long-library', [room({ left: 10, top: 20, right: 10, bottom: 20, isTransitionRoom: true })]);
        expect(() => buildSotnCastleOverview(cells, false, [], [passages])).toThrow('long-library has no rooms to name');
    });
});

describe('SOTN-18, SOTN-21: the layers a zone offers', () => {
    const overview = buildSotnCastleOverview(cells, false, [], [library, lab]);
    const layersOf = (z: SotnParsedZone) => buildSotnZoneMap(z, overview, { ...NOTHING_PLACED, npcs }).location.map?.layers ?? [];

    it('names the zone\'s own layer for the zone, its button reading "Local map"', () => {
        expect(layersOf(library)[0]?.name).toBe('Long Library (Local map)');
    });

    it('gives every zone the same whole-map layer, so one picture of the castle serves them all', () => {
        const [a, b] = [layersOf(library)[1], layersOf(lab)[1]];
        expect(a?.id).toBe('sotn-normal-castle');
        expect(b?.id).toBe(a?.id);
        expect(a?.svg).toBe('maps/sotn-normal-castle.svg');
        expect(a?.name).toBe('Whole map');
        expect(buildSotnCastleOverview(cells, true, [], []).name).toBe('Whole map (Inverted Castle)');
    });

    it("SOTN-19: pins a person on their zone's own layer and on the whole map, not on another zone's", () => {
        expect(layersOf(library)[0]?.landmarks.filter(l => l.kind === 'npc').map(l => l.id)).toEqual(['npc_librarian']);
        expect(layersOf(lab)[0]?.landmarks.filter(l => l.kind === 'npc')).toEqual([]);
        /* people stay on their zone's own map: on the whole map they'd stand on zones' names */
        for (const z of [library, lab]) expect(layersOf(z)[1]?.landmarks.filter(l => l.kind === 'npc')).toEqual([]);
    });
});
