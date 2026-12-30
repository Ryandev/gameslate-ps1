/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import fs from 'node:fs';
import path from 'node:path';
import { FloorplanDrawingSchema, floorplanToSvg } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_WMAP_CURSOR_COL,
    LOM_ADDR_WMAP_CURSOR_ROW,
    LOM_ADDR_WMAP_SCROLL_MODE,
    LOM_ADDR_WMAP_SEQUENCES,
    LOM_ADDR_WMAP_VIEW,
    LOM_ADDR_WMAP_VIEW_MODE,
    LOM_ADDR_WORLD_PICK,
    LOM_OVERLAY_WMAP,
    LOM_OVERLAY_WSEL,
    LOM_US_BUILD,
} from './addresses.js';
import { withLomDisc } from './disc.fixtures.js';
import type { LomPicture } from './scene-picture.js';
import { readPng, type Picture } from './screens.fixtures.js';
import { lomSource } from './source.js';
import { mustState, seedReadyHero } from './source.fixtures.js';
import { buildLomWorldMap, drawLomWorld, LOM_PAPER_PX, LOM_WORLD_PICKS, LOM_WORLD_PX, lomWorldPapers } from './world-map.js';

const CELL_PX = 48;
const cornerOf = (pick: number) => ({ x: (pick % LOM_WORLD_PICKS) * CELL_PX, y: Math.floor(pick / LOM_WORLD_PICKS) * CELL_PX });

/** The World Map with the pointer on a cell of the paper picked. */
function consoleAt(pick: number, col: number, row: number) {
    const psx = consolePsx(LOM_US_BUILD);
    seedReadyHero(psx);
    psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WMAP);
    psx.write(LOM_ADDR_WORLD_PICK, 4, pick);
    psx.write(LOM_ADDR_WMAP_CURSOR_COL, 4, col);
    psx.write(LOM_ADDR_WMAP_CURSOR_ROW, 4, row);
    return psx;
}

/** Where a state's player is on the painting, in its pixels, by the affine the Map is given. */
function onPainting(psx: ReturnType<typeof consolePsx>): [number, number] {
    const { position } = mustState(psx, 1);
    const { viewBox = [0, 0], layers = [] } = buildLomWorldMap().location.map ?? {};
    const [a = 0, b = 0, e = 0, c = 0, d = 0, f = 0] = layers[0]?.affine ?? [];
    if (!position) throw new Error('no position');
    const px = LOM_WORLD_PX / viewBox[0];
    return [(a * position.x + b * position.z + e) * px, (c * position.x + d * position.z + f) * px];
}

