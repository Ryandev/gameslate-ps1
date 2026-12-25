import fs from 'node:fs';
import path from 'node:path';
import { isPinCollected, type GameState, type MapLandmark } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_ADDR_SCRIPT_WORDS,
    LOM_CHARACTER,
    LOM_CHEST_FLAGS,
    LOM_CHESTS_SET,
    LOM_OVERLAY_FIELD,
    LOM_OVERLAY_WMAP,
    LOM_US_BUILD,
} from './addresses.js';
import { CD_RES_FIELD_SCENE_BASE, openLomCdIndex } from './decompress.js';
import { withLomDisc } from './disc.fixtures.js';
import { buildLomLandMap } from './map.js';
import { lomPack } from './pack.js';
import { LOM_LANDS } from './places.js';
import { indexLomDiscScenes, lomRoomByCode, lomRoomsOfMaps, type LomRoomChest, type LomRoomFloorplan } from './skmap.js';
import { lomSource } from './source.js';

const SCENES = 935;
const CHEST_BYTES = LOM_CHEST_FLAGS.end - LOM_CHEST_FLAGS.start;

const pinsOf = (rooms: readonly LomRoomFloorplan[]): MapLandmark[] =>
    (buildLomLandMap({ id: 'home', name: 'Home' }, rooms, () => undefined).location.map?.layers ?? [])
        .flatMap(l => l.landmarks)
        .filter(p => p.id.startsWith('chest_'));

const roomOf = (opened: ReadonlyArray<LomRoomChest['opened']>): LomRoomFloorplan => ({
    sceneId: 18,
    sceneCode: 'MHM_RM00',
    landLocationId: 'home',
    mapId: 7,
    roomOfMap: 0,
    width: 400,
    depth: 300,
    polygons: [],
    exits: [],
    spawns: [],
    chests: opened.map((o, i) => ({ position: [40 + 40 * i, 0, 100], opened: o })),
});

const statusOf = (psx: ReturnType<typeof consolePsx>): GameState => {
    const state = lomSource.createSession(psx.memory)?.poll();
    if (!state) throw new Error('null state');
    return state;
};

/** The game past its title, every script variable but the chests' set. */
function consoleWith(chestByte?: number, value = 0, overlay: number = LOM_OVERLAY_FIELD) {
    const psx = consolePsx(LOM_US_BUILD);
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_A, 11);
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_B, 19);
    psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 0xff);
    psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, overlay);
    [...'Shiloh'].forEach((c, i) => psx.write(LOM_ADDR_HERO_RECORD + i, 1, c.charCodeAt(0)));
    psx.write(LOM_ADDR_HERO_RECORD + LOM_CHARACTER.HP, 2, 50);
    for (let i = 0; i < 0x200; i++) {
        const isChests = i >= LOM_CHEST_FLAGS.start && i < LOM_CHEST_FLAGS.end;
        psx.write(LOM_ADDR_SCRIPT_WORDS + i, 1, isChests ? 0 : 0xff);
    }
    if (chestByte !== undefined) psx.write(LOM_ADDR_SCRIPT_WORDS + LOM_CHEST_FLAGS.start + chestByte, 1, value);
    return psx;
}

