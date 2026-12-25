import { describe, expect, it } from 'vitest';
import { SOTN_ZONES } from './places.js';
import { renderSotnCastle, renderSotnRoom, renderSotnZone, SOTN_RENDER_MAX_PX, sotnRenderSize, sotnStageVram } from './render.js';
import { BLUE, fillTile, gameChr, GREEN, GREY, overlay, oneCell, poke, px, RED, room, setStageColour, SHOW, STRIP, stageChr, stripOffset } from './render.fixtures.js';
import type { SotnObjectScreen, SotnRoomObjects } from './objects.js';
import type { SotnImage } from './render.js';
import type { SotnParsedRoom, SotnParsedZone } from './stage.js';

describe('SOTN-17: Castlevania: SotN rooms drawn from their tiles', () => {
    /* page 1, gfx 0x23: u 0x30, v 0x20; texel 2 is red in table 5, texel 3 green */
    const chr = stageChr();
    fillTile(chr, 1, 0x23, 2);
    fillTile(chr, 2, 0x00, 3);
    fillTile(chr, 0, 0x11, 1);
    setStageColour(chr, 5, 2, RED);
    setStageColour(chr, 5, 3, GREEN);
    setStageColour(chr, 6, 2, BLUE);
    setStageColour(chr, 5, 1, GREY | 0x8000);
    const game = gameChr();
    /* the shared colour tables (x 0): F_GAME.BIN's 33rd strip, table 5 entry 2 */
    poke(game, 0x20 * STRIP + (0 * 256 + 5 * 16 + 2) * 2, BLUE);
    const vram = sotnStageVram(chr, game);

    it("draws each tile from its page, place and colour table, at the room's own pixels", () => {
        const { bin, refs } = overlay([
            { tiles: oneCell(1, 2), defs: [[0, 0, 0], [1, 0x23, 5], [2, 0x00, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const pic = renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram);
        expect([pic.width, pic.height]).toEqual([256, 256]);
        /* tile 2 (green) at the first tile, tile 1 (red) everywhere else */
        expect(px(pic, 0, 0)).toEqual([0, 248, 0, 255]);
        expect(px(pic, 15, 15)).toEqual([0, 248, 0, 255]);
        expect(px(pic, 16, 0)).toEqual([248, 0, 0, 255]);
        expect(px(pic, 255, 255)).toEqual([248, 0, 0, 255]);
    });

    it('leaves tile 0 and colour 0 black, as the screen behind them is', () => {
        const { bin, refs } = overlay([
            /* tile 1's texel 2 in table 7, which is all zero: nothing drawn */
            { tiles: oneCell(1, 0), defs: [[0, 0, 0], [1, 0x23, 7]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const pic = renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram);
        expect(px(pic, 0, 0)).toEqual([0, 0, 0, 255]);
        expect(px(pic, 100, 100)).toEqual([0, 0, 0, 255]);
    });

    it("takes the shared colour tables (x 0) for a layer with LAYER_CLUT_ALT", () => {
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW | 0x200 },
        ]);
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram), 40, 40)).toEqual([0, 0, 248, 255]);
    });

    it('draws nothing of a layer without LAYER_SHOW', () => {
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: 0 },
        ]);
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram), 40, 40)).toEqual([0, 0, 0, 255]);
    });

    it('starts a foreground at its own room when its layout spans more cells', () => {
        /* a layout of cells 2..3: the room (cell 3) is its second half */
        const tiles = [...new Array<number>(512).fill(0)];
        for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) tiles[y * 32 + x] = x < 16 ? 1 : 2;
        const { bin, refs } = overlay([
            { tiles, defs: [[0, 0, 0], [1, 0x23, 5], [2, 0x00, 5]], rect: [2, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const pic = renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram);
        expect(px(pic, 0, 0)).toEqual([0, 248, 0, 255]);
    });

    it('repeats a background smaller than its room, and draws the layers back to front', () => {
        /* a one-cell background (blue, table 6) behind a two-cell room whose foreground has a hole */
        const fgTiles = new Array<number>(512).fill(0);
        fgTiles[0] = 1;
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 6]], rect: [0, 0, 0, 0], zPriority: 0x20, flags: SHOW | 0x1000 },
            { tiles: fgTiles, defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 4, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const pic = renderSotnRoom(room({ right: 4, bg: refs[0] ?? null, fg: refs[1] ?? null }), bin, vram);
        expect(px(pic, 0, 0)).toEqual([248, 0, 0, 255]);
        expect(px(pic, 100, 100)).toEqual([0, 0, 248, 255]);
        /* the second cell, past the background's one: repeated */
        expect(px(pic, 300, 100)).toEqual([0, 0, 248, 255]);
        /* the same layers, the background now in front */
        const front = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 6]], rect: [0, 0, 0, 0], zPriority: 0x70, flags: SHOW },
            { tiles: fgTiles, defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 4, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const fronted = renderSotnRoom(room({ right: 4, bg: front.refs[0] ?? null, fg: front.refs[1] ?? null }), front.bin, vram);
        expect(px(fronted, 0, 0)).toEqual([0, 0, 248, 255]);
    });

    it('SOTN-78: turns every other copy of a still sky whose edges do not meet, and only that', () => {
        /* a green edge 4 pixels wide, grey, then red: the ends are further apart than any neighbours */
        const edged = chr.slice();
        for (let row = 0; row < 16; row++) for (let u = 4; u < 16; u += 4) poke(edged, stripOffset(0x200 + 2 * 64 + (u >> 2), row), 0x1111);
        const pictures = sotnStageVram(edged, game);
        const sky = Array.from({ length: 256 }, (_, i) => (i % 16 === 0 ? 2 : i % 16 === 15 ? 1 : 3));
        const defs: Array<[number, number, number]> = [[0, 0, 0], [1, 0x23, 5], [2, 0x00, 5], [0, 0x11, 5]];
        const { bin, refs } = overlay([
            { tiles: sky, defs, rect: [0, 0, 0, 0], zPriority: 0x20, flags: SHOW },
            { tiles: new Array<number>(768).fill(0), defs, rect: [3, 5, 5, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const [bg, fg] = refs;
        if (!bg || !fg) throw new Error('no layers');
        const ends = (params: number): number[][] => {
            const pic = renderSotnRoom(room({ right: 5, bg: { ...bg, params }, fg }), bin, pictures);
            return [0, 255, 256, 507, 508, 511, 512, 767].map(x => px(pic, x, 100).slice(0, 3));
        };
        const [green, grey, red] = [[0, 248, 0], [128, 128, 128], [248, 0, 0]];
        expect(ends(0)).toEqual([green, red, red, grey, green, green, green, red]);
        /* one that scrolls in play is laid as it repeats there */
        expect(ends(5)).toEqual([green, red, green, red, red, red, green, red]);
    });

    it("SOTN-90: turns the Castle Entrance's sky upside down every other copy up its tall room, from the ground on", () => {
        const cut = chr.slice();
        /* a tile red above and green below, a red one, and a grey one with a green edge */
        for (let v = 8; v < 16; v++) for (let u = 0; u < 16; u += 4) poke(cut, stripOffset(0x200 + 64 + ((0x30 + u) >> 2), 0x20 + v), 0x3333);
        fillTile(cut, 1, 0x44, 2);
        for (let row = 0; row < 16; row++) for (let u = 4; u < 16; u += 4) poke(cut, stripOffset(0x200 + 2 * 64 + (u >> 2), row), 0x1111);
        const pictures = sotnStageVram(cut, game);
        const defs: Array<[number, number, number]> = [[0, 0, 0], [1, 0x23, 5], [1, 0x44, 5], [0, 0x11, 5], [2, 0x00, 5]];
        const [HALVES, PLAIN_RED, PLAIN_GREY, EDGED] = [1, 2, 3, 4];
        /* a blank row, then the clouds at once: cut off there. Its sides don't meet */
        const tileAt = (x: number, y: number): number => (y === 0 ? PLAIN_GREY : y === 1 ? HALVES : x === 0 ? EDGED : x === 15 ? PLAIN_RED : PLAIN_GREY);
        const upright = Array.from({ length: 256 }, (_, i) => tileAt(i % 16, i >> 4));
        const turned = Array.from({ length: 256 }, (_, i) => tileAt(i % 16, 15 - (i >> 4)));
        const column = (stageDir: string, tiles: number[], bottom: number, ys: number[], right = 4): string[] => {
            const { bin, refs: [bg, fg] } = overlay([
                { tiles, defs, rect: [0, 0, 0, 0], zPriority: 0x20, flags: SHOW },
                { tiles: new Array<number>(1536).fill(0), defs, rect: [3, 5, 4, 7], zPriority: 0x60, flags: SHOW },
            ]);
            if (!bg || !fg) throw new Error('no layers');
            const pic = renderSotnRoom(room({ stageDir, right, bottom, bg, fg }), bin, pictures);
            const names = new Map([['248,0,0', 'red'], ['0,248,0', 'green'], ['128,128,128', 'grey']]);
            return ys.map(y => names.get(px(pic, 100, y).slice(0, 3).join()) ?? 'other');
        };
        /* the copy at the ground is as it is, down from its cut; the next stands on its head on it, and so on up */
        const folds = [28, 36, 44, 52, 60, 68, 508, 516, 524, 532, 540, 548];
        expect(column('NP3', upright, 7, folds)).toEqual(['grey', 'green', 'red', 'red', 'green', 'grey', 'grey', 'green', 'red', 'red', 'green', 'grey']);
        /* the second castle's hangs from the ground above */
        expect(column('RNO3', turned, 7, [220, 228, 236, 244, 252, 260])).toEqual(['grey', 'red', 'green', 'green', 'red', 'grey']);
        /* a room one screen wide too */
        expect(column('NP3', upright, 7, [516, 524, 532, 540], 3)).toEqual(['green', 'red', 'red', 'green']);
        /* one screen tall, or another stage's: each copy as it is, the blank row too */
        expect(column('NP3', upright, 5, [4, 20, 28, 36])).toEqual(['grey', 'red', 'green', 'grey']);
        expect(column('NO2', upright, 7, [508, 516, 524, 532, 540, 548])).toEqual(['grey', 'grey', 'grey', 'red', 'green', 'grey']);
    });

    it('mixes a semi-transparent layer\'s marked colours with what is under it', () => {
        /* green under, grey (marked semi-transparent) over: mode 0 is the average */
        const { bin, refs } = overlay([
            { tiles: oneCell(2), defs: [[0, 0, 0], [0, 0x11, 5], [2, 0x00, 5]], rect: [0, 0, 0, 0], zPriority: 0x20, flags: SHOW },
            { tiles: oneCell(1), defs: [[0, 0, 0], [0, 0x11, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW | 0x80 },
        ]);
        const pic = renderSotnRoom(room({ bg: refs[0] ?? null, fg: refs[1] ?? null }), bin, vram);
        expect(px(pic, 50, 50)).toEqual([64, (248 + 128) >> 1, 64, 255]);
    });

    it("reads F_GAME.BIN's tiles for texture pages past the stage's (a save room's shared walls)", () => {
        /* page 23 is texture page 31: x 0x3C0, y 0x100, F_GAME.BIN's strips 28..31 */
        const shared = gameChr();
        for (let row = 0; row < 16; row++) for (let col = 0; col < 4; col++) poke(shared, 28 * STRIP + row * 64 + col * 2, 0x2222);
        const withShared = sotnStageVram(chr, shared);
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [23, 0x00, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, withShared), 1, 1)).toEqual([248, 0, 0, 255]);
        /* and without them, nothing */
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram), 1, 1)).toEqual([0, 0, 0, 255]);
    });

    it.each([
        /* PlayStation semi-transparency over green (0, 248, 0), grey (128) marked: modes 1..3 */
        ['mode 1 adds', 0x20, [128, 255, 128, 255]],
        ['mode 2 subtracts', 0x40, [0, 120, 0, 255]],
        ['mode 3 adds a quarter', 0x60, [32, 255, 32, 255]],
    ] as const)("SOTN-17: a semi-transparent layer's %s", (_name, mode, expected) => {
        const { bin, refs } = overlay([
            { tiles: oneCell(2), defs: [[0, 0, 0], [0, 0x11, 5], [2, 0x00, 5]], rect: [0, 0, 0, 0], zPriority: 0x20, flags: SHOW },
            { tiles: oneCell(1), defs: [[0, 0, 0], [0, 0x11, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW | 0x80 | mode },
        ]);
        expect(px(renderSotnRoom(room({ bg: refs[0] ?? null, fg: refs[1] ?? null }), bin, vram), 50, 50)).toEqual(expected);
    });

    it('SOTN-17: draws a marked colour whole on a layer that is not semi-transparent', () => {
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [0, 0x11, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram), 50, 50)).toEqual([128, 128, 128, 255]);
    });

    it('SOTN-17: reads a colour table past the first row (table 0x25: row 0xF2, column 5)', () => {
        const rowChr = stageChr();
        fillTile(rowChr, 1, 0x23, 2);
        setStageColour(rowChr, 0x25, 2, GREEN);
        setStageColour(rowChr, 0x05, 2, RED);
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 0x25]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
        ]);
        expect(px(renderSotnRoom(room({ fg: refs[0] ?? null }), bin, sotnStageVram(rowChr, gameChr())), 3, 3)).toEqual([0, 248, 0, 255]);
    });

    it("SOTN-17: lays a layout that starts right of its room at its own cells, the room's others empty", () => {
        /* a one-cell layout at cell 4 under a two-cell room (cells 3..4) */
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 5]], rect: [4, 5, 4, 5], zPriority: 0x60, flags: SHOW },
        ]);
        const pic = renderSotnRoom(room({ right: 4, fg: refs[0] ?? null }), bin, vram);
        expect(px(pic, 100, 100)).toEqual([0, 0, 0, 255]);
        expect(px(pic, 300, 100)).toEqual([248, 0, 0, 255]);
    });

    it('SOTN-17: fails a layer of 8-bit tiles, which no room on the US disc has, and a room with no foreground', () => {
        const { bin, refs } = overlay([
            { tiles: oneCell(1), defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW | 0x100 },
        ]);
        expect(() => renderSotnRoom(room({ fg: refs[0] ?? null }), bin, vram)).toThrow('8-bit tiles');
        expect(() => renderSotnRoom(room(), bin, vram)).toThrow('no foreground layer');
    });

    it("SOTN-17: loads F_GAME.BIN's strip 0x1A a row lower, as the CD loader does", () => {
        const shared = gameChr();
        /* strip 0x1A: x 0x380, the lower half (y 0x180); its first row lands at 0x181 */
        poke(shared, 0x1a * STRIP, 0x1234);
        const v = sotnStageVram(stageChr(), shared);
        expect(v[0x181 * 1024 + 0x380]).toBe(0x1234);
        expect(v[0x180 * 1024 + 0x380]).toBe(0);
    });

    it('fails a file too short to fill video memory', () => {
        expect(() => sotnStageVram(new Uint8Array(STRIP), gameChr())).toThrow('stage tiles');
        expect(() => sotnStageVram(stageChr(), new Uint8Array(32 * STRIP))).toThrow('F_GAME.BIN');
    });
});

