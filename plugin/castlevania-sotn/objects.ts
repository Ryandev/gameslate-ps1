import { guard } from '@mabelguide/sdk';
import { createPsxCpu, PsxCpuError, type PsxCpu, type PsxHook } from '../psx-cpu.js';
import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import { createPsxGte } from '../psx-gte.js';
import { SOTN_FAR_AWAY, SOTN_LEFT_OUT, SOTN_LEFT_OUT_EVERYWHERE } from './objects-left-out.js';

/*
 * What the game puts in a room beside its tiles (doors, candles, busts, lifts, back walls,
 * water), as the drawing commands the game itself makes of it. Hundreds of kinds of object each
 * draw themselves with code of their own, so rather than tell each one again, the player's own
 * disc's code is run (psx-cpu.ts): the main program, `DRA.BIN` and the stage's overlay, laid in a
 * memory of ours as the console loads them. No other part of the game runs, and nothing of a
 * running one is read or changed.
 *
 * A room is entered as `RunMainEngine` enters it, with every castle flag still clear, so a wall
 * that breaks is whole and a lift stands where the game first puts it. A screen of it is then set
 * up (`InitRoomEntities`), its objects' own update routines run for a few frames, and the game
 * builds its ordering table (`RenderEntities`, `RenderPrimitives`), read back here.
 *
 * Facts, not code, from sotn-decomp (AGPL-3.0; US disc): addresses from `config/symbols.us*.txt`,
 * layouts from `include/game.h`, and which of the game's routines set it up, in what order and with
 * what arguments, from `HandleTitle` (`src/dra/game_handlers.c`) and `RunMainEngine` (`src/dra/5087C.c`).
 */

const EXE_HEADER = 0x800;
const DRA_ADDR = 0x800a0000;
const OVERLAY_ADDR = 0x80180000;
const STACK_TOP = 0x801ffff0;
/* `DRA.BIN` starts with its entry, then the table of routines and pointers `g_api` is filled from */
const API_INIT = 0x800a0004;
const API_WORDS = 78;
/* the first words of `g_api` are the stage's own, copied from its overlay's header */
const OVERLAY_WORDS = 16;

const G = {
    clutIds: 0x8003c104,
    castleTimer: 0x8003c8c4,
    timer: 0x8003c998,
    api: 0x8003c774,
    gpuBuffers: 0x8003cb08,
    currentBuffer: 0x8006c37c,
    currentEntity: 0x8006c3b8,
    clut: 0x8006cbcc,
    primitives: 0x80086fec,
    gfxLoad: 0x80072fa0,
    prevScrollX: 0x80073074,
    tilemap: 0x80073084,
    bgLayer: 0x800730d8,
    entities: 0x800733d8,
    playerX: 0x800973f0,
    playerY: 0x800973f4,
    zEntityCenter: 0x80097408,
    stageId: 0x800974a0,
    clockMinutes: 0x80097c34,
    randomNext: 0x800978b8,
    gpuUsage: 0x8009792c,
} as const;

const API = { initRoomEntities: 0x0c, rooms: 0x10, tileLayers: 0x20 } as const;

const FN = {
    clearOTag: 0x80012c90,
    updateStream: 0x800eb314,
    initRenderer: 0x800ecbf8,
    initClutIds: 0x800ead7c,
    hideBackgrounds: 0x800ece2c,
    destroyPrimitives: 0x800eda94,
    resetDrawEnvs: 0x800edae4,
    destroyEntities: 0x801065f4,
    stopPalettes: 0x800ea538,
    resetGfxLoad: 0x800eaeec,
    loadPalette: 0x800ea5e4,
    loadSharedPalettes: 0x800ead0c,
    updatePalettes: 0x800ea7cc,
    loadGfx: 0x800eaf28,
    loadRoomLayer: 0x800ed9f4,
    unpack: 0x800eb098,
    renderEntities: 0x800ebbac,
    renderPrimitives: 0x800ededc,
    freePrimitives: 0x800ede78,
} as const;

/* routines answered here: the console's own library and BIOS, and sound */
const HOOK = {
    loadImage: 0x80012b24,
    clearImage: 0x80012a90,
    moveImage: 0x80012bec,
    drawSync: 0x8001290c,
    memset: 0x800160d4,
    memcpy: 0x800160c4,
    rand: 0x800160e4,
    srand: 0x800160f4,
    debugWait: 0x800e2438,
    playSfx: 0x801347f8,
    playSfxVolPan: 0x80134714,
    setVolume: 0x80134678,
} as const;

