import fs from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import type { AssetOutput, InputFile } from '@mabelguide/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { CT_US_BUILD } from './addresses.js';
import { ctExtractor } from './assets.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS } from './places.js';
import { ctSource } from './source.js';

/*
 * The drawn rooms and worlds held against the game itself, with the player's own files: the disc
 * (`CT_ROM`), and every recorded screen of a field or a world (`CT_SNAPSHOTS`, and each run's
 * `snapshots` under `CT_SAVE_RUNS`). Nothing here names a position: the camera, the leader and the
 * picture all come from the recording and the disc.
 */
const DISC_TIMEOUT_MS = 300_000; // drawing every room, on a loaded machine; not a budget
const [rom = '', snapshots = '', saveRuns = ''] = [
    process.env['CT_ROM'],
    process.env['CT_SNAPSHOTS'],
    process.env['CT_SAVE_RUNS'],
];

interface Picture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
    readonly channels: number;
}

function readPng(file: string): Picture {
    const png = fs.readFileSync(file);
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    const channels = png[25] === 6 ? 4 : 3;
    expect([png[24], png[28], png[25] === 2 || png[25] === 6], file).toEqual([8, 0, true]);
    const parts: Buffer[] = [];
    for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12)
        if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
            parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(parts));
    const stride = width * channels;
    const pixels = new Uint8Array(stride * height);
    const byte = (x: number, y: number): number => (x < 0 || y < 0 ? 0 : (pixels[y * stride + x] ?? 0));
    for (let y = 0; y < height; y++)
        for (let x = 0; x < stride; x++) {
            const [a, b, c] = [byte(x - channels, y), byte(x, y - 1), x < channels ? 0 : byte(x - channels, y - 1)];
            const p = a + b - c;
            const nearest = [a, b, c].reduce((best, n) => (Math.abs(p - n) < Math.abs(p - best) ? n : best), a);
            const guess = [0, a, b, (a + b) >> 1, nearest][raw[y * (stride + 1)] ?? 0] ?? 0;
            pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x] ?? 0) + guess;
        }
    return { width, height, pixels, channels };
}

/* the console draws 256 x 216 of the room: how a recording frames it, by its width */
const SCREEN = { width: 256, height: 216 } as const;
const FRAMED: Readonly<Record<number, { left: number; top: number }>> = {
    280: { left: 14, top: 8 }, // BizHawk's, with its border
    256: { left: 0, top: 8 }, // a headless libretro run's
};
/* the camera's corner of the room: 8 px tiles and the pixels within one on a field, pixels on a world */
const FIELD_CAMERA = { tileX: 0x2fd0a, tileY: 0x2fd0e, scrollX: 0x11508, scrollY: 0x1150a };
const WORLD_CAMERA = { x: 0x2e022, y: 0x2e026 };
/* a colour is 5 bits, and each recorder widens it in its own way */
const COLOUR_SLACK = 12;
/* the share of a screen a drawing has: the rest is people, windows, and what moves over the ground.
 * 600 A.D. lies under drifting cloud, which tints nearly all of it and is left out of the drawing */
const LEAST_SHARE = 0.6;
const LEAST_SHARE_OF: ReadonlyMap<number, number> = new Map([[0x1f1, 0.35]]);
const leastOf = (room: number): number => LEAST_SHARE_OF.get(room) ?? LEAST_SHARE;

