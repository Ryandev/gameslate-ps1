import fs from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { LOM_ADDR_SCENE_CAMERA, LOM_US_BUILD } from './addresses.js';
import { withLomDisc } from './disc.fixtures.js';
import { buildLomLandMap } from './map.js';
import { LOM_LANDS } from './places.js';
import type { LomPicture } from './scene-picture.js';
import { indexLomDiscScenes, type LomRoomFloorplan } from './skmap.js';
import { lomSource } from './source.js';

/*
 * The painted rooms held against the game's own screen: every frame of the recorded runs in which the
 * game shows a room. The camera's place comes from the console's memory, the room's picture and pins from
 * the disc, and nothing else is told: no position is written here.
 */

const SCREEN = { w: 320, h: 224 } as const;
/* where the game's screen starts in the emulator's frame, borders and all */
const BORDER = { x: 17, y: 8 } as const;
/* the console draws a colour a shade up or down to dither it */
const DITHER = 8;

interface Box {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

interface Picture {
    readonly width: number;
    /** RGB, 3 bytes a pixel */
    readonly rgb: Uint8Array;
}

/** An 8-bit RGB PNG, as the emulator saves its screen. */
function readPng(file: string): Picture {
    const bytes = fs.readFileSync(file);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (bytes[24] !== 8 || bytes[25] !== 2) throw new Error(`${file} is no 8-bit RGB PNG`);
    const data: Buffer[] = [];
    for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12)
        if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(data));
    const stride = width * 3;
    const rgb = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        for (let x = 0; x < stride; x++) {
            const a = x >= 3 ? (rgb[y * stride + x - 3] ?? 0) : 0;
            const b = y > 0 ? (rgb[(y - 1) * stride + x] ?? 0) : 0;
            const c = x >= 3 && y > 0 ? (rgb[(y - 1) * stride + x - 3] ?? 0) : 0;
            const nearest = [a, b, c].reduce((best, n) => (Math.abs(a + b - c - n) < Math.abs(a + b - c - best) ? n : best));
            const guess = [0, a, b, (a + b) >> 1, nearest][filter ?? 0] ?? 0;
            rgb[y * stride + x] = (raw[y * (stride + 1) + 1 + x] ?? 0) + guess;
        }
    }
    return { width, rgb };
}

/** How much of a box of the screen is the painting, the screen's top left at `left`, `top` of it. */
function sameShare(screen: Picture, room: LomPicture, [left, top]: readonly [number, number], box: Box = { x: 0, y: 0, ...SCREEN }): number {
    let [same, all] = [0, 0];
    for (let y = Math.max(0, box.y); y < Math.min(SCREEN.h, box.y + box.h); y += 2)
        for (let x = Math.max(0, box.x); x < Math.min(SCREEN.w, box.x + box.w); x++) {
            const [u, v] = [x + left, y + top];
            /* the emulator's frame is a few pixels short of the screen's right edge */
            if (x + BORDER.x >= screen.width || u < 0 || v < 0 || u >= room.width || v >= room.height) continue;
            const s = ((y + BORDER.y) * screen.width + x + BORDER.x) * 3;
            const p = (v * room.width + u) * 4;
            all++;
            if ([0, 1, 2].every(c => Math.abs((screen.rgb[s + c] ?? 0) - (room.pixels[p + c] ?? 0)) <= DITHER)) same++;
        }
    return all === 0 ? 0 : same / all;
}

const rom = process.env['LOM_ROM'] ?? '';
const snapshots = process.env['LOM_SNAPSHOTS'] ?? '';
/* the runs' folder, where the variable names one of its runs */
const runsFolder = snapshots && (/^[0-9a-f]{12}-/.test(path.basename(snapshots)) ? path.dirname(snapshots) : snapshots);

/**
 * Rooms the runs name and never show: one is asked for by poking its id, and the game shows another of
 * its map's; in the other the status menu stays open.
 */
const NEVER_SHOWN: readonly number[] = [115, 710];