describe("Legend of Mana: Fa'Diel's World Map", () => {
    it('LOM-18: the world is its papers side by side, each where its pick is', () => {
        /* a made-up world: every pixel says where it is */
        const colour = (x: number, y: number) => [x & 0xff, y & 0xff, ((x >> 8) << 4) | (y >> 8), 0xff];
        const asked: number[] = [];
        const world = drawLomWorld(pick => {
            asked.push(pick);
            const { x: left, y: top } = cornerOf(pick);
            const pixels = new Uint8Array(LOM_PAPER_PX ** 2 * 4);
            for (let y = 0; y < LOM_PAPER_PX; y++)
                for (let x = 0; x < LOM_PAPER_PX; x++) pixels.set(colour(left + x, top + y), (y * LOM_PAPER_PX + x) * 4);
            return { width: LOM_PAPER_PX, height: LOM_PAPER_PX, pixels };
        });
        expect([world.width, world.height]).toEqual([LOM_WORLD_PX, LOM_WORLD_PX]);
        let wrong = 0;
        for (let y = 0; y < LOM_WORLD_PX; y++)
            for (let x = 0; x < LOM_WORLD_PX; x++) {
                const at = (y * LOM_WORLD_PX + x) * 4;
                if (colour(x, y).some((v, i) => world.pixels[at + i] !== v)) wrong += 1;
            }
        expect(wrong).toBe(0);
        expect(asked.every(p => p >= 0 && p < LOM_WORLD_PICKS ** 2)).toBe(true);
    });

    it('LOM-18: a paper of another size stops the build', () => {
        expect(() => drawLomWorld(() => ({ width: 8, height: 8, pixels: new Uint8Array(256) }))).toThrow(/8 x 8/);
    });

    it('LOM-18: the grid shares the painting\'s place, and gives no land away', () => {
        const { drawing, location } = buildLomWorldMap();
        expect(floorplanToSvg(FloorplanDrawingSchema.parse(drawing)).length).toBeGreaterThan(0);
        expect(location.map?.layers).toHaveLength(1);
        expect(location.map?.layers[0]?.landmarks.map(l => l.kind)).toEqual(['calibration', 'calibration', 'calibration']);
    });

    it.each([
        ['the first part, its first cell', 0, 0, 0, [1.5, 1.5]],
        ['a part, a cell right and three down', 2 + 5 * LOM_WORLD_PICKS, 1, 3, [2 + 1 + 1.5, 5 + 3 + 1.5]],
        ['the last part, its last cell', LOM_WORLD_PICKS ** 2 - 1, 5, 5, [24.5, 24.5]],
    ])("LOM-18: the player's pointer is on %s", (_, pick, col, row, cells) => {
        const [x, y] = onPainting(consoleAt(pick, col, row));
        expect(x / CELL_PX).toBeCloseTo(cells[0] ?? NaN, 6);
        expect(y / CELL_PX).toBeCloseTo(cells[1] ?? NaN, 6);
    });

    it('LOM-18: a part of the world there is none of, or a read that fails, stops the sample', () => {
        const poll = (m: ReturnType<typeof consolePsx>['memory']) => lomSource.createSession(m)?.poll() ?? null;
        expect(poll(consoleAt(LOM_WORLD_PICKS ** 2, 0, 0).memory)).toBeNull();
        expect(poll(consoleAt(-1, 0, 0).memory)).toBeNull();
        const { reads, survivors } = readsThatDontAbort(consoleAt(5, 0, 0).memory, poll);
        expect(reads).toContain(LOM_ADDR_WORLD_PICK);
        expect(survivors).toEqual([]);
    });

    it('LOM-18: on World Select, with no part picked yet, the player stands nowhere', () => {
        const psx = consoleAt(5, 0, 0);
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WSEL);
        psx.write(LOM_ADDR_GAME_STATE, 4, 13);
        expect(mustState(psx, 1)).toMatchObject({ locationId: 'world-map', position: null });
    });

    it.each([
        ['the spirits are shown', LOM_ADDR_WMAP_VIEW_MODE, 1],
        ['a scene moves the paper', LOM_ADDR_WMAP_SCROLL_MODE, 2],
        ['a land is being placed', LOM_ADDR_WMAP_SEQUENCES, 1],
        ['the pointer is off the paper', LOM_ADDR_WMAP_CURSOR_COL, 6],
        ['the pointer is off its other side', LOM_ADDR_WMAP_CURSOR_ROW, -1],
    ])("LOM-18: while %s, the player's cell isn't known, and the rest still is", (_, address, value) => {
        const psx = consoleAt(5, 0, 0);
        psx.write(address, 4, value);
        const state = mustState(psx, 1);
        expect(state).toMatchObject({ locationId: 'world-map', position: null });
        expect(state.counters).not.toHaveProperty('wmapCol');
        expect(state.counters?.landsPlaced).toBe(0);
    });

    it("LOM-18: the player's own scroll keeps their pointer's cell", () => {
        const psx = consoleAt(0, 1, 0);
        psx.write(LOM_ADDR_WMAP_SCROLL_MODE, 4, 1);
        psx.write(LOM_ADDR_WMAP_VIEW, 4, 48);
        expect(mustState(psx, 1).counters).toMatchObject({ wmapCol: 2, wmapRow: 0 });
    });
});

