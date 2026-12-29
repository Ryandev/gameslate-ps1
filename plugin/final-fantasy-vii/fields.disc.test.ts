import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { paintFf7Field } from './background.js';
import { listFf7Fields, readFf7File } from './disc-files.js';
import { readFf7Field } from './field-file.js';
import { ff7MarkKey, readFf7FieldFinds } from './field-finds.js';
import { readFf7FieldWords } from './field-script.js';
import { buildFf7Part, Ff7Discs } from './assets.js';
import { ff7NameLists, FF7_KERNEL_FILE, readFf7Kernel } from './kernel.js';
import { ff7Floor, seenThrough } from './map.js';
import { heldBack } from './guide.fixtures.js';
import { FF7_NAMED_AFTER, FF7_SPELLINGS, FF7_TWICE_NAMED, ff7PlaceName } from './place-names.js';
import { ff7NamedFrom, ff7ReachedWhen } from './place-story.js';
import { FF7_ENEMY, FF7_MARKS } from './addresses.js';
import { OFFSETS } from './decomp-addresses.js';
import { FF7_BOSSES, FF7_ELEMENTS, FF7_ENEMY_NAMES } from './enemy-names.js';
import { gunzip } from './gunzip.js';
import { ff7Pack } from './pack.js';
import { readFf7Text } from './text.js';
import { ff7FieldLocation } from './source.js';
import { FF7_STEP_SHOWN } from './steps.js';
import { FF7_STORY_POINTS } from './story.js';
import { FF7_ITEMS } from './things.js';

/*
 * Every field of a player's own disc through the readers, which were written from documents alone:
 * the first thing to run once a disc is there (README). Expectations come from the disc itself.
 */
const file = process.env.FF7_CD1_ROM;
const SWEEP_MS = 900_000;
/** The boot program the decomp rebuilds byte for byte (its `config/`): its addresses are this one's. */
const DECOMP_BOOT = { name: 'SCUS_941.63', sha1: 'a95e8b16b97071203b953bb81a33980509262f30' } as const;
/** The part of the ground's corners that must lie on the picture, over the whole disc. */
const MOST_OF_THEM = 0.8;

/** How far off the ground a thing may lie, in a field's units: a person is some 300 tall. */
const A_STEP = 40;

/** The heights of the ground at a spot. */
function groundUnder(triangles: ReturnType<typeof readFf7Field>['triangles'], x: number, y: number): number[] {
    return triangles.flatMap(([a, b, c]) => {
        const across = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (across === 0) return [];
        const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / across;
        const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / across;
        return u >= 0 && v >= 0 && u + v <= 1 ? [u * a[2] + v * b[2] + (1 - u - v) * c[2]] : [];
    });
}

/** Names the Japanese game left behind, which this one's letters turn into accents. */
const LEFT_OVER = /êúô/;
const SCENE_BLOCK = 0x2000;
const SCENES_IN_BLOCK = 16;

/** Every enemy of the fight file: blocks of packed fights, each block led by where its fights start, counted in words. */
function enemiesOnDisc(file: Uint8Array): { name: string; weakTo: number[] }[] {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const blocks = Array.from({ length: file.length / SCENE_BLOCK }, (_, i) => i * SCENE_BLOCK);
    const starts = blocks.flatMap(block =>
        Array.from({ length: SCENES_IN_BLOCK }, (_, i) => view.getUint32(block + 4 * i, true)).filter(word => word !== 0xffffffff).map(word => ({ from: block + 4 * word, to: block + SCENE_BLOCK })),
    );
    return starts.flatMap(({ from, to }) => {
        const scene = gunzip(file.subarray(from, to));
        return Array.from({ length: FF7_ENEMY.kinds }, (_, kind) => OFFSETS['SceneContainer.enemy'] + kind * FF7_ENEMY.bytes).map(at => {
            const eight = (offset: number): number[] => [...scene.subarray(at + offset, at + offset + FF7_ENEMY.affinityCount)];
            const how = eight(FF7_ENEMY.affinityKinds);
            return { name: readFf7Text(scene.subarray(at, at + FF7_ENEMY.nameBytes)) ?? '', weakTo: eight(FF7_ENEMY.affinities).filter((_, i) => how[i] === FF7_ENEMY.weak) };
        });
    });
}

