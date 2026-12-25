import fs from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { SOTN_LEFT_OUT, SOTN_LEFT_OUT_EVERYWHERE } from './objects-left-out.js';
import { createSotnStageObjects, type SotnStageObjects, type SotnUnpacked } from './objects.js';
import { renderSotnRoom, sotnStageVram, type SotnImage } from './render.js';
import { parseAllSotnZones, type SotnParsedZone } from './stage.js';

describe('SOTN-52: what a room\'s picture leaves out', () => {
    it("names each stage's own kinds past the shared ones, none twice", () => {
        for (const [dir, ids] of Object.entries(SOTN_LEFT_OUT)) {
            expect(new Set(ids).size, dir).toBe(ids.length);
            expect(ids.filter(id => SOTN_LEFT_OUT_EVERYWHERE.includes(id)), dir).toEqual([]);
        }
        /* pickups, by the numbers every stage gives them */
        for (const id of [0x03, 0x0a, 0x0b, 0x0c]) expect(SOTN_LEFT_OUT_EVERYWHERE).toContain(id);
    });
});

const romPath = process.env.SOTN_ROM;
const snapshotsDir = process.env.SOTN_SNAPSHOTS;

interface Stage {
    readonly zone: SotnParsedZone;
    readonly dir: string;
    readonly id: number;
    readonly bin: Uint8Array;
    readonly vram: Uint16Array;
    readonly objects: SotnStageObjects;
}

function withDisc<T>(use: (stages: () => Generator<Stage>) => T): T {
    const fd = fs.openSync(romPath ?? '', 'r');
    try {
        const disc: PsxDisc | null = openPsxDisc({
            name: 'sotn.bin',
            size: fs.fstatSync(fd).size,
            read(offset: number, length: number): Uint8Array {
                const buf = Buffer.alloc(length);
                const n = fs.readSync(fd, buf, 0, length, offset);
                return new Uint8Array(buf.buffer, buf.byteOffset, n);
            },
        });
        if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
        const file = (name: string): Uint8Array => {
            const entry = disc.findFile(name);
            if (!entry) throw new Error(`${name} missing`);
            return disc.readRange(entry.lba, entry.size);
        };
        const dra = file('DRA.BIN');
        const unpacked: SotnUnpacked = new Map();
        const game = file('BIN/F_GAME.BIN');
        return use(function* () {
            for (const zone of parseAllSotnZones(disc, dra).values())
                for (const [dir, bin] of zone.stageBins) {
                    const id = zone.spec.stageIds[[zone.spec.stageDir, ...(zone.spec.extraStageDirs ?? [])].indexOf(dir)];
                    if (id === undefined) throw new Error(`${dir} has no stage id`);
                    const vram = sotnStageVram(file(`ST/${dir}/F_${dir}.BIN`), game);
                    const objects = createSotnStageObjects({ stageDir: dir, stageId: id, exe: disc.exe.bytes, exeAddr: disc.exe.loadAddress, dra, overlay: bin, vram, unpacked });
                    yield { zone, dir, id, bin, vram, objects };
                }
        });
    } finally {
        fs.closeSync(fd);
    }
}

/* room, not a budget */
const DISC_TIMEOUT_MS = 600_000;

const differ = (a: SotnImage, b: SotnImage): number => {
    let n = 0;
    for (let i = 0; i < a.pixels.length; i += 4)
        if (a.pixels[i] !== b.pixels[i] || a.pixels[i + 1] !== b.pixels[i + 1] || a.pixels[i + 2] !== b.pixels[i + 2]) n++;
    return n;
};

describe('SOTN-51: every room of the retail disc', () => {
    it.skipIf(!romPath)('draws with its objects, none of whose code fails, and the same each time', () => {
        withDisc(stages => {
            const plain: string[] = [];
            for (const { zone, dir, bin, vram, objects } of stages()) {
                const rooms = zone.rooms.filter(r => r.stageDir === dir);
                const added = rooms.map(r => {
                    const drawn = renderSotnRoom(r, bin, vram, objects.enterRoom(r.roomIndex));
                    return differ(drawn, renderSotnRoom(r, bin, vram));
                });
                expect([...objects.failed], dir).toEqual([]);
                if (added.every(n => n === 0)) plain.push(dir);
                const [first] = rooms;
                if (!first) continue;
                const again = (): SotnImage => renderSotnRoom(first, bin, vram, objects.enterRoom(first.roomIndex));
                expect(differ(again(), again()), `${dir} twice`).toBe(0);
            }
            expect(plain).toEqual([]);
        });
    }, DISC_TIMEOUT_MS);
});

