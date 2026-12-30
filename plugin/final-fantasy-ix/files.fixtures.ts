import { join, u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, FF9_PART, type Ff9Disc } from './archive.js';
import { FF9_ORDER } from './script.js';

/* Made-up files in the layouts the README names: none of the game's data is here. */
export const SECTOR = 2048;
const ascii = (text: string): number[] => Array.from(text, c => c.charCodeAt(0));
export const padded = (bytes: Uint8Array, to: number): Uint8Array => join(bytes, new Uint8Array((to - (bytes.length % to)) % to));

/** A box of parts, each of numbered things. */
export function boxOf(parts: readonly (readonly [kind: number, things: readonly (readonly [id: number, bytes: Uint8Array])[]])[]): Uint8Array {
    const written = parts.map(([kind, things]) => {
        const ids = u16(...things.map(([id]) => id), ...(things.length % 2 === 1 ? [0] : []));
        const bodies = things.map(([, bytes]) => padded(bytes, 4));
        let from = 4 * (things.length + 1);
        /* a thing's start counts from its own line, the end of the last from the first */
        const lines = bodies.map((body, i) => {
            const line = from - 4 * i;
            from += body.length;
            return line;
        });
        return { kind, bytes: join([kind, things.length, 0, 0], ids, u32(...lines, from), ...bodies) };
    });
    let at = 4 * written.length;
    const lines = written.map(({ kind, bytes }, i) => {
        const line = ((kind << 24) | (at - 4 * i)) >>> 0;
        at += bytes.length;
        return line;
    });
    return join([0xdb, written.length, 0, 0], u32(...lines), ...written.map(w => w.bytes));
}

/** A disc's one big file, holding folders of numbered files. */
export function discOf(folders: Readonly<Record<number, readonly (readonly [id: number, bytes: Uint8Array])[]>>): Ff9Disc {
    const count = 13;
    const lists: Uint8Array[] = [];
    const contents: Uint8Array[] = [];
    let sector = 1 + count;
    const heads = Array.from({ length: count }, (_, i) => {
        const files = folders[i] ?? [];
        const lines = files.map(([id, bytes], n) => {
            const line = join(u16(id, n), u32(sector));
            contents.push(padded(bytes, SECTOR));
            sector += Math.ceil(bytes.length / SECTOR);
            return line;
        });
        lists.push(padded(join(...lines, u16(0xffff, 0), u32(sector)), SECTOR));
        return u32(2, files.length, 1 + i, 0);
    });
    const image = join(padded(join(ascii('FF9 '), u32(0, count, 1), ...heads), SECTOR), ...lists, ...contents);
    const lba = 50;
    return {
        findFile: name => (name === 'FF9.IMG' ? { name, lba, size: image.length, isDirectory: false } : null),
        readRange: (from, length) => image.slice((from - lba) * SECTOR, (from - lba) * SECTOR + length),
    };
}

export const letters = (text: string): number[] =>
    Array.from(text, c => {
        const code = c.charCodeAt(0);
        if (c === ' ') return 0x0f;
        if (c === '/') return 0x4c;
        if (c === '.') return 0x2f;
        return code >= 97 ? code - 97 + 0x30 : code >= 65 ? code - 65 + 0x10 : code - 48;
    });

const order = (code: number, sizes: readonly number[], ...given: readonly number[]): Uint8Array => join([code, 0], ...given.map((n, i) => (sizes[i] === 1 ? [n & 0xff] : u16(n))));
export const give = (thing: number): Uint8Array => order(FF9_ORDER.giveItem, [2, 1], thing, 1);
export const place = (x: number, z: number): Uint8Array => order(FF9_ORDER.place, [2, 2], x, z);
export const goToField = (field: number): Uint8Array => order(FF9_ORDER.goToField, [2], field);
export const goToWorld = (world: number): Uint8Array => order(FF9_ORDER.goToWorld, [2], world);
export const turnSheet = (sheet: number, on: 0 | 1): Uint8Array => order(FF9_ORDER.sheet, [1, 1], sheet, on);
export const region = (corners: readonly (readonly [number, number])[]): Uint8Array => join([FF9_ORDER.region, 0, corners.length], u16(...corners.flat()));
export const mark = (bit: number): Uint8Array => join([FF9_ORDER.sum, 0xe4], u16(bit), [0x7d, 1, 0, 0x2c, 0x7f]);