describe('Legend of Mana chests', () => {
    it("LOM-07: each chest's saved flag ticks its own pin, whatever the variables cleared on leaving a land hold", () => {
        const pins = pinsOf([roomOf([{ index: 0, mask: 0x01 }, { index: 25, mask: 0x02 }, { index: CHEST_BYTES - 1, mask: 0x80 }])]);
        expect(pins).toHaveLength(3);
        const ticked = (psx: ReturnType<typeof consoleWith>) => pins.map(p => (isPinCollected(p, [], statusOf(psx)) ? 1 : 0));
        expect(ticked(consoleWith())).toEqual([0, 0, 0]);
        expect(ticked(consoleWith(0, 0x01))).toEqual([1, 0, 0]);
        expect(ticked(consoleWith(25, 0x02))).toEqual([0, 1, 0]);
        expect(ticked(consoleWith(25, 0xfd))).toEqual([0, 0, 0]);
        expect(ticked(consoleWith(CHEST_BYTES - 1, 0x80))).toEqual([0, 0, 1]);
        expect(lomPack.catalogue.flagSets).toEqual([LOM_CHESTS_SET]);
    });

    it('LOM-07: a chest stays ticked on the World Map, between rooms and in a story film', () => {
        const [pin] = pinsOf([roomOf([{ index: 0, mask: 0x01 }])]);
        if (!pin) throw new Error('no pin');
        const film = consoleWith(0, 0x01, 0);
        film.write(LOM_ADDR_GAME_STATE, 4, 9);
        const seen = [consoleWith(0, 0x01, LOM_OVERLAY_WMAP), consoleWith(0, 0x01, 0), film].map(statusOf);
        expect(seen.map(s => s.locationId === 'world-map' || s.phase)).toEqual([true, 'loading', 'cutscene']);
        expect(seen.map(s => isPinCollected(pin, [], s))).toEqual([true, true, true]);
    });

    it('LOM-07: a failed read of the flags aborts the sample', () => {
        const reads = readsThatDontAbort(consoleWith(0, 0x01).memory, m => lomSource.createSession(m)?.poll() ?? null);
        expect(reads.reads).toContain(LOM_ADDR_SCRIPT_WORDS + LOM_CHEST_FLAGS.start);
        expect(reads.survivors).toEqual([]);
    });

    it('LOM-08: a chest the game keeps no flag for is pinned and never ticked', () => {
        const [pin] = pinsOf([roomOf([null])]);
        expect(pin?.label).toBe('Treasure Chest');
        expect(pin?.collectedBy).toBeUndefined();
    });

    const rom = process.env['LOM_ROM'] ?? '';
    it.skipIf(!rom)("LOM-07, LOM-08, LOM-09: on the disc every chest but one Event's ticks, and stands inside its room", () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            const files = openLomCdIndex(disc);
            /* every door of the disc, where a build reads its land's alone */
            const roomsOfMaps = lomRoomsOfMaps(
                Array.from({ length: SCENES }, (_, id) => files?.readResource(CD_RES_FIELD_SCENE_BASE + id) ?? new Uint8Array(0)),
            );
            const idOfCode = new Map(LOM_LANDS.flatMap(l => index.landRooms(l.id)).map(r => [r.sceneCode, r.sceneId]));
            let [past, agree] = [0, 0];
            const untold: number[] = [];
            const outside: number[] = [];
            let ticks = 0;
            for (const land of LOM_LANDS) {
                for (const room of index.landRooms(land.id)) {
                    const told = roomsOfMaps.get(room.sceneId);
                    const coded = lomRoomByCode(room.sceneCode, code => roomsOfMaps.get(idOfCode.get(code) ?? -1));
                    expect(room.roomOfMap, `scene ${room.sceneId}`).toBe(told ?? coded ?? 0);
                    /* the codes are a sound guess for the scenes no door leads to: the doors never gainsay one */
                    if (told !== undefined && coded !== undefined) {
                        expect(coded, room.sceneCode).toBe(told);
                        agree += 1;
                    }
                    past += room.roomOfMap > 0 ? 1 : 0;
                    const bits = room.chests.flatMap(c => (c.opened ? [`${c.opened.index}:${c.opened.mask}`] : []));
                    expect(new Set(bits).size, `scene ${room.sceneId}`).toBe(bits.length);
                    ticks += bits.length;
                    if (bits.length < room.chests.length) untold.push(room.sceneId);
                    if (room.chests.some(({ position: [x, , z] }) => x > room.width || z > room.depth)) outside.push(room.sceneId);
                }
            }
            expect(past).toBeGreaterThan(100);
            expect(agree).toBeGreaterThan(20);
            expect(untold).toEqual([65]);
            expect(outside).toEqual([]);
            expect(ticks).toBeGreaterThan(150);
        });
        /* not a budget: it reads every room of the disc */
    }, 300_000);

    /* The recipe's run (verify/legend-of-mana-chests.steps): the game itself opens each chest. Every
       expectation is read from the disc and the snapshots. */
    const run = process.env['LOM_CHEST_RUN'] ?? '';
    it.skipIf(!run || !rom)('LOM-07: as the game opens a chest, the pin beside the player ticks, and stays ticked out on the World Map', () => {
        withLomDisc(rom, disc => {
            const index = indexLomDiscScenes(disc);
            const drawn = LOM_LANDS.flatMap(l => index.landRooms(l.id));
            const pins = new Map(drawn.map(room => [room.sceneId, pinsOf([room])]));
            const all = [...pins.values()].flat();
            const rooms = new Set<number>();
            const pastFirstRoom = new Set<number>();
            let [opened, wentOut] = [0, 0];
            let last: { state: GameState; ticked: string[] } | undefined;
            for (const frame of fs.readdirSync(run).sort()) {
                const file = path.join(run, frame, 'ram.bin');
                if (!fs.existsSync(file)) continue;
                const psx = consolePsx(LOM_US_BUILD);
                psx.ram.set(fs.readFileSync(file));
                const state = lomSource.createSession(psx.memory)?.poll();
                /* the logos and menus before the first room */
                if (!last && state?.position?.roomId === undefined) continue;
                if (!state) throw new Error(`${frame} decodes to nothing`);
                const ticked = all.filter(p => isPinCollected(p, [], state)).map(p => p.id);
                const known = last?.ticked ?? [];
                expect(ticked, frame).toEqual(expect.arrayContaining(known));
                const fresh = ticked.filter(id => !known.includes(id));
                const [was, is] = [last?.state, state].map(s => s?.flagSets?.[LOM_CHESTS_SET] ?? []);
                const flips = (is ?? []).flatMap((b, i) => [...((b ^ (was?.[i] ?? 0)) >>> 0).toString(2)].filter(d => d === '1'));
                expect(flips.length, frame).toBe(fresh.length > 0 ? 1 : 0);
                const { position } = state;
                if (fresh.length > 0) {
                    if (!position || position.roomId === undefined) throw new Error(`${frame}: a chest opened with the player nowhere`);
                    const away = (p: MapLandmark) => Math.hypot(p.world[0] - position.x, p.world[2] - position.z);
                    const [nearest] = [...(pins.get(position.roomId) ?? [])].sort((a, b) => away(a) - away(b));
                    /* a room the disc holds twice, before and after an Event, has the one chest in both */
                    expect(fresh.filter(id => id.startsWith(`chest_s${position.roomId}_`)), frame).toEqual([nearest?.id]);
                    rooms.add(position.roomId);
                    if (drawn.some(r => r.sceneId === position.roomId && r.roomOfMap > 0))
                        pastFirstRoom.add(position.roomId);
                    opened += 1;
                }
                if (state.locationId === 'world-map' && opened > 0) wentOut += 1;
                last = { state, ticked };
            }
            expect(opened).toBeGreaterThanOrEqual(3);
            expect(rooms.size).toBeGreaterThanOrEqual(3);
            expect(pastFirstRoom.size).toBeGreaterThan(0);
            expect(wentOut).toBeGreaterThan(0);
        });
        /* not a budget: the disc's every room, and the run's 2 MiB snapshots */
    }, 300_000);
});
