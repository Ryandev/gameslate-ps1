/*
 * A made-up level in the engine's own format, small enough to say what is in it: a floor with a roof over part of it, a wall, water and
 * a portal. It can be made as the first game has it, or as the second. Nothing of it is from a game.
 */
export type MadeAs = 'first' | 'second';
const WORD = 4;
const words = (...list: number[]): Uint8Array => new Uint8Array(Uint32Array.from(list, n => n >>> 0).buffer);
export function joined(...parts: readonly Uint8Array[]): Uint8Array {
    const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        all.set(part, at);
        at += part.length;
    }
    return all;
}
/** A part with its own length before it, made up to whole words. */
const section = (...parts: readonly Uint8Array[]): Uint8Array => {
    const inside = joined(...parts);
    const padded = new Uint8Array(Math.ceil(inside.length / WORD) * WORD);
    padded.set(inside);
    return joined(words(padded.length + WORD), padded);
};
/** How many, where each is from the first word on, then each. A table may go before them. */
const listed = (records: readonly Uint8Array[], table: Uint8Array = new Uint8Array(0)): Uint8Array => {
    let at = table.length + WORD * (1 + records.length);
    const places = records.map(record => {
        const here = at;
        at += record.length;
        return here;
    });
    return section(table, words(records.length, ...places), ...records);
};

export type Corner = readonly [x: number, y: number, z: number];
export interface MadeFace {
    /** Round the face, with the clock from the side it is seen from; three for a triangle. */
    readonly corners: readonly Corner[];
    readonly colour?: number;
    /** -1 for none. */
    readonly picture?: number;
    readonly turn?: number;
    readonly flags?: number;
    readonly isSeeThrough?: boolean;
}
const STEP = 16;

/** In the second game a piece counts its heights by two steps, or a low one by a quarter of one. */
const heightStep = (as: MadeAs, isFine: boolean): number => (as === 'first' ? STEP : isFine ? STEP / 4 : 2 * STEP);
/** One piece, its place at nought. */
function piece(faces: readonly MadeFace[], as: MadeAs, isFine: boolean): Uint8Array {
    const corners = faces.flatMap(face => face.corners);
    const colours = faces.map(face => face.colour ?? 0x808080);
    const packed = corners.map(([x, y, z]) => ((x / STEP) << 21) | ((y / STEP) << 10) | (z / heightStep(as, isFine)));
    let first = 0;
    const list = faces.map((face, i) => {
        const [a, b, c, d = c] = face.corners.map((_, k) => first + k);
        first += face.corners.length;
        const four = (p = 0, q = 0, r = 0, s = 0): number => (p << 24) | (q << 16) | (r << 8) | s;
        const picture = (face.picture ?? -1) < 0 ? 0xff : (face.picture ?? 0) | (face.isSeeThrough ? 0x80 : 0);
        if (as === 'second') {
            /* a triangle's last colour is nothing the game reads */
            const spare = face.corners.length === 3 ? 0xff : i;
            return words(four(a, b, c, d), four(i, i, i, spare), 0, Math.max(0, face.picture ?? 0) | (((face.flags ?? 0) >> 1) << 10) | ((face.turn ?? 0) << 12));
        }
        return words(four(a, b, c, d), four(i, i, i, i), picture | ((face.turn ?? 0) << 8), face.flags ?? 0);
    });
    const far = colours.map(() => 0x010203);
    return joined(words(0, isFine ? 0x1000 : 0, 0, 0, 0), Uint8Array.of(corners.length, colours.length, faces.length, 0), words(0), words(...packed, ...colours, ...far), ...list);
}

export interface MadeGround {
    readonly corners: readonly [Corner, Corner, Corner];
    readonly isWater?: boolean;
}
/** A triangle as the game packs it: from its lowest corner. */
function triangle({ corners }: MadeGround): Uint8Array {
    const [a, b, c] = corners.map(corner => corner.map(n => n / STEP));
    const axis = (k: number): number => {
        const [first = 0, second = 0, third = 0] = [a?.[k], b?.[k], c?.[k]];
        return k === 2 ? first | ((second - first) << 16) | ((third - first) << 24) : first | (((second - first) & 0x1ff) << 14) | ((third - first) << 23);
    };
    return words(axis(0), axis(1), axis(2));
}

function collision(ground: readonly MadeGround[], as: MadeAs): Uint8Array {
    /* those with a mark come first */
    const inOrder = [...ground.filter(g => g.isWater), ...ground.filter(g => !g.isWater)];
    const coded = ground.filter(g => g.isWater).length;
    const start = 7 * WORD;
    const end = start + 12 * inOrder.length;
    return section(words(0, coded, start, start, start, as === 'first' ? end : start, end), ...inOrder.map(triangle), new Uint8Array(coded));
}

