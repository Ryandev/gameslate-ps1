import fs from 'node:fs';
import path from 'node:path';
import { isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { XG_DISC_DIRS, XG_US_CD1_BUILD, XG_US_CD2_BUILD, openXgDiscFs, type XgDiscFs } from './addresses.js';
import { XG_GEAR_PICTURE_SIZE, XG_GEAR_TABLE, readXgGear, readXgGearFiles, xgGearIconId, xgGearOutputs } from './gears.js';
import { XG_GEARS } from './items.js';
import { xenogearsPack } from './pack.js';
import { readXgRaw } from './source.js';

const NONE = 0xffff;
const END = 0xfffe;

/** Parts one after the other behind their count and places, as the disc keeps an archive. */
function archive(parts: readonly Uint8Array[]): Uint8Array {
    const head = 8 + parts.length * 4;
    const out = new Uint8Array(head + parts.reduce((n, p) => n + p.length, 0));
    const view = new DataView(out.buffer);
    view.setUint32(0, parts.length, true);
    let at = head;
    parts.forEach((p, i) => {
        view.setUint32(4 + i * 4, at, true);
        out.set(p, at);
        at += p.length;
    });
    view.setUint32(4 + parts.length * 4, at, true);
    return out;
}

const words = (...n: number[]): Uint8Array => new Uint8Array(new Uint16Array(n.map(v => v & 0xffff)).buffer);

/* 16-bit colours of a 4-bit texture whose every texel is colour 1, `red` of 31 */
const textures = (red: number): Uint8Array =>
    new Uint8Array([
        ...[2, 0, 0, 0, ...Array.from({ length: 8 }, () => 0)],
        ...words(0x1100, 0, 320, 256, 0, 0, 1, 2, 0x1111, 0x1111),
        ...words(0x1101, 0, 0, 480, 0, 0, 2, 1, 0, 0x8000 | red),
    ]);

const TRIANGLE = [[0, 0, 0], [10, 0, 0], [0, 20, 0]] as const;
const QUAD = [...TRIANGLE, [10, 20, 0]] as const;
const DRAW_TRIANGLE = 0x24;
const DRAW_QUAD = 0x2c;

/** One face, 10 wide and 20 high, seen from the front, in the texture above. */
function faceOf(corners: readonly (readonly number[])[]): Uint8Array {
    const head = 0x10 + 0x38;
    const points = corners.flatMap(p => [...p, 0]);
    const faces = head + points.length * 2;
    const at = { points: head, faces, draw: faces + 12 };
    const out = new Uint8Array(at.draw + 20);
    const view = new DataView(out.buffer);
    view.setUint32(0, 1, true);
    view.setUint16(0x12, corners.length, true);
    view.setUint16(0x16, 1, true);
    view.setUint32(0x18, at.points, true);
    view.setUint32(0x20, at.faces, true);
    view.setUint32(0x24, at.draw, true);
    points.forEach((v, i) => view.setInt16(at.points + i * 2, v, true));
    view.setUint16(at.faces + 2, 1, true);
    corners.forEach((_, i) => view.setUint16(at.faces + 4 + i * 2, i, true));
    /* the page at 320, 256, then the colours at 0, 480, then a textured face */
    out.set([0x15, 0, 0, 0xc4, 0x00, 0x78, 0, 0xc8, 0, 0, 0, corners.length === 4 ? DRAW_QUAD : DRAW_TRIANGLE], at.draw);
    return out;
}

/** The joints' parts and parents, then the end of the list. */
const model = (joints: readonly (readonly [part: number, parent: number])[], { red = 31, face = faceOf(TRIANGLE) } = {}): Uint8Array =>
    archive([textures(red), face, words(...joints.flat(), END, END), new Uint8Array(32)]);

/** One pose: a turn (4096ths about z) and a place a joint. */
function movements(joints: readonly { turn: number; at: readonly number[] }[]): Uint8Array {
    const head = words(0, 1, 0, 1, 0, 0, joints.length, joints.length, 0, 0, 0, 0);
    const pose = new Uint8Array([...head, ...joints.flatMap(j => [...words(0, 0, j.turn, ...j.at)])]);
    return archive([archive([archive([pose])]), new Uint8Array(4)]);
}

const still = { turn: 0, at: [0, 0, 0] };
const cornersOf = (faces: ReturnType<typeof readXgGear>): number[][][] =>
    faces.map(f => f.corners.map(c => c.point.map(v => Math.round(v) || 0)));

describe('XG-33: each Gear has the picture of its own model', () => {
    it('XG-33: a joint is turned and placed by the pose, and carries the joints hung on it', () => {
        /* a quarter turn: 10 to the right becomes 10 down */
        const file = model([[NONE, NONE], [0, 0]]);
        const pose = movements([{ turn: 1024, at: [100, 0, 0] }, { turn: 0, at: [5, 0, 0] }]);
        const upright = cornersOf(readXgGear(model([[0, NONE]]), movements([still])));
        const turned = cornersOf(readXgGear(file, pose));
        const width = (p: number[][] | undefined, axis: number): number => Math.max(...(p ?? []).map(c => c[axis] ?? 0)) - Math.min(...(p ?? []).map(c => c[axis] ?? 0));
        expect([width(upright[0], 0), width(upright[0], 1)]).toEqual([10, 20]);
        expect([width(turned[0], 0), width(turned[0], 1)]).toEqual([20, 10]);
        /* the second joint's own place is turned with the first */
        expect(turned[0]?.[0]).toEqual([100, 5, 0]);
    });

    it('XG-33: a face has its texture’s colours, from the page and colours the model names', () => {
        const [face] = readXgGear(model([[0, NONE]]), movements([still]));
        expect(face?.texel(0, 0)).toBe(0xff0000ff);
        /* below the two lines the texture has, nothing */
        expect(face?.texel(0, 2)).toBe(0);
    });

    it('XG-33: a face of four corners is drawn whole, as the two triangles either side of its middle', () => {
        const triangles = cornersOf(readXgGear(model([[0, NONE]], { face: faceOf(QUAD) }), movements([still]))).map(t => t.map(String));
        const [first = [], second = []] = triangles;
        expect(triangles).toHaveLength(2);
        expect(new Set([...first, ...second]).size).toBe(4);
        /* the side they share runs across the middle: the second corner and the third */
        expect(first.filter(c => second.includes(c)).sort()).toEqual(cornersOf(readXgGear(model([[0, NONE]]), movements([still]))).flat().slice(1).map(String).sort());
    });

    it('XG-33: each Gear is drawn from its own files, the two after the number its slot has in the table', () => {
        /* each slot's files start somewhere of their own, and its model is a red of its own */
        const startOf = (slot: number): number => 5 + slot * 3;
        const redOf = (slot: number): number => slot + 1;
        const battle = new Uint8Array(XG_GEAR_TABLE.at + XG_GEAR_TABLE.slots * 2);
        const files = new Map<number, Uint8Array>();
        for (let slot = 0; slot < XG_GEAR_TABLE.slots; slot++) {
            battle[XG_GEAR_TABLE.at + slot * 2] = startOf(slot);
            files.set(startOf(slot) + 1, model([[0, NONE]], { red: redOf(slot) }));
            files.set(startOf(slot) + 2, movements([still]));
        }
        const asked: number[] = [];
        const out = xgGearOutputs({
            readFile(dir, file) {
                if (dir === XG_DISC_DIRS.menuUi && file === XG_GEAR_TABLE.file) return battle;
                if (dir !== XG_DISC_DIRS.gears) return null;
                asked.push(file);
                return files.get(file) ?? null;
            },
        });
        const slots = XG_GEARS.map(g => g.gearSlots[0] ?? -1);
        expect(asked).toEqual(slots.flatMap(slot => [startOf(slot) + 1, startOf(slot) + 2]));
        const reds = out.map(o => (o.kind === 'image' ? Math.max(...o.pixels.filter((_, i) => i % 4 === 0)) : -1));
        expect(out.map((o, i) => [o.id, reds[i]])).toEqual(XG_GEARS.map((g, i) => [xgGearIconId(g.id), ((redOf(slots[i] ?? -1) << 3) | (redOf(slots[i] ?? -1) >> 2))]));
    });

    it('XG-33: a whip’s ten links are left out, or the Gear is small in its picture', () => {
        const links = Array.from({ length: 10 }, (): [number, number] => [0, NONE]);
        expect(readXgGear(model(links), movements(links.map(() => still)))).toEqual([]);
        const four = links.slice(0, 4);
        expect(readXgGear(model(four), movements(four.map(() => still)))).toHaveLength(4);
    });

    it('XG-33: a table that isn’t the battle’s, or a file missing, fails the asset, never a wrong picture', () => {
        expect(() => readXgGearFiles(new Uint8Array(XG_GEAR_TABLE.at))).toThrow('too short');
        expect(() => readXgGearFiles(new Uint8Array(XG_GEAR_TABLE.at + 64))).toThrow('isn’t where');
        expect(() => xgGearOutputs({ readFile: () => null })).toThrow('missing from disc');
    });

    it('XG-33: every Gear names its own picture wherever it is listed, so it waits where its name does', () => {
        const want = XG_GEARS.map(g => [g.id, xgGearIconId(g.id)]);
        const { items, collectibles, reference } = xenogearsPack.catalogue;
        const gears = new Set<string>(XG_GEARS.map(g => g.id));
        expect(items.filter(i => gears.has(i.id)).map(i => [i.id, i.icon])).toEqual(want);
        expect(collectibles?.find(c => c.id === 'gears')?.entries?.map(e => [e.id, e.icon])).toEqual(want);
        /* a picture is on no other row, which could show it before the Gear is met */
        const elsewhere = (reference ?? []).flatMap(s => s.entries).filter(e => e.icon?.startsWith('icon_gear_') && !gears.has(e.id));
        expect(elsewhere).toEqual([]);
    });
});

const DISCS = ['XG_CD1_ROM', 'XG_CD2_ROM'].map(v => process.env[v] ?? '').filter(p => p !== '');

function withDisc(file: string, use: (fs: XgDiscFs) => void): void {
    const fd = fs.openSync(file, 'r');
    try {
        const disc = openPsxDisc({
            name: 'xg.bin',
            size: fs.fstatSync(fd).size,
            read: (o, l) => {
                const b = new Uint8Array(l);
                fs.readSync(fd, b, 0, l, o);
                return b;
            },
        });
        if (!disc) throw new Error('not a PlayStation disc');
        use(openXgDiscFs(disc));
    } finally {
        fs.closeSync(fd);
    }
}

const battleOf = (xg: XgDiscFs): Uint8Array => xg.readFile(XG_DISC_DIRS.menuUi, XG_GEAR_TABLE.file) ?? new Uint8Array(0);

describe.skipIf(DISCS.length === 0)('XG-33: the Gears of the player’s own disc', () => {
    it.each(DISCS.map((d, i) => [i + 1, d] as const))('XG-33: draws fifteen different Gears from disc file %i', (_, file) => {
        withDisc(file, xg => {
            const out = xgGearOutputs(xg);
            expect(out.map(o => o.id)).toEqual(XG_GEARS.map(g => xgGearIconId(g.id)));
            expect(out.every(isValidAssetOutput)).toBe(true);
            const pictures = out.map(o => (o.kind === 'image' ? Buffer.from(o.pixels).toString('base64') : ''));
            expect(new Set(pictures).size).toBe(XG_GEARS.length);
            for (const o of out) if (o.kind === 'image') expect([o.width, o.height]).toEqual([XG_GEAR_PICTURE_SIZE, XG_GEAR_PICTURE_SIZE]);
        });
    }, 120_000);

    const savesDir = process.env['XG_SAVE_RUNS'] ?? '';
    it.skipIf(!savesDir)('XG-33: in the runs’ Gear battles the models in memory are those of the Gears the party is in', () => {
        withDisc(DISCS[0] ?? '', xg => {
            const files = readXgGearFiles(battleOf(xg)).map(n => Buffer.from(xg.readFile(XG_DISC_DIRS.gears, n + 2) ?? []));
            /* pieces of each Gear's movements no other Gear has */
            const pieces = files.map((file, slot) =>
                Array.from({ length: 59 }, (_, k) => file.subarray(Math.floor((file.length * (k + 1)) / 61), Math.floor((file.length * (k + 1)) / 61) + 40)).filter(
                    p => new Set(p).size > 12 && files.every((other, o) => o === slot || !other.includes(p)),
                ),
            );
            const met = new Set<number>();
            for (const run of fs.readdirSync(savesDir)) {
                const snapshots = path.join(savesDir, run, 'snapshots');
                if (!fs.existsSync(snapshots)) continue;
                for (const frame of fs.readdirSync(snapshots)) {
                    const ram = path.join(snapshots, frame, 'ram.bin');
                    if (!fs.existsSync(ram)) continue;
                    const bytes = fs.readFileSync(ram);
                    const inMemory = pieces.flatMap((p, slot) => (p.length > 0 && p.filter(x => bytes.includes(x)).length > p.length / 2 ? [slot] : []));
                    if (inMemory.length === 0) continue;
                    const raw = [XG_US_CD1_BUILD, XG_US_CD2_BUILD].map(build => {
                        const psx = consolePsx(build);
                        psx.ram.set(bytes);
                        return readXgRaw(psx.memory);
                    }).find(r => r !== null);
                    if (!raw) throw new Error(`${run}/${frame} can’t be read`);
                    const aboard = raw.currentParty.map(c => raw.characters[c]?.gearNum);
                    for (const slot of inMemory) {
                        expect(aboard, `${run}/${frame}`).toContain(slot);
                        met.add(slot);
                    }
                }
            }
            expect(met.size).toBeGreaterThan(2);
        });
        /* not a budget: every snapshot of the runs, 2 MiB each */
    }, 600_000);
});