const rom = process.env['LOM_ROM'] ?? '';
const snapshots = process.env['LOM_SNAPSHOTS'] ?? '';
const runsFolder = snapshots ? path.dirname(snapshots) : '';

describe.skipIf(!rom)("Legend of Mana's World Map on the disc (LOM_ROM)", () => {
    it('LOM-18: every paper is a window on the one world, not a pixel different', () => {
        withLomDisc(rom, disc => {
            const paperOf = lomWorldPapers(disc);
            const world = drawLomWorld(paperOf);
            const torn: number[] = [];
            for (let pick = 0; pick < LOM_WORLD_PICKS ** 2; pick++) {
                const paper = Buffer.from(paperOf(pick).pixels);
                const { x, y } = cornerOf(pick);
                for (let row = 0; row < LOM_PAPER_PX; row++) {
                    const at = ((y + row) * LOM_WORLD_PX + x) * 4;
                    const line = paper.subarray(row * LOM_PAPER_PX * 4, (row + 1) * LOM_PAPER_PX * 4);
                    if (line.equals(world.pixels.subarray(at, at + LOM_PAPER_PX * 4))) continue;
                    torn.push(pick);
                    break;
                }
            }
            expect(torn).toEqual([]);
        });
        /* not a budget: it unpacks every paper of the disc */
    }, 300_000);
});

/*
 * The painting held against the recorded World Map. The game lays the paper on its table and looks at
 * it from a height (`wmap_project_map_grid`, `wmap_draw_map_tiles`): its grid and the scroll come
 * from the console's memory, the paper from the pack's painting at the part the state reads.
 */
const GRID = { VERTICES: 0x80051d4c, INDICES: 0x80053414, TILES: 26, TILE_PX: 6 } as const;
/* where the game's screen starts in the emulator's frame, borders and all */
const BORDER = { x: 17, y: 8 } as const;
/* the middle of the paper, off the table's edge and the text below */
const LOOK = { left: 40, right: 280, top: 40, bottom: 180 } as const;
const PART_CELLS = 6;
type Point = readonly [number, number];

const isLookedAt = ({ x, y }: { x: number; y: number }): boolean => x >= LOOK.left && x <= LOOK.right && y >= LOOK.top && y <= LOOK.bottom;

/** Where the console puts a point of the paper, in its own whole numbers: pitch 736 and roll 432 of 4096, 28000 away. */
function toScreen([x, y, z]: readonly [number, number, number]): Point {
    const turn = (angle: number): Point => [Math.sin((angle * Math.PI) / 2048), Math.cos((angle * Math.PI) / 2048)];
    const [[sx, cx], [sz, cz]] = [turn(736), turn(432)];
    const row = (a: number, b: number, c: number, move: number) =>
        Math.floor((Math.round(a * 4096) * x + Math.round(b * 4096) * y + Math.round(c * 4096) * z) / 4096) + move;
    const near = Math.floor((16384 * 65536) / row(sx * sz, sx * cz, cx, 28000));
    return [160 + Math.floor((row(cz, -sz, 0, 8) * near) / 65536), 120 + Math.floor((row(cx * sz, cx * cz, -sx, -24) * near) / 65536)];
}

