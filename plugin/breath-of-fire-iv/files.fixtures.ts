import { BOF4_STOCK } from './keepers.js';
import { BOF4_GAME_PROGRAM, BOF4_HEADERS, BOF4_NAMES, BOF4_PARTS } from './addresses.js';
import { BOF4_FIGHT_PART, BOF4_HARMS } from './foes.js';
import { BOF4_LISTS } from './program.js';

/* Made-up files in the disc's own layouts: nothing of the game's is here. */
export const [WALL, EXIT, OPEN, UP, DOWN] = [0x10, 0xa0, 0x00, 0xc0, 0xc4];

class Writer {
    readonly bytes: Uint8Array;
    private readonly view: DataView;
    constructor(size: number) {
        this.bytes = new Uint8Array(size);
        this.view = new DataView(this.bytes.buffer);
    }
    u8 = (at: number, ...values: number[]): void => values.forEach((v, i) => this.view.setUint8(at + i, v & 0xff));
    u16 = (at: number, ...values: number[]): void => values.forEach((v, i) => this.view.setUint16(at + i * 2, v & 0xffff, true));
    u32 = (at: number, ...values: number[]): void => values.forEach((v, i) => this.view.setUint32(at + i * 4, v >>> 0, true));
}

export function emi(parts: readonly { readonly to: number; readonly bytes: Uint8Array; readonly isPicture?: boolean }[]): Uint8Array {
    const sectors = parts.map(p => Math.ceil(p.bytes.length / 0x800));
    const out = new Writer(0x800 * (1 + sectors.reduce((a, b) => a + b, 0)));
    out.u32(0, parts.length);
    out.bytes.set(new TextEncoder().encode('MATH_TBL'), 8);
    let at = 0x800;
    parts.forEach(({ to, bytes, isPicture }, i) => {
        out.u32(0x10 + i * 16, bytes.length, to);
        out.u16(0x1c + i * 16, isPicture ? 3 : 1);
        out.bytes.set(bytes, at);
        at += (sectors[i] ?? 0) * 0x800;
    });
    return out.bytes;
}

export interface MadeUpFloor {
    /** Each row's tiles, a height in half cells for each, or NaN at a row's end where there is no tile. A tile is two cells a side. */
    readonly tiles: readonly (readonly number[])[];
    /** Each row's cells. */
    readonly cells: readonly (readonly number[])[];
    /** Roofs: flat things of one tile, by their middle in cells and their height in half cells. */
    readonly roofs?: readonly { readonly x: number; readonly z: number; readonly height: number; readonly isGround?: boolean }[];
    /** The roofs are glass, mixed in one of the console's four ways. */
    readonly glass?: number;
}

/** A map's ground: sections of floors. Every tile has texture 1, and every roof texture 2. */
export function blockBytes(sections: readonly (readonly MadeUpFloor[])[]): Uint8Array {
    const out = new Writer(0x4000);
    const floors = sections.flatMap(section => section.map((floor, i) => ({ floor, count: i === 0 ? section.length : 1 })));
    out.u8(1, 1);
    out.u8(3, floors.length);
    let end = 0x200;
    const take = (size: number): number => {
        const at = end;
        end += Math.ceil(size / 4) * 4;
        return at;
    };
    /* 8 bits a pixel; texture 1 has the first colours, texture 2 the second */
    const glass = floors[0]?.floor.glass;
    out.u8(0xe5, 0x80, 0x80 | ((glass ?? 0) << 5));
    out.u8(0x105, 0x00, 0x01);
    const model = take(8 + 24);
    out.u32(0x24, model);
    out.u16(model, 1);
    [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([x = 0, z = 0], i) => out.u8(model + 8 + i * 4, x, 0, z));
    out.u8(model + 8 + 3, 2);
    out.u8(model + 8 + 7, glass === undefined ? 0 : 0x10);
    const lights = take(16);
    out.u32(0x128, lights);
    out.u16(lights + 4, 8);
    out.u16(lights + 8, ...Array.from({ length: 4 }, () => 0x4210));
    floors.forEach(({ floor: { tiles, cells, roofs = [] }, count }, n) => {
        const [height, width] = [tiles.length, tiles[0]?.length ?? 0];
        const layer = take(20 + height * 4 + width * height * 16);
        const rows = 20;
        out.u32(4 + n * 4, layer);
        out.u16(layer, width, height);
        out.u32(layer + 4, rows, rows + height * 4, 0, 0);
        tiles.forEach((row, z) => {
            out.u8(layer + rows + z * 4, 0, row.filter(up => !Number.isNaN(up)).length);
            out.u16(layer + rows + z * 4 + 2, z * width);
            row.forEach((up, x) => {
                const at = layer + rows + height * 4 + (z * width + x) * 16;
                out.u8(at, 1, 0xff, 0xc1, 0, up * 4, up * 4, up * 4, up * 4);
                out.u16(at + 8, ...Array.from({ length: 4 }, () => 0x4210));
            });
        });
        const list = take(cells.length * (cells[0]?.length ?? 0));
        out.u32(0xa4 + n * 4, list);
        out.u8(list, ...cells.flat());
        const at = take(4 + roofs.length * 12);
        out.u32(0xc4 + n * 4, at);
        out.u8(at, n, n, roofs.length, (count - 1) << 1);
        roofs.forEach(({ x, z, height: up, isGround }, i) => {
            const thing = at + 4 + i * 12;
            out.u8(thing, 0, 0, isGround ? 0x28 : 0x20);
            out.u16(thing + 4, x * 8, up * 4, z * 8);
        });
    });
    return out.bytes.slice(0, end);
}

