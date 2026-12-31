import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { discImage } from '../final-fantasy-vii/disc.fixtures.js';
import { RE2_FLOOR_AT, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re1Extractor } from './assets.js';
import { re1BoxesIn, re1PlaceKey } from './map-pictures.js';
import { re1ShapesIn } from './room-shapes.js';
import { re1RoomIn } from './rooms-disc.js';
import { re1IsBeside, re1LaidOut } from './rooms-laid.js';
import { re1AreaOf, re1FloorOf, re1PagesOf, RE1_AREAS } from './rooms-named.js';
import { RE1_EVERY_PLACE } from './source.js';

/* made-up rooms: none of the game's is here */
const u16 = (n: number): number[] => [n & 0xff, n >> 8];
const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16(n >>> 16)];

describe('Resident Evil: what stands in a room', () => {
    const shape = (kind: number, flags: number, thousands = 0): number[] => [...[900, 700, 100, 200].flatMap(u16), kind, thousands, ...u16(flags)];
    const part = (...quarters: readonly (readonly (readonly number[])[])[]): Bytes => {
        const counts = [0, 1, 2, 3].map(i => quarters[i]?.length ?? 0);
        return new Bytes(Uint8Array.from([0, 0, 0, 0, ...counts.flatMap(u32), 0, 0, 0, 0, ...quarters.flat(2)]));
    };
    it('RE1-02: a box and a round one by their two corners, each once however many quarters it lies in', () => {
        const wall = shape(1, 0x100);
        const shapes = re1ShapesIn(part([wall, shape(3, 5, 1)], [wall]));
        expect(shapes).toMatchObject([
            { x: 100, z: 200, width: 800, depth: 500, figure: 'box', isWall: true, bottom: 0 },
            { figure: 'round', isWall: false, top: -1500, bottom: 0 },
        ]);
    });
    it('RE1-02: what has no height stands as a table does, and what stops nobody isn’t there', () => {
        expect(re1ShapesIn(part([shape(4, 0x100), shape(1, 0)])).map(s => s.top)).toEqual([-900]);
    });
    it('RE1-02: a list longer than its part is refused', () => {
        expect(() => re1ShapesIn(new Bytes(Uint8Array.from([0, 0, 0, 0, ...u32(9), ...Array<number>(16).fill(0)])))).toThrow('9 shapes');
    });
    it('RE1-01: a room’s file with nothing in it is no room', () => {
        expect(re1RoomIn(new Uint8Array(0x100))).toBeNull();
    });
});

describe('Resident Evil: the floors', () => {
    it('RE1-05: every room the save has a mark for is on one floor of one part, the place on no map by itself', () => {
        const floors = RE1_AREAS.flatMap(area => re1PagesOf(area).map(p => `${p.sheet} ${p.floor}`));
        expect(new Set(floors).size).toBe(floors.length);
        expect(RE1_EVERY_PLACE.length).toBe(124);
        expect(RE1_EVERY_PLACE.filter(({ sheet, floor }) => !floors.includes(`${sheet} ${floor}`))).toEqual([]);
        expect([re1AreaOf(2, re1FloorOf(2, 3)), re1AreaOf(2, re1FloorOf(2, 4)), re1FloorOf(4, 0x15), re1FloorOf(1, 0x1a)]).toEqual(['heliport', 'courtyard', 2, 1]);
    });
    it('RE1-01: with no disc it says which one is wanted', () => {
        const { assets, notes } = re1Extractor().listAssets([], 'files');
        expect(assets).toEqual([]);
        expect(notes[0]).toMatch(/Director’s Cut, Dual Shock Ver/);
    });
    it('RE1-01: another disc is refused, and one of the same number with another program is called another copy', () => {
        const [copy, release] = [discImage('copy.bin', 'SLUS_007.47', 1), discImage('release.bin', 'SLUS_001.70', 1)];
        expect(re1Extractor().listAssets([copy], 'files')).toEqual({ assets: [], notes: ['copy.bin is another copy of Resident Evil, which isn’t supported.'] });
        expect(re1Extractor().listAssets([release], 'files')).toEqual(re1Extractor().listAssets([], 'files'));
        expect(() => re1Extractor().buildAsset('mansion', [copy])).toThrow(/no Resident Evil disc/);
    });
});

describe('Resident Evil: where a room lies', () => {
    /** A picture 200 across with a room of colours in boxes on it. */
    const picture = (...rooms: readonly (readonly [room: number, left: number, top: number, right: number, bottom: number])[]): Uint8Array => {
        const [width, height] = [200, 40];
        const pixels = new Uint8Array(width * height);
        for (const [room, left, top, right, bottom] of rooms) for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) pixels[y * width + x] = 16 + 6 * room + ((x + y) % 6);
        return Uint8Array.from([...u32(0x10), ...u32(9), ...u32(12), 0, 0, 0, 0, 0, 0, 0, 0, ...u32(12 + pixels.length), 0, 0, 0, 0, ...u16(width / 2), ...u16(height), ...pixels]);
    };
    it('RE1-04: the game’s picture says roughly where, by the largest patch of a room’s colours, and nothing right of the floor', () => {
        const boxes = re1BoxesIn(picture([0, 10, 5, 30, 12], [0, 50, 30, 51, 31], [2, 40, 5, 60, 20], [3, 170, 5, 180, 9]));
        expect([...boxes]).toEqual([[0, { left: 10, top: 5, right: 30, bottom: 12 }], [2, { left: 40, top: 5, right: 60, bottom: 20 }]]);
    });

    /** A room ten dots square, all of it floor, from its own nought. */
    const plan: Re2Plan = { x: 0, y: 0, across: 40, down: 40, squares: new Uint8Array(1600).fill(RE2_FLOOR_AT), doorways: [], steps: [] };
    const at = (left: number, top: number) => ({ left, top, right: left + 6, bottom: top + 6 });
    const [a, b] = [{ sheet: 0, place: 0 }, { sheet: 0, place: 1 }];
    it('RE1-04: two rooms are put with the two sides of their door together', () => {
        const laid = re1LaidOut([{ key: '0 0', plan }, { key: '0 1', plan }], [{ from: '0 0', to: '0 1', dx: 12, dy: 3 }], new Map([[re1PlaceKey(a), at(0, 0)], [re1PlaceKey(b), at(20, 0)]]));
        const [[ax, ay], [bx, by]] = [laid.get('0 0') ?? [NaN, NaN], laid.get('0 1') ?? [NaN, NaN]];
        expect(Math.abs(bx - ax - 12)).toBeLessThan(1.5);
        expect(Math.abs(by - ay - 3)).toBeLessThan(1.5);
    });
    it('RE1-04: rooms that would lie over each other are moved apart', () => {
        const laid = re1LaidOut([{ key: '0 0', plan }, { key: '0 1', plan }], [], new Map([[re1PlaceKey(a), at(0, 0)], [re1PlaceKey(b), at(2, 0)]]));
        const [[ax, ay], [bx, by]] = [laid.get('0 0') ?? [0, 0], laid.get('0 1') ?? [0, 0]];
        expect(Math.max(Math.abs(bx - ax), Math.abs(by - ay))).toBeGreaterThanOrEqual(9);
    });
    it('RE1-04: a door between rooms far apart on the picture is a lift or a ladder, and pulls neither', () => {
        const boxes = new Map([[re1PlaceKey(a), at(0, 0)], [re1PlaceKey(b), at(30, 0)]]);
        expect([re1IsBeside(boxes, a, b), re1IsBeside(new Map([...boxes, [re1PlaceKey(b), at(9, 0)]]), a, b)]).toEqual([false, true]);
    });
});
