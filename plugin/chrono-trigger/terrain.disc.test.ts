import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES } from './addresses.js';
import { CT_FIELD_LOCATIONS, ctRoomTitle } from './places.js';
import { CT_STORY_PLACE_ID } from './rooms.js';
import { parseCtDiscMetadata, parseCtFieldRoomGrid, readCtRoomPackage, type CtDiscMetadata, type CtFieldRoomGrid } from './terrain.js';

/* The outlines held against the player's own disc (`CT_ROM`). No position is written here. */
const rom = process.env['CT_ROM'] ?? '';

/* the disc marks no wall in these: a flat deck, the open sky, the ground round a landing */
const NO_WALLS = [
    'Black Omen Outer Deck',
    'Blackbird Hangar',
    'Blackbird from above',
    'Blackbird in flight',
    'Fort Outer Wall',
    'Lavos Core',
    'The Epoch Lands',
    "The Epoch's Dock",
];

describe.runIf(rom !== '')('Chrono Trigger’s outlines from the disc', () => {
    let fd = -1;
    let meta: CtDiscMetadata;
    const rooms = new Map<number, CtFieldRoomGrid>();
    beforeAll(() => {
        fd = fs.openSync(rom, 'r');
        const disc = openPsxDisc({
            name: 'ct.bin',
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const buf = Buffer.alloc(length);
                return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
            },
        });
        const submap = disc?.findFile(CT_DISC_FILES.SUBMAP_DAT);
        if (!disc || !submap) throw new Error('not the Chrono Trigger disc');
        meta = parseCtDiscMetadata(disc);
        for (const mapId of CT_FIELD_LOCATIONS.filter(l => l.id !== CT_STORY_PLACE_ID).flatMap(l => l.mapIds))
            rooms.set(mapId, parseCtFieldRoomGrid(readCtRoomPackage(disc, submap.lba, mapId), mapId, meta));
    });
    afterAll(() => {
        if (fd >= 0) fs.closeSync(fd);
    });

    it('CT-34: every room a player walks has walls but the few the disc marks none in', () => {
        const boxes = [...rooms].filter(([, { tiles }]) => tiles.every(t => t === 'floor')).map(([id]) => ctRoomTitle(id));
        expect(boxes.sort()).toEqual([...NO_WALLS].sort());
        for (const [id, { tiles }] of rooms) expect(tiles.some(t => t !== 'blocked'), ctRoomTitle(id)).toBe(true);
    });

    it('CT-34: the doors open onto its floor, not into a wall', () => {
        let onFloor = 0;
        const inWall: string[] = [];
        for (const id of rooms.keys())
            for (const { destMapId, destTileX: x, destTileY: y } of meta.exitsByMap.get(id) ?? []) {
                const to = rooms.get(destMapId);
                if (!to || x < to.minX || x > to.maxX || y < to.minY || y > to.maxY) continue;
                const kind = to.tiles[(y - to.minY) * (to.maxX - to.minX + 1) + x - to.minX];
                if (kind === 'blocked') inWall.push(ctRoomTitle(destMapId));
                else onFloor++;
            }
        /* 20 stand on a block whose shape is a wall's, a cut corner mostly, and 3 on one with no level */
        expect(onFloor).toBeGreaterThan(500);
        expect(inWall.length, inWall.join()).toBeLessThanOrEqual(23);
    });
});