function withDisc(use: (disc: PsxDisc) => void): void {
    const fd = fs.openSync(file ?? '', 'r');
    try {
        const disc = openPsxDisc({
            name: 'disc',
            size: fs.fstatSync(fd).size,
            read: (offset, length) => {
                const bytes = new Uint8Array(length);
                return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
            },
        });
        if (!disc) throw new Error('not a PlayStation disc');
        use(disc);
    } finally {
        fs.closeSync(fd);
    }
}

describe.runIf(file !== undefined)('Final Fantasy VII: a real disc', () => {
    it('FF7-01: boots the very program the addresses come from', () => {
        withDisc(disc => {
            const boot = disc.findFile(DECOMP_BOOT.name);
            if (!boot) throw new Error(`no ${DECOMP_BOOT.name} on this disc`);
            expect(createHash('sha1').update(disc.readRange(boot.lba, boot.size)).digest('hex')).toBe(DECOMP_BOOT.sha1);
        });
    });

    it('FF7-04: reads every field, and its camera puts the floor on its picture', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const failed: string[] = [];
            let [corners, onPicture] = [0, 0];
            for (const { field, floor, pixels } of listFf7Fields(disc)) {
                try {
                    const read = readFf7Field(readFf7File(disc, floor));
                    const { layer } = ff7Floor(field, read, paintFf7Field(read.tiles, readFf7File(disc, pixels)));
                    for (const [x, y, z] of read.triangles.flat()) {
                        const spot = layer.camera && seenThrough(layer.camera, [x, z, y]);
                        corners++;
                        if (spot && layer.viewBox && spot.every((n, i) => n >= 0 && n <= (layer.viewBox?.[i] ?? 0))) onPicture++;
                    }
                } catch (e) {
                    /* collected, so one run names every field that doesn't fit; the list must be empty */
                    failed.push(`${field} ${floor.name}: ${String(e)}`);
                }
            }
            expect(failed).toEqual([]);
            expect(onPicture / corners).toBeGreaterThan(MOST_OF_THEM);
        });
    });

    it('FF7-07: reads every field’s script to its end, and most say where they are', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const fields = listFf7Fields(disc);
            const failed: string[] = [];
            const named = fields.filter(({ field, floor }) => {
                try {
                    return readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names.length > 0;
                } catch (e) {
                    /* collected, as above */
                    failed.push(`${field} ${floor.name}: ${String(e)}`);
                    return false;
                }
            });
            expect(failed).toEqual([]);
            expect(named.length / fields.length).toBeGreaterThan(0.5);
            /* one with a name of its own needs none lent, and one that lends has one */
            const has = new Set(named.map(f => f.field));
            expect(FF7_NAMED_AFTER.filter(([field, beside]) => has.has(field) || !has.has(beside))).toEqual([]);
        });
    });

    it('FF7-24: spells no place as the disc misspells it, and mends no name the disc hasn’t got', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const words = new Map(listFf7Fields(disc).map(({ field, floor }) => [field, readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names]));
            const onDisc = new Set([...words.values()].flat());
            expect([...FF7_SPELLINGS.keys()].filter(name => !onDisc.has(name))).toEqual([]);
            const shown = [...new Set([...words.keys()].map(field => ff7PlaceName(field, f => words.get(f) ?? [])))];
            /* a small first letter, and a comma or a "Bldg." with no space after it */
            expect(shown.filter(name => /^[a-z]|,\S|Bldg\.\S|[a-z]\(|Nothern|Canon/.test(name))).toEqual([]);
        });
    });

    it('FF7-09: sets the very story numbers we know in its fields’ scripts, and has every field a step looks for', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const fields = listFf7Fields(disc);
            /* the makers' own test rooms set every number, so they show nothing */
            const played = fields.filter(f => !f.floor.name.startsWith('BLACKBG'));
            const set = new Set(played.flatMap(({ floor }) => readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).story));
            expect([...set].sort((a, b) => a - b)).toEqual([...FF7_STORY_POINTS]);
            const shown = Object.values(FF7_STEP_SHOWN);
            const there = new Set(fields.map(f => f.field));
            const ends = shown.flatMap(s => s.at ?? []).flatMap(at => (typeof at === 'string' ? [] : at));
            expect(ends.filter(field => !there.has(field))).toEqual([]);
        });
    });

    it('FF7-16: names every place of one name from the same story number, and holds back nothing of Next', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const words = new Map(listFf7Fields(disc).map(({ field, floor }) => [field, readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names]));
            const twice = [...words].filter(([, names]) => names.length > 1).map(([field]) => field);
            expect(twice.filter(field => !FF7_TWICE_NAMED.includes(field) && ff7NamedFrom(field) !== undefined)).toEqual([]);
            const called = [...words.keys()].map(field => ({ field, name: ff7PlaceName(field, f => words.get(f) ?? []), from: ff7NamedFrom(field) }));
            /* the makers' test rooms and scenes have no story number, and names nobody reads */
            const played = called.filter(p => p.from !== undefined);
            expect(played.length).toBeGreaterThan(600);
            const first = new Map(played.map(p => [p.name, p.from]));
            expect(played.filter(p => first.get(p.name) !== p.from)).toEqual([]);
            expect(heldBack(Object.fromEntries(called.map(({ field, name }) => [ff7FieldLocation(field), { name, ...ff7ReachedWhen(field) }])))).toEqual([]);
        });
    });

    it('FF7-09: leaves its two marks in the save from the fields we say, and from no other', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const bitOf = (mask: number): string => `232.${Math.log2(mask)}`;
            const setters = (mask: number): number[] =>
                listFf7Fields(disc).filter(({ floor }) => readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).bits.includes(bitOf(mask))).map(f => f.field);
            expect(setters(FF7_MARKS.nibelGuardBeaten)).toEqual([317]);
            expect(setters(FF7_MARKS.planeGone)).toEqual([384]);
        });
    });

    it('FF7-17: marks each thing with a bit no other thing has, and puts it on the ground', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const givers = new Map<string, Set<string>>();
            const inTheAir: string[] = [];
            let marked = 0;
            for (const { field, floor } of listFf7Fields(disc)) {
                if (floor.name.startsWith('BLACKBG')) continue;
                const read = readFf7Field(readFf7File(disc, floor));
                const { finds } = readFf7FieldFinds(read.script);
                for (const { mark, thing, kind, spot, person } of finds) {
                    const [x, y, height] = spot;
                    /* a line on a wall or a counter has no ground right under it */
                    const under = groundUnder(read.triangles, x, y);
                    if (under.length > 0 && Math.min(...under.map(z => Math.abs(z - height))) > A_STEP) inTheAir.push(`${field}: ${person}`);
                    if (mark === null) continue;
                    marked++;
                    const key = ff7MarkKey(mark);
                    givers.set(key, (givers.get(key) ?? new Set()).add(`${kind} ${thing?.id}`));
                }
            }
            expect(marked).toBeGreaterThan(250);
            expect(inTheAir).toEqual([]);
            /* one thing reached from two fields has one mark; two things never do */
            expect([...givers].filter(([, things]) => things.size > 1)).toEqual([]);
        });
    });

    it('FF7-06: calls every item, materia and key item what the disc does', () => {
        withDisc(disc => {
            const lists = ff7NameLists(readFf7Kernel(new Ff7Discs([disc]).file(FF7_KERNEL_FILE)));
            const ours = FF7_ITEMS.filter(i => !i.id.startsWith('char_')).map(({ id, label }) => ({ id, name: label }));
            expect(lists.items.length).toBeGreaterThan(200);
            expect(ours).toEqual([...lists.items, ...lists.materia, ...lists.key_items]);
        });
    });

    it('FF7-20: calls every enemy of the disc’s fights what the disc does, and has words for all their weaknesses', () => {
        withDisc(disc => {
            const kinds = enemiesOnDisc(new Ff7Discs([disc]).file('SCENE.BIN'));
            const names = new Set(kinds.map(k => k.name).filter(name => name !== '' && !LEFT_OVER.test(name)));
            expect([...names].sort()).toEqual([...FF7_ENEMY_NAMES]);
            expect([...FF7_BOSSES].filter(name => !names.has(name))).toEqual([]);
            const shown = ff7Pack.catalogue.counters.find(c => c.id === 'enemy1Weak')?.display ?? {};
            const masks = kinds.map(k => FF7_ELEMENTS.reduce((mask, _, i) => (k.weakTo.includes(i) ? mask | (1 << i) : mask), 0)).filter(mask => mask !== 0);
            expect(masks.length).toBeGreaterThan(100);
            expect(masks.filter(mask => !shown[String(mask)])).toEqual([]);
        });
    });

    it('FF7-10: draws the World Map with no hole in it', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const [picture] = buildFf7Part('picture-world-map', discs);
            if (picture?.kind !== 'image') throw new Error('no picture');
            const clear = picture.pixels.filter((n, i) => i % 4 === 3 && n === 0).length;
            expect(clear / (picture.width * picture.height)).toBeLessThan(0.01);
        });
    });
});
