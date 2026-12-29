import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    LOM_ADDR_FIELD_ACTOR_HEAP,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_BRIGHTNESS,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_MAP_BOUNDS,
    LOM_ADDR_SECONDARY_OVERLAY,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_HEAP_ACTIVE,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_OVERLAY_MENU,
    LOM_US_BUILD,
} from './addresses.js';
import { withLomDisc } from './disc.fixtures.js';
import { LOM_LANDS } from './places.js';
import { indexLomDiscScenes } from './skmap.js';
import { isLomChest, lomSource, readLomRaw } from './source.js';
import { mustState, seedReadyHero } from './source.fixtures.js';

const [WIDTH, DEPTH] = [400, 480];

/** A room 400 wide and 480 deep, with one person at a place in it. */
function consoleWith(x: number, z: number, isLoaded = true) {
    const psx = consolePsx(LOM_US_BUILD);
    seedReadyHero(psx);
    const person = LOM_ADDR_FIELD_ACTORS + 3 * LOM_FIELD_ACTOR_STRIDE;
    psx.write(person + LOM_FIELD_ACTOR.PRESENCE, 1, 0);
    psx.write(person + LOM_FIELD_ACTOR.X, 4, x * 256);
    psx.write(person + LOM_FIELD_ACTOR.Z, 4, z * 256);
    /* they can be spoken to */
    psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + 3 * LOM_FIELD_STATE_STRIDE + LOM_FIELD_STATE.ENABLED_EVENTS, 1);
    psx.write(LOM_ADDR_MAP_BOUNDS, 2, isLoaded ? WIDTH : 0);
    psx.write(LOM_ADDR_MAP_BOUNDS + 2, 2, isLoaded ? DEPTH : 0);
    return psx;
}

const peopleAt = (...at: Parameters<typeof consoleWith>): number =>
    mustState(consoleWith(...at), 1).npcs?.length ?? 0;

describe('Legend of Mana: the people of a room', () => {
    it.each([
        ['in the middle', 200, 240, 1],
        ['64 pixels off its left', -64, 240, 1],
        ['65 pixels off its left', -65, 240, 0],
        ['64 pixels off its right', WIDTH + 64, 240, 1],
        ['65 pixels off its right', WIDTH + 65, 240, 0],
        /* a pixel is two steps of depth */
        ['64 pixels below it', 200, -128, 1],
        ['65 pixels below it', 200, -130, 0],
        ['64 pixels above it', 200, DEPTH + 128, 1],
        ['65 pixels above it', 200, DEPTH + 130, 0],
    ])('LOM-19: someone %s', (_, x, z, people) => {
        expect(peopleAt(x, z)).toBe(people);
    });

    it('LOM-28: what the game gives no name is a person or an object, since it stands both in a room the same way', () => {
        expect(mustState(consoleWith(200, 240), 1).npcs?.map(n => n.label)).toEqual(['Person or object']);
    });

    it('LOM-26: a chest is nobody, though the game stands it in the room as it does people', () => {
        const psx = consoleWith(200, 240);
        const other = LOM_ADDR_FIELD_ACTORS + 3 * LOM_FIELD_ACTOR_STRIDE;
        psx.write(other + LOM_FIELD_ACTOR.RESOURCE_INDEX, 1, 8);
        const key = LOM_ADDR_FIELD_OBJECT_STATES + 3 * LOM_FIELD_STATE_STRIDE + LOM_FIELD_STATE.KEY;
        psx.write(key, 1, 0x13);
        expect(mustState(psx, 1).npcs).toEqual([]);
        psx.write(key, 1, 0x14);
        expect(mustState(psx, 1).npcs).toHaveLength(1);
    });

    /** Its room played in, with the screen's red, green and blue as the game's fade has them. */
    function litBy(red: number, green: number, blue: number) {
        const psx = consoleWith(200, 240);
        psx.writeU32(LOM_ADDR_FIELD_ACTOR_HEAP, LOM_FIELD_ACTOR_HEAP_ACTIVE);
        [red, green, blue].forEach((level, i) => psx.write(LOM_ADDR_FIELD_BRIGHTNESS + i * 2, 2, level));
        return psx;
    }

    it('LOM-29: while the screen is black the room is still loading: nobody is marked in it, nor the player', () => {
        const black = mustState(litBy(0, 0, 0), 1);
        expect([black.phase, black.position, black.npcs ?? []]).toEqual(['loading', null, []]);
        for (const lit of [litBy(8, 8, 8), litBy(0x100, 0x100, 0x100), litBy(0, 0, 0x100)]) {
            const shown = mustState(lit, 1);
            expect([shown.phase, shown.position?.roomId, shown.npcs?.length]).toEqual(['in_stage', 18, 1]);
        }
    });

    it('LOM-29: a menu over a black field is a menu', () => {
        const psx = litBy(0, 0, 0);
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_MENU);
        psx.writeU32(LOM_ADDR_FIELD_ACTOR_HEAP, 0x0529051d);
        expect(mustState(psx, 1).phase).toBe('paused');
    });

    it('LOM-29: a read of the fade that fails stops the sample', () => {
        const { reads, survivors } = readsThatDontAbort(litBy(0x100, 0x100, 0x100).memory, m => lomSource.createSession(m)?.poll() ?? null);
        expect(reads).toContain(LOM_ADDR_FIELD_BRIGHTNESS);
        expect(survivors).toEqual([]);
    });

    it('LOM-19: nobody is left out before the first room', () => {
        expect(peopleAt(1000, 1000, false)).toBe(1);
    });

    it("LOM-19: a read of the room's size that fails stops the sample", () => {
        const { reads, survivors } = readsThatDontAbort(consoleWith(200, 240).memory, m => lomSource.createSession(m)?.poll() ?? null);
        expect(reads).toContain(LOM_ADDR_MAP_BOUNDS);
        expect(survivors).toEqual([]);
    });
});