describe('SOTN-51: how the game itself sets the objects up', () => {
    const NZ0_TORCHES = 0x80;
    const RUBBLE = 0x68;
    const SCENERY = 0x9f;
    const FOREGROUND = 0x1ec;

    it.skipIf(!romPath)("stands torches at the game's own depth, each doorway's rubble in its own colours, and each screen afresh", () => {
        withDisc(stages => {
            for (const { zone, dir, objects } of stages()) {
                if (dir !== 'NZ0' && dir !== 'ARE') continue;
                const rooms = zone.rooms.filter(r => r.stageDir === dir);
                const screens = rooms.flatMap(r => {
                    const entered = objects.enterRoom(r.roomIndex);
                    const cells = Array.from({ length: (r.right - r.left + 1) * (r.bottom - r.top + 1) }, (_, i) => i);
                    const across = r.right - r.left + 1;
                    return cells.map(i => entered.screen((i % across) * 256, Math.floor(i / across) * 256).slots);
                });
                if (dir === 'NZ0') expect(screens.filter(slots => slots.has(NZ0_TORCHES)).length).toBeGreaterThan(rooms.length);
                else {
                    /* a flickering torch would lay its own colours over a doorway's shape */
                    const palettes = new Set(screens.flatMap(slots => (slots.get(RUBBLE) ?? []).map(words => (words[2] ?? 0) >>> 16)));
                    expect(palettes.size).toBe(1);
                    /* SOTN-52: its soldiers and knights stand before the scenery, which ends at the fountain's water */
                    const drawnAt = screens.flatMap(slots => [...slots.keys()]);
                    expect(drawnAt.filter(slot => slot > SCENERY && slot < FOREGROUND)).toEqual([]);
                }
                const [first] = rooms;
                if (!first) throw new Error(`${dir} has no rooms`);
                const entered = objects.enterRoom(first.roomIndex);
                const { vram } = entered.screen(0, 0);
                const [was] = vram;
                vram[0] = (was ?? 0) ^ 0xffff;
                expect(entered.screen(0, 0).vram[0]).toBe(was);
            }
        });
    }, DISC_TIMEOUT_MS);
});

describe('SOTN-79: what a room sets up at each way in', () => {
    it.skipIf(!romPath)("stands on every screen of the room: the library's far shelves, the caverns' lakes and falls", () => {
        withDisc(stages => {
            const wide: string[] = [];
            for (const { zone, dir, objects } of stages()) {
                if (dir !== 'LIB' && dir !== 'NO4') continue;
                for (const r of zone.rooms.filter(own => own.stageDir === dir)) {
                    const entered = objects.enterRoom(r.roomIndex);
                    const across = r.right - r.left + 1;
                    /* both set the colour behind the whole room as they start */
                    const colours = Array.from({ length: across * (r.bottom - r.top + 1) }, (_, i) =>
                        String(entered.screen((i % across) * 256, Math.floor(i / across) * 256).clear));
                    if (colours.every(c => c === 'null')) continue;
                    expect(new Set(colours).size, `${dir} room ${r.roomIndex}`).toBe(1);
                    if (colours.length > 9) wide.push(dir);
                }
            }
            expect(new Set(wide)).toEqual(new Set(['LIB', 'NO4']));
        });
    }, DISC_TIMEOUT_MS);
});

describe('SOTN-90: far trees', () => {
    /* the depth the game gives them, which nothing else in the room has */
    const FAR_TREES = 0x5a;

    it.skipIf(!romPath)("stand on the one screen of the Castle Entrance's tall room that has the ground, in either castle", () => {
        withDisc(stages => {
            const found: Record<string, boolean[]> = {};
            for (const { zone, dir, objects } of stages()) {
                if (dir !== 'NP3' && dir !== 'RNO3') continue;
                const [tall] = zone.rooms.filter(r => r.stageDir === dir && r.bottom - r.top === 2 && r.bg?.params === 0);
                if (!tall) throw new Error(`${dir} has no tall room under a still sky`);
                const entered = objects.enterRoom(tall.roomIndex);
                found[dir] = [0, 256, 512].map(y => entered.screen(0, y).slots.has(FAR_TREES));
            }
            expect(found).toEqual({ NP3: [false, false, true], RNO3: [true, false, false] });
        });
    }, DISC_TIMEOUT_MS);
});

/* the emulator's screenshot: an RGB, 8 bits a channel, not interlaced */
function readPng(file: string): SotnImage {
    const png = fs.readFileSync(file);
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    expect([png[24], png[25], png[28]], file).toEqual([8, 2, 0]);
    const parts: Buffer[] = [];
    for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12)
        if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(parts));
    const stride = width * 3;
    const rows = new Uint8Array(stride * height);
    const byte = (x: number, y: number): number => (x < 0 || y < 0 ? 0 : (rows[y * stride + x] ?? 0));
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)] ?? 0;
        for (let x = 0; x < stride; x++) {
            const [a, b, c] = [byte(x - 3, y), byte(x, y - 1), x < 3 ? 0 : byte(x - 3, y - 1)];
            const nearest = [a, b, c].reduce((best, n) => (Math.abs(a + b - c - n) < Math.abs(a + b - c - best) ? n : best), a);
            const guess = [0, a, b, (a + b) >> 1, nearest][filter] ?? 0;
            rows[y * stride + x] = (raw[y * (stride + 1) + 1 + x] ?? 0) + guess;
        }
    }
    const pixels = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) pixels.set(rows.subarray(i * 3, i * 3 + 3), i * 4);
    return { width, height, pixels };
}