export interface MadePortal {
    readonly level: number;
    readonly corners: readonly Corner[];
}
const portal = ({ level, corners }: MadePortal): Uint8Array => joined(words(0, corners.length, 0, 0, 0, 0, 0, level), words(...corners.flat()), words(0, 0, 0, 0, 0), section(words(0)));
/** Five corners, what is seen through it, and the level at the end. */
const listedPortal = ({ level, corners }: MadePortal): Uint8Array => {
    const five = Array.from({ length: 5 }, (_, i): Corner => corners[i] ?? corners[0] ?? [0, 0, 0]);
    return joined(words(...five.flat()), words(0, level << 16));
};

export interface MadeWorld {
    readonly faces: readonly MadeFace[];
    readonly ground: readonly MadeGround[];
    readonly portals?: readonly MadePortal[];
    /** Of one picture: the way each of its four quarters lies, and all in one place. */
    readonly laid?: readonly number[];
    /** Its picture is seen through (which the second game says of the picture), and added to what is behind it. */
    readonly isMixed?: boolean;
    readonly isAdded?: boolean;
    /** Its heights are counted finely. */
    readonly isFine?: boolean;
}
export const PICTURE_PAGE = 8;
/** One picture of 16 colours, its colours in the row under the first page. */
function pictures({ laid = [], isMixed = false, isAdded = false }: MadeWorld, as: MadeAs): Uint8Array {
    const clut = (256 << 6) | 32;
    const record = (way: number, flags = 0): Uint8Array => words((clut << 16) | 0, ((PICTURE_PAGE | (isAdded ? 0x20 : 0) | flags | (way << 12)) << 16) | 0);
    const quarters = [0, 1, 2, 3].map(i => record(laid[i] ?? 0));
    if (as === 'second') return section(words(1), record(0, isMixed ? 0x8000 : 0), new Uint8Array(8), ...quarters);
    return section(words(1), new Uint8Array(0x10), record(0), ...quarters, new Uint8Array(16 * 8));
}

export function madeWorld(level: MadeWorld, as: MadeAs = 'first'): Uint8Array {
    const { faces, ground, portals = [], isFine = false } = level;
    const [own, special, floor, sky] = [piece(faces, as, isFine), listed([Uint8Array.of(0, 0, 0, 0)]), collision(ground, as), section(words(0, 0))];
    if (as === 'first') return joined(pictures(level, as), listed([own]), section(words(0)), special, floor, sky, words(portals.length), ...portals.map(portal));
    const nothing = section(words(0));
    return joined(pictures(level, as), listed([own], words(2 * WORD, 0)), nothing, nothing, special, nothing, words(0, 0, 0), floor, sky, words(0, portals.length), ...portals.map(listedPortal));
}

/** The right half of the picture memory: a picture whose top left dot is red, its top right green, its bottom left blue, and the rest grey. */
export function madePictures(isMixed = false): Uint8Array {
    const memory = new Uint16Array(512 * 512);
    memory.set([0, 31, 31 << 5, 31 << 10, (16 << 10) | (16 << 5) | 16].map(colour => (isMixed && colour !== 0 ? colour | 0x8000 : colour)), 256 * 512);
    const put = (x: number, y: number, colour: number): void => {
        const at = y * 512 + (x >> 2);
        memory[at] = (memory[at] ?? 0) | (colour << (4 * (x & 3)));
    };
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) put(x, y, x === 0 && y === 0 ? 1 : x === 31 && y === 0 ? 2 : x === 0 && y === 31 ? 3 : 4);
    return new Uint8Array(memory.buffer);
}