const GPU_BUFFER_BYTES = 0x177f4;
const OT_OFFSET = 0x474;
/* in the drawing environment: the colour the screen is cleared to */
const CLEAR_OFFSET = 0x1d;
/* and the part of video memory drawn on: left, top, width, height */
const CLIP_OFFSET = 4;
/** Slots of the game's ordering table: 0 is drawn first. */
export const SOTN_ORDER_SLOTS = 0x200;
const TABLE_END = 0xffffff;
const GPU_USAGE_BYTES = 0x24;
const CLUT_BANK_BYTES = 0x2000;
const CLUT_BANK_X = [0x200, 0, 0x100] as const;
const CLUT_ROW = 0xf0;
/* the colour tables tiles name, of the game's list of where each lies */
const TILE_CLUTS = 0x200;

const ENTITY_BYTES = 0xbc;
const ENTITY_WORDS = ENTITY_BYTES / 4;
/* slots below are Alucard's and his weapons' */
const STAGE_ENTITY = 64;
const ENTITY_SLOTS = 256;
const E = { x: 0x02, y: 0x06, z: 0x24, id: 0x26, update: 0x28, params: 0x30, flags: 0x34, enemyId: 0x3a, hitParams: 0x44, hitFlags: 0x48, prim: 0x64 } as const;
const PRIM_BYTES = 0x34;
const PRIM_TYPE = 7;
const PRIM_COUNT = 0x500;
const PRIM_DRAW_MODE = 0x32;
const DRAW_HIDE = 8;
const FLAG_HAS_PRIMS = 0x00800000;
/* `EInit`'s last word: up to this, things that aren't foes (breakable, pickup, scenery, door) */
const LAST_NOT_A_FOE = 5;
const PLAYER_Z = 148;

const GFX_LOAD_SLOTS = 16;
const GFX_LOAD_BYTES = 12;
/* `ANIMSET_DRA(1)`'s pictures, the shared ones (flag 0x8000), and a save room's and passage's */
const GFX_SHARED = [1, 0x8000] as const;
const GFX_SAVE_ROOM = 3;
const GFX_PASSAGE = 4;
const LAYER_SAVE_ROOM = 0x20;
const LAYER_PASSAGE = 0x40;
const RECT_ANOTHER_ROOM = 0x80;
const STAGE_SET = 0x7fff;
const PALETTE_KEEP = 0x4000;

const SCREEN_PX = 256;
/** Rows of the game's screen, fewer than a map square's 256. */
export const SOTN_SCREEN_ROWS = 240;
/* the camera rests 4 pixels into a room's first row */
export const SOTN_CAMERA_DOWN = 4;
/* Alucard, far off: near him doors open, lifts start and foes wake */
const PLAYER_AWAY = 0x2000;
/* enough for every kind to have set itself up; more would only move what moves */
const FRAMES = 4;
/* the clock room's left statue stands aside every even minute: an odd one has both shut */
const CLOCK_MINUTES = 1;
const UPDATE_BUDGET = 400_000;
const SETTLE_FRAMES = 40;
/* a picture unpacked: 128 x 128 at 4 bits */
const UNPACKED_BYTES = 0x2000;
const UNPACK_BUDGET = 5_000_000;
/* past this a table's chain is a loop: more than the game's whole budget of primitives */
const MAX_PACKETS = 0x1000;

/** What a stage's objects are drawn with: the disc's own files, and its video memory. */
export interface SotnStageFiles {
    readonly stageDir: string;
    readonly stageId: number;
    /** `SLUS_000.67` with its header, and where its header says it loads */
    readonly exe: Uint8Array;
    readonly exeAddr: number;
    readonly dra: Uint8Array;
    readonly overlay: Uint8Array;
    /** the stage's tiles as the disc loads them; the objects' pictures are added to a copy */
    readonly vram: PsxVram;
    /** pictures already unpacked, kept between the disc's stages: most are asked for in every room */
    readonly unpacked?: SotnUnpacked;
}

/** Pictures the disc's own code unpacked, by the file and address each was packed at. */
export type SotnUnpacked = Map<string, Uint8Array>;

/** A tile layer as the room's objects left it. */
export interface SotnLiveLayer {
    readonly zPriority: number;
    readonly flags: number;
}

