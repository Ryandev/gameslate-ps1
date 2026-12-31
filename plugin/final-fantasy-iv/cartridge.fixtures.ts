import { FFIV_CARTRIDGE, FFIV_ROM } from './addresses.js';
import { FFIV_WAY_DOWN } from './world.js';
import { FFIV_CHEST_SQUARES, FFIV_KIND, FFIV_MAPS, FFIV_SIZE, FFIV_SQUARES } from './field.js';

/* A cartridge made up here: every map is empty but the ones a test lays out, and no byte of it is the game's. */

/** Squares of the made-up set, by what they are to walk on. */
export const SQUARE = { nothing: 0, floor: 1, chest: FFIV_CHEST_SQUARES.shut, pot: 2, door: 3, leaves: 4, save: 5, water: 6 } as const;
const KINDS: readonly (readonly [number, number])[] = [
    [SQUARE.floor, FFIV_KIND.low], [SQUARE.chest, FFIV_KIND.acts], [SQUARE.pot, FFIV_KIND.acts], [SQUARE.door, FFIV_KIND.acts | FFIV_KIND.low],
    [SQUARE.leaves, FFIV_KIND.leaves | FFIV_KIND.low], [SQUARE.save, FFIV_KIND.save | FFIV_KIND.low],
];
export interface MadeUpMap {
    readonly map: number;
    /** Rows of squares by their letters, put at (4, 6). */
    readonly rows: readonly string[];
    /** Five bytes each: x, y, what, and two more. */
    readonly triggers?: readonly (readonly [number, number, number, number, number])[];
    readonly firstChest?: number;
    readonly isBlended?: boolean;
    readonly isDoubled?: boolean;
}
export const CORNER = { x: 4, y: 6 } as const;
const LETTERS: Readonly<Record<string, number>> = { ' ': SQUARE.nothing, '.': SQUARE.floor, C: SQUARE.chest, P: SQUARE.pot, D: SQUARE.door, X: SQUARE.leaves, S: SQUARE.save, '~': SQUARE.water };

/** Pure red, green, blue and a grey, as the game writes them. */
export const [RED, GREEN, BLUE] = [0x001f, 0x03e0, 0x7c00];

export function cartridgeBytes(maps: readonly MadeUpMap[], doors: readonly (readonly [world: number, x: number, map: number, event?: number])[] = []): Uint8Array {
    const rom = new Uint8Array(FFIV_CARTRIDGE.bytes);
    const put = (at: number, ...bytes: readonly number[]): void => rom.set(bytes, at - FFIV_CARTRIDGE.from);
    const word = (at: number, value: number): void => put(at, value & 0xff, value >> 8);
    /* layout 0 of each half is a map of nothing: runs of 128 */
    const empty = Array.from({ length: FFIV_SQUARES / 128 }, () => [0x80, 127]).flat();
    const LAYOUTS = 0x1000;
    put(FFIV_ROM.layouts + LAYOUTS, ...empty);
    put(FFIV_ROM.laterLayouts + LAYOUTS, ...empty);
    for (let i = 0; i < 2 * 0x100; i++) word(FFIV_ROM.layouts + 2 * i, LAYOUTS);
    let [layout, trigger] = [LAYOUTS + 0x100, 0];
    for (let map = 0; map < FFIV_MAPS; map++) {
        const made = maps.find(m => m.map === map);
        word(FFIV_ROM.triggers + 2 * map, trigger);
        const record = new Uint8Array(FFIV_ROM.mapBytes);
        record[11] = 0x80;
        if (made) {
            const squares = new Uint8Array(FFIV_SQUARES);
            for (const [y, row] of made.rows.entries()) for (const [x, letter] of [...row].entries()) squares[(CORNER.y + y) * FFIV_SIZE + CORNER.x + x] = LETTERS[letter] ?? 0;
            const half = map & 0x100;
            /* its layout has its map's own number, so 0 is never a map laid out here */
            word(FFIV_ROM.layouts + 2 * map, layout);
            put((half === 0 ? FFIV_ROM.layouts : FFIV_ROM.laterLayouts) + layout, ...squares);
            layout += FFIV_SQUARES;
            record[1] = map & 0xff;
            /* behind lies the same map, moved under the front's colours, or nothing */
            record[8] = made.isDoubled ? map & 0xff : 0;
            record[9] = made.isBlended ? 1 : 0;
            record[12] = made.firstChest ?? 0;
            for (const bytes of made.triggers ?? []) {
                put(FFIV_ROM.triggerData + trigger, ...bytes);
                trigger += 5;
            }
        }
        put(FFIV_ROM.maps + FFIV_ROM.mapBytes * map, ...record);
    }
    for (const [square, kind] of KINDS) word(FFIV_ROM.kinds + 2 * square, kind);
    /* small tile 0 has nothing in it, tile 1 is colour 1 but for its first pixel, colour 2: four bits a pixel, in planes */
    const TILES = 0xd0000;
    word(FFIV_ROM.graphics, 0x8000);
    put(FFIV_ROM.graphicsBanks, TILES / 0x8000);
    for (let y = 0; y < 8; y++) put(TILES + 32 + 2 * y, y === 0 ? 0x7f : 0xff, y === 0 ? 0x80 : 0);
    /* the floor is tile 1 in the second row of colours; a pot is it turned over sideways, a chest in front */
    for (const [square, tile] of [[SQUARE.floor, 0x0401], [SQUARE.pot, 0x4401], [SQUARE.chest, 0x2401], [SQUARE.door, 0x0401], [SQUARE.leaves, 0x0401], [SQUARE.save, 0x0401]] as const)
        for (let quarter = 0; quarter < 4; quarter++) word(FFIV_ROM.squares + 0x100 * quarter + 2 * square, tile);
    word(FFIV_ROM.windowColours, BLUE);
    word(FFIV_ROM.colours + 2, RED);
    word(FFIV_ROM.colours + 4, GREEN);

    /* three worlds of water, square 9, with land, square 8, where a door is; on the first a forest four wide, and the way down */
    const WORLDS = [[0xb0000, 0xb0480, 256], [0xb0200, 0xb4480, 256], [0xb0400, 0xb6180, 64]] as const;
    for (const [world, [pointers, rows, size]] of WORLDS.entries()) {
        put(rows, 0x89, size - 1);
        const [y, x] = [3, 7];
        for (let row = 0; row < 256 && row < (size === 64 ? 64 : 256); row++) word(pointers + 2 * row, row === y ? 2 : 0);
        put(rows + 2, 0x89, x - 1, ...(world === 0 ? [0x08, 0x10, 0x89, 9, FFIV_WAY_DOWN.square, 0x89, size - x - 17] : [0x08, 0x89, size - x - 2]));
        word(FFIV_ROM.worldKinds + 0x100 * world + 2 * 8, 0x8001);
    }
    let at = FFIV_ROM.worldTriggerData;
    for (const world of WORLDS.keys()) {
        word(FFIV_ROM.worldTriggers + 2 * world, at - FFIV_ROM.worldTriggerData);
        for (const [on, x, map, event] of doors) if (on === world) { put(at, x, 3, ...(event === undefined ? [map & 0xff, 1, 1] : [0xff, event, 0])); at += 5; }
    }
    word(at, 0xffff);
    word(FFIV_ROM.worldColours, GREEN);

    const file = new Uint8Array(rom.length);
    for (let i = 0; i < rom.length; i += 8) { file.set(rom.subarray(i + 4, i + 8), i); file.set(rom.subarray(i, i + 4), i + 4); }
    return file;
}