/** What a thing with no body tells the part that hands it over: where, what, and by which bit. */
export const lies = (x: number, z: number, thing: number, bit: number): Uint8Array =>
    join([FF9_ORDER.sum, 0xd8, 0xdc, 0x7d], u16(x), [0x2c, 0x7f, FF9_ORDER.sum, 0xd8, 0xde, 0x7d], u16(z), [0x2c, 0x7f, FF9_ORDER.sum, 0xd4, 0xe2, 0xe4], u16(bit), [0x2c, 0x7f, FF9_ORDER.sum, 0xd8, 0xe0, 0x7d], u16(thing), [0x2c, 0x7f]);

export interface MadeUpThing {
    readonly kind: number;
    readonly parts: readonly (readonly [tag: number, orders: Uint8Array])[];
}
export function scriptBytes(name: string, things: readonly (MadeUpThing | null)[]): Uint8Array {
    const bodies = things.map(thing => {
        if (thing === null) return new Uint8Array(0);
        let from = 4 * thing.parts.length;
        const lines = thing.parts.map(([tag, orders]) => {
            const line = u16(tag, from);
            from += orders.length;
            return line;
        });
        return padded(join([thing.kind, thing.parts.length], ...lines, ...thing.parts.map(([, orders]) => orders)), 1);
    });
    let at = 8 * things.length;
    const list = bodies.map(body => {
        const line = u16(at, body.length, 0, 0);
        at += body.length;
        return line;
    });
    const head = new Uint8Array(0x80);
    head.set([0x45, 0x56, 1, things.length]);
    head.set([...letters(name), 0xff], 0x2c);
    return join(head, ...list, ...bodies);
}

export type Corner = readonly [number, number, number];
/** A square of ground 200 a side about the middle, in two triangles; heights run down. */
export const SQUARE: readonly (readonly [Corner, Corner, Corner])[] = [
    [[-100, 0, -100], [100, 0, -100], [100, 0, 100]],
    [[-100, 0, -100], [100, 0, 100], [-100, 0, 100]],
];
export function groundBytes(triangles: readonly (readonly [Corner, Corner, Corner])[] = SQUARE, origin: Corner = [0, 0, 0], floor: Corner = [0, 0, 0]): Uint8Array {
    const [trianglesAt, floorsAt] = [0x40, 0x40 + 0x28 * triangles.length];
    const cornersAt = floorsAt + 0x20;
    const head = new Uint8Array(0x40);
    const view = new DataView(head.buffer);
    for (const [i, n] of origin.entries()) view.setInt16(0x02 + 2 * i, n, true);
    for (const [at, n] of [[0x24, triangles.length], [0x26, trianglesAt], [0x30, 1], [0x32, floorsAt], [0x38, 3 * triangles.length], [0x3a, cornersAt]] as const) view.setUint16(at, n, true);
    const each = triangles.map((_, i) => padded(join(u16(i % 2 === 0 ? 1 : 0, 0, 0, 0, 0, 0, 3 * i, 3 * i + 1, 3 * i + 2)), 0x28));
    return join(u32(0xacdcdead), head, ...each, padded(join(u16(0, 0, ...floor)), 0x20), u16(...triangles.flat(2)));
}