describe('SOTN-51: against the game\'s own screen', () => {
    /*
     * main RAM: in play (g_GameState), what the engine is doing (g_GameEngineStep), the stage, what is
     * broken or beaten since the room was entered (g_unkGraphicsStruct), the camera and where its map starts
     */
    const RAM = { gameState: 0x3c734, engineStep: 0x3c9a4, stage: 0x974a0, gone: 0x97428, goneWords: 8, scrollX: 0x7308c, scrollY: 0x73090, left: 0x730b0, top: 0x730b4 } as const;
    const IN_PLAY = 2;
    /* not between rooms, where the screen fades to black and back with the next room already in memory */
    const ENGINE_NORMAL = 1;
    /* clear of the HUD, the banners and the screen's edges */
    const VIEW = { left: 24, top: 60, right: 250, bottom: 200, step: 3 } as const;
    /* the emulator widens 5-bit colours its own way, and the room is lit by a moving flame */
    const SAME = 24;
    /* the camera's place in memory is a few frames off the one on the screen */
    const SLIP = 24;

    /* the share of the screen's sampled pixels the room's picture has too, best over the slip */
    function likeness(pic: SotnImage, screen: SotnImage, x0: number, y0: number): number {
        let best = 0;
        for (let slip = -SLIP; slip <= SLIP; slip++) {
            let same = 0;
            let of = 0;
            for (let y = VIEW.top; y < VIEW.bottom; y += VIEW.step)
                for (let x = VIEW.left; x < VIEW.right; x += VIEW.step) {
                    const px = x0 + x + slip;
                    const py = y0 + y;
                    if (px < 0 || px >= pic.width || py >= pic.height) continue;
                    of++;
                    const a = (py * pic.width + px) * 4;
                    const b = (y * screen.width + x) * 4;
                    if ([0, 1, 2].every(i => Math.abs((pic.pixels[a + i] ?? 0) - (screen.pixels[b + i] ?? 0)) <= SAME)) same++;
                }
            if (of > 0) best = Math.max(best, same / of);
        }
        return best;
    }

    it.skipIf(!romPath || !snapshotsDir)('lies nearer the screen of each snapshot in play than the tiles alone', () => {
        const dir = snapshotsDir ?? '';
        const snaps = fs.readdirSync(dir).sort().flatMap(frame => {
            const ramFile = path.join(dir, frame, 'ram.bin');
            const screenFile = path.join(dir, frame, 'screen.png');
            if (!fs.existsSync(ramFile) || !fs.existsSync(screenFile)) return [];
            const ram = fs.readFileSync(ramFile);
            if (ram.readInt32LE(RAM.gameState) !== IN_PLAY || ram.readInt32LE(RAM.engineStep) !== ENGINE_NORMAL) return [];
            /* a picture has the room as a first visit finds it, so one whose candles are broken is no measure */
            if (Array.from({ length: RAM.goneWords }, (_, i) => ram.readInt32LE(RAM.gone + i * 4)).some(word => word !== 0)) return [];
            const camera = (start: number, scroll: number): number => ram.readInt32LE(start) * 256 + (ram.readInt32LE(scroll) >> 16);
            return [{ frame, screenFile, stage: ram.readInt32LE(RAM.stage), x: camera(RAM.left, RAM.scrollX), y: camera(RAM.top, RAM.scrollY) }];
        });
        const gains = withDisc(stages => {
            const out: Array<{ frame: string; at: string; tiles: number; whole: number }> = [];
            for (const { zone, dir: stageDir, id, bin, vram, objects } of stages()) {
                const drawn = new Map<number, { tiles: SotnImage; whole: SotnImage }>();
                for (const { frame, screenFile, stage, x, y } of snaps) {
                    if (stage !== id) continue;
                    const at = zone.rooms.find(r => r.stageDir === stageDir && x >= r.left * 256 && x < (r.right + 1) * 256 && y >= r.top * 256 && y < (r.bottom + 1) * 256);
                    if (!at) continue;
                    const pics = drawn.get(at.roomIndex)
                        ?? { tiles: renderSotnRoom(at, bin, vram), whole: renderSotnRoom(at, bin, vram, objects.enterRoom(at.roomIndex)) };
                    drawn.set(at.roomIndex, pics);
                    const screen = readPng(screenFile);
                    const like = (pic: SotnImage): number => likeness(pic, screen, x - at.left * 256, y - at.top * 256);
                    out.push({ frame, at: `${stageDir} ${at.roomIndex}`, tiles: like(pics.tiles), whole: like(pics.whole) });
                }
            }
            return out;
        });
        /* no snapshot reads worse but for what moves; and where the room stands still, most of it is there */
        expect(new Set(gains.map(g => g.at)).size).toBeGreaterThanOrEqual(4);
        for (const { frame, tiles, whole } of gains) expect(whole, frame).toBeGreaterThan(tiles - 0.03);
        /* rooms, not snapshots: a run may stand in one for a hundred */
        const better = new Set(gains.filter(g => g.whole > g.tiles + 0.1).map(g => g.at));
        expect(better.size, JSON.stringify(gains)).toBeGreaterThanOrEqual(3);
        expect(Math.max(...gains.map(g => g.whole))).toBeGreaterThan(0.85);
    }, DISC_TIMEOUT_MS);
});