/** One screen of a room, ready to draw. It holds until the next one is asked for. */
export interface SotnObjectScreen {
    /** each ordering-table slot's drawing commands, in the order they're drawn */
    readonly slots: ReadonlyMap<number, ReadonlyArray<readonly number[]>>;
    readonly vram: PsxVram;
    /** the stage's overlay as it stands: an unbroken wall's tiles are laid in its layouts */
    readonly overlay: Uint8Array;
    readonly fg: SotnLiveLayer;
    readonly bg: SotnLiveLayer;
    /** the colour the game clears the screen to (0 to 255 each), null when no object here set one */
    readonly clear: readonly [number, number, number] | null;
    /**
     * where each colour table a tile names lies, as the console packs it (x / 16, then y from bit 6),
     * null when no object here moved one
     */
    readonly cluts: Uint16Array | null;
    /** to be told of a shape that couldn't be drawn */
    failed(this: void, why: string): void;
}

export interface SotnRoomObjects {
    /** The screen whose corner is (`x`, `y`) pixels into the room. */
    screen(x: number, y: number): SotnObjectScreen;
}

export interface SotnStageObjects {
    enterRoom(roomIndex: number): SotnRoomObjects;
    /** what was left out because its code failed, by kind, with how often */
    readonly failed: ReadonlyMap<string, number>;
}

/* the console's library and BIOS as far as a stage's objects ask for them */
function libraryHooks(cpuOf: () => PsxCpu, vram: PsxVram): Map<number, PsxHook> {
    let seed = 1;
    const cell = (x: number, y: number): number => (y & (VRAM_H - 1)) * VRAM_W + (x & (VRAM_W - 1));
    const eachPixel = (rect: number, put: (x: number, y: number, n: number) => void): number => {
        const { s16, at } = cpuOf();
        const o = at(rect) >> 1;
        const [x = 0, y = 0, w = 0, h = 0] = s16.subarray(o, o + 4);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, j * w + i);
        return 0;
    };
    const nothing: PsxHook = () => 0;
    return new Map<number, PsxHook>([
        [HOOK.loadImage, (rect, from) => {
            const { u16, at } = cpuOf();
            const o = at(from) >> 1;
            return eachPixel(rect, (x, y, n) => { vram[cell(x, y)] = u16[o + n] ?? 0; });
        }],
        [HOOK.clearImage, (rect, r, g, b) => {
            const colour = ((r & 0xff) >> 3) | (((g & 0xff) >> 3) << 5) | (((b & 0xff) >> 3) << 10);
            return eachPixel(rect, (x, y) => { vram[cell(x, y)] = colour; });
        }],
        [HOOK.moveImage, (rect, toX, toY) => {
            const w = cpuOf().s16[(cpuOf().at(rect) >> 1) + 2] ?? 0;
            return eachPixel(rect, (x, y, n) => { vram[cell(toX + (n % w), toY + Math.floor(n / w))] = vram[cell(x, y)] ?? 0; });
        }],
        [HOOK.drawSync, nothing],
        [HOOK.playSfx, nothing],
        [HOOK.playSfxVolPan, nothing],
        [HOOK.setVolume, nothing],
        [HOOK.memset, (to, value, bytes) => {
            const { u8, at } = cpuOf();
            const o = at(to);
            u8.fill(value, o, o + bytes);
            return to;
        }],
        [HOOK.memcpy, (to, from, bytes) => {
            const { u8, at } = cpuOf();
            const o = at(from);
            u8.copyWithin(at(to), o, o + bytes);
            return to;
        }],
        [HOOK.rand, () => {
            seed = (Math.imul(seed, 0x41c64e6d) + 0x3039) | 0;
            return (seed >>> 16) & 0x7fff;
        }],
        [HOOK.srand, value => {
            seed = value;
            return 0;
        }],
        [HOOK.debugWait, () => {
            throw new PsxCpuError('the game stopped on an error of its own');
        }],
    ]);
}

/*
 * The game's own unpacker, run on a processor to itself, once a picture: run where it's called, it was
 * a third of the build. What it reads never changes: the packed pictures lie in the disc's files.
 */
