import { guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import { ENEMIES_ASSET_ID, sotnActorNotes, sotnEnemyPictureIds, type EntryFilters, type SotnEnemyDef } from './enemies.js';
import { psxBgr555ToRgba } from '../psx-tim.js';
import { readSotnStandingDouble, withoutAfterImages } from './boss-pictures.js';
import { SOTN_FIGURES, sotnEnemyFigure, type SotnFigure } from './enemy-figure.js';
import { isEnemyNotesKey, SOTN_BOSSES } from './live-enemies.js';
import {
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_MONSTER_ENTRY_BYTES,
    SOTN_MONSTER_HEIGHT,
    SOTN_MONSTER_WIDTH,
} from './addresses.js';

/*
 * The picture the Master Librarian's Enemy List draws of each entry (SOTN-24), read from the
 * player's `BIN/MONSTER.BIN` at asset-build time and never committed (data-licensing.md). The
 * game draws each page whole on the list's black panel; here the black around the enemy (every
 * black pixel joined to the page's edge) is made clear and the page cut to what's left, so a row's
 * small copy shows the enemy rather than its frame. Black inside the enemy stays black.
 */

const BYTES_PER_PIXEL = 2;
/* the two words the game's sprite draws as black: 0x0000 (clear) and 0x8000 (opaque black) */
const STP_BIT = 0x8000;
const isBlack = (word: number): boolean => (word & ~STP_BIT) === 0;
const OPAQUE = 0xff;

export interface SotnPicture {
    readonly width: number;
    readonly height: number;
    /** RGBA, width x height x 4 */
    readonly pixels: Uint8Array;
}

/** Which pixels of a page are black joined to its edge (4-neighbours), by pixel index. */
function surround(words: Uint16Array, width: number, height: number): Uint8Array {
    const clear = new Uint8Array(width * height);
    const stack: number[] = [];
    const push = (x: number, y: number) => {
        const i = y * width + x;
        if (clear[i] === 1 || !isBlack(words[i] ?? 0)) return;
        clear[i] = 1;
        stack.push(i);
    };
    for (let x = 0; x < width; x++) {
        push(x, 0);
        push(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
        push(0, y);
        push(width - 1, y);
    }
    for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
        const x = i % width;
        const y = (i - x) / width;
        if (x > 0) push(x - 1, y);
        if (x < width - 1) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y < height - 1) push(x, y + 1);
    }
    return clear;
}

/** Entry `index`'s picture, its surround clear and cut away; throws on a page that is all black. */
export function readSotnEnemyPicture(monster: Uint8Array, index: number): SotnPicture {
    const width = SOTN_MONSTER_WIDTH;
    const height = SOTN_MONSTER_HEIGHT;
    const at = index * SOTN_MONSTER_ENTRY_BYTES;
    const end = at + width * height * BYTES_PER_PIXEL;
    if (index < 0 || end > monster.length)
        throw new RangeError(`MONSTER.BIN has no page for Enemy List entry ${index}`);
    const page = monster.subarray(at, end);
    const view = new DataView(page.buffer, page.byteOffset, page.byteLength);
    const words = Uint16Array.from({ length: width * height }, (_, i) => view.getUint16(i * 2, true));
    const clear = surround(words, width, height);
    const rgba = psxBgr555ToRgba(page);
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (clear[y * width + x] === 1) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
    }
    /* every page holds an enemy: an all-black one is a read gone wrong */
    if (right < 0) throw new RangeError(`Enemy List entry ${index}'s picture is all black`);
    const w = right - left + 1;
    const h = bottom - top + 1;
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const from = (top + y) * width + left + x;
            if (clear[from] === 1) continue;
            const to = (y * w + x) * 4;
            /* a clear word inside the enemy draws the list's black panel through it: black */
            if ((words[from] ?? 0) === 0) pixels[to + 3] = OPAQUE;
            else pixels.set(rgba.subarray(from * 4, from * 4 + 4), to);
        }
    }
    return { width: w, height: h, pixels };
}