export interface MadeUpSheet {
    readonly isShown?: boolean;
    readonly camera?: number;
    readonly depth?: number;
    readonly tiles: readonly { readonly x: number; readonly y: number; readonly depth?: number; readonly u?: number; readonly mix?: number }[];
}
/** Straight down from 1000 up, north up the picture: a step of 1000 to the side is 500 pixels. */
const DOWN = join(u16(500, 4096, 0, 0, 0, 0, 0 - 4096, 0, 4096, 0), u32(0, 0, 1000));
export const cameraBytes = (width: number, height: number): Uint8Array => padded(join(DOWN, u16(0, 0, width, height, width / 2, width / 2, height / 2, height / 2), u32(0)), 0x34);
/** Tiles of 256 colours, from the page at 320 and the colours on line 250. */
export function sceneBytes(sheets: readonly MadeUpSheet[], { films = [], cameras = [cameraBytes(32, 32)] }: { films?: readonly (readonly number[])[]; cameras?: readonly Uint8Array[] } = {}): Uint8Array {
    const [filmsAt, sheetsAt] = [0x40, 0x40 + 0x10 * films.length];
    const camerasAt = sheetsAt + 0x38 * sheets.length;
    let at = camerasAt + 0x34 * cameras.length;
    const tail: Uint8Array[] = [];
    const put = (bytes: Uint8Array): number => {
        const from = at;
        tail.push(padded(bytes, 4));
        at += Math.ceil(bytes.length / 4) * 4;
        return from;
    };
    const filmLines = films.map(film => u32(film.length << 8, 0, 0, put(u16(...film))));
    const lines = sheets.map(({ isShown = true, camera = 0, depth = 0, tiles }) => {
        const places = put(u32(...tiles.map(t => ((t.x << 22) | (t.y << 12) | (t.depth ?? 0)) >>> 0)));
        const textures = put(u32(...tiles.flatMap(t => [((((t.mix ?? 0) << 22) | (1 << 20) | (5 << 16) | 250) >>> 0), ((t.u ?? 0) | (t.mix === undefined ? 0 : 1 << 28)) >>> 0])));
        return padded(join(u32((depth << 8) | (isShown ? 2 : 0)), new Uint8Array(0x20), [camera, 0], u16(tiles.length), u32(places, textures)), 0x38);
    });
    const head = join(u16(0, 0, films.length, sheets.length, 0, cameras.length), u32(filmsAt, sheetsAt, 0, camerasAt), new Uint8Array(0x24));
    return join(head, ...filmLines, ...lines, ...cameras, ...tail);
}
/** Two squares of 16 pixels: colour 1 is red; colour 2, at 16 across, is blue and may be seen through. */
export const [RED, BLUE] = [0x001f, 0xfc00];
export function pictureBytes(x = 320, y = 0, coloursAt = 250): Uint8Array {
    const rows = Array.from({ length: 16 }, () => [...Array.from({ length: 8 }, () => 0x0101), ...Array.from({ length: 8 }, () => 0x0202)]).flat();
    return join(u32(0x10, 9), u32(12 + 512), u16(0, coloursAt, 256, 1), u16(0, RED, BLUE, ...Array.from({ length: 253 }, () => 0)), u32(12 + 2 * rows.length), u16(x, y, 16, 16), u16(...rows));
}

export interface MadeUpPlace {
    readonly name: string;
    readonly things?: readonly (MadeUpThing | null)[];
    readonly scene?: Uint8Array;
    readonly ground?: Uint8Array;
}
/** Four tiles that make 32 by 32 red pixels. */
export const FOUR_TILES: MadeUpSheet = { tiles: [{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 0, y: 16 }, { x: 16, y: 16 }], depth: 9 };
export const placeBytes = ({ name, things = [], scene = sceneBytes([FOUR_TILES]), ground = groundBytes() }: MadeUpPlace): Uint8Array =>
    boxOf([[FF9_PART.boxes, [
        [0, boxOf([[FF9_PART.pictures, [[0, pictureBytes()]]]])],
        [1, boxOf([[FF9_PART.script, [[0, scriptBytes(name, things)]]], [FF9_PART.scene, [[0, scene]]], [FF9_PART.ground, [[0, ground]]]])],
    ]]]);

const sum = (...tokens: readonly number[]): Uint8Array => Uint8Array.of(FF9_ORDER.sum, ...tokens, 0x7f);
const back = Uint8Array.of(0x04);
/** "If the story's number is under `story`, the first; if not, the second", each with its own end. */
export const underStory = (story: number, first: Uint8Array, second: Uint8Array): Uint8Array =>
    join(sum(0xdc, 0, 0x7d, ...u16(story), 0x18), [0x02], u16(first.length + 1), first, back, second, back);
