import { describe, expect, it } from 'vitest';
import { drawLomRoom, type LomPicture } from './scene-picture.js';
import { handMadeMap, type MapSpec, type ObjectSpec } from './scene-picture.fixtures.js';

const five = (n: number): number => (n * 0x80) >> 4;
const RED = 8;
const GREEN = 16 << 5;
const BLUE = 24 << 10;
const MIXED = 0x8000;
/* by index, 0 clear: the letters the drawings below are read back in */
const COLOURS = [0, RED, GREEN, BLUE, MIXED | RED];
const LETTERS = new Map([
    [`${five(8)},0,0`, 'r'],
    [`0,${five(16)},0`, 'g'],
    [`0,0,${five(24)}`, 'b'],
    ['0,0,0', '.'],
]);

const at = ({ width, pixels }: LomPicture, x: number, y: number): number[] => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];

/** The picture a tile a letter, from its top. */
function read(picture: LomPicture): string[] {
    const out: string[] = [];
    for (let y = 8; y < picture.height; y += 16) {
        let line = '';
        for (let x = 8; x < picture.width; x += 16) line += LETTERS.get(at(picture, x, y).slice(0, 3).join()) ?? '?';
        out.push(line);
    }
    return out;
}

const draw = (objects: readonly ObjectSpec[], more: Partial<MapSpec> = {}): LomPicture =>
    drawLomRoom(handMadeMap({ width: 64, depth: 96, colours: COLOURS, objects, ...more }), 0);

const one = (part: Partial<ObjectSpec['parts'][number]>): ObjectSpec => ({ parts: [{ tiles: [1], cols: 1, ...part }] });