export interface MadeUpExit {
    readonly map: number;
    readonly section: number;
    readonly at: readonly [x: number, z: number];
    readonly count: number;
    readonly isDown?: boolean;
    readonly arrives?: readonly [x: number, z: number];
}
/** A map's other lists, byte for byte. */
export interface MadeUpLists {
    /** Who and what is there. */
    readonly there?: readonly number[];
    /** For each floor's number, the spots one looks at. */
    readonly spots?: readonly (readonly number[])[];
    /** What the story's marks choose from. */
    readonly choices?: readonly (readonly number[])[];
    /** For each floor's number, the fights one meets by chance, each with how many times of eight. */
    readonly fights?: readonly (readonly (readonly [fight: number, times: number])[])[];
}
/** A map's program with nothing in it but its lists: the ways out, one list for each floor's number, and the others. */
export function programBytes(lists: readonly (readonly MadeUpExit[])[], { there, spots = [], choices = [], fights = [] }: MadeUpLists = {}): Uint8Array {
    const base = BOF4_PARTS.program;
    const out = new Writer(0x1000);
    const [ways, spotLists, choiceLists] = [0x40, 0x60, 0x80];
    out.u32(0, base + ways, base + choiceLists);
    out.u32(16, there ? base + 0x800 : 0, base + spotLists);
    out.u8(0x800, ...(there ?? []));
    spots.forEach((bytes, i) => {
        out.u32(spotLists + i * 4, base + 0xa00 + i * 0x40);
        out.u8(0xa00 + i * 0x40, ...bytes, 0, 0xff);
    });
    choices.forEach((bytes, i) => {
        out.u32(choiceLists + i * 4, base + 0xc00 + i * 0x40);
        out.u8(0xc00 + i * 0x40, ...bytes);
    });
    /* one stretch of ground for each floor, then where each stretch's list of fights is */
    const [grounds, fightLists] = [0xe00, 0xe20];
    out.u32(BOF4_LISTS.grounds, base + grounds);
    out.u32(BOF4_LISTS.fights, base + fightLists);
    fights.forEach((list, i) => {
        out.u32(grounds + i * 4, base + 0xe40 + i * 0x10);
        out.u8(0xe40 + i * 0x10, 1, 1, 9, 9, 0, i, 0, 0, 0xff);
        out.u32(fightLists + i * 4, base + 0xf00 + i * 0x10);
        out.u8(0xf00 + i * 0x10, ...list.flat());
    });
    if (fights.length > 0) out.u32(grounds + fights.length * 4, 1);
    let at = 0x100;
    lists.forEach((exits, i) => {
        out.u32(ways + i * 4, base + at);
        for (const { map, section, at: [x, z], count, isDown, arrives = [0, 0] } of exits) {
            out.u16(at, map);
            out.u8(at + 2, section, isDown ? 1 : 0, x, z);
            out.u16(at + 6, arrives[0] * 256, arrives[1] * 256);
            out.u8(at + 10, count);
            at += 12;
        }
        out.u16(at, 0xffff);
        at += 4;
    });
    return out.bytes;
}

/** Squares of a picture, all of one of the colours' numbers, and two rows of colours: red, and a dark yellow. */
const PICTURE = { to: 0x00000400, isPicture: true, bytes: new Uint8Array(2048 * 4).fill(1) };
function colours(): Uint8Array {
    const out = new Writer(0x400);
    out.u16(2, 0x001f);
    /* its top bit: it can be seen through where the face says so */
    out.u16(0x202, 0x81ef);
    return out.bytes;
}
export const mapBytes = (sections: readonly (readonly MadeUpFloor[])[], lists: readonly (readonly MadeUpExit[])[], others?: MadeUpLists): Uint8Array =>
    emi([{ to: BOF4_PARTS.block, bytes: blockBytes(sections) }, { to: BOF4_PARTS.program, bytes: programBytes(lists, others) }, PICTURE, { to: BOF4_PARTS.colours, bytes: colours() }]);