export const asksForPlace = (number: number): Uint8Array => sum(0xd5, 39, 0x7d, ...u16(number), 0x2c);
/** A list of ways on by the place's number, each with its own orders. */
export function byPlace(ways: readonly (readonly [number: number, orders: Uint8Array])[]): Uint8Array {
    let at = 4 * ways.length;
    const lines = ways.map(([number, orders]) => {
        const line = u16(number, at);
        at += orders.length + 1;
        return line;
    });
    return join(sum(0xd5, 29), [0x06, ways.length], u16(at), ...lines, ...ways.flatMap(([, orders]) => [orders, back]), back);
}
/** The square of ground a part of a world's script is for. */
export const squareTag = (column: number, row: number, happens: number): number => 0x8000 | (row << 8) | (column << 2) | happens;
/** A block of one text whose lines are names, in rows of 4 bytes or of 8. */
export const namesBytes = (names: readonly string[], isLong = true): Uint8Array =>
    join(u16(1, 0), isLong ? u16(8, 0, 9, 0) : u16(4, 0), isLong ? [0x0d] : [], names.flatMap((name, i) => [...(i > 0 ? [0xf7] : []), ...letters(name)]), [0xff]);
/** A world's script file: the parts of its first thing, and its list of names. */
export const worldScriptBytes = (parts: MadeUpThing['parts'], names: readonly string[]): Uint8Array =>
    boxOf([[FF9_PART.boxes, [[0, boxOf([[FF9_PART.script, [[0, scriptBytes('World', [{ kind: 0, parts }])]]], [FF9_PART.text, [[0, namesBytes(names)]]]])]]]]);

const pack = (...pictures: readonly Uint8Array[]): Uint8Array => {
    let at = 4 + 4 * pictures.length;
    const starts = pictures.map(p => {
        const from = at;
        at += p.length;
        return from;
    });
    return join(u32(pictures.length, ...starts), ...pictures);
};

export interface MadeUpFoe {
    readonly name: string;
    readonly level: number;
    readonly hp: number;
    readonly exp?: number;
    readonly drops?: readonly number[];
    readonly steals?: readonly number[];
    /** A bit an element, Fire first. */
    readonly weak?: number;
    readonly absorbs?: number;
}
/** A script that weighs an enemy's HP against 10,000, as those do whose HP holds that much more than they have. */
export const ASKS_AFTER_10_000: readonly number[] = [0x79, 1, 0x29, 0x24, 0x7d, 0x10, 0x27, 0x1e, 0x7f];
export function battleBytes(foes: readonly MadeUpFoe[], script: readonly number[] = [0x79, 1, 0x7f]): Uint8Array {
    const four = (things: readonly number[] = []): number[] => [0, 1, 2, 3].map(i => things[i] ?? 0xff);
    const rows = foes.map(({ level, hp, exp = 0, drops, steals, weak = 0, absorbs = 0 }) =>
        join(new Uint8Array(12), u16(hp, 0, 0, exp), four(drops), four(steals), new Uint8Array(32), [0, absorbs, 0, weak, level], new Uint8Array(116 - 65)));
    const names = foes.map(f => [...letters(f.name), 0xff]);
    let at = 4 * foes.length;
    const lines = names.map(name => {
        const line = u16(at, 0);
        at += name.length;
        return line;
    });
    return boxOf([
        [FF9_PART.script, [[0, new Uint8Array(script)]]],
        [FF9_PART.text, [[0, join(u16(foes.length, 0), ...lines, ...names)]]],
        [FF9_PART.battle, [[0, join([1, 1, foes.length, 0, 0, 0, 0, 0], new Uint8Array(56), ...rows)]]],
    ]);
}