const rom = process.env['LOM_ROM'] ?? '';
/* the road run's poke asks for this scene as the first room of its map, where its doors name the second */
const ASKED_WRONG = 115;
/* pixels off the room that nobody stands within */
const NOWHERE_NEAR = 500;
/* Home's workshop keeps its unused golems, and the empty stands of the used ones, 215 pixels off */
const GOLEM_WORKSHOP = 26;
const PARKED_GOLEMS = new Set([3, 4, 5, 9, 10, 11].map(slot => `${GOLEM_WORKSHOP}/actor-${slot}`));
const snapshots = process.env['LOM_SNAPSHOTS'] ?? '';

describe.skipIf(!rom || !snapshots)('Legend of Mana: the people of the recorded rooms (LOM_ROM, LOM_SNAPSHOTS)', () => {
    it("LOM-19: the room's size is that of the room its doors name, and only the ones parked far off are left out", () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            const rooms = new Map(LOM_LANDS.flatMap(l => index.landRooms(l.id)).map(r => [r.sceneId, r]));
            const runs = path.dirname(snapshots);
            const sizes = new Map<number, { right: number; wrong: number }>();
            const near: string[] = [];
            const parked = new Set<number>();
            for (const run of fs.readdirSync(runs))
                for (const frame of fs.readdirSync(path.join(runs, run))) {
                    const file = path.join(runs, run, frame, 'ram.bin');
                    if (!fs.existsSync(file)) continue;
                    const psx = consolePsx(LOM_US_BUILD);
                    psx.ram.set(fs.readFileSync(file));
                    const raw = readLomRaw(psx.memory);
                    const state = lomSource.createSession(psx.memory)?.poll();
                    const room = rooms.get(state?.position?.roomId ?? -1);
                    if (!raw || !room || state?.phase !== 'in_stage' || raw.fieldScenePending !== 0) continue;
                    const size = sizes.get(room.sceneId) ?? { right: 0, wrong: 0 };
                    sizes.set(room.sceneId, size);
                    /* for a moment, as a room opens, the last one's size is still there */
                    if (raw.room?.width !== room.width || raw.room.depth !== room.depth) {
                        size.wrong += 1;
                        continue;
                    }
                    size.right += 1;
                    const shown = new Set((state.npcs ?? []).map(n => n.id));
                    for (const a of raw.fieldActors) {
                        if (a.slot < 3 || a.presence !== 0 || (a.enabledEvents & 3) === 0 || state.flags.inBattle || isLomChest(a)) continue;
                        const [x, z, up] = [a.x / 256, a.z / 256, -a.y / 256];
                        const off = Math.max(-x, x - room.width, -(z / 2 + up), z / 2 + up - room.depth / 2);
                        if (!shown.has(`actor-${a.slot}`)) parked.add(room.sceneId);
                        /* the game's own people are in the room, or nowhere near it */
                        if (off > 0 && off < NOWHERE_NEAR && !PARKED_GOLEMS.has(`${room.sceneId}/actor-${a.slot}`)) near.push(`${run}/${frame} actor-${a.slot}`);
                        expect(shown.has(`actor-${a.slot}`), `${run}/${frame} actor-${a.slot}`).toBe(off <= 64);
                    }
                }
            expect([...sizes].filter(([, s]) => s.right === 0).map(([id]) => id)).toEqual([ASKED_WRONG]);
            expect(sizes.size).toBeGreaterThan(8);
            expect(near).toEqual([]);
            expect(parked.size).toBeGreaterThan(0);
            /* among them a room that isn't the first of its map file */
            expect([...sizes].some(([id, s]) => s.right > 0 && (rooms.get(id)?.roomOfMap ?? 0) > 0)).toBe(true);
        });
        /* not a budget: every room of the disc, and the runs' 2 MiB snapshots */
    }, 600_000);
});