/** Each pixel of the screen the paper covers, with its pixel of the painting for a paper whose corner is `corner`. */
function paperOnScreen(ram: DataView, corner: { x: number; y: number }): Array<{ x: number; y: number; u: number; v: number }> {
    const at = (guest: number) => guest & 0x1fffff;
    const view = [0, 4].map(i => ram.getInt32(at(LOM_ADDR_WMAP_VIEW) + i, true));
    const vertex = (col: number, row: number): Point => {
        const index = ram.getInt16(at(GRID.INDICES) + 2 * (col * GRID.TILES * 4 + (row + 1) * 4), true);
        const [x = 0, y = 0, z = 0] = [0, 2, 4].map(i => ram.getInt16(at(GRID.VERTICES) + 8 * index + i, true));
        return toScreen([x, y, z]);
    };
    const texel = (tile: number, axis: 0 | 1) => (axis === 0 ? corner.x : corner.y) + (view[axis] ?? 0) + CELL_PX + tile * GRID.TILE_PX;
    const out = new Map<number, { x: number; y: number; u: number; v: number }>();
    for (let row = 0; row < GRID.TILES - 2; row++)
        for (let col = 0; col < GRID.TILES - 2; col++) {
            const quad = [vertex(col, row), vertex(col + 1, row), vertex(col, row + 1), vertex(col + 1, row + 1)] as const;
            const corners = [[col, row], [col + 1, row], [col, row + 1], [col + 1, row + 1]] as const;
            for (const [i, j, k] of [[0, 1, 2], [3, 2, 1]] as const) {
                const [[ax, ay], [bx, by], [cx, cy]] = [quad[i], quad[j], quad[k]];
                const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
                for (let y = Math.ceil(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++)
                    for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
                        const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
                        const t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
                        if (s < 0 || t < 0 || s + t > 1) continue;
                        const along = (axis: 0 | 1) =>
                            texel(corners[i][axis] + s * (corners[j][axis] - corners[i][axis]) + t * (corners[k][axis] - corners[i][axis]), axis);
                        out.set(y * 1024 + x, { x, y, u: along(0), v: along(1) });
                    }
            }
        }
    return [...out.values()];
}

/**
 * How alike the screen and the paper are, from -1 to 1. The game lights its table from one side, so
 * each pixel's brightness is taken beside its neighbourhood's.
 */
function likeness(screen: Picture, world: LomPicture, pixels: ReturnType<typeof paperOnScreen>, [dx, dy]: Point = [0, 0], isIn: (p: (typeof pixels)[number]) => boolean = () => true): number {
    const side = 1024;
    const near = 4;
    const [paper, shown] = [new Float64Array(side * 256), new Float64Array(side * 256)];
    const known = new Uint8Array(side * 256);
    for (const { x, y, u, v } of pixels) {
        if (x < 0 || y < 0 || x >= 300 || y >= 220) continue;
        const from = (Math.round(v) * LOM_WORLD_PX + Math.round(u)) * 4;
        const to = ((y + BORDER.y + dy) * screen.width + x + BORDER.x + dx) * 3;
        const sum = (of: Uint8Array, i: number) => (of[i] ?? 0) + (of[i + 1] ?? 0) + (of[i + 2] ?? 0);
        paper[y * side + x] = sum(world.pixels, from);
        shown[y * side + x] = sum(screen.rgb, to);
        known[y * side + x] = 1;
    }
    let [ab, aa, bb] = [0, 0, 0];
    for (const { x, y } of pixels.filter(p => isLookedAt(p) && isIn(p))) {
        let [n, a, b] = [0, 0, 0];
        for (let j = -near; j <= near; j++)
            for (let i = -near; i <= near; i++) {
                const at = (y + j) * side + x + i;
                if (!known[at]) continue;
                n += 1;
                a += paper[at] ?? 0;
                b += shown[at] ?? 0;
            }
        const p = (paper[y * side + x] ?? 0) - a / n;
        const q = (shown[y * side + x] ?? 0) - b / n;
        ab += p * q;
        aa += p * p;
        bb += q * q;
    }
    return ab / Math.sqrt(aa * bb);
}

