import zlib from 'node:zlib';
import { MapLayerSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { paintFf7Field, readFf7Mim } from './background.js';
import { listFf7Fields, readFf7File } from './disc-files.js';
import {
    GROUND, LOWER_PAGE, SQUARE, TILTED, cameraBytes, datBytes, floorBytes, join, madeDisc, mimBytes, packLzs, tileBytes, triggerBytes, u16, u32,
} from './field.fixtures.js';
import { readFf7Field, type FieldPoint } from './field-file.js';
import { gunzip } from './gunzip.js';
import { unpackLzs } from '../lzs.js';
import { seenThrough } from '../painted-room.js';
import { ff7Floor, ff7PictureOutput } from './map.js';
import { ff7PlaceName } from './place-names.js';

describe('Final Fantasy VII: LZS', () => {
    it('gives back plain bytes', () => {
        const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 251);
        expect(unpackLzs(packLzs(bytes))).toEqual(bytes);
    });

    it.each([
        /* the window's first byte is written at 0xFEE: 5 bytes from there */
        ['copies what it has written', [0b111, 65, 66, 67, 0xee, 0xf0], 'ABCABC'],
        ['runs on into what it is writing', [0b1, 65, 0xee, 0xf4], 'AAAAAAAA'],
        ['finds zeros before the start', [0b10, 0x00, 0x01, 66], '\0\0\0\0B'],
        ['reads where from out of both bytes', [0b1, 65, 0xee, 0xe0], 'A\0\0\0'],
    ])('%s', (_, packed, text) => {
        expect(String.fromCharCode(...unpackLzs(join(u32(packed.length), packed)))).toBe(text);
    });

    it('comes round its window', () => {
        const start = Uint8Array.from({ length: 4096 + 100 }, (_, i) => i % 251);
        const plain = packLzs(start).subarray(4);
        /* 4196 is a multiple of 8 less 4: the last flag byte has room for a copy of the last 100 bytes' first 3 */
        const at = (0xfee + 4096) % 4096;
        const packed = join(plain.subarray(0, -5), [0b1111], plain.subarray(-4), [at & 0xff, (at >> 8) << 4]);
        expect([...unpackLzs(join(u32(packed.length), packed)).slice(-3)]).toEqual([...start.subarray(4096, 4099)]);
    });

    it('FF7-05: stops at a file cut short', () => {
        expect(() => unpackLzs(new Uint8Array(3))).toThrow(/no length/);
        expect(() => unpackLzs(join(u32(9), [1, 65]))).toThrow(/says it packs 9 bytes/);
        expect(() => unpackLzs(join(u32(2), [0, 65]))).toThrow(/middle of a copy/);
    });
});

describe('Final Fantasy VII: the packed programs', () => {
    const text = Uint8Array.from({ length: 40_000 }, (_, i) => (i % 97 < 60 ? i % 7 : (i * i) % 251));
    it.each([
        ['with codes of its own', text, {}],
        ['with the fixed codes', text, { strategy: zlib.constants.Z_FIXED }],
        ['not packed at all', text, { level: 0 }],
        ['nothing', new Uint8Array(), {}],
        ['one byte over and over, the longest copies', new Uint8Array(3000).fill(9), {}],
    ])('reads what gzip writes: %s', (_, bytes, options) => {
        expect(gunzip(join([1, 2], zlib.gzipSync(bytes, options)), 2)).toEqual(bytes);
    });

    it('FF7-05: stops at one cut short, or that isn’t one', () => {
        expect(() => gunzip(zlib.gzipSync(text).subarray(0, 400))).toThrow(/ends early/);
        expect(() => gunzip(new Uint8Array(20))).toThrow(/no plain gzip header/);
    });
});