describe("Legend of Mana's painted rooms", () => {
    it('LOM-14: a picture is as wide as the room and half as high as it is deep, opaque, on what the game clears it to', () => {
        const plain = draw([]);
        expect([plain.width, plain.height]).toEqual([64, 48]);
        expect(at(plain, 0, 0)).toEqual([0, 0, 0, 255]);
        expect(at(draw([], { behind: 0x30201001 }), 63, 47)).toEqual([0x10, 0x20, 0x30, 255]);
    });

    it('LOM-14, LOM-15: a part stands on its bottom edge: x a pixel each, z half of one up, height one up', () => {
        const L = { tiles: [1, null, 2, 3], cols: 2 };
        expect(read(draw([{ parts: [L] }]))).toEqual(['....', 'r...', 'gb..']);
        expect(read(draw([{ parts: [{ ...L, x: 32, z: 32 }] }]))).toEqual(['..r.', '..gb', '....']);
        /* down the screen is positive */
        expect(read(draw([{ parts: [{ ...L, x: 16, y: -16 }] }]))).toEqual(['.r..', '.gb.', '....']);
        expect(read(draw([{ parts: [{ ...L, z: 16 }], z: 16 }]))).toEqual(['r...', 'gb..', '....']);
        /* off the edges, only what falls inside */
        expect(read(draw([{ parts: [{ ...L, x: 48, z: -32 }] }]))).toEqual(['....', '....', '...r']);
    });

    it('LOM-14: the nearer is painted over the further, and at one depth the first over the later', () => {
        expect(read(draw([one({ depth: 5 }), one({ tiles: [2], depth: 9 })]))[2]).toBe('r...');
        expect(read(draw([one({ depth: 9 }), one({ tiles: [2], depth: 5 })]))[2]).toBe('g...');
        expect(read(draw([one({ depth: 5 }), one({ tiles: [2], depth: 5 })]))[2]).toBe('r...');
        /* a depth counted from where the part stands (bit 6), its own z counting too */
        expect(read(draw([one({ depth: 1, z: 0 }), { ...one({ tiles: [2], depth: -31, flags: 0x40 }), z: 1 }]))[2]).toBe('g...');
    });

    it("LOM-14: a texel mixes only where the tile and the colour both say so, and a tile takes its object's colours", () => {
        const under = one({ tiles: [3], depth: 9 });
        const added = [five(8), 0, five(24), 255];
        expect(at(draw([under, one({ tiles: [4], mixes: 1 })]), 8, 40)).toEqual(added);
        expect(at(draw([under, one({ tiles: [1], mixes: 1 })]), 8, 40)).toEqual([five(8), 0, 0, 255]);
        expect(at(draw([under, one({ tiles: [4] })]), 8, 40)).toEqual([five(8), 0, 0, 255]);
        const half: ObjectSpec = { parts: [{ tiles: [1], cols: 1, tint: 1 }], tints: [[0x80, 0x80, 0x80], [0x40, 0, 0]] };
        expect(at(draw([half]), 8, 40)).toEqual([(8 * 0x40) >> 4, 0, 0, 255]);
    });

    it('LOM-16: what the scene opens with hidden stays out of the picture', () => {
        expect(read(draw([one({ hidden: true }), { ...one({ x: 16 }), hidden: true }, one({ x: 32 })]))[2]).toBe('..r.');
        const cels: ObjectSpec = { parts: [1, 2, 3].map(n => ({ tiles: [n], cols: 1 })) };
        /* pictures shown in turn: the one the scene opens on */
        expect(read(draw([cels], { anims: [{ target: [0, 0], kind: 2, start: 1, last: 2 }] }))[2]).toBe('g...');
        const moved = (shows: boolean[]) => read(draw([one({})], { anims: [{ target: [0, 0], kind: 5, start: 1, last: 1, shows }] }))[2];
        expect(moved([true, false])).toBe('....');
        expect(moved([false, true])).toBe('r...');
    });

    it("LOM-14: an animated patch is on its first frame, and a kind the game doesn't draw isn't drawn", () => {
        const patch: ObjectSpec = { parts: [{ tiles: [1, 1, 1, 1], cols: 2 }] };
        const frame = { rect: [1, 0, 1, 2], tiles: [2, 3] } as const;
        expect(read(draw([patch], { anims: [{ target: [0, 0], kind: 0, start: 0, last: 0, frame }] }))).toEqual(['....', 'rg..', 'rb..']);
        /* the kind is bits 1 to 3 as they stand, and one more for a part of a single cell */
        const kinds = (single: number) => [0, 2, 4, 6, 8].map(kind => read(draw([one({ flags: kind | single })]))[2]);
        expect(kinds(0)).toEqual(['r...', 'r...', 'r...', '....', '....']);
        expect(kinds(0x100)).toEqual(['....', 'r...', 'r...', '....', '....']);
    });

    it("LOM-14: a part leaning away passes behind another partway across, and an object's own share of a colour dims it", () => {
        const level: ObjectSpec = { parts: [{ tiles: [1, 1, 1, 1], cols: 4, depth: 60 }] };
        const across = (depths: readonly [number, number, number, number]) => read(draw([level, { parts: [{ tiles: [2, 2, 2, 2], cols: 4, depths }] }]))[2];
        expect(across([0, 0, 100, 100])).toBe('ggrr');
        expect(across([100, 100, 0, 0])).toBe('rrgg');
        const [r = 0] = at(draw([one({})]), 0, 47);
        const [dim = 0] = at(draw([{ ...one({}), percent: [50, 100, 100] }]), 0, 47);
        expect(dim).toBeGreaterThan(0);
        expect(dim).toBeLessThan(r);
    });

    /* a room two screens wide, and a layer that stands still, one screen wide */
    const wide = { width: 640, depth: 448 };
    const row = (cols: number): ObjectSpec['parts'] => [{ tiles: Array.from({ length: cols }, (_, i) => (i < cols / 2 ? 1 : 2)), cols }];
    it('LOM-14: a layer with its own pace is spread over the room, end to end, and a repeating one fills it', () => {
        const still = read(draw([{ parts: row(20), flags: 2 }], wide)).at(-1);
        expect(still).toBe('r'.repeat(20) + 'g'.repeat(20));
        const halfPace = read(draw([{ parts: row(30), scrollX: 8 }], wide)).at(-1);
        expect(halfPace).toBe('r'.repeat(20) + 'g'.repeat(20));
        expect(read(draw([{ parts: row(16), flags: 4 }], wide)).at(-1)).toBe(('r'.repeat(8) + 'g'.repeat(8)).repeat(3).slice(0, 40));
    });

    it('LOM-14: a spread layer leaves no seam between its tiles', () => {
        /* a spread of made-up depths, the layer standing still */
        for (let depth = 460; depth < 900; depth += 26) {
            const tall: ObjectSpec = { parts: [{ tiles: Array.from({ length: 14 * 20 }, () => 1), cols: 20 }], flags: 2 };
            const picture = draw([tall], { width: 416, depth });
            const holes = new Uint32Array(picture.pixels.buffer).filter(w => w !== new Uint32Array(picture.pixels.buffer)[0]);
            expect(at(picture, 0, 0)).toEqual([five(8), 0, 0, 255]);
            expect(holes.length, `${depth}`).toBe(0);
        }
    });

    it('LOM-14: a map file that says something the painter does not know stops the build', () => {
        expect(() => draw([one({ tint: 3 })])).toThrow(/colour its object has not got/);
        expect(() => draw([one({ flags: 3 << 4 })])).toThrow(/no known colour depth/);
    });
});
