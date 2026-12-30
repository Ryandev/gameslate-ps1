import { describe, expect, it } from 'vitest';
import { withLomDisc } from './disc.fixtures.js';
import { buildLomLandMap } from './map.js';
import { LOM_LANDS } from './places.js';
import { lomRoomNames } from './rooms.js';
import { indexLomDiscScenes } from './skmap.js';

/*
 * scene > scene of every mark that is no way out (LOM-27). The eight halls of Home's workshop have one each into 697,
 * an Event's copy of a cave: whoever the Event stands in the hall takes the player there when talked to, at one step
 * of it, and nothing in 697 to 701 leads back.
 */
const MARKS_LEFT_OUT = [
    ...[28, 29, 30, 31, 32, 33, 34, 35].map(hall => `${hall} > 697`),
    '52 > 27', '894 > 27', '774 > 695', '98 > 628', '327 > 285', '626 > 436', '63 > 505', '66 > 505', '67 > 505', '68 > 505',
    '269 > 575', '272 > 556', '779 > 780', '246 > 505', '762 > 60',
];
/** Copies of a room for an Event, which itself takes the player out: 774 of the Domina of 52, 779 of the fortress' 603, 98 of the cave of 97. */
const NO_WAY_OUT = [774, 779, 98];

const room = (sceneId: number, sceneCode: string) => ({ sceneId, sceneCode });

describe("Legend of Mana's room names", () => {
    it('LOM-17: a room is what its code plainly says, and its land with a number where it says nothing', () => {
        const names = lomRoomNames('Domina', [room(40, 'HTW_X100'), room(18, 'HTW_PRK0'), room(30, 'HTW_X200')]);
        expect([...names]).toEqual([
            [18, { door: 'Park', floor: 'Domina — Park' }],
            /* the land once, in either */
            [30, { door: 'Domina, 1', floor: 'Domina, 1', levels: ["Fa'Diel", 'Domina, 1'] }],
            [40, { door: 'Domina, 2', floor: 'Domina, 2', levels: ["Fa'Diel", 'Domina, 2'] }],
        ]);
    });

    it('LOM-17: a room with its land’s own name says it once', () => {
        expect([...lomRoomNames('Orchard', [room(22, 'MHM_GDN0')]).values()]).toEqual([{ door: 'Orchard', floor: 'Orchard', levels: ["Fa'Diel", 'Orchard'] }]);
    });

    it('LOM-17: rooms that would share a name are numbered from the second on, in the order of the disc', () => {
        const names = lomRoomNames('Domina', [room(39, 'HTW_INN1'), room(38, 'HTW_INN0'), room(40, 'HTW_INN2')]);
        expect([...names.values()].map(n => n.door)).toEqual(['Inn', 'Inn Bedroom', 'Inn Bedroom 2']);
    });

    const rom = process.env['LOM_ROM'] ?? '';
    it.skipIf(!rom)("LOM-17: on the disc no two rooms of a land share a name, and nothing shown has a file's code", () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            for (const land of LOM_LANDS) {
                const rooms = index.landRooms(land.id);
                const layers = buildLomLandMap(land, rooms, index).location.map?.layers ?? [];
                expect(layers.length, land.id).toBeGreaterThan(0);
                expect(new Set(layers.map(l => l.name)).size, land.id).toBe(layers.length);
                for (const { name, levels } of layers) {
                    expect(name.split(land.name), name).toHaveLength(2);
                    /* the app says the land under a floor that gives no level above its own */
                    const button = levels?.at(-1) ?? name.replace(`${land.name} — `, '');
                    expect([button, levels?.at(-2) ?? land.name].filter(said => said.includes(land.name)), name).toHaveLength(1);
                }
                const shown = layers.flatMap(l => [l.name, ...l.landmarks.map(p => p.label)]).join('\n');
                expect(shown).not.toMatch(/_|\(|Scene \d|\bArea \d/);
                for (const { sceneCode } of rooms) expect(shown).not.toContain(sceneCode);
            }
        });
        /* not a budget: it reads every room of the disc */
    }, 300_000);

    it.skipIf(!rom)('LOM-27: on the disc the marks into other Lands that are left out are these, and only an Event’s own rooms are left with no way out', () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            const leftOut = new Set<string>();
            const shut: number[] = [];
            for (const land of LOM_LANDS) {
                const rooms = index.landRooms(land.id);
                const drawn = new Set((buildLomLandMap(land, rooms, index).location.map?.layers ?? []).flatMap(l => l.landmarks.map(p => p.id)));
                for (const { sceneId, exits } of rooms) {
                    const [kept, gone] = [exits.filter((_, i) => drawn.has(`exit_s${sceneId}_${i}`)), exits.filter((_, i) => !drawn.has(`exit_s${sceneId}_${i}`))];
                    for (const { targetSceneIds } of gone) leftOut.add(`${sceneId} > ${targetSceneIds.join(' or ')}`);
                    if (gone.length > 0 && kept.length === 0) shut.push(sceneId);
                }
            }
            expect([...leftOut].sort()).toEqual([...MARKS_LEFT_OUT].sort());
            expect(shut.sort()).toEqual(NO_WAY_OUT);
        });
        /* not a budget: it reads every room of the disc */
    }, 300_000);
});
