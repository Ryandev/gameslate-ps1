import { guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seenThrough } from '../painted-room.js';
import type { Vec3 } from '../topdown.js';
import { FF8_BUILDS } from './addresses.js';
import { buildFf8Part, ff8DiscsOf, ff8Parts } from './assets.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { readFf8Field } from './field-file.js';
import { ff8Finds } from './finds.js';
import { FF8_ITEMS, FF8_SPELLS } from './names.js';
import { FF8_WORLD_ID } from './places.js';
import { OP, readFf8Script, type Ff8Thing } from './script.js';
import { scanFf8Script } from './script-run.js';
import { readFf8Text } from './text.js';

/*
 * Every place of a player's own discs through the readers. Expectations come from the disc itself: that each file
 * reads to its end, and that what one part of the game says fits what another does.
 */
const SWEEP_MS = 900_000;
const [SECTOR, KERNEL] = [2048, 0x400];

/** The names in the game's own table of things: rows of `stride` bytes, whose first two are where the name is. */
function namesIn(kernel: Uint8Array, rows: number, texts: number, stride: number): (string | null)[] {
    const view = new DataView(kernel.buffer, kernel.byteOffset, kernel.byteLength);
    const section = (n: number): number => view.getUint32(4 + 4 * n, true);
    return Array.from({ length: Math.floor((section(rows + 1) - section(rows)) / stride) }, (_, i) => {
        const at = view.getUint16(section(rows) + stride * i, true);
        return at === 0xffff ? null : readFf8Text(kernel, section(texts) + at);
    });
}

const isBetween = (corners: readonly Vec3[], [x, , z]: Vec3): boolean =>
    [[x, corners.map(c => c[0])] as const, [z, corners.map(c => c[2])] as const].every(([at, all]) => all.some(edge => edge <= at) && all.some(edge => edge >= at));

const LEAVES: readonly number[] = [OP.mapJump, OP.mapJump0, OP.mapJump3, OP.discJump, OP.worldJump];
/** Leads elsewhere once the player walks over it or uses it. What runs by itself, its first two scripts, is a scene. */
const isWayOut = (thing: Ff8Thing): boolean => thing.scripts.slice(2).some(code => scanFf8Script(code).some(({ op }) => LEAVES.includes(op)));