export interface MadeThing {
    readonly type: number;
    readonly at: Corner;
    readonly drops?: number;
    /** The words of what the file says of it further, or the first alone. */
    readonly by?: number | readonly number[];
    /** In the second game: whether it is kept in mind once taken, what a gem is worth, and what someone says. */
    readonly kept?: number;
    readonly worth?: number;
    readonly says?: MadeTalk;
}
export interface MadeTalk {
    readonly name: string;
    /** The orders each page begins with. */
    readonly pages: readonly (readonly number[])[];
}
const text = (letters: string): Uint8Array => Uint8Array.from(letters, letter => letter.charCodeAt(0));
/** His name and pages after a head of words that says where each is. */
function talk({ name, pages }: MadeTalk, from: number): Uint8Array {
    const head = WORD * (4 + pages.length);
    const named = joined(text(name), new Uint8Array(WORD - (name.length % WORD)));
    const bodies = pages.map(orders => joined(Uint8Array.of(orders.length + 1, ...orders), text('Hello'), new Uint8Array(WORD - ((orders.length + 6) % WORD))));
    let at = from + head + named.length;
    const places = bodies.map(body => {
        const here = at;
        at += body.length;
        return here;
    });
    return joined(words((pages.length - 1) << 24, 0, 0, from + head, ...places), named, ...bodies);
}
/** What goes before the list of things, and how many sections are before it. */
const THINGS_HEAD = { first: { words: 34, sections: 7 }, second: { words: 11, sections: 8 } } as const;
export function madeThings(start: Corner, things: readonly MadeThing[], as: MadeAs = 'first'): Uint8Array {
    const { words: count, sections } = THINGS_HEAD[as];
    const head = joined(words(...start), new Uint8Array(WORD * (count - 3)), ...Array.from({ length: sections }, () => section(words(0))));
    /* what each is told by follows all of them */
    let told = head.length + 2 * WORD + 0x58 * things.length;
    const more: Uint8Array[] = [];
    const records = things.map(({ type, at: [x, y, z], drops = 0xff, by = 0, kept = 0, worth = 0, says }) => {
        const record = new Uint8Array(0x58);
        const view = new DataView(record.buffer);
        [told, 0, 0, x, y, z].forEach((n, k) => { view.setInt32(WORD * k, n, true); });
        view.setInt16(0x36, type, true);
        view.setUint8(0x3b, kept);
        if (as === 'second') view.setUint8(0x50, worth);
        else view.setUint8(0x53, drops);
        const own = says ? talk(says, told) : words(...(typeof by === 'number' ? [by] : by));
        more.push(own);
        told += own.length;
        return record;
    });
    return joined(head, words(told - head.length, things.length), ...records, ...more);
}

const SECTOR = 2048;
const sectors = (bytes: number): number => Math.ceil(bytes / SECTOR) * SECTOR;

/** The big file with one level in one of its slots. */
export function madeFile(slot: number, world: Uint8Array, things: Uint8Array): Uint8Array {
    const pictureBytes = 0x80000;
    const [worldAt, thingsAt] = [SECTOR + pictureBytes, SECTOR + pictureBytes + sectors(world.length)];
    const size = thingsAt + sectors(things.length);
    const file = new Uint8Array(SECTOR + size);
    const put = (at: number, ...list: number[]): void => file.set(words(...list), at);
    put(8 * slot, SECTOR, size);
    put(SECTOR, SECTOR, pictureBytes, worldAt, world.length, 0, 0, thingsAt, things.length);
    file.set(madePictures(), 2 * SECTOR);
    file.set(world, SECTOR + worldAt);
    file.set(things, SECTOR + thingsAt);
    return file;
}

const square = ([x, y, z]: Corner, side: number): readonly [Corner, Corner, Corner, Corner] => [[x, y, z], [x, y + side, z], [x + side, y + side, z], [x + side, y, z]];
/** Two triangles that hold him up, from above with the clock as the game has them. */
const floor = (at: Corner, side: number, isWater = false): MadeGround[] => {
    const [a, b, c, d] = square(at, side);
    return [{ corners: [a, b, c], isWater }, { corners: [a, c, d], isWater }];
};
/** A corner of the ground can be 255 steps from its first at most. */
const SIDE = 3072;
const GROUND = 3200;
/** A floor of three squares by two, the last over water, with a roof 3,200 over the middle one of the near row. */
export const MADE_LEVEL = { side: SIDE, ground: GROUND, roof: GROUND + 3200 } as const;
export function madeLevel(): MadeWorld {
    const at = (column: number, row: number, z = GROUND): Corner => [8192 + column * SIDE, 8192 + row * SIDE, z];
    const spots = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]] as const;
    return {
        faces: [
            ...spots.map(([c, r]) => ({ corners: square(at(c, r), SIDE), picture: 0 })),
            /* water, that is seen through */
            { corners: square(at(2, 1), SIDE), picture: 0, isSeeThrough: true, colour: 0x804020 },
            /* a roof: its top, and its underside that is seen from below */
            { corners: square(at(1, 0, MADE_LEVEL.roof), SIDE), colour: 0x2040c0 },
            { corners: [...square(at(1, 0, MADE_LEVEL.roof - 160), SIDE)].reverse(), colour: 0x111111 },
        ],
        ground: [...spots.flatMap(([c, r]) => floor(at(c, r), SIDE)), ...floor(at(2, 1), SIDE, true), ...floor(at(1, 0, MADE_LEVEL.roof), SIDE)],
        portals: [{ level: 12, corners: square(at(0, 1), 160) }],
    };
}