describe("SOTN-17: zone pictures, framed as the zone's floorplan", () => {
    const spec = SOTN_ZONES[1];
    if (!spec) throw new Error('no zone');
    /* two colours: table 5 texel 2 red, texel 3 green, on tiles 1 and 2 */
    const chr = stageChr();
    fillTile(chr, 1, 0x23, 2);
    fillTile(chr, 2, 0x00, 3);
    setStageColour(chr, 5, 2, RED);
    setStageColour(chr, 5, 3, GREEN);
    const vram = sotnStageVram(chr, gameChr());
    /* a room at cell 3,5 whose layout alternates red and green tile columns */
    const tiles = new Array<number>(256).fill(0).map((_, i) => ((i % 16) % 2 === 0 ? 1 : 2));
    const { bin, refs } = overlay([
        { tiles, defs: [[0, 0, 0], [1, 0x23, 5], [2, 0x00, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
    ]);
    const striped = room({ fg: refs[0] ?? null });
    const zone = (rooms: SotnParsedRoom[]): SotnParsedZone => ({
        spec,
        stageBins: new Map([['TST', bin]]),
        rooms,
        exits: [],
        relics: [],
    });

    it("puts each room's pixels where the fit puts its castle pixels, and nothing outside", () => {
        /* one castle pixel a picture pixel: a fit of 1 at 1000 px */
        const fit = { scale: 1, dx: -3 * 256 + 10, dz: -5 * 256 + 20 };
        expect(sotnRenderSize(fit)).toBe(1000);
        const pic = renderSotnZone(zone([striped]), fit, { vramFor: () => vram });
        expect([pic.width, pic.height]).toEqual([1000, 1000]);
        /* the room from (10, 20) to (265, 275): a red column, then a green one */
        expect(px(pic, 10, 20)).toEqual([248, 0, 0, 255]);
        expect(px(pic, 26, 20)).toEqual([0, 248, 0, 255]);
        expect(px(pic, 265, 275)).toEqual([0, 248, 0, 255]);
        expect(px(pic, 9, 20)).toEqual([0, 0, 0, 0]);
        expect(px(pic, 266, 275)).toEqual([0, 0, 0, 0]);
        expect(px(pic, 10, 276)).toEqual([0, 0, 0, 0]);
    });

    it('grows the picture with the fit below the cap, keeping a castle pixel a picture pixel', () => {
        const fit = { scale: 0.5, dx: -3 * 128, dz: -5 * 128 };
        expect(sotnRenderSize(fit)).toBe(2000);
        const pic = renderSotnZone(zone([striped]), fit, { vramFor: () => vram });
        expect(pic.width).toBe(2000);
        expect(px(pic, 15, 3)).toEqual([248, 0, 0, 255]);
        expect(px(pic, 16, 3)).toEqual([0, 248, 0, 255]);
        expect(px(pic, 256, 3)).toEqual([0, 0, 0, 0]);
    });

    it('averages two colours falling in one picture pixel', () => {
        /* a sixteenth: each picture pixel takes one red and one green tile column */
        const fit = { scale: 1 / 32, dx: -3 * 8, dz: -5 * 8 };
        expect(sotnRenderSize(fit)).toBe(SOTN_RENDER_MAX_PX);
        const pic = renderSotnZone(zone([striped]), fit, { vramFor: () => vram });
        const [r = 0, g = 0, b = 0, a = 0] = px(pic, 1, 1);
        expect([b, a]).toEqual([0, 255]);
        expect(r + g).toBe(248);
        expect(r).toBeGreaterThan(0);
        expect(g).toBeGreaterThan(0);
    });

    it('caps the picture at SOTN_RENDER_MAX_PX, and fails a fit too coarse for its sums', () => {
        expect(sotnRenderSize({ scale: 0.05, dx: 0, dz: 0 })).toBe(SOTN_RENDER_MAX_PX);
        expect(() => renderSotnZone(zone([striped]), { scale: 0.001, dx: 0, dz: 0 }, { vramFor: () => vram })).toThrow('castle pixels a picture pixel');
    });

    it('fails a room outside the frame the fit gives, and a room whose stage file the zone lacks', () => {
        expect(() => renderSotnZone(zone([striped]), { scale: 1, dx: 0, dz: 0 }, { vramFor: () => vram })).toThrow('outside 1000');
        expect(() => renderSotnZone(zone([room({ stageDir: 'XXX', fg: refs[0] ?? null })]), { scale: 1, dx: -768, dz: -1280 }, { vramFor: () => vram })).toThrow('no XXX.BIN');
    });

    it("SOTN-18: draws a castle's zones in one picture, a passage two zones list once", () => {
        /* the same striped room at 3,5 in two zones, and one more at 4,5 in the second */
        const fit = { scale: 1, dx: -3 * 256 + 10, dz: -5 * 256 + 20 };
        const second = { ...zone([striped, room({ left: 4, right: 4, fg: refs[0] ?? null, roomIndex: 1 })]), spec: SOTN_ZONES[2] ?? spec };
        let drawn = 0;
        const pic = renderSotnCastle('sotn-normal-castle', [zone([striped]), second], fit, { vramFor: () => {
            drawn++;
            return vram;
        } });
        /* three rooms listed, two drawn: the shared one isn't averaged with itself */
        expect(drawn).toBe(2);
        expect(px(pic, 10, 20)).toEqual([248, 0, 0, 255]);
        /* the second zone's own room, from castle pixel 4 * 256 on: its layout lies a cell left, so black */
        expect(px(pic, 10 + 256, 20)).toEqual([0, 0, 0, 255]);
        expect(px(pic, 10 + 512, 20)).toEqual([0, 0, 0, 0]);
        expect(() => renderSotnCastle('sotn-normal-castle', [], fit, { vramFor: () => vram })).toThrow('sotn-normal-castle');
        /* a room reaching past the game's map is cut at the frame, where a zone's would fail */
        const past = { scale: 1, dx: -3 * 256 - 100, dz: -5 * 256 + 20 };
        const cut = renderSotnCastle('sotn-normal-castle', [zone([striped])], past, { vramFor: () => vram });
        expect(px(cut, 0, 20)).toEqual([248, 0, 0, 255]);
        expect(px(cut, 155, 20)).toEqual([0, 248, 0, 255]);
        expect(px(cut, 156, 20)).toEqual([0, 0, 0, 0]);
        expect(() => renderSotnZone(zone([striped]), past, { vramFor: () => vram })).toThrow('outside 1000');
        /* but a room with nothing inside the frame means the fit is wrong */
        const gone = { scale: 1, dx: -3 * 256 - 300, dz: -5 * 256 + 20 };
        expect(() => renderSotnCastle('sotn-normal-castle', [zone([striped])], gone, { vramFor: () => vram })).toThrow('lies wholly outside the picture');
    });
});

describe("SOTN-51: a room's objects among its tiles", () => {
    const chr = stageChr();
    fillTile(chr, 1, 0x23, 2);
    fillTile(chr, 2, 0x00, 3);
    setStageColour(chr, 5, 2, RED);
    setStageColour(chr, 5, 3, GREEN);
    const vram = sotnStageVram(chr, gameChr());
    /* a foreground of red tiles on page 1 (slot 0x61), a hole at its first tile */
    const { bin, refs } = overlay([
        { tiles: oneCell(1, 0), defs: [[0, 0, 0], [1, 0x23, 5]], rect: [3, 5, 3, 5], zPriority: 0x60, flags: SHOW },
    ]);
    const fg = refs[0];
    if (!fg) throw new Error('no layer');
    const live = { zPriority: 0x60, flags: SHOW };
    const PINK = 0xff00ff;
    const TILE = 0x60000000;
    /* a tile-sized block at a place of the game's screen */
    const block = (x: number, y: number, colour = PINK): number[] => [TILE | colour, (y << 16) | x, (16 << 16) | 16];
    const failures: string[] = [];
    const objects = (slots: Array<[number, number[][]]>, over: Partial<SotnObjectScreen> = {}): SotnRoomObjects => ({
        screen: () => ({ slots: new Map(slots), vram, overlay: bin, fg: live, bg: live, clear: null, cluts: null, failed: why => failures.push(why), ...over }),
    });
    const draw = (o: SotnRoomObjects): SotnImage => renderSotnRoom(room({ fg }), bin, vram, o);

    it('draws one behind the tiles where they leave a hole, and one in front over them, four pixels down', () => {
        const behind = draw(objects([[0x60, [block(0, 0), block(32, 0)]]]));
        expect(px(behind, 0, 4)).toEqual([255, 0, 255, 255]);
        expect(px(behind, 0, 3)).toEqual([0, 0, 0, 255]);
        expect(px(behind, 32, 4)).toEqual([248, 0, 0, 255]);
        const before = draw(objects([[0x62, [block(32, 0)]]]));
        expect(px(before, 32, 4)).toEqual([255, 0, 255, 255]);
        /* within a tile's own slot the objects come first */
        expect(px(draw(objects([[0x61, [block(32, 0)]]])), 32, 4)).toEqual([248, 0, 0, 255]);
    });

    it('leaves out a shape it cannot draw, saying so, and draws the rest', () => {
        failures.length = 0;
        const pic = draw(objects([[0x62, [[0xc0000000], block(32, 0)]]]));
        expect(px(pic, 32, 4)).toEqual([255, 0, 255, 255]);
        expect(failures).toEqual(['drawing command 0xc0']);
    });

    it('SOTN-78: fills the rows between two screens from the one half way, where that joins them better', () => {
        const tall = room({ bottom: 6, fg });
        /* an effect down the whole screen, which is 240 rows, clear of the tiles in the second square */
        const effect: Array<[number, number[][]]> = [[0x62, [[TILE | PINK, 0, (240 << 16) | 256]]]];
        const at = (halfWay: Array<[number, number[][]]>): number[][] => {
            const pic = renderSotnRoom(tall, bin, vram, { screen: (x, y) => objects(y % 256 === 0 ? effect : halfWay).screen(x, y) });
            return [243, 244, 256, 259, 260].map(row => px(pic, 100, row).slice(0, 3));
        };
        const [pink, red, black] = [[255, 0, 255], [248, 0, 0], [0, 0, 0]];
        expect(at(effect)).toEqual([pink, pink, pink, pink, pink]);
        /* a thing that stands elsewhere on that screen, a green bar in those rows, joins no better: they stay */
        expect(at([[0x62, [[TILE | 0x00ff00, 112 << 16, (16 << 16) | 256]]]])).toEqual([pink, red, black, black, pink]);
    });

    it("lays the whole room on the colour an object sets, the screens before it too", () => {
        const wide = room({ right: 4, fg });
        const seen: number[] = [];
        const pic = renderSotnRoom(wide, bin, vram, {
            screen: x => {
                seen.push(x);
                return objects([], { clear: x === 256 ? [32, 24, 40] : null }).screen(x, 0);
            },
        });
        expect(seen).toEqual([0, 256, 0]);
        expect(px(pic, 0, 0)).toEqual([32, 24, 40, 255]);
        expect(px(pic, 300, 100)).toEqual([32, 24, 40, 255]);
    });

    it("takes the tiles' colours from where an object moved their table, for the whole room", () => {
        /* table 5 sent to where table 6 lies (x 0x260, y 0xf0), which holds blue */
        const blueChr = chr.slice();
        setStageColour(blueChr, 6, 2, BLUE);
        const cluts = Uint16Array.from({ length: 0x200 }, () => (0xf0 << 6) | (0x260 / 16));
        const wide = room({ right: 4, fg: { ...fg, left: 3, right: 3 } });
        const colours = sotnStageVram(blueChr, gameChr());
        const pic = renderSotnRoom(wide, bin, colours, {
            screen: x => objects([], { vram: colours, cluts: x === 256 ? cluts : null }).screen(x, 0),
        });
        expect(px(pic, 40, 40)).toEqual([0, 0, 248, 255]);
    });

    it("draws a texture in the making before what's drawn with it", () => {
        /* a 16 x 16 block of blue at (0, 256) of video memory, asked for after the quad that shows it */
        const made = [0xe3000000 | (256 << 10), 0xe4000000 | (271 << 10) | 15, 0xe5000000 | (256 << 11), 0x60ff0000, 0, (16 << 16) | 16];
        const back = [0xe3000000, 0xe4000000 | (239 << 10) | 255, 0xe5000000];
        const DIRECT = 0x110 << 16;
        const shows = [0x2d808080, 0, 0, 16, DIRECT | 16, 16 << 16, 16 << 8, (16 << 16) | 16, (16 << 8) | 16];
        const pic = draw(objects([[0x20, [shows]], [0x100, [made]], [0x101, [back]]], { vram: vram.slice() }));
        expect(px(pic, 2, 8)).toEqual([0, 0, 248, 255]);
    });

    it('SOTN-53: draws a room whose objects cannot be set up from its tiles, and says why once a room', () => {
        const spec = SOTN_ZONES[1];
        if (!spec) throw new Error('no zone');
        const zone: SotnParsedZone = { spec, rooms: [room({ fg })], stageBins: new Map([['TST', bin]]), exits: [], relics: [] };
        const why: string[] = [];
        const pic = renderSotnZone(zone, { scale: 1, dx: -3 * 256, dz: -5 * 256 }, {
            vramFor: () => vram,
            objectsFor: () => {
                throw new Error('no code');
            },
            withoutObjects: w => why.push(w),
        });
        expect(px(pic, 40, 40)).toEqual([248, 0, 0, 255]);
        expect(why).toEqual(['TST room 0: no code']);
    });
});
