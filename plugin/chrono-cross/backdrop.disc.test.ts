import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { ADDR, FIELD_ENTITY } from './addresses.js';
import { throughCamera, type CcBackdrop } from './backdrop.js';
import { pointOnFloor, withDisc, type TestDisc } from './disc.fixtures.js';
import { longestDrawList, type DrawnShape } from './draw-lists.fixtures.js';
import { buildCcLocationMap } from './map.js';
import { backdropPicture } from './painted.js';
import { CC_MAP_LOCATIONS, isWorldMapRoom } from './places.js';
import { ccSource } from './source.js';
import type { RoomWalkmesh } from './walkmesh.js';

const BUILD = 'SLUS-01041.3d7086f2';
const rom = process.env['CC_CD1_ROM'] ?? '';
/* the chest run alone visits five rooms: without it there is too little to compare */
const runs = process.env['CC_CHEST_RUN']
    ? ['CC_SNAPSHOTS', 'CC_CHEST_RUN', 'CC_GIFT_RUN', 'CC_WORLD_MAP_RUN', 'CC_ITEMS_RUN', 'CC_STORY_RUN'].flatMap(name => process.env[name] ?? [])
    : [];

/** The leader's colours are always the first row of the party's: (0, 240) in video memory. */
const LEADER_COLOURS = 240 << 6;
/** The boat the player sails: (256, 224). */
const BOAT_COLOURS = (224 << 6) | 16;
const WORLD_MAP_SEA = 250;
const PLACES_A_ROOM = 6;
/** pixels from the middle of the leader's feet: a stride moves them about this much */
const STRIDE = 8;
/** The boat's keel is lower than its middle, on the World Map's sea. */
const KEEL = 12;

/** At sea the game hides the leader and draws the boat, which is the player's place then (CC-09). */
function isLeaderHidden(memory: GameMemory): boolean {
    const wordAt = (at: number): number => memory.read(BigInt(at), 4)?.readUInt32LE(0) ?? NaN;
    const leader = wordAt(ADDR.FIELD_ENTITY_ARRAY_PTR) + wordAt(ADDR.PARTY_ENTITY_IDX) * FIELD_ENTITY.STRIDE;
    return (wordAt(leader + FIELD_ENTITY.FLAGS38) & FIELD_ENTITY.HIDDEN_OR_CONTROLLER_MASK) !== 0;
}

const signed11 = (n: number): number => (n << 21) >> 21;

/** The middle of the lowest edge of the shapes in these colours. */
function feetOf(shapes: readonly DrawnShape[], colours: number): [number, number] | null {
    const corners = shapes
        .filter(({ kind, words }) => kind < 0x40 && (kind & 4) !== 0 && (words[2] ?? 0) >>> 16 === colours)
        .flatMap(({ kind, words }) => {
            const step = kind & 16 ? 3 : 2;
            return Array.from({ length: kind & 8 ? 4 : 3 }, (_, i) => words[1 + step * i] ?? 0);
        });
    if (corners.length < 60) return null;
    const across = corners.map(signed11);
    return [(Math.min(...across) + Math.max(...across)) / 2, Math.max(...corners.map(c => signed11(c >> 16)))];
}

/** The share of the list's sprites that are pieces of this room's backdrop, where the disc puts them. */
function shareOf(shapes: readonly DrawnShape[], backdrop: CcBackdrop): number {
    const places = new Set(backdrop.pieces.map(p => `${p.x},${p.y}`));
    const sprites = shapes.filter(s => s.kind >= 0x60);
    const own = sprites.filter(({ words: [, at = 0] }) => places.has(`${(at << 16) >> 16},${at >> 16}`));
    return sprites.length < 200 ? 0 : own.length / sprites.length;
}

const SPOTS = 12;
const DARKEST = 16;
/** Of the ground in the picture's frame, the share that isn't left empty or black, by spots spread over each triangle. */
function paintedShare(room: RoomWalkmesh, b: CcBackdrop): number {
    const { width, height, pixels } = backdropPicture(b);
    const scale = width / b.width;
    let [all, painted] = [0, 0];
    for (const t of room.triangles.filter(tri => tri.walkable)) {
        const seen = [t.v0, t.v1, t.v2].flatMap(v => {
            const at = throughCamera(b.camera, room.vertices[v] ?? [NaN, NaN, NaN]);
            return at ? [[at[0] - b.left - b.width / 2, at[1] - b.top - b.height / 2] as const] : [];
        });
        const [p, q, r] = seen;
        if (!p || !q || !r) continue;
        const area = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]));
        for (let i = 0; i < SPOTS; i++)
            for (let j = 0; i + j < SPOTS; j++) {
                const along = (k: 0 | 1): number => p[k] + ((q[k] - p[k]) * (i + 0.33) + (r[k] - p[k]) * (j + 0.33)) / SPOTS;
                const [u, v] = [along(0), along(1)];
                if (Math.abs(u) >= b.width / 2 || Math.abs(v) >= b.height / 2) continue;
                const at = 4 * (Math.floor(height / 2 + scale * v) * width + Math.floor(width / 2 + scale * u));
                all += area;
                if (Math.max(...pixels.subarray(at, at + 3)) >= DARKEST) painted += area;
            }
    }
    return all === 0 ? 0 : painted / all;
}

