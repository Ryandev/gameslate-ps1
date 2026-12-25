import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES, CT_DISC_OFFSETS } from './addresses.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS, CT_REGISTRY_LOCATIONS, ctRoomTitle, ctWorldPinName, getCtPlaceForMapId } from './places.js';
import { CT_ROOM_PLACES, CT_STORY_PLACE_ID, CT_UNUSED_ROOMS } from './rooms.js';
import { parseCtDiscMetadata, parseCtFieldRoomGrid, readCtRoomPackage } from './terrain.js';

const ROOMS = Array.from({ length: CT_DISC_OFFSETS.fieldMapCount }, (_, i) => i);

describe('CT-17: what rooms and doors are called', () => {
    it('gives every room one place and a title of its own there, in words', () => {
        expect(CT_ROOM_PLACES.flatMap(p => p.rooms.map(([m]) => m)).sort((a, b) => a - b)).toEqual(ROOMS);
        for (const { id, rooms } of CT_ROOM_PLACES) {
            const titles = rooms.map(([, title]) => title);
            expect(new Set(titles).size, id).toBe(titles.length);
            for (const title of titles) expect(title, id).not.toMatch(/0x|[()_]|[0-9A-F]{3}/);
        }
    });

    it("tells nothing of a story scene in its name, and the registry names every place as the pack does", () => {
        const story = CT_ROOM_PLACES.find(p => p.id === CT_STORY_PLACE_ID);
        for (const [, title] of story?.rooms ?? []) expect(title).toMatch(/^(Scene|Unused Room) \d+$/);
        const registry = JSON.parse(
            fs.readFileSync(new URL('../registry/games/chrono-trigger/manifest.json', import.meta.url), 'utf8'),
        ) as { locations: Record<string, { name: string }> };
        for (const [id, name] of Object.entries(CT_REGISTRY_LOCATIONS)) expect(registry.locations[id]?.name, id).toBe(name);
    });

    it("names a place on a world's map, not the room its door opens on", () => {
        const titled = (title: string): number =>
            CT_ROOM_PLACES.flatMap(p => p.rooms).find(([, t]) => t === title)?.[0] ?? -1;
        expect(ctWorldPinName(titled('Guardia Castle Throne Room'))).toBe('Guardia Castle');
        expect(ctWorldPinName(titled("Truce Mayor's Manor, downstairs"))).toBe("Truce Mayor's Manor");
        expect(ctWorldPinName(titled('Lab 32 West Entrance'))).toBe('Lab 32');
        expect(ctWorldPinName(titled('Heckran Cave Entrance'))).toBe('Heckran Cave');
        expect(ctWorldPinName(titled('Sun Keep'))).toBe('Sun Keep');
    });

    const rom = process.env['CT_ROM'] ?? '';
    it.runIf(rom !== '')('agrees with the doors and rooms on the disc', () => {
        const fd = fs.openSync(rom, 'r');
        try {
            const disc = openPsxDisc({
                name: 'ct.bin',
                size: fs.fstatSync(fd).size,
                read(offset, length) {
                    const buf = Buffer.alloc(length);
                    return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
                },
            });
            const submap = disc?.findFile(CT_DISC_FILES.SUBMAP_DAT);
            if (!disc || !submap) throw new Error('not the disc');
            const meta = parseCtDiscMetadata(disc);

            /* a door to a world leads to the place's own era: 12,000 B.C. is three worlds, one era */
            const age = (era: string): string => era.replace(/^12000-bc.*/, '12000-bc');
            let doors = 0;
            for (const place of CT_FIELD_LOCATIONS) {
                if (place.id === CT_STORY_PLACE_ID) continue;
                for (const mapId of place.mapIds)
                    for (const exit of meta.exitsByMap.get(mapId) ?? []) {
                        const world = CT_ERA_WORLDS.find(w => w.mapId === exit.destMapId);
                        if (!world) continue;
                        expect(age(world.id), `${place.id}: ${ctRoomTitle(mapId)}`).toBe(age(place.era));
                        doors++;
                        /* two buildings side by side each have a pin, naming the place, not the room behind the door */
                        const at = (meta.overworldEntrances.get(exit.destMapId) ?? []).filter(
                            e =>
                                (e.tile8X === exit.destTileX && e.tile8Y === exit.destTileY) ||
                                (e.label === ctWorldPinName(mapId) &&
                                    Math.hypot(e.tile8X - exit.destTileX, e.tile8Y - exit.destTileY) < 6),
                        );
                        expect(at.length, ctRoomTitle(mapId)).toBeGreaterThan(0);
                        for (const e of at) expect(e.label).not.toMatch(/,| (Entrance|Room|Gate|Hall|Gulch|Sanctuary|Scaffolding)$/);
                    }
            }
            expect(doors).toBeGreaterThan(100);
            for (const mapId of CT_FIELD_LOCATIONS.find(l => l.id === 'last-village')?.mapIds ?? [])
                expect(meta.exitsByMap.get(mapId)?.map(e => e.toLocationId), ctRoomTitle(mapId)).toContain('12000-bc-antiquity');

            /* the unused rooms are the ones the disc fills with one stand-in, and nothing leads into them */
            const bytes = CT_DISC_OFFSETS.submapPackageBytes;
            const packageOf = (m: number): string => Buffer.from(disc.readRange(submap.lba, bytes, m * bytes)).toString('latin1');
            const standIn = packageOf(CT_UNUSED_ROOMS[0] ?? -1);
            expect(ROOMS.filter(m => packageOf(m) === standIn)).toEqual([...CT_UNUSED_ROOMS].sort((a, b) => a - b));

            /* no pin sends the player into a scene or an unused room */
            for (const place of CT_FIELD_LOCATIONS) {
                if (place.id === CT_STORY_PLACE_ID) continue;
                for (const mapId of place.mapIds) {
                    const grid = parseCtFieldRoomGrid(readCtRoomPackage(disc, submap.lba, mapId), mapId, meta);
                    for (const exit of grid.exits)
                        expect(getCtPlaceForMapId(exit.destMapId).id, ctRoomTitle(mapId)).not.toBe(CT_STORY_PLACE_ID);
                }
            }
            for (const [, entrances] of meta.overworldEntrances)
                for (const e of entrances) expect(e.toLocationId).not.toBe(CT_STORY_PLACE_ID);
        } finally {
            fs.closeSync(fd);
        }
    }, 120_000);
});