/** The game's own program, where every map's lists are at the start of its own. */
function gameBytes(): Uint8Array {
    const out = new Writer(0x10800);
    /* the four tables lie one after another: D, S, M, E */
    out.u32(BOF4_HEADERS.D - BOF4_GAME_PROGRAM.base, ...Array.from({ length: (BOF4_HEADERS.E - BOF4_HEADERS.D) / 4 + 80 }, () => BOF4_PARTS.program));
    return emi([{ to: BOF4_GAME_PROGRAM.base, bytes: out.bytes }]);
}

/** Two names in each of six lists: `thing 1`, `weapon 1` and so on; the first of each list is empty. */
export const LISTS_OF_NAMES = ['thing', 'weapon', 'armor', 'other', 'skill', 'key'];
export function namesBytes(): Uint8Array {
    const out = new Writer(0x200);
    LISTS_OF_NAMES.forEach((what, list) => {
        const at = 0x20 + list * 0x40;
        out.u16(list * 4, at);
        out.u16(at, 4, 5);
        out.u8(at + 5, ...new TextEncoder().encode(`${what} 1`));
    });
    return out.bytes;
}

/** Every shop sells `thing 1` and `weapon 1`, but the second, which has only `armor 1`; every fish trader gives `other 1` for two kinds of fish, three and one. */
export function stockBytes(): { shops: Uint8Array; fish: Uint8Array } {
    const [shops, fish] = [new Writer(BOF4_STOCK.shops.count * BOF4_STOCK.shops.bytes), new Writer(BOF4_STOCK.fish.count * BOF4_STOCK.fish.bytes)];
    for (let i = 0; i < BOF4_STOCK.shops.count; i++) shops.u8(i * BOF4_STOCK.shops.bytes, ...(i === 1 ? [1, 0, 1, 2] : [2, 0, 1, 0, 1, 1]));
    for (let at = 0; at < fish.bytes.length; at += 8) fish.u8(at, 1, 3, 0, 0xff, 1, 3, 0, 1);
    return { shops: shops.bytes, fish: fish.bytes };
}

export interface MadeUpFoe {
    readonly name: string;
    readonly kind: number;
    readonly hp: number;
    readonly zenny?: number;
    readonly experience?: number;
    /** Its list, its number there, and the place of how often in the game's own table. */
    readonly drops?: readonly (readonly [list: number, item: number, often: number])[];
    /** The game's number for each kind of harm, where it isn't the usual one. */
    readonly takes?: Readonly<Partial<Record<(typeof BOF4_HARMS)[number], number>>>;
}
/** A fight's file. */
export function fightBytes(foes: readonly MadeUpFoe[]): Uint8Array {
    const [FOES, FOE_BYTES, USUAL, USUAL_HOLY] = [0xa0, 0x108, 2, 5];
    const out = new Writer(FOES + 8 * FOE_BYTES);
    foes.forEach(({ name, kind, hp, zenny = 0, experience = 0, drops = [], takes = {} }, i) => {
        const at = FOES + i * FOE_BYTES;
        out.u8(at, ...new TextEncoder().encode(name));
        out.u16(at + 8, kind);
        out.u16(at + 0x10, zenny, experience);
        out.u32(at + 0x28, hp);
        drops.forEach(([list, item, often], nth) => out.u8(at + 0x38 + nth * 4, item, list, often));
        out.u8(at + 0xc0, ...BOF4_HARMS.map(harm => takes[harm] ?? (harm === 'Holy' ? USUAL_HOLY : USUAL)));
    });
    return emi([{ to: 1, bytes: new Uint8Array(0x900) }, { to: BOF4_FIGHT_PART, bytes: out.bytes }]);
}

const FILE_SECTORS = 0x1000;
export function discOf(maps: Readonly<Record<string, Uint8Array>>, fights: Readonly<Record<string, Uint8Array>> = {}) {
    const files = new Map(Object.entries(maps).map(([file, bytes]) => [`BIN/WORLD/AREA${file}.EMI`, bytes]));
    for (const [file, bytes] of Object.entries(fights)) files.set(`BIN/BWORLD/${file}.EMI`, bytes);
    files.set(BOF4_GAME_PROGRAM.path, gameBytes());
    files.set(BOF4_NAMES.path, emi(Array.from({ length: BOF4_NAMES.part + 1 }, () => ({ to: 1, bytes: namesBytes() }))));
    const stock = stockBytes();
    files.set(BOF4_STOCK.shops.path, emi([{ to: BOF4_STOCK.shops.at, bytes: stock.shops }]));
    files.set(BOF4_STOCK.fish.path, emi([{ to: BOF4_STOCK.fish.at, bytes: stock.fish }]));
    const names = [...files.keys()];
    return {
        findFile: (path: string) => {
            const size = files.get(path)?.length;
            return size === undefined ? null : { name: path, lba: names.indexOf(path) * FILE_SECTORS, size, isDirectory: false };
        },
        readRange: (lba: number, size: number) => {
            const from = (lba % FILE_SECTORS) * 0x800;
            return (files.get(names[Math.floor(lba / FILE_SECTORS)] ?? '') ?? new Uint8Array()).subarray(from, from + size);
        },
    };
}
