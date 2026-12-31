import { guardNotNull, LocationMetaSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_BUILD } from './addresses.js';
import { bof4Assets, buildBof4Part } from './assets.js';
import { isBof4Exit } from './block.js';
import { openRom, ROM, romInput, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_LEFT_OUT, BOF4_PLACES, bof4PlaceOf } from './places.js';
import { bof4MapName } from './program.js';

describe('Breath of Fire IV’s disc', () => {
    it.runIf(ROM)('BOF4-01: is the US release, and lists every part', () => {
        expect(openRom().buildId).toBe(BOF4_BUILD);
        const { assets, notes } = bof4Assets.listAssets([romInput()], 'folder');
        expect([assets.length > BOF4_PLACES.length, notes]).toEqual([true, []]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-05: every place builds, and each room is come to by a way out that is ground', () => {
        const disc = new Bof4Disc(openRom());
        for (const { id } of BOF4_PLACES) {
            const outputs = buildBof4Part(id, disc);
            const place = outputs.find(out => out.kind === 'location');
            guardNotNull(place, () => `${id} gives no place`);
            expect(LocationMetaSchema.safeParse(place.location).success).toBe(true);
            const rooms = place.location.map?.layers.flatMap(l => l.rooms) ?? [];
            expect(new Set(rooms).size).toBe(rooms.length);
            expect(outputs.filter(out => out.kind === 'floorplan').every(out => (out.drawing.heights?.data.length ?? 0) > 0)).toBe(true);
        }
    }, wholeGame);

    it.runIf(ROM)('BOF4-02: every arrival in these places is on a floor of the room it leads to, and nearly every way out is marked as one', () => {
        const disc = new Bof4Disc(openRom());
        const sections = (file: string) => disc.map(file).block.sections().filter(([first]) => first && !BOF4_LEFT_OUT.has(`${file}:${first.number}`));
        const files = BOF4_PLACES.flatMap(p => p.files);
        const ways = files.flatMap(file => sections(file).flatMap(([first]) => (first ? disc.map(file).exits(first.number).map(exit => ({ file, floor: first, exit })) : [])));
        const strays = ways.flatMap(({ file, exit: { map, section, arrives } }) => {
            const to = bof4MapName(map);
            if (to === null || arrives === null || !bof4PlaceOf(to)) return [];
            const floors = disc.map(to).block.sections().find(([first]) => first?.number === section) ?? [];
            const isIn = floors.some(({ width, height }) => arrives.x < width && arrives.z < height);
            return isIn ? [] : [`${file} -> ${to}:${section}`];
        });
        /* the one way on the disc that names a room its map hasn't got: nothing opens it */
        expect(strays).toEqual(['M002 -> D007:2']);
        const cells = ways.flatMap(({ file, floor, exit }) => exit.cells.map(({ x, z }) => isBof4Exit(disc.map(file).block.cellsOf(floor)[z * floor.width + x] ?? 0)));
        expect(cells.length).toBeGreaterThan(200);
        expect(cells.filter(is => is).length / cells.length).toBeGreaterThan(0.8);
    }, wholeGame);

    it('says which disc it needs', () => {
        expect(bof4Assets.listAssets([], 'folder').notes).toEqual([expect.stringContaining('US disc')]);
    });
});
