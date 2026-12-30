import fs from 'node:fs';
import { isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { HOME, turnXyz } from '../model-render.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { decodeVsString } from './items.js';
import { VS_PEOPLE } from './manual-text.js';
import { readVsShape, vsCutsceneMovements, vsPose } from './models.js';
import { vsPack } from './pack.js';
import { VS_FIGURES, vsPortraitIcon, vsPortraitOutputs } from './portraits.js';

const b = (...n: number[]): number[] => n.map(x => x & 0xff);
const h = (...n: number[]): number[] => n.flatMap(x => b(x, x >> 8));
const w = (...n: number[]): number[] => n.flatMap(x => b(x, x >> 8, x >> 16, x >> 24));
const point = (x: number, y: number, z: number): number[] => h(x, y, z, 0);

/** Two bones, the second hung from the first's end; a triangle on the first, a square on both. */
function handMadeShape(): Uint8Array {
    const base = 0xf8;
    const bones = [...w(-10), ...b(47), ...Array<number>(11).fill(0), ...w(-5), ...b(0), ...Array<number>(11).fill(0)];
    const groups = [...b(0, 0), ...h(3), ...b(1, 0), ...h(4)];
    const points = [...point(1, 0, 0), ...point(2, 0, 0), ...point(0, 3, 0), ...point(4, 5, 6)];
    const faces = [
        ...b(0x24, 16, 4, 0), ...h(0, 4, 8), ...b(5, 6, 1, 2, 3, 4),
        ...b(0x2c, 20, 8, 0), ...h(0, 4, 8, 12), ...b(0, 0, 1, 0, 0, 1, 1, 1),
    ];
    const texture = [...w(1, 0), ...w(0), ...b(1, 1, 1, 2), ...h(0, 0x7fff, 0x1111, 0x1111), ...b(0, 1, 1, 0)];
    const groupsAt = 0x138 + bones.length;
    const [pointsAt, facesAt] = [groupsAt + groups.length, groupsAt + groups.length + points.length];
    const head = [...w(0x313048), ...b(2, 2), ...h(1, 1, 0)];
    const out = [...head, ...Array<number>(0x138 - head.length).fill(0), ...bones, ...groups, ...points, ...faces, ...texture];
    const put = (at: number, n: number): void => w(n - base).forEach((x, i) => (out[at + i] = x));
    put(0xf4, facesAt + faces.length);
    put(0x12c, groupsAt);
    put(0x130, pointsAt);
    put(0x134, facesAt);
    return new Uint8Array(out);
}

/** One movement: the first bone turned about X by a quarter, the second not. */
function handMadeMovement(bones = 2): Uint8Array {
    const turns = [0x04, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const table = [...h(0, 0, 0, 0, 0), ...h(0, 6), ...h(0, 0)];
    return new Uint8Array([...h(1), ...b(bones, 0), ...w(0, 16 + table.length - 8, 0), ...table, ...turns]);
}

describe('VS-11: Characters show each person', () => {
    it('VS-11: every person names a picture of their own, and it is their entry’s icon', () => {
        const people = vsPack.catalogue.reference?.find(s => s.id === 'people')?.entries ?? [];
        expect(people.map(e => e.icon)).toEqual(VS_PEOPLE.map(p => vsPortraitIcon(p.id)));
        const shapes = Object.values(VS_FIGURES).flatMap(f => f.map(x => x.shape));
        expect(new Set(shapes).size).toBe(13);
        /* the later people still wait, their pictures with them */
        expect(people.some(e => e.revealWhen !== undefined)).toBe(true);
    });

    it('VS-11: places each bone at the end of the one it hangs from, turned as it is', () => {
        const shape = readVsShape(handMadeShape());
        const [first, second] = vsPose(shape, handMadeMovement());
        expect(first).toEqual({ turn: turnXyz([1024, 0, 0]), at: [0, 0, 0] });
        expect(second?.at).toEqual([10, 0, 0]);
        const turned = vsPose(shape, handMadeMovement(), { ...HOME, turn: turnXyz([0, 2048, 0]) });
        expect(turned[1]?.at[0]).toBeCloseTo(-10);
        expect(() => vsPose(shape, handMadeMovement(3))).toThrow('3 bones, not 2');
    });

    it('VS-11: reads a face’s points, its texture corners and whether both its sides show', () => {
        const moved = { ...HOME, at: [100, 0, 0] as const };
        const [triangle, ...square] = readVsShape(handMadeShape()).faces([HOME, moved]);
        expect(triangle?.corners).toEqual([
            { point: [1, 0, 0], u: 1, v: 2 },
            { point: [2, 0, 0], u: 3, v: 4 },
            { point: [0, 3, 0], u: 5, v: 6 },
        ]);
        /* two halves, each from both sides */
        expect(square).toHaveLength(4);
        expect(square[2]?.corners.map(c => c.point)).toEqual([[0, 3, 0], [2, 0, 0], [104, 5, 6]]);
        const texel = triangle?.texel;
        expect([texel?.(0, 0), texel?.(1, 0), texel?.(0, 1), texel?.(2, 0)]).toEqual([0, 0xffffffff, 0xffffffff, 0]);
    });

    it('VS-11: a cutscene’s file gives a shape its own movements, and refuses one it hasn’t', () => {
        const file = new Uint8Array([...w(5, 0, 0x98, 0x70, 0xae, 0x71), ...Array<number>(20).fill(0), ...w(0, 4, 8, 12, 16), ...w(1, 2, 3, 4, 5)]);
        expect([...vsCutsceneMovements(file, 0x70)].slice(0, 4)).toEqual([3, 0, 0, 0]);
        expect(() => vsCutsceneMovements(file, 0x99)).toThrow('shape 153');
    });

    it('VS-11: refuses a file that isn’t a shape, and a shape that isn’t there', () => {
        expect(() => readVsShape(new Uint8Array(512))).toThrow('not a Vagrant Story shape');
        expect(() => vsPortraitOutputs({ findFile: () => null, readRange: () => new Uint8Array() })).toThrow('missing on disc');
    });
});

const UNIT_BYTES = 0x464;

/** The shape of each unit a zone names. */
function namedUnits(read: (name: string) => Uint8Array | null): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    for (let zone = 0; zone < 256; zone++) {
        const id = String(zone).padStart(3, '0');
        const file = read(`MAP/ZONE${id}.ZND`);
        if (!file) continue;
        const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
        if (view.getUint32(12, true) <= 4) continue;
        const at = view.getUint32(8, true);
        const units = view.getUint32(at, true);
        for (let i = 0; i < units; i++) {
            const shape = read(`MAP/Z${id}U${String(i).padStart(2, '0')}.ZUD`)?.[0];
            if (shape === undefined) continue;
            const name = decodeVsString(file, at + 4 + units * 8 + i * UNIT_BYTES + 4, 24);
            out.set(name, (out.get(name) ?? new Set()).add(shape.toString(16).toUpperCase().padStart(2, '0')));
        }
    }
    return out;
}

const TEXTURE_BYTES = 128 * 128;
/** How much of two shapes' textures, the last thing in each file, is the same. */
function sameTexture(read: (name: string) => Uint8Array | null, ...[a, b]: (string | undefined)[]): number {
    const [x, y] = [a, b].map(shape => read(`OBJ/${shape}.SHP`)?.slice(-TEXTURE_BYTES));
    return (x?.filter((v, i) => v === y?.[i]).length ?? 0) / TEXTURE_BYTES;
}

const rom = process.env.VS_ROM;
describe.skipIf(!rom)('VS-11: the disc bears the pictures out', () => {
    const withDisc = (use: (disc: PsxDisc, read: (name: string) => Uint8Array | null) => void): void => {
        const fd = fs.openSync(rom ?? '', 'r');
        try {
            const file: InputFile = {
                name: 'disc.bin',
                size: fs.fstatSync(fd).size,
                read: (offset, length) => {
                    const out = new Uint8Array(length);
                    return out.subarray(0, fs.readSync(fd, out, 0, length, offset));
                },
            };
            const disc = openPsxDisc(file);
            if (!disc) throw new Error('not a PlayStation disc');
            use(disc, name => {
                const entry = disc.findFile(name);
                return entry && entry.size > 0 ? disc.readRange(entry.lba, entry.size) : null;
            });
        } finally {
            fs.closeSync(fd);
        }
    };

    it('VS-11: the units the zones name have the shapes drawn', { timeout: 60_000 }, () => {
        withDisc((_, read) => {
            const units = namedUnits(read);
            const shapeOf = (person: keyof typeof VS_FIGURES): string | undefined => VS_FIGURES[person][0]?.shape;
            expect([...(units.get('Rosencrantz') ?? [])]).toEqual([shapeOf('rosencrantz')]);
            expect([...(units.get('Duane') ?? [])]).toEqual([shapeOf('duane')]);
            expect([...(units.get('Sydney') ?? [])]).toEqual([shapeOf('sydney')]);
            expect([...(units.get('Joshua') ?? [])]).toEqual([shapeOf('joshua')]);
            expect([...(units.get('Guildenstern') ?? [])]).toContain(shapeOf('guildenstern'));
            expect(VS_FIGURES['tieger-neesa'].map(f => [f.shape])).toEqual([[...(units.get('Tieger') ?? [])], [...(units.get('Neesa') ?? [])]].flat().map(s => [s]));
            expect([...(units.get('Ashley Riot') ?? [])]).toEqual([shapeOf('ashley')]);
            /* the bleeding Grissom you fight wears the drawn one's texture, but for the blood */
            expect([...(units.get('Grissom') ?? [])]).toEqual(['52']);
            expect(sameTexture(read, '52', shapeOf('grissom'))).toBeGreaterThan(0.95);
        });
    });

    it('VS-11: the scenes of the four no unit names load their shapes', () => {
        withDisc((_, read) => {
            const scene = (room: string): string => Buffer.from(read(`MAP/MAP${room}.MPD`) ?? []).toString('latin1');
            const loads = (room: string, shape: string): boolean => new RegExp(`\\x20.\\x10${String.fromCharCode(parseInt(shape, 16))}\\0{5}`, 's').test(scene(room));
            /* the game's letters: digits from 0, capitals from 0x0a, small from 0x24 */
            const word = (text: string): string => [...text].map(c => String.fromCharCode(c >= 'a' ? c.charCodeAt(0) - 97 + 0x24 : c.charCodeAt(0) - 65 + 0x0a)).join('');
            /* Samantha (that A9 is 0B with loose hair was seen by eye), Hardin with Callo, the Duke with Sydney */
            expect(loads('101', 'A9') && scene('101').includes(word('Samantha'))).toBe(true);
            expect(loads('413', '9C') && loads('413', '9F') && scene('413').includes(word('Hardin'))).toBe(true);
            expect(loads('138', '70') && scene('138').includes(word('Sydney'))).toBe(true);
            expect(sameTexture(read, '9C', '03')).toBeGreaterThan(0.95);
            expect(sameTexture(read, '9F', '82')).toBeGreaterThan(0.95);
            /* where Joshua is a unit, the drawn Callo and Hardin stand with him, unnamed */
            expect([0, 1, 2].map(i => read(`MAP/Z060U0${i}.ZUD`)?.[0])).toEqual([0x03, 0x82, 0x04]);
        });
    });

    it('VS-11: all twelve are built, each a figure on a clear ground', () => {
        withDisc(disc => {
            const out = vsPortraitOutputs(disc);
            expect(out.map(o => o.id)).toEqual(VS_PEOPLE.map(p => vsPortraitIcon(p.id)));
            for (const o of out) {
                expect(isValidAssetOutput(o)).toBe(true);
                if (o.kind !== 'image') throw new Error(`${o.id} isn’t a picture`);
                const drawn = o.pixels.filter((v, i) => i % 4 === 3 && v > 0).length / (o.width * o.height);
                expect(drawn, o.id).toBeGreaterThan(0.25);
                expect(drawn, o.id).toBeLessThan(0.85);
            }
        });
    });
});