export interface MadeUpFights {
    readonly battles: readonly [number, number, number, number];
    readonly ground: number;
    readonly list: number;
}
/** What the world says of its 64 areas: a name each, its rows of battles, and which rows have a friendly one. */
export function areasBytes(names: readonly string[], rows: readonly MadeUpFights[], friendlyRows: readonly number[]): Uint8Array {
    const area = (i: number): Uint8Array => join(letters(names[i] ?? `Area ${i}`), [0xff, 0, 0x82, 0x66, 0]);
    return pack(
        join(...Array.from({ length: 64 }, (_, i) => area(i))),
        new Uint8Array(4), new Uint8Array(4),
        join(...rows.map(r => join(u16(...r.battles), [r.ground << 2, r.list << 1]))),
        u16(...Array.from({ length: 12 }, (_, i) => friendlyRows[i] ?? 0xffff)),
        new Uint8Array(4),
    );
}

export interface MadeUpBlock {
    readonly town?: number;
    readonly isWater?: boolean;
    readonly kind?: number;
    /** Drawn from the town's own pictures, not the shared. */
    readonly isOwn?: boolean;
    readonly hasPictures?: boolean;
    /** The blue half of the picture, not the red. */
    readonly isBlue?: boolean;
    /** What happens on the ground of its first square. */
    readonly happens?: number;
}
/** The world's file: every block four flat squares of one kind, or none. */
export function worldBytes(blockAt: (column: number, row: number) => MadeUpBlock | null, otherAt: (column: number, row: number) => MadeUpBlock | null = blockAt): Uint8Array {
    const blocks: Uint8Array[] = [];
    const lines: Uint8Array[] = [];
    let sector = 4;
    for (const [i, formAt] of Array.from({ length: 480 }, (_, n) => [[n, blockAt], [n, otherAt]] as const).flat()) {
        const block = formAt(i % 24, Math.floor(i / 24));
        if (block === null) { lines.push(u16(sector), new Uint8Array([0, 0])); continue; }
        const { town = 0, isWater = false, kind = 1, isOwn = false, hasPictures = false, isBlue = false, happens = 0 } = block;
        const [cornersAt, facesAt] = [24 + 4 * 36, 24 + 4 * 36 + 32];
        const u = isBlue ? 20 : 4;
        const page = isOwn ? 0xa0 : 0x85;
        const face = (a: number, b: number, c: number): Uint8Array => join([a, b, c, isWater ? 1 : 0, u, 4], u16(250 << 6), [u, 4], u16(page), [u, 4], u16((happens << 14) | (kind << 2)));
        const square = join([4, 0], u16(2), u32(cornersAt, facesAt), new Uint8Array(24));
        const ground = padded(join([4, hasPictures ? 1 : 0, town, 0], u32(SECTOR), u32(...[0, 1, 2, 3].map(n => 24 + 36 * n)), square, square, square, square,
            u16(0, 0, 0, 0, 8192, 0, 0, 0, 8192, 0, -8192, 0, 0, 0, -8192, 0), face(0, 1, 2), face(0, 2, 3)), SECTOR);
        const pictures = hasPictures ? padded(pack(pictureBytes(0, 0)), SECTOR) : new Uint8Array(0);
        const line = join(u16(sector), [ground.length / SECTOR, pictures.length / SECTOR]);
        lines.push(line);
        blocks.push(ground, pictures);
        sector += (ground.length + pictures.length) / SECTOR;
    }
    return join(padded(join(u16(24, 20), ...lines), 4 * SECTOR), ...blocks);
}
export const sharedBytes = (id = 1081): Uint8Array => boxOf([[0, [[id, pack(pictureBytes())]]]]);

/** The world's files as the first three discs number them, or as the last does. */
export const worldFiles = (blockAt: Parameters<typeof worldBytes>[0], isLastDisc = false, otherAt = blockAt): Parameters<typeof discOf>[0] => ({
    [FF9_FOLDER.shared]: [isLastDisc ? [10006, sharedBytes(1084)] : [10002, sharedBytes()]],
    [FF9_FOLDER.ground]: [[isLastDisc ? 1024 : 1021, worldBytes(blockAt, otherAt)]],
});