const roomsOfDisc = (disc: number): Set<number> => new Set(CC_MAP_LOCATIONS.filter(l => (l.disc ?? disc) === disc).flatMap(l => l.rooms));

/** A room's floor as the map build writes it. */
function floorOf(disc: TestDisc, id: number, discNumber: 1 | 2) {
    const room = disc.room(id);
    return room && buildCcLocationMap({ id: 'place', name: 'Place', discNumber }, [room], disc.view).location.map.layers[0];
}

describe('Chrono Cross backdrops against the recorded runs', () => {
    it.skipIf(!rom || runs.length === 0)(
        "CC-18: the state's place is where the console was drawing the party's leader on the painted picture, in every recorded room",
        () => {
            const off = new Map<number, number[]>();
            const tried = new Set<string>();
            withDisc(rom, disc => {
                for (const file of runs.flatMap(run => fs.readdirSync(run).sort().map(frame => path.join(run, frame, 'ram.bin')))) {
                    if (!fs.existsSync(file)) continue;
                    const ram = new Uint8Array(fs.readFileSync(file));
                    const psx = consolePsx(BUILD);
                    psx.ram.set(ram);
                    const position = ccSource.createSession(psx.memory)?.poll()?.position;
                    if (position?.roomId === undefined) continue;
                    const { x, z, roomId } = position;
                    const seen = off.get(roomId) ?? [];
                    if (seen.length >= PLACES_A_ROOM || tried.has(`${roomId},${x},${z}`)) continue;
                    const backdrop = disc.backdrop(roomId);
                    const floor = floorOf(disc, roomId, 1);
                    if (!backdrop || !floor?.camera) continue;
                    const shapes = longestDrawList(ram);
                    /* a room still loading draws the last one's */
                    if (shareOf(shapes, backdrop) < 0.98) continue;
                    const feet = feetOf(shapes, isLeaderHidden(psx.memory) ? BOAT_COLOURS : LEADER_COLOURS);
                    if (!feet) continue;
                    tried.add(`${roomId},${x},${z}`);
                    const at = pointOnFloor(floor, position);
                    const scale = 1000 / Math.max(backdrop.width, backdrop.height);
                    off.set(roomId, [...seen, Math.hypot(feet[0] - backdrop.left - at[0] / scale, feet[1] - backdrop.top - at[1] / scale)]);
                }
            });
            const middles = [...off].map(([room, all]) => ({ room, middle: [...all].sort((a, b) => a - b)[all.length >> 1] ?? NaN }));
            expect(middles.length).toBeGreaterThanOrEqual(3);
            expect(middles.map(m => m.room)).toContain(WORLD_MAP_SEA);
            expect(middles.filter(m => !(m.middle < (isWorldMapRoom(m.room) ? KEEL : STRIDE)))).toEqual([]);
        },
        /* not a budget: hundreds of 2 MiB snapshots */
        300_000,
    );

    const roms = [rom, process.env['CC_CD2_ROM'] ?? ''].filter(Boolean);
    it.runIf(roms.length === 2)('CC-19: every room of both discs has its picture, painted where the player walks', () => {
        const none = new Set<number>();
        const dark = new Set<number>();
        for (const [i, file] of roms.entries())
            withDisc(file, disc => {
                for (const id of roomsOfDisc(i + 1)) {
                    const mesh = disc.room(id);
                    if (!mesh) continue;
                    const backdrop = disc.backdrop(id);
                    if (!backdrop) none.add(id);
                    else if (paintedShare(mesh, backdrop) < 0.5) dark.add(id);
                }
            });
        expect([...none]).toEqual([387]);
        /* one looks up a shaft with no ground in sight, the other is the Earth seen from space */
        expect([...dark].sort((a, b) => a - b)).toEqual([519, 534]);
    }, 300_000);

    it.runIf(roms.length === 2)("CC-18: every pin of every painted room of both discs is in front of its floor's camera, where the room's own camera has it", () => {
        const wrong: string[] = [];
        let pins = 0;
        for (const [i, file] of roms.entries())
            withDisc(file, disc => {
                for (const id of roomsOfDisc(i + 1)) {
                    const layer = disc.room(id) && floorOf(disc, id, i === 0 ? 1 : 2);
                    if (!layer?.camera || !layer.viewBox) continue;
                    const { camera, frame } = disc.view(id);
                    if (!frame) throw new Error(`room ${id} has a camera and no picture`);
                    for (const { id: pin, kind, world: [x, y, z] } of layer.landmarks) {
                        if (kind === 'calibration') continue;
                        pins++;
                        const [at, own] = [pointOnFloor(layer, { x, y, z }), throughCamera(camera, [x, -y, z])];
                        const scale = layer.viewBox[0] / frame.width;
                        /* behind the camera is NaN, which is not near */
                        if (!own || !(Math.hypot(at[0] / scale - own[0] + frame.left, at[1] / scale - own[1] + frame.top) <= 0.01)) wrong.push(pin);
                    }
                }
            });
        expect(pins).toBeGreaterThan(1000);
        expect(wrong).toEqual([]);
    }, 300_000);
});