function unpackHook(cpuOf: () => PsxCpu, stageDir: string, unpacked: SotnUnpacked): PsxHook {
    const own = createPsxCpu({ stackTop: STACK_TOP, hooks: new Map() });
    return (to, from) => {
        const { u8, at } = cpuOf();
        const key = `${at(from) < at(OVERLAY_ADDR) ? '' : stageDir}:${from >>> 0}`;
        let picture = unpacked.get(key);
        if (!picture) {
            own.u8.set(u8);
            /* anything but 0 is the game's own word that it isn't a whole picture */
            const problem = own.call(FN.unpack, [to, from], UNPACK_BUDGET);
            if (problem !== 0) return problem;
            picture = own.u8.slice(own.at(to), own.at(to) + UNPACKED_BYTES);
            unpacked.set(key, picture);
        }
        u8.set(picture, at(to));
        return 0;
    };
}

/* An object that is there on every screen of its room, and one screen its layout places it on. */
interface RoomWideObject {
    readonly slot: number;
    readonly screenX: number;
    readonly screenY: number;
}

/** The disc's own program for a stage: the main one, `DRA.BIN` and the stage's overlay. */
export type SotnProgram = Pick<SotnStageFiles, 'stageId' | 'exe' | 'exeAddr' | 'dra' | 'overlay'>;

/** Lays a stage's program in memory as the console loads it, with the table its parts call each other by. */
export function loadSotnProgram({ u8, s32, at }: PsxCpu, files: SotnProgram): void {
    u8.set(files.exe.subarray(EXE_HEADER), at(files.exeAddr));
    u8.set(files.dra, at(DRA_ADDR));
    u8.set(files.overlay, at(OVERLAY_ADDR));
    const api = at(G.api) >> 2;
    s32.copyWithin(api, at(API_INIT) >> 2, (at(API_INIT) >> 2) + API_WORDS);
    s32.copyWithin(api, at(OVERLAY_ADDR) >> 2, (at(OVERLAY_ADDR) >> 2) + OVERLAY_WORDS);
    s32[at(G.stageId) >> 2] = files.stageId;
}

/**
 * Where an object the stage's layout places stands after its own code's first frame, in pixels from
 * its room's corner. Some kinds set their own place then, whatever the layout says: the castle's
 * flags are all clear here, so it's where a first visit finds it.
 */
export function sotnFirstFramePlace(
    program: SotnProgram,
    { layoutId, entityId, x, y }: { readonly layoutId: number; readonly entityId: number; readonly x: number; readonly y: number },
): { x: number; y: number } {
    const noPictures = new Uint16Array(VRAM_W * VRAM_H);
    const cpu: PsxCpu = createPsxCpu({ stackTop: STACK_TOP, hooks: libraryHooks(() => cpu, noPictures), gte: createPsxGte() });
    const { s16, u16, s32, at, call } = cpu;
    loadSotnProgram(cpu, program);
    const scrollX = Math.floor(x / SCREEN_PX) * SCREEN_PX;
    const scrollY = Math.floor(y / SCREEN_PX) * SCREEN_PX;
    s32[at(G.tilemap + 0x08) >> 2] = scrollX << 16;
    s32[at(G.tilemap + 0x0c) >> 2] = scrollY << 16;
    s16[at(G.entities + E.x) >> 1] = -PLAYER_AWAY;
    call(s32[at(G.api + API.initRoomEntities) >> 2] ?? 0, [layoutId]);
    const half = (e: number, field: number): number => s16[at(e + field) >> 1] ?? 0;
    const found = Array.from({ length: ENTITY_SLOTS - STAGE_ENTITY }, (_, i) => G.entities + (STAGE_ENTITY + i) * ENTITY_BYTES).filter(
        e => (u16[at(e + E.id) >> 1] ?? 0) === entityId && half(e, E.x) + scrollX === x && half(e, E.y) + scrollY === y,
    );
    const [e] = found;
    guard(e !== undefined && found.length === 1, `object 0x${entityId.toString(16)}: the game sets up ${found.length} at its place, not 1`);
    s32[at(G.currentEntity) >> 2] = e;
    call(s32[at(e + E.update) >> 2] ?? 0, [e], UPDATE_BUDGET);
    return { x: half(e, E.x) + scrollX, y: half(e, E.y) + scrollY };
}