describe.skipIf(!rom || !runsFolder)("Legend of Mana's painted rooms beside the game's screen", () => {
    it('LOM-14, LOM-15: the painting is the screen, pixel for pixel, and the player and chests stand on their own sprites', () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            const rooms = new Map<number, { room: LomRoomFloorplan; land: string }>();
            for (const { id } of LOM_LANDS) for (const room of index.landRooms(id)) rooms.set(room.sceneId, { room, land: id });
            const pictures = new Map<number, LomPicture>();
            const places = new Map<string, { best: number; shifted: number }>();
            const named = new Set<number>();
            const heroes: Array<{ on: number; beside: number }> = [];
            const chests = new Map<string, { on: number; beside: number }>();
            for (const run of fs.readdirSync(runsFolder))
                for (const frame of fs.readdirSync(path.join(runsFolder, run))) {
                    const folder = path.join(runsFolder, run, frame);
                    if (!fs.existsSync(path.join(folder, 'ram.bin')) || !fs.existsSync(path.join(folder, 'screen.png'))) continue;
                    const psx = consolePsx(LOM_US_BUILD);
                    psx.ram.set(fs.readFileSync(path.join(folder, 'ram.bin')));
                    const state = lomSource.createSession(psx.memory)?.poll();
                    const roomId = state?.position?.roomId;
                    const known = roomId === undefined ? undefined : rooms.get(roomId);
                    if (!state?.position || roomId === undefined || !known) continue;
                    const { room, land } = known;
                    const picture = pictures.get(roomId) ?? index.picture(room);
                    pictures.set(roomId, picture);
                    const ram = new DataView(psx.ram.buffer, psx.ram.byteOffset);
                    const camera = [0, 8].map(i => ram.getInt32((LOM_ADDR_SCENE_CAMERA & 0x1fffff) + i, true) / 256);
                    const [cameraX = 0, cameraZ = 0] = camera;
                    const corner = [Math.floor(-cameraX), Math.floor(picture.height - SCREEN.h + cameraZ / 2)] as const;
                    const screen = readPng(path.join(folder, 'screen.png'));
                    const share = sameShare(screen, picture, corner);
                    named.add(roomId);
                    /* a menu, a fade, a battle's flash; a room no frame shows fails below */
                    if (share < 0.75) continue;
                    const key = `${roomId}:${corner.join()}`;
                    const shifted = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx = 0, dy = 0]) => sameShare(screen, picture, [corner[0] + dx, corner[1] + dy])));
                    if (share > (places.get(key)?.best ?? 0)) places.set(key, { best: share, shifted });

                    /* the affine the Map is given, from the state's position to the picture's pixel and the screen's */
                    const layer = buildLomLandMap({ id: land, name: land }, [room], index.findLand).location.map?.layers[0];
                    const [a, , , , d] = layer?.affine ?? [];
                    if (a === undefined || d === undefined) throw new Error('no affine');
                    /* how much of the screen isn't the painting where a sprite's feet are said to be, and 40 pixels either side */
                    const standing = ([x, , z]: readonly [number, number, number]) => {
                        const feet = { x: Math.round(x - corner[0]), y: Math.round((d * z) / a + picture.height - corner[1]) };
                        if (feet.x < 46 || feet.x > SCREEN.w - 60 || feet.y < 40 || feet.y > SCREEN.h) return [];
                        const isSprite = (dx: number) =>
                            1 - sameShare(screen, picture, corner, { x: feet.x - 6 + dx, y: feet.y - 24, w: 12, h: 20 });
                        return [{ on: isSprite(0), beside: Math.min(isSprite(-40), isSprite(40)) }];
                    };
                    const { x, y, z } = state.position;
                    heroes.push(...standing([x, y, z]));
                    const pins = layer?.landmarks.filter(l => l.id.startsWith('chest_')) ?? [];
                    for (const pin of pins) for (const at of standing(pin.world)) chests.set(`${pin.id}:${key}`, at);
                }
            const seen = [...places.values()];
            const matched = new Set([...places.keys()].map(k => Number(k.split(':')[0])));
            expect(matched.size).toBeGreaterThan(8);
            expect([...named].filter(id => !matched.has(id) && !NEVER_SHOWN.includes(id))).toEqual([]);
            /* the best frame of each place, and what a pixel's shift any way would do to it */
            expect(Math.min(...seen.map(p => p.best))).toBeGreaterThan(0.78);
            expect(seen.filter(p => p.best > 0.9).length).toBeGreaterThan(8);
            expect(Math.min(...seen.map(p => p.best - p.shifted))).toBeGreaterThan(0.05);
            /* something in the picture may stand before the player, and a chest is there only while it's placed */
            const middle = (of: ReadonlyArray<{ on: number }>) => [...of].map(s => s.on).sort((m, n) => m - n)[of.length >> 1];
            expect(heroes.length).toBeGreaterThan(100);
            expect(middle(heroes)).toBeGreaterThan(0.8);
            expect(chests.size).toBeGreaterThan(5);
            expect(middle([...chests.values()])).toBeGreaterThan(0.8);
            expect(Math.max(...[...heroes, ...chests.values()].map(s => s.beside))).toBeLessThan(0.5);
        });
        /* not a budget: every room of the disc, and the runs' 2 MiB snapshots */
    }, 600_000);
});
