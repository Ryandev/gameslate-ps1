import { describe, expect, it } from 'vitest';
import { withLomDisc } from './disc.fixtures.js';
import { buildLomLandMap } from './map.js';
import { LOM_LANDS } from './places.js';
import { lomRoomNames } from './rooms.js';
import { indexLomDiscScenes } from './skmap.js';

const room = (sceneId: number, sceneCode: string) => ({ sceneId, sceneCode });

describe("Legend of Mana's room names", () => {
    it('LOM-17: a room is what its code plainly says, and an area of its land where it says nothing', () => {
        const names = lomRoomNames([room(40, 'HTW_X100'), room(18, 'HTW_PRK0'), room(30, 'HTW_X200')]);
        expect([...names]).toEqual([[18, 'Park'], [30, 'Area 1'], [40, 'Area 2']]);
    });

    it('LOM-17: rooms that would share a name are numbered from the second on, in the order of the disc', () => {
        const names = lomRoomNames([room(39, 'HTW_INN1'), room(38, 'HTW_INN0'), room(40, 'HTW_INN2')]);
        expect([...names.values()]).toEqual(['Inn', 'Inn Bedroom', 'Inn Bedroom 2']);
    });

    const rom = process.env['LOM_ROM'] ?? '';
    it.skipIf(!rom)("LOM-17: on the disc no two rooms of a land share a name, and nothing shown has a file's code", () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            for (const land of LOM_LANDS) {
                const rooms = index.landRooms(land.id);
                const layers = buildLomLandMap(land, rooms, index.findLand).location.map?.layers ?? [];
                expect(layers.length, land.id).toBeGreaterThan(0);
                expect(new Set(layers.map(l => l.name)).size, land.id).toBe(layers.length);
                const shown = layers.flatMap(l => [l.name, ...l.landmarks.map(p => p.label)]).join('\n');
                expect(shown).not.toMatch(/_|\(|Scene \d/);
                for (const { sceneCode } of rooms) expect(shown).not.toContain(sceneCode);
            }
        });
        /* not a budget: it reads every room of the disc */
    }, 300_000);
});