/** Loads a stage as the console does and sets the game up as far as its rooms need. */
export function createSotnStageObjects(files: SotnStageFiles): SotnStageObjects {
    const vram = files.vram.slice();
    const hooks = libraryHooks(() => cpu, vram);
    hooks.set(FN.unpack, unpackHook(() => cpu, files.stageDir, files.unpacked ?? new Map<string, Uint8Array>()));
    const cpu: PsxCpu = createPsxCpu({ stackTop: STACK_TOP, hooks, gte: createPsxGte() });
    const { u8, u16, s32, at, call } = cpu;
    const r32 = (a: number): number => s32[at(a) >> 2] ?? 0;
    const w32 = (a: number, v: number): void => { s32[at(a) >> 2] = v; };
    const r16 = (a: number): number => u16[at(a) >> 1] ?? 0;
    const w16 = (a: number, v: number): void => { u16[at(a) >> 1] = v; };
    const byte = (a: number): number => u8[at(a)] ?? 0;
    const zero = (a: number, bytes: number): void => { u8.fill(0, at(a), at(a) + bytes); };
    const failed = new Map<string, number>();
    /* whether an object of a kind and setting is a foe, which its own first frame tells */
    const foes = new Map<number, boolean>();
    const fail = (what: string): void => { failed.set(what, (failed.get(what) ?? 0) + 1); };
    const leftOut = new Set([...SOTN_LEFT_OUT_EVERYWHERE, ...(SOTN_LEFT_OUT[files.stageDir] ?? [])]);
    const farAway = new Set(SOTN_FAR_AWAY[files.stageDir] ?? []);

    /* asked for pictures and colour tables are loaded a piece a frame */
    const settle = (): void => {
        for (let i = 0; i < SETTLE_FRAMES; i++) {
            call(FN.updateStream);
            call(FN.updatePalettes);
            let busy = false;
            for (let k = 0; k < GFX_LOAD_SLOTS; k++) if (r16(G.gfxLoad + k * GFX_LOAD_BYTES + 4) !== 0) busy = true;
            if (!busy) return;
        }
        throw new Error(`${files.stageDir}: its objects' pictures never finish loading`);
    };

    function boot(): void {
        loadSotnProgram(cpu, files);
        w32(G.gpuBuffers, G.gpuBuffers + GPU_BUFFER_BYTES);
        w32(G.gpuBuffers + GPU_BUFFER_BYTES, G.gpuBuffers);
        w32(G.currentBuffer, G.gpuBuffers);
        CLUT_BANK_X.forEach((x, n) => {
            const o = at(G.clut + n * CLUT_BANK_BYTES) >> 1;
            for (let row = 0; row < 16; row++) {
                const from = (CLUT_ROW + row) * VRAM_W + x;
                u16.set(vram.subarray(from, from + 256), o + row * 256);
            }
        });
        call(FN.initRenderer);
        call(FN.initClutIds);
        call(FN.hideBackgrounds);
        call(FN.destroyPrimitives);
        call(FN.resetDrawEnvs);
        call(FN.destroyEntities, [0]);
        call(FN.stopPalettes, [0]);
        call(FN.resetGfxLoad);
        call(FN.loadSharedPalettes);
        for (const set of GFX_SHARED) call(FN.loadGfx, [set]);
        call(FN.loadPalette, [0x8000]);
        settle();
        /* the screen a shape that draws elsewhere for a while gives the console back to */
        for (const buffer of [G.gpuBuffers, G.gpuBuffers + GPU_BUFFER_BYTES]) {
            w16(buffer + CLIP_OFFSET + 4, SCREEN_PX);
            w16(buffer + CLIP_OFFSET + 6, SOTN_SCREEN_ROWS);
        }
        /*
         * The first shape is Alucard's in the game. Some torches flicker by a shape of theirs they
         * never took, which is that one: left free, a door would take it and flicker instead.
         */
        u8[at(G.primitives + PRIM_TYPE)] = 1;
        w16(G.primitives + PRIM_DRAW_MODE, DRAW_HIDE);
        /* what every object's depth is counted from */
        w32(G.zEntityCenter, PLAYER_Z);
        w16(G.entities + E.z, PLAYER_Z);
        w32(G.clockMinutes, CLOCK_MINUTES);
    }

    const entity = (slot: number): number => G.entities + slot * ENTITY_BYTES;
    const entityWord = at(G.entities) >> 2;
    const alive = (slot: number): boolean => s32[entityWord + slot * ENTITY_WORDS + E.update / 4] !== 0;
    const drop = (slot: number): void => {
        const e = entity(slot);
        const prim = r32(e + E.prim);
        if ((r32(e + E.flags) & FLAG_HAS_PRIMS) !== 0 && prim > 0) call(FN.freePrimitives, [prim]);
        zero(e, ENTITY_BYTES);
    };

    const placeOf = (slot: number): number => (r16(entity(slot) + E.x) << 16) | r16(entity(slot) + E.y);
    const placesOf = (): Array<number | null> =>
        Array.from({ length: ENTITY_SLOTS }, (_, s) => (s >= STAGE_ENTITY && alive(s) ? placeOf(s) : null));

    /* the objects of the screen at (x, y) and of those around it, whose edges reach into it */
    function placeObjects(layout: number, x: number, y: number, roomWide: readonly RoomWideObject[]): void {
        for (const dy of [0, -SCREEN_PX, SCREEN_PX]) {
            for (const dx of [0, -SCREEN_PX, SCREEN_PX]) {
                for (const s of layOut(layout, x + dx, y + dy)) {
                    w16(entity(s) + E.x, r16(entity(s) + E.x) + dx);
                    w16(entity(s) + E.y, r16(entity(s) + E.y) + dy);
                }
            }
        }
        const table = at(G.entities);
        for (const { slot, screenX, screenY } of roomWide) {
            if (alive(slot)) continue;
            const others = u8.slice(table, table + ENTITY_SLOTS * ENTITY_BYTES);
            layOut(layout, screenX, screenY);
            const own = u8.slice(at(entity(slot)), at(entity(slot)) + ENTITY_BYTES);
            u8.set(others, table);
            u8.set(own, at(entity(slot)));
            w16(entity(slot) + E.x, r16(entity(slot) + E.x) + screenX - x);
            w16(entity(slot) + E.y, r16(entity(slot) + E.y) + screenY - y);
        }
        for (let s = STAGE_ENTITY; s < ENTITY_SLOTS; s++) {
            const down = ((r16(entity(s) + E.y) << 16) >> 16) + SOTN_CAMERA_DOWN;
            if (alive(s) && farAway.has(r16(entity(s) + E.id)) && (down < 0 || down >= SCREEN_PX)) drop(s);
        }
        scrollTo(x, y);
    }

    /*
     * A slot the layout gives more than one place in the room is one object set up by whichever way in
     * is used, and there from then on: a waterfall, the shelves far behind a hall.
     */
    function roomWideObjects(layout: number, corner: { x: number; y: number }, size: { w: number; h: number }): RoomWideObject[] {
        const before = u8.slice();
        const met = new Map<number, { place: string; object: RoomWideObject }>();
        const wide = new Map<number, RoomWideObject>();
        for (let screenY = corner.y; screenY < corner.y + size.h; screenY += SCREEN_PX)
            for (let screenX = corner.x; screenX < corner.x + size.w; screenX += SCREEN_PX) {
                for (const slot of layOut(layout, screenX, screenY)) {
                    const e = entity(slot);
                    const place = `${((r16(e + E.x) << 16) >> 16) + screenX},${((r16(e + E.y) << 16) >> 16) + screenY}`;
                    const first = met.get(slot);
                    if (!first) met.set(slot, { place, object: { slot, screenX, screenY } });
                    else if (first.place !== place) wide.set(slot, first.object);
                }
                u8.set(before);
            }
        return [...wide.values()];
    }

    const scrollTo = (x: number, y: number): void => {
        w32(G.tilemap + 0x08, x << 16);
        w32(G.tilemap + 0x0c, y << 16);
    };

    /* the game sets up what a room's layout places on the screen at (x, y): the slots it took */
    function layOut(layout: number, x: number, y: number): number[] {
        const before = placesOf();
        scrollTo(x, y);
        /* some rooms are laid out one of several ways, by chance: always the same one here */
        w32(G.randomNext, 0);
        call(r32(G.api + API.initRoomEntities), [layout]);
        const made: number[] = [];
        for (let s = STAGE_ENTITY; s < ENTITY_SLOTS; s++) {
            /* one the last screens placed too is made again, a screen off */
            if (!alive(s) || before[s] === placeOf(s)) continue;
            if (leftOut.has(r16(entity(s) + E.id))) drop(s);
            else made.push(s);
        }
        return made;
    }

    const primTypes = (): Uint8Array =>
        Uint8Array.from({ length: PRIM_COUNT }, (_, i) => byte(G.primitives + i * PRIM_BYTES + PRIM_TYPE));
    /* an object's shapes aren't all on its own list, so what it took is told by what was free before it */
    const freeShapesTakenSince = (before: Uint8Array): void => {
        primTypes().forEach((type, i) => {
            if (type !== 0 && before[i] === 0) zero(G.primitives + i * PRIM_BYTES, PRIM_BYTES);
        });
    };

    /* one object's own frame; one whose code fails is dropped, and the objects it made stay */
    function update(slot: number, madeBy: Int16Array): void {
        const e = entity(slot);
        const known = new Uint8Array(ENTITY_SLOTS);
        for (let s = STAGE_ENTITY; s < ENTITY_SLOTS; s++) if (alive(s)) known[s] = 1;
        const id = r16(e + E.id);
        const kind = (id << 16) | r16(e + E.params);
        const foeBefore = foes.get(kind);
        if (foeBefore === true) {
            drop(slot);
            return;
        }
        const untouched = foeBefore === undefined ? { ram: u8.slice(), vram: vram.slice() } : null;
        const shapes = primTypes();
        w32(G.currentEntity, e);
        try {
            call(r32(e + E.update), [e], UPDATE_BUDGET);
        } catch (err) {
            /* recovers: the room is drawn without this one, and `failed` says which and why */
            if (!(err instanceof PsxCpuError)) throw err;
            fail(`${files.stageDir} object 0x${id.toString(16)}: ${err.message}`);
            /* its own list of shapes may be half made, so the game isn't asked to free it */
            zero(e, ENTITY_BYTES);
            freeShapesTakenSince(shapes);
            return;
        }
        w16(e + E.hitParams, 0);
        u8[at(e + E.hitFlags)] = 0;
        const foe = r16(e + E.enemyId) > LAST_NOT_A_FOE;
        if (untouched) {
            foes.set(kind, foe);
            if (foe) {
                /* its colours may have been laid over a door's: all it did goes with it */
                u8.set(untouched.ram);
                vram.set(untouched.vram);
                drop(slot);
                return;
            }
        }
        for (let s = STAGE_ENTITY; s < ENTITY_SLOTS; s++) {
            if (!alive(s)) {
                madeBy[s] = 0;
                continue;
            }
            if (known[s] === 0) madeBy[s] = slot;
            if ((known[s] === 0 && leftOut.has(r16(entity(s) + E.id))) || (foe && madeBy[s] === slot)) drop(s);
        }
        if (!foe) return;
        drop(slot);
        freeShapesTakenSince(shapes);
    }

    function runFrames(): void {
        const madeBy = new Int16Array(ENTITY_SLOTS);
        for (let frame = 0; frame < FRAMES; frame++) {
            w32(G.timer, r32(G.timer) + 1);
            w32(G.castleTimer, r32(G.castleTimer) + 1);
            for (let s = STAGE_ENTITY; s < ENTITY_SLOTS; s++) if (alive(s)) update(s, madeBy);
            call(FN.updatePalettes);
            call(FN.updateStream);
        }
    }

    /* the game's ordering table, read back slot by slot */
    function readTable(): Map<number, number[][]> {
        const table = r32(G.currentBuffer) + OT_OFFSET;
        call(FN.clearOTag, [table, SOTN_ORDER_SLOTS]);
        zero(G.gpuUsage, GPU_USAGE_BYTES);
        call(FN.renderEntities);
        call(FN.renderPrimitives);
        const slots = new Map<number, number[][]>();
        const first = at(table);
        const end = first + SOTN_ORDER_SLOTS * 4;
        for (let slot = 0; slot < SOTN_ORDER_SLOTS; slot++) {
            const packets: number[][] = [];
            /* a slot's chain runs to the next slot's own entry, the last one's to the end mark */
            let node = (s32[(first + slot * 4) >> 2] ?? 0) & 0xffffff;
            while (node !== TABLE_END && (node < first || node >= end)) {
                const tag = r32(node);
                const length = tag >>> 24;
                const o = at(node + 4) >> 2;
                packets.push(Array.from(s32.subarray(o, o + length), w => w >>> 0));
                guard(packets.length < MAX_PACKETS, `${files.stageDir}: ordering table slot ${slot} never ends`);
                node = tag & 0xffffff;
            }
            if (packets.length > 0) slots.set(slot, packets);
        }
        return slots;
    }

    const clearColour = (): number => {
        const [red = 0, green = 0, blue = 0] = u8.subarray(at(r32(G.currentBuffer) + CLEAR_OFFSET));
        return red << 16 | green << 8 | blue;
    };

    const tileCluts = (): Uint16Array => u16.slice(at(G.clutIds) >> 1, (at(G.clutIds) >> 1) + TILE_CLUTS);

    const layer = (a: number): SotnLiveLayer => ({ zPriority: r32(a + 0x18), flags: r32(a + 0x1c) });

    boot();
    const booted = { ram: u8.slice(), vram: vram.slice() };

    function enterRoom(roomIndex: number): SotnRoomObjects {
        u8.set(booted.ram);
        vram.set(booted.vram);
        const rooms = r32(G.api + API.rooms);
        const layers = r32(G.api + API.tileLayers);
        const rectParams = (header: number): number => byte(r32(layers + byte(header + 4) * 8) + 11);
        let header = rooms + roomIndex * 8;
        /* a passage's header may stand for another room's, whose number its layout's rect holds */
        const params = rectParams(header);
        if ((params & RECT_ANOTHER_ROOM) !== 0) header = rooms + (params & ~RECT_ANOTHER_ROOM) * 8;
        const [left = 0, top = 0, right = 0, bottom = 0, tiles = 0, palette = 0, gfx = 0, objects = 0] = u8.subarray(at(header), at(header) + 8);
        if (palette !== 0) call(FN.loadPalette, [(palette + STAGE_SET) | PALETTE_KEEP]);
        if (gfx !== 0) call(FN.loadGfx, [gfx + STAGE_SET]);
        call(FN.loadRoomLayer, [tiles]);
        const kind = rectParams(header);
        if ((kind & LAYER_SAVE_ROOM) !== 0) call(FN.loadGfx, [GFX_SAVE_ROOM]);
        if ((kind & LAYER_PASSAGE) !== 0) call(FN.loadGfx, [GFX_PASSAGE]);
        settle();
        const mapLeft = r32(G.tilemap + 0x2c);
        const mapTop = r32(G.tilemap + 0x30);
        w32(G.tilemap + 0x3c, (left - mapLeft) * SCREEN_PX);
        w32(G.tilemap + 0x40, (top - mapTop) * SCREEN_PX);
        w32(G.tilemap + 0x44, (right - mapLeft + 1) * SCREEN_PX);
        w32(G.tilemap + 0x48, (bottom - mapTop + 1) * SCREEN_PX);
        /* one an object sets shows as another than the game's own near black */
        const plain = clearColour();
        const plainCluts = tileCluts();
        const corner = { x: (left - mapLeft) * SCREEN_PX, y: (top - mapTop) * SCREEN_PX };
        const roomWide = roomWideObjects(objects, corner, { w: (right - left + 1) * SCREEN_PX, h: (bottom - top + 1) * SCREEN_PX });
        const entered = { ram: u8.slice(), vram: vram.slice() };

        return {
            screen(x, y) {
                u8.set(entered.ram);
                vram.set(entered.vram);
                const scrollX = corner.x + x;
                const scrollY = corner.y + y + SOTN_CAMERA_DOWN;
                call(HOOK.srand, [1]);
                w16(G.entities + E.x, -PLAYER_AWAY);
                w32(G.playerX, scrollX - PLAYER_AWAY);
                w32(G.playerY, scrollY);
                w32(G.prevScrollX, scrollX);
                w32(G.prevScrollX + 4, scrollY);
                placeObjects(objects, scrollX, scrollY, roomWide);
                runFrames();
                const clear = clearColour();
                const cluts = tileCluts();
                return {
                    slots: readTable(),
                    vram,
                    overlay: u8.subarray(at(OVERLAY_ADDR), at(OVERLAY_ADDR) + files.overlay.length),
                    fg: layer(G.tilemap),
                    bg: layer(G.bgLayer),
                    clear: clear === plain ? null : [clear >> 16, (clear >> 8) & 0xff, clear & 0xff],
                    cluts: cluts.every((id, i) => id === plainCluts[i]) ? null : cluts,
                    failed: why => fail(`${files.stageDir} room ${roomIndex}: ${why}`),
                };
            },
        };
    }

    return { enterRoom, failed };
}