/* lossless: a few kilobytes a picture, and no blur around single pixels */
const PICTURE_ENCODING = { format: 'webp', lossless: true } as const;

/**
 * Every Enemy List entry's picture, filed under the id `sotnEnemyPictureIds` gives it: its name's
 * actor key for the first entry of a name (the map's token for its dots), else its list key.
 * `drawnApart` has the ones not drawn from their page, by entry, and `figures` how the ones the usual
 * cut to the enemy's own body doesn't fit are cut (SOTN-152).
 */
export function sotnEnemyPictureOutputs(
    monster: Uint8Array,
    ids: readonly string[],
    drawnApart: ReadonlyMap<number, SotnPicture> = new Map(),
    figures: ReadonlyMap<number, SotnFigure> = new Map(),
): AssetOutput[] {
    /* ids for another count of entries are a list read gone wrong */
    if (ids.length !== SOTN_ENEMY_LIST_ENTRIES)
        throw new RangeError(`${ids.length} picture ids for the Enemy List's ${SOTN_ENEMY_LIST_ENTRIES} entries`);
    return ids.map((id, index) => ({
        kind: 'image' as const,
        id,
        purpose: 'actor' as const,
        encoding: PICTURE_ENCODING,
        ...(drawnApart.get(index) ?? sotnEnemyFigure(readSotnEnemyPicture(monster, index), figures.get(index))),
    }));
}

/* the two bosses drawn so they can be told small (`boss-pictures.ts`), by their entry */
function bossesDrawnApart(
    list: readonly number[],
    { monster, bo4 }: SotnPictureFiles,
): ReadonlyMap<number, SotnPicture> {
    const entryOf = (boss: string): number => {
        const known = SOTN_BOSSES[boss];
        guardNotNull(known, () => `no boss ${boss}`);
        const index = list.indexOf(known.enemyId);
        guard(index >= 0, () => `${boss} isn't in the Enemy List`);
        return index;
    };
    const olrox = entryOf('ENEMY_OLROX');
    return new Map([
        [entryOf('ENEMY_DOPPLEGANGER10'), readSotnStandingDouble(bo4)],
        [olrox, withoutAfterImages(readSotnEnemyPicture(monster, olrox))],
    ]);
}

/** The player's files the pictures come from: `BIN/MONSTER.BIN` and the Doppleganger's fight. */
export interface SotnPictureFiles {
    readonly monster: Uint8Array;
    readonly bo4: Uint8Array;
}

/** The enemies asset: the notes, and the pictures they and the map's tokens name (SOTN-24, SOTN-38). */
export function sotnEnemyAssetOutputs(
    defs: readonly SotnEnemyDef[],
    list: readonly number[],
    filters: readonly EntryFilters[],
    files: SotnPictureFiles,
): AssetOutput[] {
    const ids = sotnEnemyPictureIds(defs, list);
    const figures = new Map(
        list.flatMap((enemyId, index) => {
            const figure = SOTN_FIGURES.get(enemyId);
            return figure === undefined ? [] : [[index, figure] as const];
        }),
    );
    const pictures = sotnEnemyPictureOutputs(files.monster, ids, bossesDrawnApart(list, files), figures);
    const { actors } = sotnActorNotes(defs, list, filters);
    /* the map draws a dot that names its own card from the picture under that card's key, never from
     * the card's `picture` (core MAP-457): without a copy there it would be a plain dot (SOTN-148) */
    const copies: AssetOutput[] = [];
    for (const [key, facts] of Object.entries(actors)) {
        if (!isEnemyNotesKey(key) || facts.picture === undefined) continue;
        const source = pictures[ids.indexOf(facts.picture)];
        guardNotNull(source, () => `${key} names a picture no entry has`);
        copies.push({ ...source, id: key });
        facts.picture = key;
    }
    return [{ kind: 'notes', id: ENEMIES_ASSET_ID, json: JSON.stringify({ actors }) }, ...pictures, ...copies];
}
