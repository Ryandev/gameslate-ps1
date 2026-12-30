import { SUIKODEN_PROGRAM_BASE, SUIKODEN_TABLES } from './addresses.js';
import { SUIKODEN_ZONES } from './places.js';

/* Made-up files in the game's layout: nothing here is off a disc. */
type Part = readonly number[] | Uint8Array;

/** Lays parts one after the other, and gives each's address in memory. */
class Builder {
    private readonly bytes: number[] = [];

    constructor(private readonly base: number) {
        this.word(0);
    }

    private word(value: number): void {
        for (let i = 0; i < 4; i++) this.bytes.push((value >>> (8 * i)) & 0xff);
    }

    add(part: Part): number {
        while (this.bytes.length % 4 !== 0) this.bytes.push(0);
        const at = this.base + this.bytes.length;
        for (const byte of part) this.bytes.push(byte);
        return at;
    }

    table(pointers: readonly number[]): number {
        return this.add(pointers.flatMap(u32));
    }

    /** The file, whose first word leads to `root`. */
    done(root: number): Uint8Array {
        this.bytes.splice(0, 4, ...u32(root));
        return Uint8Array.from(this.bytes);
    }
}
const u16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];
const u32 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

/** Packed as the game does, with nothing saved: a mark of eight noughts, then eight bytes as they are. */
export function packed(bytes: Uint8Array): number[] {
    const out: number[] = [];
    for (let i = 0; i < bytes.length; i += 8) out.push(0, ...bytes.subarray(i, i + 8));
    return [...u32(out.length), ...out];
}

const SHEET = 128;
/** A sheet of 64 tiles, each all of one colour: its own number and 1. */
const sheet = (): Uint8Array => Uint8Array.from({ length: SHEET * SHEET }, (_, i) => ((i >> 11) << 3 | ((i >> 4) & 7)) + 1);
export const [RED, GREEN, BLUE] = [0x001f, 0x03e0, 0x7c00] as const;
/** Colour 0 is nothing; then red, green, blue, and grey for the rest. */
const palette = (): number[] => Array.from({ length: 256 }, (_, i) => (i === 0 ? 0 : ([RED, GREEN, BLUE][i - 1] ?? 0x4210))).flatMap(u16);

export interface MadeUpEvent {
    readonly x?: number;
    readonly y?: number;
    readonly flags?: number;
    /** An object's list of marks, each clear for it to be there. */
    readonly shown?: readonly number[];
    readonly begins?: readonly number[];
    readonly script: readonly number[];
}
export interface MadeUpScreen {
    readonly width: number;
    readonly height: number;
    /** Tile numbers, a row at a time: 1 can't be walked on. */
    readonly tiles: readonly number[];
    readonly things?: readonly { readonly x: number; readonly y: number }[];
    readonly events: readonly MadeUpEvent[];
}
/** The marks of an event's record: an object that goes, and a person. */
export const [OBJECT, PERSON] = [0x20, 0x01] as const;
const END_OF_LIST = 6;
export const END = 0xfd;
export const door = (x: readonly [number, number] | null, y: readonly [number, number] | null, go: readonly number[]): MadeUpEvent => ({
    begins: [...(x ? [0x0b, ...x] : []), ...(y ? [0x0c, ...y] : [])], script: [0x03, ...go],
});
/** Pressed on, while its mark is clear: it gives the thing and sets the mark. */
export const chest = (x: number, y: number, [index, mask]: readonly [number, number], gift: readonly number[]): MadeUpEvent => ({
    x, y, flags: OBJECT, shown: [0x08, index, mask], begins: [0x08, index, mask, 0x05], script: [0x09, index, mask, ...gift, END],
});

