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

/*
 * Ways out no floor leads to on the disc as it is, though a door puts the party in their room. Those the room's
 * script opens are worked out below; these are the rest, by room and the room beyond.
 */
const UNREACHED: Readonly<Record<string, readonly string[]>> = {
    'the way through is wall itself, or off the drawn part, with floor right beside it': [
        'Blackbird Forward Halls > Blackbird Armory 1',
        'Blackbird Wing Ladder > Blackbird Inventory',
        'Death Peak Southeast Face > Death Peak Northwest Face',
        'Geno Dome Disposal Room > Geno Dome Mainframe',
        'Last Battle, stage 1 > Last Battle, stage 4',
        "Mt. Woe Middle East Face > Beast's Nest",
        'Robot Elevator Access > Long Corridor',
        'Small Rooms > Small Rooms',
    ],
    'a hole, a chain or a light with a wall round it, which the party is carried over': [
        "Beast's Nest > Mt. Woe Middle East Face",
        'Heckran Underground River > Heckran Cave Passages',
        'Last Battle, stage 2 > Last Battle, stage 1',
        'Reptite Lair Tunnel > Reptite Lair Common Room',
        'Reptite Lair Tunnel > Reptite Lair Shaft',
        "Spekkio's Room > Pillars of Light",
    ],
    'in a part of the room no door puts the party in': ['Denadoro Mts. North Face > Denadoro Mts. Upper East Face'],
};

/* the two instructions that copy a part of the room over another: how a script opens a door */
const COPIES_TILES = [0xe4, 0xe5];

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

    it('CT-34: a house whose floor is marked as walls that stop nobody has a floor', () => {
        const isFloor = (t: string) => t === 'floor';
        const houses = [...rooms].filter(([id]) => /^(Truce|Dorino|Porre|Choras) .*(House|Inn|Market)/.test(ctRoomTitle(id)));
        expect(houses.length).toBeGreaterThan(10);
        for (const [id, { tiles }] of houses) expect(tiles.filter(isFloor).length, ctRoomTitle(id)).toBeGreaterThan(25);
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

    /** The tiles walked to from where the doors of every room put the party, as `x,y`; none for a room no door leads into. */
    const walkedTo = (mapId: number, { tiles, minX, minY, maxX, maxY }: CtFieldRoomGrid): ReadonlySet<string> => {
        const isIn = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
        const seen = new Set<string>();
        const todo = [...meta.exitsByMap.values()]
            .flat()
            .filter(e => e.destMapId === mapId && isIn(e.destTileX, e.destTileY))
            .map((e): [number, number] => [e.destTileX, e.destTileY]);
        for (const [x, y] of todo) seen.add(`${x},${y}`);
        for (let at = todo.pop(); at; at = todo.pop())
            for (const dy of [-1, 0, 1])
                for (const dx of [-1, 0, 1]) {
                    const [x, y] = [at[0] + dx, at[1] + dy];
                    if (!isIn(x, y) || seen.has(`${x},${y}`) || tiles[(y - minY) * (maxX - minX + 1) + x - minX] === 'blocked') continue;
                    seen.add(`${x},${y}`);
                    todo.push([x, y]);
                }
        return seen;
    };

    /** Whether a script copies tiles over this one: from a part (left, top, right, bottom) to a corner. */
    const isCopiedOver = (script: Uint8Array, x: number, y: number): boolean =>
        script.some((op, at) => {
            const [left = 0, top = 0, right = 0, bottom = 0, toX = 0, toY = 0] = script.subarray(at + 1, at + 7);
            return COPIES_TILES.includes(op) && x >= toX && x <= toX + right - left && y >= toY && y <= toY + bottom - top;
        });

    it('CT-34: every way out is walked to from where a door puts the party, but those listed', () => {
        let reached = 0;
        const unreached = new Set<string>();
        let opened = 0;
        for (const [id, room] of rooms) {
            const walked = walkedTo(id, room);
            if (walked.size === 0) continue;
            const script = meta.readScript(id);
            for (const { tiles, destMapId } of room.exits) {
                if (tiles.some(([x, y]) => walked.has(`${x},${y}`))) reached++;
                else if (tiles.some(([x, y]) => isCopiedOver(script, x, y))) opened++;
                else unreached.add(`${ctRoomTitle(id)} > ${rooms.has(destMapId) ? ctRoomTitle(destMapId) : 'the Overworld'}`);
            }
        }
        expect(reached).toBeGreaterThan(600);
        expect(opened).toBeGreaterThan(20);
        expect([...unreached].sort()).toEqual(Object.values(UNREACHED).flat().sort());
    });
});