describe('Final Fantasy VII: a field file', () => {
    it('reads the floor, what lies across each side, the camera and the exits it uses', () => {
        const field = readFf7Field(datBytes());
        expect(field.name).toBe('made_up');
        expect(field.triangles).toEqual(SQUARE);
        expect(field.across).toEqual([[null, null, 1], [0, null, null]]);
        expect(field.cameras).toHaveLength(1);
        expect(field.cameras[0].move).toEqual(TILTED.move);
        expect(field.cameras[0].zoom).toBe(500);
        expect(field.cameras[0].turn[1][2]).toBeCloseTo(-0.8, 3);
        expect(field.exits).toEqual([{ slot: 3, line: [[0, 200, 40], [100, 200, 40]], toField: 77 }]);
    });

    it('takes no exit that has no length', () => {
        const triggers = triggerBytes([{ slot: 0, line: [5, 5, 5, 5, 5, 5], toField: 77 }]);
        expect(readFf7Field(datBytes({ triggers })).exits).toEqual([]);
    });

    it('reads a field’s other cameras too', () => {
        const other = cameraBytes(TILTED.rows, 700);
        expect(readFf7Field(datBytes({ camera: join(cameraBytes(), other) })).cameras.map(c => c.zoom)).toEqual([500, 700]);
    });

    it.each([
        ['a floor that doesn’t fit', () => datBytes({ floor: join(u32(9), new Uint8Array(40)) }), /9 triangles doesn't fit/],
        ['a side that leads nowhere', () => datBytes({ floor: floorBytes(SQUARE, [-1, -1, 2, 0, -1, -1]) }), /leads to 2/],
        ['a camera that isn’t square', () => datBytes({ camera: cameraBytes([[4096, 0, 0], [0, 4096, 0], [0, 4096, 0]]) }), /isn't a turn/],
        ['a camera that is too long', () => datBytes({ camera: cameraBytes([[5000, 0, 0], [0, 4096, 0], [0, 0, 4096]]) }), /isn't a turn/],
        ['a camera without its zoom', () => datBytes({ camera: cameraBytes(TILTED.rows, 0) }), /no zoom/],
        ['exits cut short', () => datBytes({ triggers: new Uint8Array(700) }), /exits take 700 bytes/],
        ['parts out of their order', () => join(u32(0x80115000, 0x80115040, 0x80115008), datBytes().subarray(12)), /part 1/],
        ['nothing at all', () => new Uint8Array(28), /has no parts/],
    ])('FF7-05: stops at %s', (_, dat, why) => {
        expect(() => readFf7Field(dat())).toThrow(why);
    });
});

describe('Final Fantasy VII: a field’s picture', () => {
    const runs = (...parts: readonly Uint8Array[]): { runs: Uint8Array } => ({ runs: join(...parts) });
    const pixel = (picture: ReturnType<typeof paintFf7Field>, x: number, y: number): number[] => {
        const at = 4 * ((y - picture.top) * picture.width + x - picture.left);
        return [...picture.pixels.subarray(at, at + 4)];
    };
    const red = (five: number): number => (five << 3) | (five >> 2);

    it('lays each tile where it goes, from its page and colour table', () => {
        const picture = paintFf7Field(tileBytes(GROUND), mimBytes());
        expect(picture).toMatchObject({ left: -32, top: -16, width: 48, height: 32 });
        /* the first run is on the lower page, whose third pixel is colour 2 of table 0 */
        expect(pixel(picture, -30, -16)).toEqual([red(2), 0, 0, 255]);
        /* the next is on the upper page: its first pixel is colour 116, 100 on from the 17th */
        expect(pixel(picture, -16, -16)).toEqual([red(116 & 31), red(116 >> 5), 0, 255]);
        /* and the last in the other colour table, all blue */
        expect(pixel(picture, 0, 0)).toEqual([red(100 & 31), 0, 255, 255]);
        /* no tile there; and a colour of 0, black as the game's screen is behind it */
        expect(pixel(picture, 0, -16)).toEqual([0, 0, 0, 0]);
        expect(pixel(picture, -32, -16)).toEqual([0, 0, 0, 255]);
    });

    it('shows the sky where the ground has nothing, 32 pixels a tile, and no wider for it', () => {
        const sky = [{ x: -64, y: 0, u: 0, v: 0, table: 0 }, { x: -32, y: 0, u: 0, v: 0, table: 0 }, { x: 0, y: -16, u: 1, v: 0, table: 1, parameter: 1 }];
        const picture = paintFf7Field(tileBytes(GROUND, { standing: [{ x: 0, y: 0, u: 0, v: 0, table: 0 }], sky }), mimBytes());
        expect(picture).toMatchObject({ left: -32, top: -16, width: 48, height: 32 });
        expect(pixel(picture, -30, -16)).toEqual([red(2), 0, 0, 255]);
        /* no ground here: the second tile of the sky, near its left and past its middle, then the switched one */
        expect(pixel(picture, -27, 0)).toEqual([red(5), 0, 0, 255]);
        expect(pixel(picture, -14, 0)).toEqual([red(18), 0, 0, 255]);
        expect(pixel(picture, 3, -16)).toEqual([red(4), 0, 255, 255]);
    });

    it('leaves out a sky too small for the picture, which slides over it in the game', () => {
        const standing = [{ x: 100, y: 0, u: 4, v: 0, table: 0 }];
        const picture = paintFf7Field(tileBytes(GROUND, { standing, sky: [{ x: 0, y: -16, u: 1, v: 0, table: 0 }] }), mimBytes());
        expect(pixel(picture, 3, -16)).toEqual([0, 0, 0, 0]);
    });

    it('fills a hole with the first of what a script switches there', () => {
        const [bare, over] = [{ x: 0, y: -16, v: 0, table: 0, parameter: 2 }, { x: -32, y: -16, v: 0, table: 0, parameter: 2 }];
        const standing = [{ ...bare, u: 8, choice: 2 }, { ...bare, u: 4, choice: 1 }, { ...over, u: 8, choice: 1 }];
        const picture = paintFf7Field(tileBytes(GROUND, { standing }), mimBytes());
        expect(pixel(picture, 1, -16)).toEqual([red(5), 0, 0, 255]);
        expect(pixel(picture, -31, -16)).toEqual([red(1), 0, 0, 255]);
    });

    it('FF7-04: draws what a script switches over a gap its painters filled with a flat colour, and not over a lamp', () => {
        const spot = { x: 0, y: 0, v: 0, table: 0 };
        const light = { ...spot, u: 12, choice: 0, parameter: 0x83 };
        const standing = [{ ...spot, u: 8, choice: 2, parameter: 3 }, { ...spot, u: 4, choice: 1, parameter: 3 }, light];
        const paintedWith = (columns: number): Uint8Array => {
            const mim = mimBytes();
            const secondTable = 12 + 2 * 256;
            const flat = u16(...Array<number>(columns).fill(0x7fe0));
            mim.set(flat, secondTable + 2 * 100);
            return mim;
        };
        expect(pixel(paintFf7Field(tileBytes(GROUND), paintedWith(16)), 0, 0)).toEqual([0, 255, 255, 255]);
        expect(pixel(paintFf7Field(tileBytes(GROUND, { standing }), paintedWith(16)), 0, 0)).toEqual([red(4), 0, 0, 255]);
        expect(pixel(paintFf7Field(tileBytes(GROUND, { standing }), paintedWith(1)), 0, 0)).toEqual([0, 255, 255, 255]);
    });

    it('takes a ground of one tile for none, where anything stands', () => {
        const lone = { x: -2816, y: 0, u: 0, v: 0, table: 0 };
        const only = runs(u16(0, 0, 1), u16(0x7ffe, 0, 0), u16(0x7fff));
        expect(paintFf7Field(tileBytes([lone], { ...only, standing: [{ x: 0, y: 0, u: 0, v: 0, table: 0 }] }), mimBytes())).toMatchObject({ left: 0, width: 16 });
        expect(paintFf7Field(tileBytes([lone], only), mimBytes())).toMatchObject({ left: -2816, width: 16 });
    });

    it('stands the nearer tiles in front, whatever order they come in, and leaves out what a script switches', () => {
        const spot = { x: -32, y: -16, v: 0, table: 0 };
        const near = { ...spot, u: 4, group: 5 };
        const far = { ...spot, u: 8, group: 900 };
        const switched = { ...spot, u: 12, group: 1, parameter: 3 };
        for (const standing of [[near, far, switched], [switched, far, near]]) {
            expect(pixel(paintFf7Field(tileBytes(GROUND, { standing }), mimBytes()), -31, -16)).toEqual([red(5), 0, 0, 255]);
        }
    });

    it('reads a tile whose pixels are colours themselves', () => {
        const page = (LOWER_PAGE & ~(3 << 7)) | (2 << 7);
        const picture = paintFf7Field(tileBytes(GROUND, { standing: [{ x: 100, y: 0, u: 1, v: 0, table: 0, page }] }), mimBytes());
        /* bytes 2 and 3 as one colour */
        expect(pixel(picture, 100, 0)).toEqual([red(2), red(0x302 >> 5), 0, 255]);
    });

    it('reads a tile of 4 bits a pixel', () => {
        const picture = paintFf7Field(tileBytes(GROUND, { standing: [{ x: 100, y: 0, u: 4, v: 0, table: 0, page: LOWER_PAGE & ~(3 << 7) }] }), mimBytes());
        /* bytes 2 and 3, a half each */
        expect([0, 1, 2, 3].map(x => pixel(picture, 100 + x, 0)[0])).toEqual([red(2), 0, red(3), 0]);
    });

    it('leaves clear what the last pixels on the disc stop short of', () => {
        const [mim, rows] = [mimBytes(), 3];
        const cut = readFf7Mim(mim.subarray(0, mim.length - 32 * rows - 5)).words;
        const whole = readFf7Mim(mim).words;
        const row = (words: Uint16Array, y: number): number[] => [...words.subarray(y * 1024 + 320, y * 1024 + 336)];
        expect(row(cut, 16 - rows - 2)).toEqual(row(whole, 16 - rows - 2));
        expect(row(cut, 16 - rows)).toEqual(Array(16).fill(0));
        expect(row(whole, 16 - rows)).not.toContain(0);
    });

    it.each([
        ['runs that skip a tile', () => tileBytes(GROUND, runs(u16(8, 1, 2), u16(0x7ffe, 0, 0), u16(0x7fff))), /run 1 to 3, after 0 of 3/],
        ['runs that end too soon', () => tileBytes(GROUND, runs(u16(8, 0, 2), u16(0x7ffe, 0, 0), u16(0x7fff))), /a page to 2 of its 3/],
        ['runs past the last tile', () => tileBytes(GROUND, runs(u16(8, 0, 4), u16(0x7ffe, 0, 0), u16(0x7fff))), /run 0 to 4/],
        ['runs with no end', () => tileBytes(GROUND, runs(u16(8, 0, 3))).map((b, i) => (b === 0xff && i < 28 ? 0 : b)), /has no end/],
        ['a list cut inside a run', () => tileBytes(GROUND).map((b, i) => (b === 0xff && i < 60 ? 0 : b)), /ends inside a run/],
        ['a sky’s tile outside its layer', () => tileBytes(GROUND, runs(u16(8, 0, 3), u16(0x7ffe, 0, 0), u16(0x7fff, 0x7fff), u16(8, 2, 1), u16(0x7ffe, 0, 0))), /sky's tile lies at/],
        ['tiles with no page', () => tileBytes(GROUND, runs(u16(8, 0, 3), u16(0x7fff))), /a page to 0 of its 3/],
        ['a page that isn’t there', () => tileBytes(GROUND, runs(u16(8, 0, 3), u16(0x7ffe, 2, 0), u16(0x7fff))), /page 2 of 2/],
        ['parts out of their order', () => join(u32(16, 8, 24, 24), new Uint8Array(8)), /tiles lie at/],
        ['a colour table that isn’t there', () => tileBytes([...GROUND, { x: 0, y: 0, u: 0, v: 0, table: 2 }]), /names colour table 2 of 2/],
        ['pixels of an unknown kind', () => tileBytes(GROUND, { standing: [{ x: 0, y: 0, u: 0, v: 0, table: 0, page: 5 | (3 << 7) }] }), /no source describes/],
    ])('FF7-05: stops at %s', (_, tiles, why) => {
        expect(() => paintFf7Field(tiles(), mimBytes())).toThrow(why);
    });

    it('FF7-05: stops at pixels that don’t fit', () => {
        const mim = mimBytes();
        expect(() => readFf7Mim(mim.subarray(0, 900))).toThrow(/says it takes/);
        expect(() => readFf7Mim(mim.map((b, i) => (i === 1036 ? b + 2 : b)))).toThrow(/says it takes/);
        expect(() => readFf7Mim(join(u32(12 + 2 * 256), u16(900, 0, 256, 1), new Uint8Array(512)))).toThrow(/outside video memory/);
        expect(() => readFf7Mim(join(u32(12 + 2 * 16), u16(0, 0, 16, 1), new Uint8Array(32)))).toThrow(/16 wide/);
        /* padding after the last block is no block */
        expect(readFf7Mim(join(mim, new Uint8Array(40))).words).toEqual(readFf7Mim(mim).words);
    });
});

describe('Final Fantasy VII: a field on the Map', () => {
    const floorOf = () => {
        const field = readFf7Field(datBytes());
        const picture = paintFf7Field(field.tiles, mimBytes());
        return { field, picture, floor: ff7Floor(123, field, picture) };
    };

    /** The console's own sum for a spot, on the picture, in its pixels. */
    const onScreen = ([x, y, z]: FieldPoint): [number, number] => {
        const [right, down, far] = TILTED.rows.map((r, i) => (r[0] * x + r[1] * y + r[2] * z) / 4096 + (TILTED.move[i] ?? 0));
        return [(TILTED.zoom * (right ?? NaN)) / (far ?? NaN), (TILTED.zoom * (down ?? NaN)) / (far ?? NaN)];
    };

    it('FF7-04: places a spot where the field’s own camera shows it on the picture', () => {
        const { picture, floor } = floorOf();
        const { camera, viewBox } = MapLayerSchema.parse(floor.layer);
        if (!camera || !viewBox) throw new Error('no camera on the layer');
        const scale = viewBox[0] / picture.width;
        for (const spot of [[0, 0, 0], [200, 0, 0], [50, 200, 40], [-3, 9, -80]] satisfies FieldPoint[]) {
            const [x, y] = onScreen(spot);
            /* the state gives the height second */
            const [u, v] = seenThrough(camera, [spot[0], spot[2], spot[1]]) ?? [NaN, NaN];
            expect(u).toBeCloseTo(scale * (x - picture.left), 6);
            expect(v).toBeCloseTo(scale * (y - picture.top), 6);
        }
    });

    it('FF7-04: puts the picture, its outline and its exits on one floor of that field', () => {
        const { picture, floor } = floorOf();
        expect(floor.layer).toMatchObject({ rooms: [123], viewBox: [1000, 1000 * (32 / 48)] });
        expect(ff7PictureOutput(123, picture)).toMatchObject({ id: floor.layer.id, width: picture.width, height: picture.height });
        expect([floor.drawing.width, floor.drawing.height]).toEqual(floor.layer.viewBox);
        expect(floor.layer.landmarks.filter(p => p.kind === 'exit')).toEqual([{ id: 'exit_f123_3', label: 'To Field 77', area: 'field-77', world: [50, 40, 200], kind: 'exit' }]);
        expect(floor.layer.landmarks.length).toBeGreaterThanOrEqual(3);
        /* two triangles, and the four sides round them */
        expect(floor.drawing.layers.find(l => l.ground)?.paths).toHaveLength(2);
        expect(floor.drawing.layers.find(l => l.walls)?.paths).toHaveLength(4);
    });

    it('FF7-30: a way out within a place says so, one to the World Map names it, and any other names where it goes', () => {
        const across = (slot: number, toField: number) => ({ slot, line: [0, 200, 40, 100, 200, 40] satisfies number[], toField });
        const triggers = triggerBytes([across(0, 124), across(1, 77), across(2, 1), across(3, 64), across(4, 65)]);
        const field = readFf7Field(datBytes({ triggers }));
        const names: Readonly<Record<number, string>> = { 123: 'Old Mill', 124: 'Old Mill', 77: 'Harbour' };
        const { layer } = ff7Floor(123, field, paintFf7Field(field.tiles, mimBytes()), { nameOf: n => names[n] ?? `Field ${n}`, leadsTo: () => false });
        expect(layer.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.area])).toEqual([
            ['Another part of Old Mill', 'field-124'],
            ['To Harbour', 'field-77'],
            ['To World Map', 'world-map'],
            ['To World Map', 'world-map'],
            ['To Field 65', 'field-65'],
        ]);
    });

    it('leaves out ground behind the camera, and draws the rest', () => {
        const behind = [[0, 0, 0], [10, -4000, 0], [0, -4000, 0]] satisfies FieldPoint[];
        const field = readFf7Field(datBytes({ floor: floorBytes([...SQUARE, [behind[0] ?? [0, 0, 0], behind[1] ?? [0, 0, 0], behind[2] ?? [0, 0, 0]]], [-1, -1, 1, 0, -1, -1, -1, -1, -1]) }));
        const { drawing } = ff7Floor(1, field, paintFf7Field(field.tiles, mimBytes()));
        expect(drawing.layers.find(l => l.ground)?.paths).toHaveLength(2);
    });

    it('turns a facing the way the game’s own steps go', () => {
        const { layer } = floorOf().floor;
        const [a, , , , e] = layer.affine;
        /* 64 of 256 is 90 degrees: along the game's x. 0 is against its y, down the page */
        const onPage = (deg: number): number => (((layer.headingSign * deg + layer.headingOffsetDeg) % 360) + 360) % 360;
        expect(a).toBeGreaterThan(0);
        expect(e).toBeLessThan(0);
        expect([0, 90, 180, 270].map(onPage)).toEqual([180, 90, 0, 270]);
    });
});

describe('Final Fantasy VII: the disc’s files', () => {
    it('takes a file of one sector for a leftover, not a place', () => {
        const disc = madeDisc(321);
        const short = (name: string) => ({ ...disc, listDir: (path: string) => disc.listDir(path).map(f => (f.name === name ? { ...f, size: 2048 } : f)) });
        for (const name of ['MADE_UP.DAT', 'MADE_UP.MIM']) expect(() => listFf7Fields(short(name))).toThrow(/names no file/);
    });

    it('finds a field’s files by the field program’s own table, and builds its floor from them', () => {
        const disc = madeDisc(321);
        const fields = listFf7Fields(disc);
        expect(fields.map(f => [f.field, f.floor.name, f.pixels.name])).toEqual([[321, 'MADE_UP.DAT', 'MADE_UP.MIM']]);
        const [files] = fields;
        if (!files) throw new Error('no field');
        const field = readFf7Field(readFf7File(disc, files.floor));
        expect(ff7Floor(321, field, paintFf7Field(field.tiles, readFf7File(disc, files.pixels))).layer.rooms).toEqual([321]);
    });

    it('FF7-05: stops when the table names no file, or the wrong ones', () => {
        const disc = madeDisc(3);
        expect(() => listFf7Fields({ ...disc, listDir: () => [] })).toThrow(/names no file/);
        const renamed = { ...disc, listDir: (p: string) => disc.listDir(p).map(f => ({ ...f, name: f.name.replace('.DAT', '.BSX') })) };
        expect(() => listFf7Fields(renamed)).toThrow(/field 3's .DAT is MADE_UP.BSX/);
        expect(() => listFf7Fields({ ...disc, findFile: () => null })).toThrow(/no FIELD\/FIELD.BIN/);
    });
});

describe('Final Fantasy VII: what a place is called', () => {
    const set = new Map([[121, ['No.5', 'No.1']], [133, ['The next one']], [139, ['Later', 'Sooner']], [523, ['Inn', 'What is to come']], [734, []]]);
    const namesOf = (field: number): readonly string[] => set.get(field) ?? [];
    it.each([
        ['neither of two names, where the first would be the wrong one or tell of the other', 121, 'Mako Reactor'],
        ['the name the player meets first, where the story changes it', 523, 'Inn'],
        ['that one too where the script has it second', 139, 'Sooner'],
        ['the field beside it, where its script sets none', 134, 'The next one'],
        ['our own words, where the game names nothing near', 190, 'Aeris’s house, upstairs'],
        ['its number, where nothing names it', 734, 'Field 734'],
    ])('FF7-07: %s', (_, field, name) => {
        expect(ff7PlaceName(field, namesOf)).toBe(name);
    });
});