describe.skipIf(!rom || !runsFolder)("Legend of Mana's painted world beside the game's screen", () => {
    it("LOM-18: the painting is the recorded World Map's paper, at the part of the world the player picked", () => {
        withLomDisc(rom, disc => {
            const world = drawLomWorld(lomWorldPapers(disc));
            const views = new Map<string, { movie: string; best: number; moved: number; elsewhere: number; placed: number; pointer: number; cells: number[] }>();
            for (const run of fs.readdirSync(runsFolder))
                for (const frame of fs.readdirSync(path.join(runsFolder, run))) {
                    const folder = path.join(runsFolder, run, frame);
                    if (!fs.existsSync(path.join(folder, 'ram.bin')) || !fs.existsSync(path.join(folder, 'screen.png'))) continue;
                    const psx = consolePsx(LOM_US_BUILD);
                    psx.ram.set(fs.readFileSync(path.join(folder, 'ram.bin')));
                    const ram = new DataView(psx.ram.buffer);
                    if (ram.getInt32(LOM_ADDR_PRIMARY_OVERLAY & 0x1fffff, true) !== LOM_OVERLAY_WMAP) continue;
                    const state = lomSource.createSession(psx.memory)?.poll();
                    if (!state?.position) continue;
                    /* the Lands of a longer game stand on the paper and hide it */
                    if ((state.counters?.landsPlaced ?? 0) > 1) continue;
                    const pick = ram.getInt32(LOM_ADDR_WORLD_PICK & 0x1fffff, true);
                    const screen = readPng(path.join(folder, 'screen.png'));
                    const pixels = paperOnScreen(ram, cornerOf(pick));
                    const best = likeness(screen, world, pixels);
                    /* a movie's views are its own: before and after are the one game's */
                    const movie = run.split('-')[0] ?? run;
                    const key = [movie, ...[0, 4].map(i => ram.getInt32((LOM_ADDR_WMAP_VIEW & 0x1fffff) + i, true))].join();
                    /* the paper isn't on the table yet, or a window lies on it */
                    if (!(best > (views.get(key)?.best ?? 0))) continue;
                    const moved = Math.max(...([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(by => likeness(screen, world, pixels, by)));
                    const elsewhere = Math.max(
                        ...[1, -1, LOM_WORLD_PICKS, -LOM_WORLD_PICKS].map(by => likeness(screen, world, paperOnScreen(ram, cornerOf(pick + by)))),
                    );
                    const { x: left, y: top } = cornerOf(pick);
                    const [px, py] = onPainting(psx).map((at, i) => Math.floor((at - (i === 0 ? left : top)) / CELL_PX) - 1);
                    const cells = Array.from({ length: PART_CELLS ** 2 }, (_, i) => {
                        const isHere = ({ u, v }: { u: number; v: number }) =>
                            Math.floor((u - left) / CELL_PX) - 1 === i % PART_CELLS && Math.floor((v - top) / CELL_PX) - 1 === Math.floor(i / PART_CELLS);
                        /* a cell at the screen's edge shows too little to tell */
                        return pixels.filter(p => isHere(p) && isLookedAt(p)).length < 400 ? NaN : likeness(screen, world, pixels, [0, 0], isHere);
                    });
                    views.set(key, { movie, best, moved, elsewhere, placed: state.counters?.landsPlaced ?? NaN, pointer: (py ?? 0) * PART_CELLS + (px ?? 0), cells });
                }
            const seen = [...views.values()];
            expect(seen.length).toBeGreaterThan(1);
            /* the light the game lays on the table keeps it from being the same */
            expect(Math.min(...seen.map(s => s.best))).toBeGreaterThan(0.55);
            expect(Math.min(...seen.map(s => s.best - s.moved))).toBeGreaterThan(0.1);
            expect(Math.max(...seen.map(s => s.elsewhere))).toBeLessThan(0.1);
            /* Home stands where the player put it: of the cells seen before and after, that one is hidden */
            const after = seen.find(v => v.placed === 1 && seen.some(o => o.movie === v.movie && o.placed === 0));
            const before = seen.find(v => v.movie === after?.movie && v.placed === 0);
            expect([before?.placed, after?.placed]).toEqual([0, 1]);
            const hidden = (after?.cells ?? []).map((c, i) => (before?.cells[i] ?? NaN) - c);
            const inView = hidden.filter(h => !Number.isNaN(h));
            expect(inView.length).toBeGreaterThan(4);
            expect(hidden.indexOf(Math.max(...inView))).toBe(after?.pointer);
            expect(Math.max(...inView)).toBeGreaterThan(0.4);
        });
        /* not a budget: the runs' 2 MiB snapshots */
    }, 600_000);
});