export function areaBytes(screens: readonly MadeUpScreen[]): Uint8Array {
    const file = new Builder(0x80010000);
    /* the table comes first: it ends where the first thing it points at begins, which is found by laying the rest twice */
    const lay = (into: Builder): { sections: number; records: number[] } => {
        const [sheets, palettes, tilePalettes] = [into.table([into.add(packed(sheet()))]), into.table([into.add(palette())]), into.table([into.add(new Uint8Array(64))])];
        /* tile 0 is open, tile 1 solid */
        const solid = into.add([0x0f, 0, 0, 0]);
        /* one kind of thing: 16 by 16 pixels of the sheet's third colour, in the way */
        const look = into.add([1, 0, 16, 16, 0, 0, 0, 0, /* piece */ 0, 0, 0, 0x04, 16, 16, 0, 0, /* mask */ 1, 1, 1, 1]);
        const shown = into.add([0, 0, 0, 0, 0, 0, 0, 0]);
        const [ownSheets, ownPalettes, looks, kinds] = [into.table([into.add(packed(sheet()))]), into.table([into.add(palette())]), into.table([look]), into.table([shown])];
        const set = into.add([0, 0, 0, 0, 1, 1, 0, 0, ...u32(ownSheets), ...u32(ownPalettes), ...u32(looks), ...u32(kinds)]);
        const sets = into.table([set]);
        const sections = screens.map(({ width, height, tiles, things = [] }) => {
            const [ground, standing] = [into.add(tiles.flatMap(u16)), into.add(things.flatMap(({ x, y }) => [x, y, 0, 2, 0]))];
            return into.add([
                ...u16(width), ...u16(height), 1, 1, 0, 0, ...u32(sheets), ...u32(palettes), ...u32(tilePalettes), ...u32(ground), ...u32(0),
                ...u32(1), ...u32(sets), ...u16(things.length), 0, 0, ...u32(standing), ...u32(0), ...u32(solid),
            ]);
        });
        const records = screens.flatMap(({ events }, i) => {
            const own = events.map(({ x = 0, y = 0, flags = 0, shown: list, begins = [], script }) => [
                ...u16(x), ...u16(y), ...u16(flags), 0, 0, ...u32(0), ...u32(list ? into.add([...list, END_OF_LIST]) : flags === 0 ? 0 : into.add([END_OF_LIST])),
                ...u32(into.add([...begins, END_OF_LIST])), ...u32(into.add([...script, END])),
            ]);
            return [...u32(into.add(own.flat())), events.length, i, 0, 0, 0, i, 0, 0, ...u32(0)];
        });
        return { sections: into.table(sections), records };
    };
    const trial = new Builder(0x80010000);
    trial.add(new Uint8Array(16 * screens.length));
    const { records } = lay(trial);
    const table = file.add(records);
    const { sections } = lay(file);
    return file.done(file.add([...u32(0), ...u32(sections), ...u32(table), ...u32(0), ...u32(0), ...u32(0)]));
}

/** A part of the World Map: tile 0 has nothing in it, 1 is red water, 2 green land. */
export function worldBytes(tileAt: (x: number, y: number) => number): Uint8Array {
    const file = new Builder(0x80080000);
    const [across, down] = [160, 120];
    /* tile 0's colour is nothing, so that the water shows */
    const own = Uint8Array.from(sheet(), n => n - 1);
    const sheets = file.table(Array.from({ length: 5 }, () => file.add(packed(own))));
    const palettes = file.table([file.add(palette())]);
    const tilePalettes = file.table(Array.from({ length: 5 }, () => file.add(new Uint8Array(64))));
    const tiles = file.add(packed(Uint8Array.from(Array.from({ length: across * down }, (_, i) => u16(tileAt(i % across, Math.floor(i / across)))).flat())));
    const scene = file.add([...u16(across), ...u16(down), 5, 1, 0, 0, ...u32(sheets), ...u32(palettes), ...u32(tilePalettes), ...u32(tiles)]);
    return file.done(file.add([...u32(scene), ...u16(2), 0, 0]));
}

export interface MadeUpPoint {
    readonly screen: number;
    readonly corner: readonly [number, number];
    readonly arrives: readonly [number, number];
}
const HEADER = 0x800;
/** The game's program, with only its list of places on the World Map in it: the zones not given have none. */
export function programBytes(zones: Readonly<Record<number, readonly MadeUpPoint[]>>, water = 1): Uint8Array {
    const [table, lists] = [SUIKODEN_TABLES.worldPoints - SUIKODEN_PROGRAM_BASE + HEADER, SUIKODEN_TABLES.worldPoints + 0x100];
    const bytes = new Uint8Array(table + 0x2000);
    bytes.set(u16(water), SUIKODEN_TABLES.worldWater - SUIKODEN_PROGRAM_BASE + HEADER);
    let to = lists;
    for (const zone of SUIKODEN_ZONES.keys()) {
        const points = zones[zone] ?? [];
        const list = [...points.flatMap(({ screen, corner: [x, y], arrives }) => [0, screen, ...u16(x), ...u16(y), ...arrives, 0, 0, 0, 0, 0, 0]), 8];
        bytes.set(u32(to), table + 4 * zone);
        bytes.set(list, to - SUIKODEN_PROGRAM_BASE + HEADER);
        to += list.length + 1;
    }
    return bytes;
}

/** A disc with these files on it, by the last part of their names. */
export function discOf(files: Readonly<Record<string, Uint8Array>>) {
    const names = Object.keys(files);
    return {
        findFile: (path: string) => {
            const lba = names.indexOf(path.replace(/^.*\/|\.\w+$/g, ''));
            const size = files[names[lba] ?? '']?.length;
            return size === undefined ? null : { name: path, lba, size, isDirectory: false };
        },
        readRange: (lba: number) => files[names[lba] ?? ''] ?? new Uint8Array(),
    };
}