describe('Chrono Trigger drawn from the disc', () => {
    let fd = -1;
    let file: InputFile;
    const extractor = ctExtractor();
    const built = new Map<string, AssetOutput[]>();
    const build = (id: string): AssetOutput[] => {
        const known = built.get(id) ?? extractor.buildAsset(id, [file]);
        built.set(id, known);
        return known;
    };
    beforeAll(() => {
        if (!rom) return;
        fd = fs.openSync(rom, 'r');
        file = {
            name: 'Chrono Trigger (USA).bin',
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const buf = Buffer.alloc(length);
                return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
            },
        };
    });
    afterAll(() => {
        if (fd >= 0) fs.closeSync(fd);
    });

    const partsOf = (placeId: string): string[] =>
        extractor.listAssets([file], 'folder').assets
            .filter(a => a.id.startsWith('picture-') && a.locations?.includes(placeId))
            .map(a => a.id);

    /** The rooms a part's note says keep their outline, with why. */
    const outlineOnly = (outputs: readonly AssetOutput[]): { room: number; why: string }[] =>
        outputs.flatMap(o =>
            o.kind === 'notes'
                ? (JSON.parse(o.json) as { outlineOnly: { room: number; why: string }[] }).outlineOnly
                : [],
        );

    it.runIf(rom !== '')(
        'CT-14, CT-15, CT-16: draws every world and every room, or lists the room and why',
        () => {
            const undrawn = new Map<number, string>();
            let drawn = 0;
            for (const world of CT_ERA_WORLDS)
                expect(build(world.id).filter(o => o.kind === 'image').map(o => o.id)).toEqual([world.id]);
            for (const place of CT_FIELD_LOCATIONS) {
                const plans = extractor.buildAsset(place.id, [file]);
                const location = plans.find(o => o.kind === 'location');
                if (location?.kind !== 'location') throw new Error(`${place.id}: no place`);
                const layers = location.location.map?.layers ?? [];
                const outputs = partsOf(place.id).flatMap(id => extractor.buildAsset(id, [file]));
                /* its pictures' parts give the place again, the same */
                for (const o of outputs) if (o.kind === 'location') expect(o).toEqual(location);
                const pictures = new Set(outputs.filter(o => o.kind === 'image').map(o => o.id));
                for (const { room, why } of outlineOnly(outputs)) undrawn.set(room, why);
                for (const layer of layers) {
                    const room = layer.rooms[0] ?? -1;
                    expect(pictures.has(layer.id), `${layer.id}: a picture, or a reason`).toBe(!undrawn.has(room));
                    if (pictures.has(layer.id)) drawn++;
                }
            }
            expect(drawn + undrawn.size).toBe(496);
            const bySay = [...undrawn.values()].reduce<Record<string, number>>((n, why) => ({ ...n, [why]: (n[why] ?? 0) + 1 }), {});
            expect(bySay).toEqual({
                'the disc holds no pictures for it': 16,
                'some of its colours are only set as the game runs': 4,
            });
        },
        DISC_TIMEOUT_MS,
    );

    const folders = [
        ...(snapshots ? [snapshots] : []),
        ...(saveRuns ? fs.readdirSync(saveRuns).map(r => path.join(saveRuns, r, 'snapshots')) : []),
    ].filter(f => fs.existsSync(f));
    const frames = folders.flatMap(folder =>
        fs.readdirSync(folder).map(f => path.join(folder, f)).filter(f => fs.existsSync(path.join(f, 'screen.png'))),
    );

    /** What share of the recorded screen the drawing has at the same place, the drawing moved by (dx, dy). */
    function shareMatching(screen: Picture, drawnAt: (x: number, y: number) => number[], dx: number, dy: number): number {
        const frame = FRAMED[screen.width];
        if (!frame) throw new Error(`a screen ${screen.width} wide`);
        let [same, all] = [0, 0];
        for (let y = 4; y < SCREEN.height; y += 5)
            for (let x = 4; x < SCREEN.width; x += 7) {
                const at = ((frame.top + y) * screen.width + frame.left + x) * screen.channels;
                const want = drawnAt(x + dx, y + dy);
                all++;
                if (want.every((c, i) => Math.abs(c - (screen.pixels[at + i] ?? 0)) <= COLOUR_SLACK)) same++;
            }
        return same / all;
    }

    it.runIf(rom !== '' && frames.length > 0)(
        'CT-14, CT-16: a drawing lies exactly where the game has the room, through the pins\' own transform',
        () => {
            const seen = new Map<number, number>();
            for (const dir of frames) {
                const psx = consolePsx(CT_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
                const state = ctSource.createSession(psx.memory)?.poll();
                if (!state?.position || state.phase !== 'in_stage' || state.flags?.['inBattle']) continue;
                const { locationId = '' } = state;
                const world = CT_ERA_WORLDS.find(w => w.id === locationId);
                const roomId = world?.mapId ?? state.position.roomId ?? -1;
                const outputs = world ? build(locationId) : partsOf(locationId).flatMap(build);
                const place = outputs.find(o => o.kind === 'location');
                const layer = place?.kind === 'location' ? place.location.map?.layers.find(l => l.rooms.includes(roomId)) : undefined;
                const picture = outputs.find(o => o.kind === 'image' && o.id === layer?.id);
                
                /* a new game starts on a room the disc has no pictures for */
                if (outlineOnly(outputs).some(o => o.room === roomId)) continue;
                if (!layer || picture?.kind !== 'image' || !('pixels' in picture)) throw new Error(`${dir}: no picture of ${roomId} in ${locationId}`);

                const ram = Buffer.from(psx.ram.buffer, psx.ram.byteOffset, psx.ram.byteLength);
                const corner = (tile: number, scroll: number): number =>
                    ram.readUInt8(tile) * 8 + (ram.readInt16LE(scroll) & 7);
                const [left, top] = world
                    ? [ram.readUInt16LE(WORLD_CAMERA.x), ram.readUInt16LE(WORLD_CAMERA.y)]
                    : [corner(FIELD_CAMERA.tileX, FIELD_CAMERA.scrollX), corner(FIELD_CAMERA.tileY, FIELD_CAMERA.scrollY)];
                const [a, , dx, , d, dy] = layer.affine;
                const toPicture = picture.width / 1000;
                const drawnAt = (x: number, y: number): number[] => {
                    /* the middle of the game's pixel, through the transform every pin goes through */
                    const px = Math.floor((a * (left + x + 0.5) + dx) * toPicture);
                    const py = Math.floor((d * -(top + y + 0.5) + dy) * toPicture);
                    const at = (py * picture.width + px) * 4;
                    return [0, 1, 2].map(i => picture.pixels[at + i] ?? 0);
                };
                const screen = readPng(path.join(dir, 'screen.png'));
                const here = shareMatching(screen, drawnAt, 0, 0);
                seen.set(roomId, Math.max(here, seen.get(roomId) ?? 0));
                if (here < leastOf(roomId)) continue;
                /* the leader stands in the part of the room on the screen */
                expect(state.position.x - left, dir).toBeGreaterThanOrEqual(0);
                expect(state.position.x - left, dir).toBeLessThanOrEqual(SCREEN.width);
                for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
                    expect(shareMatching(screen, drawnAt, x, y), `${dir}: ${x},${y} off`).toBeLessThan(here);
            }
            expect(seen.size).toBeGreaterThan(0);
            /* a screen caught in a fade or under a window can't match, so each room by its best */
            for (const [room, best] of seen) 
                expect(best, `room ${room.toString(16)}`).toBeGreaterThan(leastOf(room));
        },
        DISC_TIMEOUT_MS,
    );
});
