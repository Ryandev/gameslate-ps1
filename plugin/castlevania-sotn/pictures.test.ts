import fs from 'node:fs';
import { ActorNotesFileSchema, actorLabelToSlug, builtAssetProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { openSotnDiscFiles } from './disc.fixtures.js';
import {
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_LIB_PATH,
    SOTN_MONSTER_ENTRY_BYTES,
    SOTN_MONSTER_HEIGHT,
    SOTN_MONSTER_LBA,
    SOTN_MONSTER_PATH,
    SOTN_MONSTER_WIDTH,
} from './addresses.js';
import { enemyListKey, readSotnEnemyList, type SotnEnemyDef } from './enemies.js';
import { SOTN_BOSSES } from './live-enemies.js';
import { handDouble } from './boss-pictures.fixtures.js';
import { readSotnEnemyPicture, sotnEnemyAssetOutputs, sotnEnemyPictureOutputs } from './pictures.js';

/*
 * Hand-made MONSTER.BIN pages: made-up 15-bit words in the game's layout (a 0x60 x 0x70 page an
 * entry, 11 sectors apart), never the game's pictures.
 */
const W = SOTN_MONSTER_WIDTH;
const BLACK = 0x8000;
const RED = 0x801f;
const GREEN = 0x83e0;

function handMonster(pages: number, paint: (page: number, set: (x: number, y: number, w: number) => void) => void) {
    const bin = new Uint8Array(pages * SOTN_MONSTER_ENTRY_BYTES);
    const v = new DataView(bin.buffer);
    for (let page = 0; page < pages; page++) {
        const at = page * SOTN_MONSTER_ENTRY_BYTES;
        for (let i = 0; i < W * SOTN_MONSTER_HEIGHT; i++) v.setUint16(at + i * 2, BLACK, true);
        paint(page, (x, y, word) => v.setUint16(at + (y * W + x) * 2, word, true));
    }
    return bin;
}

const alphaAt = (p: { width: number; pixels: Uint8Array }, x: number, y: number) => p.pixels[(y * p.width + x) * 4 + 3];
const redAt = (p: { width: number; pixels: Uint8Array }, x: number, y: number) => p.pixels[(y * p.width + x) * 4];

describe("SOTN-24: the Enemy List's pictures", () => {
    /* page 0: a red ring at 10..14 x 20..24 round a black hole; page 1: one green pixel */
    const bin = handMonster(2, (page, set) => {
        if (page === 1) {
            set(50, 60, GREEN);
            return;
        }
        for (let y = 20; y <= 24; y++)
            for (let x = 10; x <= 14; x++) if (x === 10 || x === 14 || y === 20 || y === 24) set(x, y, RED);
    });

    it('cuts the page to the enemy, its black surround clear and the black inside it kept', () => {
        const p = readSotnEnemyPicture(bin, 0);
        expect([p.width, p.height]).toEqual([5, 5]);
        expect(p.pixels).toHaveLength(5 * 5 * 4);
        expect([alphaAt(p, 0, 0), redAt(p, 0, 0)]).toEqual([0xff, 0xff]);
        /* the hole is closed in by the ring: opaque black, as the game draws it */
        expect([alphaAt(p, 2, 2), redAt(p, 2, 2)]).toEqual([0xff, 0]);
    });

    it("reads each entry's own page, 11 sectors apart", () => {
        const p = readSotnEnemyPicture(bin, 1);
        expect([p.width, p.height]).toEqual([1, 1]);
        expect([...p.pixels]).toEqual([0, 0xff, 0, 0xff]);
    });

    it('keeps a clear word (0x0000) inside the enemy as opaque black, as the list panel shows it', () => {
        const ring = handMonster(1, (_, set) => {
            for (let y = 0; y <= 2; y++) for (let x = 0; x <= 2; x++) set(x + 5, y + 5, x === 1 && y === 1 ? 0 : RED);
        });
        const p = readSotnEnemyPicture(ring, 0);
        expect([alphaAt(p, 1, 1), redAt(p, 1, 1)]).toEqual([0xff, 0]);
    });

    it('clears the surround that reaches into the cut box (between legs), not only around it', () => {
        /* a U: two red legs joined at the top, black open to the page's edge between them */
        const u = handMonster(1, (_, set) => {
            for (let x = 10; x <= 14; x++) set(x, 10, RED);
            for (let y = 11; y <= 14; y++) {
                set(10, y, RED);
                set(14, y, RED);
            }
        });
        const p = readSotnEnemyPicture(u, 0);
        expect([p.width, p.height]).toEqual([5, 5]);
        expect(alphaAt(p, 2, 4)).toBe(0);
        expect(alphaAt(p, 0, 4)).toBe(0xff);
    });

    it('takes a clear word (0x0000) as black too', () => {
        const clear = handMonster(1, (_, set) => {
            set(0, 0, 0);
            set(1, 0, 0);
            set(2, 0, RED);
        });
        expect(readSotnEnemyPicture(clear, 0).width).toBe(1);
    });

    it('throws on an all-black page and on a page past the file', () => {
        expect(() => readSotnEnemyPicture(handMonster(1, () => undefined), 0)).toThrow(/all black/);
        expect(() => readSotnEnemyPicture(bin, 2)).toThrow(/no page for Enemy List entry 2/);
        expect(() => readSotnEnemyPicture(bin.subarray(0, W * SOTN_MONSTER_HEIGHT * 2 - 1), 0)).toThrow(/no page/);
    });

    it("SOTN-38: files each entry's picture under the id it's given, as an actor picture", () => {
        const full = handMonster(SOTN_ENEMY_LIST_ENTRIES, (page, set) => set(page % W, 0, RED));
        const ids = Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) => (i === 0 ? 'bat' : enemyListKey(i)));
        const outputs = sotnEnemyPictureOutputs(full, ids);
        expect(outputs.map(o => o.id)).toEqual(ids);
        expect(builtAssetProblems([{ id: 'enemies', outputs }])).toEqual([]);
        expect(outputs.every(o => o.kind === 'image' && o.purpose === 'actor')).toBe(true);
        expect(() => sotnEnemyPictureOutputs(full.subarray(0, full.length - SOTN_MONSTER_ENTRY_BYTES), ids)).toThrow(
            /entry 145/,
        );
        expect(() => sotnEnemyPictureOutputs(full, ids.slice(1))).toThrow(/145 picture ids/);
    });

    it("SOTN-38: the enemies asset builds every picture its notes name, and each name's under the key its dots take", () => {
        const full = handMonster(SOTN_ENEMY_LIST_ENTRIES, (page, set) => set(page % W, 0, RED));
        const def = (id: number, name: string): SotnEnemyDef => ({ id, name, facts: { hp: id }, pieces: [] });
        const defs = [def(10, 'Bat'), def(11, 'Merman'), def(12, 'Merman'), def(0xfd, 'Doppleganger10'), def(0x32, 'Olrox')];
        const list = Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) => [0xfd, 0x32][i - 3] ?? [10, 11, 12][i % 3] ?? 10);
        const outputs = sotnEnemyAssetOutputs(defs, list, list.map(() => ({ area: ['cave'] })), {
            monster: full,
            bo4: handDouble(),
        });
        const sizeOf = (id: string) => outputs.flatMap(o => (o.kind === 'image' && o.id === id ? [[o.width, o.height]] : []));
        /* the Doppleganger's from his fight, everyone else's from their page */
        expect([sizeOf('doppleganger10'), sizeOf('olrox')]).toEqual([[[4, 2]], [[1, 1]]]);
        const notesOut = outputs.find(o => o.kind === 'notes');
        if (notesOut?.kind !== 'notes') throw new Error('no notes');
        const notes = ActorNotesFileSchema.parse(JSON.parse(notesOut.json));
        const built = new Set(outputs.flatMap(o => (o.kind === 'image' && o.purpose === 'actor' ? [o.id] : [])));
        /* SOTN-148: a dot that names its own row's card draws the picture under that card's key */
        const ownCards = Object.entries(notes.actors).filter(([key]) => key.startsWith('enemy-id-'));
        expect(ownCards.map(([key, a]) => [key, a.picture])).toEqual([11, 12].map(id => [`enemy-id-${id}`, `enemy-id-${id}`]));
        expect(built.size).toBe(SOTN_ENEMY_LIST_ENTRIES + ownCards.length);
        const named = Object.values(notes.actors).flatMap(a => (a.picture ? [a.picture] : []));
        expect(named.filter(pic => !built.has(pic))).toEqual([]);
        for (const name of ['Bat', 'Merman']) expect(built.has(actorLabelToSlug(name)), name).toBe(true);
        expect(builtAssetProblems([{ id: 'enemies', outputs }])).toEqual([]);
    });

    it('SOTN-152: the asset draws each enemy by its own row: a second body stays, but not beside a Frozen Half', () => {
        const FROZEN_HALF = 0xd9;
        const two = handMonster(SOTN_ENEMY_LIST_ENTRIES, (_, set) => [0, 20].forEach(x => set(x, 0, RED)));
        const list = Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) => [0xfd, 0x32, FROZEN_HALF][i] ?? 10);
        const def = (id: number, name: string): SotnEnemyDef => ({ id, name, facts: { hp: id }, pieces: [] });
        const defs = [def(10, 'Bat'), def(0xfd, 'Doppleganger10'), def(0x32, 'Olrox'), def(FROZEN_HALF, 'Frozen Half')];
        const outputs = sotnEnemyAssetOutputs(defs, list, list.map(() => ({ area: ['cave'] })), {
            monster: two,
            bo4: handDouble(),
        });
        const widthOf = (id: string) => outputs.flatMap(o => (o.kind === 'image' && o.id === id ? [o.width] : []));
        expect([widthOf('bat'), widthOf(actorLabelToSlug('Frozen Half'))]).toEqual([[21], [1]]);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        "from the retail disc: MONSTER.BIN sits where the game reads it, and every entry has a picture smaller than its page",
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                const entry = disc.findFile(SOTN_MONSTER_PATH);
                if (!entry) throw new Error(`${SOTN_MONSTER_PATH} missing`);
                expect(entry.lba).toBe(SOTN_MONSTER_LBA);
                expect(entry.size).toBeGreaterThanOrEqual(SOTN_ENEMY_LIST_ENTRIES * SOTN_MONSTER_ENTRY_BYTES);
                const outputs = sotnEnemyPictureOutputs(
                    disc.readRange(entry.lba, entry.size),
                    Array.from({ length: SOTN_ENEMY_LIST_ENTRIES }, (_, i) => enemyListKey(i)),
                );
                expect(outputs).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
                expect(builtAssetProblems([{ id: 'enemies', outputs }])).toEqual([]);
                /* each cut to its enemy: a page left whole would mean no surround was found */
                /* each page with black on its edge has a surround, so its picture has a clear pixel */
                const monster = disc.readRange(entry.lba, entry.size);
                const edgeBlack = (index: number) => {
                    const v = new DataView(monster.buffer, monster.byteOffset + index * SOTN_MONSTER_ENTRY_BYTES);
                    const word = (x: number, y: number) => v.getUint16((y * SOTN_MONSTER_WIDTH + x) * 2, true) & 0x7fff;
                    for (let x = 0; x < SOTN_MONSTER_WIDTH; x++)
                        if (word(x, 0) === 0 || word(x, SOTN_MONSTER_HEIGHT - 1) === 0) return true;
                    for (let y = 0; y < SOTN_MONSTER_HEIGHT; y++)
                        if (word(0, y) === 0 || word(SOTN_MONSTER_WIDTH - 1, y) === 0) return true;
                    return false;
                };
                const noSurround = outputs.flatMap((o, index) => {
                    if (o.kind !== 'image' || !edgeBlack(index)) return [];
                    const cut = o.width < SOTN_MONSTER_WIDTH || o.height < SOTN_MONSTER_HEIGHT;
                    const clearPixel = o.pixels.some((b, i) => i % 4 === 3 && b === 0);
                    return cut || clearPixel ? [] : [o.id];
                });
                expect(noSurround).toEqual([]);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );

    /*
     * Small, the double's picture can pass for a beast: he's drawn dashing, two after-images behind
     * him. Its colours say whose it is: the table the fight draws him in (`boss/bo4/palette_def.c`,
     * `D_us_801AC288`, 16 colours at 0x2C288 of the file by `config/assets.us.yaml`).
     */
    it.skipIf(!romPath)(
        "from the retail disc: the two Dopplegangers' pictures are the ones in the double's own colours",
        () => {
            const read = openSotnDiscFiles(romPath ?? '');
            const OWN_COLOURS_OFF = 0x2c288;
            const bo4 = read('BOSS/BO4/BO4.BIN');
            const table = new DataView(bo4.buffer, bo4.byteOffset + OWN_COLOURS_OFF, 16 * 2);
            const own = new Set(Array.from({ length: 16 }, (_, i) => table.getUint16(i * 2, true) & 0x7fff));
            own.delete(0);
            const rgbKey = (r = 0, g = 0, b = 0) => (r >> 3) | ((g >> 3) << 5) | ((b >> 3) << 10);
            const monster = read(SOTN_MONSTER_PATH);
            const ownColoursOn = (index: number): number => {
                const { pixels } = readSotnEnemyPicture(monster, index);
                const found = new Set<number>();
                for (let i = 0; i < pixels.length; i += 4) {
                    const key = rgbKey(pixels[i], pixels[i + 1], pixels[i + 2]);
                    if (own.has(key)) found.add(key);
                }
                return found.size;
            };
            const list = readSotnEnemyList(read(SOTN_LIB_PATH));
            const doubles = [SOTN_BOSSES.ENEMY_DOPPLEGANGER10, SOTN_BOSSES.ENEMY_DOPPLEGANGER40].map(b =>
                list.indexOf(b?.enemyId ?? -1),
            );
            const counts = list.map((_, index) => ownColoursOn(index));
            const most = Math.max(...counts);
            expect(most).toBeGreaterThan(own.size / 2);
            expect(counts.flatMap((n, index) => (n === most ? [index] : []))).toEqual(doubles);
        },
        60_000,
    );
});