describe.each(DISCS)('Final Fantasy VIII: a real disc $number', ({ number, path }) => {
    const disc = openDisc(path);

    it('FF8-01: is a build we know, by its boot program', () => {
        expect(FF8_BUILDS.find(b => b.id === disc.buildId)?.disc).toBe(number);
    });

    it('FF8-10: calls things and spells what our lists do, in the same order', () => {
        const file = disc.listDir('').find(f => /^FF8DISC\d\.IMG$/.test(f.name));
        guardNotNull(file, 'no big file');
        const list = new DataView(Uint8Array.from(disc.readRange(file.lba, SECTOR)).buffer);
        const kernel = disc.readRange(list.getUint32(KERNEL, true), list.getUint32(KERNEL + 4, true));
        const [magic, fightItems, otherItems] = [namesIn(kernel, 1, 32, 0x3c), namesIn(kernel, 7, 38, 0x18), namesIn(kernel, 8, 39, 4)];
        const items = [...fightItems, ...otherItems];
        expect(items.length).toBeGreaterThan(190);
        /* the first is nothing */
        expect(FF8_ITEMS.slice(1).filter((name, i) => name !== (items[i + 1] ?? ''))).toEqual([]);
        expect(FF8_SPELLS.slice(1).filter((name, i) => name !== (magic[i + 1] ?? ''))).toEqual([]);
    });

    it('FF8-04, FF8-05, FF8-06, FF8-07: reads every field to its end, most say where they are, and every pin is on the picture', { timeout: SWEEP_MS }, () => {
        const discs = ff8DiscsOf([disc]);
        const failed: string[] = [];
        const outputs: AssetOutput[] = [];
        for (const { id } of ff8Parts(discs.fields.keys()).filter(p => p.id.startsWith('field-') || p.id === FF8_WORLD_ID))
            try {
                outputs.push(...buildFf8Part(id, discs));
            } catch (e) {
                /* collected, so one run names every field that doesn't fit; the list must be empty */
                failed.push(`${id}: ${String(e)}`);
            }
        expect(failed).toEqual([]);
        const places = outputs.flatMap(o => (o.kind === 'location' ? [o.location] : []));
        expect(places.length).toBe(discs.fields.size + 1);
        expect(places.filter(p => /^Field \d/.test(p.name)).length).toBeLessThan(places.length / 20);
        const ids = places.map(p => p.map?.layers.flatMap(l => l.landmarks.map(m => m.id)) ?? []);
        expect(ids.filter(own => new Set(own).size < own.length)).toEqual([]);
        const kinds = new Set(places.flatMap(p => p.map?.layers.flatMap(l => l.landmarks.map(m => m.category ?? m.kind)) ?? []));
        expect([...kinds]).toEqual(expect.arrayContaining(['exit', 'draw', 'save', 'items']));
        const outside = places.flatMap(p => p.map?.layers ?? []).flatMap(({ id, camera, viewBox, landmarks }) => landmarks.filter(m => m.kind !== 'calibration').flatMap(m => {
            /* the World Map is seen from above: a pin on it is between its corners */
            if (!camera) return isBetween(landmarks.filter(c => c.kind === 'calibration').map(c => c.world), m.world) ? [] : [`${id} ${m.id}`];
            const [x, y] = seenThrough(camera, m.world) ?? [-1, -1];
            return x >= 0 && y >= 0 && x <= (viewBox?.[0] ?? 0) && y <= (viewBox?.[1] ?? 0) ? [] : [`${id} ${m.id}`];
        }));
        expect(outside).toEqual([]);
        /* the World Map says where the places are: by a pin on the way in, or by a name where there is none */
        const world = places.find(p => p.name === 'World Map')?.map?.layers[0];
        expect((world?.placeNames?.length ?? 0) + (world?.landmarks.filter(m => m.kind === 'exit').length ?? 0)).toBeGreaterThan(5);
    });

    it('FF8-07: finds a way out in eight of ten places the player can leave, those only a scene leaves not counted', { timeout: SWEEP_MS }, () => {
        const places = [...ff8DiscsOf([disc]).fields.values()].map(({ files, archive }) => {
            const field = readFf8Field(archive.unpack(files.data));
            const things = readFf8Script(field.script);
            return { isMarked: ff8Finds(field, things).exits.length > 0, canLeave: field.gateways.length > 0 || things.some(isWayOut) };
        });
        const left = places.filter(p => p.canLeave || p.isMarked);
        expect(left.length).toBeGreaterThan(100);
        expect(left.filter(p => p.isMarked).length / left.length).toBeGreaterThan(0.8);
    });

    /** Read script by script on 2026-12-31 (README, Limitations): ladders, lifts, doors and hatches, and what only looks like one and begins a scene. */
    const BY_WAY_OF_OTHERS: Readonly<Record<number, readonly number[]>> = { 202: [204], 210: [211], 253: [255], 301: [302, 847], 312: [314], 827: [841], 968: [841] };
    const SCENES = [209, 222, 229, 264, 501, 640, 722, 801, 803];
    /** What the save has to say first, as the scripts have it: each line or door that lets nobody through before. */
    const SHUT_AT_FIRST: Readonly<Record<string, string>> = {
        '104 line_1': 'any 2 of 643', '145 line_0': 'any 4 of 663', '301 line_1': 'any 248 of 614', '302 line_1': 'any 240 of 614', '303 line_2': 'any 224 of 614', '304 line_1': 'any 192 of 614',
        '305 line_1': 'any 128 of 614', '305 line_2': 'any 128 of 614', '387 line_1': 'any 64 of 537', '576 line_1': 'any 16 of 373', '676 line_0': 'any 64 of 343', '782 line_2': 'any 32 of 484',
        '830 line_0': 'any 79 of 752', '840 other_2': 'all 255 of 446', '874 line_0': 'all 9 of 358',
    };
    it('FF8-07: holds a way out back until the save has what its script asks for, and holds back no other', { timeout: SWEEP_MS }, () => {
        const { fields } = ff8DiscsOf([disc]);
        const shut = [...fields].flatMap(([n, { files, archive }]) => {
            const field = readFf8Field(archive.unpack(files.data));
            return ff8Finds(field, readFf8Script(field.script)).exits.flatMap(({ key, opens = [] }) => opens.map(({ variable, mask, isEvery }) => [`${n} ${key}`, `${isEvery ? 'all' : 'any'} ${mask} of ${variable}`]));
        });
        expect(Object.fromEntries(shut)).toEqual(Object.fromEntries(Object.entries(SHUT_AT_FIRST).filter(([key]) => fields.has(Number(key.split(' ')[0])))));
    });
    it('FF8-07: marks the ladders, lifts and hatches whose leaving another script does, and no scene', () => {
        const { fields } = ff8DiscsOf([disc]);
        const led = (n: number): number[] | null => {
            const files = fields.get(n);
            if (files === undefined) return null;
            const field = readFf8Field(files.archive.unpack(files.files.data));
            return ff8Finds(field, readFf8Script(field.script)).exits.map(e => e.toField ?? 0).sort((a, b) => a - b);
        };
        const onDisc = Object.entries(BY_WAY_OF_OTHERS).filter(([n]) => fields.has(Number(n)));
        expect(onDisc.length).toBeGreaterThan(0);
        for (const [n, to] of onDisc) expect(led(Number(n)), `field ${n}`).toEqual(to);
        for (const n of SCENES) expect(led(n) ?? [], `field ${n}`).toEqual([]);
    });
});

describe.skipIf(DISCS.length > 0)('Final Fantasy VIII: a real disc', () => {
    it.skip('is not on this computer: FF8_CD1_ROM to FF8_CD4_ROM name them', () => undefined);
});
