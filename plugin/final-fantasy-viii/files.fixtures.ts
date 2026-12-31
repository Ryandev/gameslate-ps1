import { join, u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import type { Ff8Disc } from './archive.js';
import { OP, type Ff8ThingKind } from './script.js';

/* Made-up files in the layouts the README names: none of the game's data is here. */
const SECTOR = 2048;
const [FIELD_PROGRAM, FIELDS_AT, NUMBERS_FROM] = [0x29000, 0x28900, 72];
const [WORLD_PROGRAM, WORLD_FILES_AT, CHANGES_AT] = [0x2e000, 0x2cca4, 0x2d9a0];
const [FIGHTS_AT, ENEMIES_AT] = [0x499b4, 0x49eec];
const [BOOT, DRAW_POINTS_AT, PLACE_NAMES_AT] = [0x47000, 0x46c4a, 0x93b8];

/** Packed as the game's files are, with nothing said twice. */
export function packed(bytes: Uint8Array): Uint8Array {
    const groups = Math.ceil(bytes.length / 8);
    const out = new Uint8Array(4 + groups + bytes.length);
    out.set(u32(groups + bytes.length));
    for (let i = 0; i < groups; i++) {
        out[4 + 9 * i] = 0xff;
        out.set(bytes.subarray(8 * i, 8 * i + 8), 5 + 9 * i);
    }
    return out;
}

export type Line = readonly [op: number, value?: number];
const wordOf = ([op, value = 0]: Line): number => (op > 0xff ? op : ((op << 24) | (value & 0xffffff)) >>> 0);
export const push = (...values: readonly number[]): Line[] => values.map(v => [OP.push, v]);
export const END: Line = [OP.end, 8];
export interface MadeUpThing {
    readonly kind: Ff8ThingKind;
    readonly scripts: readonly (readonly Line[])[];
}

const KINDS = ['line', 'door', 'background', 'other'] as const;
export function scriptBytes(things: readonly MadeUpThing[]): Uint8Array {
    const ordered = KINDS.flatMap(kind => things.filter(t => t.kind === kind));
    const count = (kind: Ff8ThingKind): number => things.filter(t => t.kind === kind).length;
    const scripts = ordered.flatMap(t => t.scripts);
    /* and where the last one ends */
    const starts = [...scripts, []].map((_, i) => scripts.slice(0, i).reduce((sum, s) => sum + s.length, 0));
    const entries = ordered.map((t, i) => (ordered.slice(0, i).reduce((sum, o) => sum + o.scripts.length, 0) << 7) | (t.scripts.length - 1));
    const scriptsAt = 8 + 2 * entries.length;
    const codeAt = (scriptsAt + 2 * starts.length + 3) & ~3;
    const head = join([count('door'), count('line'), count('background'), count('other')], u16(scriptsAt, codeAt), u16(...entries), u16(...starts));
    return join(head, new Uint8Array(codeAt - head.length), u32(...scripts.flat().map(wordOf)));
}

export interface MadeUpTile {
    readonly x: number;
    readonly y: number;
    readonly depth?: number;
    /** Which of the picture's squares it is cut from: 0 red, 1 blue, 2 a green that mixes, 3 nothing. */
    readonly square?: number;
    readonly layer?: number;
    readonly blend?: number;
    readonly part?: number;
    readonly state?: number;
}
export const tileBytes = (tiles: readonly MadeUpTile[]): Uint8Array =>
    join(...tiles.map(({ x, y, depth = 100, square = 0, layer = 0, blend = 4, part = 255, state = 0 }) => join(u16(x, y, depth, 0x10 | (1 << 7), 232 << 6), [16 * square, 0, layer << 1, blend, part, state])), u16(0x7fff));

/** Four squares of 16 by 16 beside each other, in 256 colours. */
export function pixelBytes(): Uint8Array {
    const [table, width] = [12, 832];
    const pixels = table + 2 * 24 * 256;
    const out = new Uint8Array(pixels + 2 * width * 256);
    out.set(u16(0, 0x001f, 0x7c00, 0x83e0), table);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 48; x++) out[pixels + 2 * width * y + x] = 1 + (x >> 4);
    return out;
}

/** (x, y, height), the game's own order. */
export type Corner = readonly [number, number, number];
export interface MadeUpField {
    readonly code?: string;
    readonly ground?: readonly (readonly [Corner, Corner, Corner])[];
    readonly gateways?: readonly { readonly line: readonly [Corner, Corner]; readonly to: number }[];
    readonly tiles?: readonly MadeUpTile[];
    readonly things?: readonly MadeUpThing[];
    /** The fights that come by chance here. */
    readonly fights?: readonly number[];
    /** The number of the place's name its script gives. */
    readonly place?: number;
}
/** 32 by 32 pixels about the middle. */
export const SQUARE: readonly MadeUpTile[] = [-16, 0].flatMap(y => [-16, 0].map(x => ({ x, y })));
const corner = (x: 1 | -1, y: 1 | -1): [number, number, number] => [60 * x, 60 * y, 0];
const FLOOR: NonNullable<MadeUpField['ground']> = [[corner(-1, -1), corner(1, -1), corner(1, 1)], [corner(-1, -1), corner(1, 1), corner(-1, 1)]];

/** Seen from 1000 straight up with north at the top, so 2 units are a pixel. */
const CAMERA = join(u16(4096, 0, 0, 0, -4096, 0, 0, 0, -4096), u16(0), u32(0, 0, 1000), u32(0), u16(500, 0));

export function fieldBytes({ code = 'xx1', ground = FLOOR, gateways = [], tiles = SQUARE, things = [], fights = [], place }: MadeUpField): Uint8Array {
    const info = new Uint8Array(0x64 + 12 * 32);
    info.set(Array.from(code, c => c.charCodeAt(0)));
    info.set(u16(-16, 16, 16, -16), 0x14);
    for (let i = 0; i < 12; i++) {
        const way = gateways[i];
        info.set(way ? join(u16(...way.line[0], ...way.line[1]), new Uint8Array(6), u16(way.to)) : join(new Uint8Array(0x12), u16(0x7fff)), 0x64 + 32 * i);
    }
    const naming: MadeUpThing[] = place === undefined ? [] : [{ kind: 'other', scripts: [[...push(place), [OP.setPlace], END]] }];
    const none = new Uint8Array(0);
    const parts = [info, CAMERA, join(u32(ground.length), ...ground.flatMap(t => t.map(c => u16(...c, 0)))), tileBytes(tiles), none, new Uint8Array(4).fill(fights.length > 0 ? 12 : 0), u16(...[0, 1, 2, 3].map(i => fights[i % fights.length] ?? 0)), none, none, none, scriptBytes([...things, ...naming]), new Uint8Array(SECTOR)];
    const starts = parts.map((_, i) => 0x800e1000 + 48 + parts.slice(0, i).reduce((sum, p) => sum + p.length, 0));
    return join(u32(...starts), ...parts);
}

const LETTERS = (text: string): number[] => Array.from(text, c => {
    const code = c.charCodeAt(0);
    if (c >= 'A' && c <= 'Z') return code - 0x41 + 0x45;
    if (c >= 'a' && c <= 'z') return code - 0x61 + 0x5f;
    return c === '-' ? 0x32 : 0x20;
});
/** A word of the disc's own list, by its number, may stand in a text. */
export type Text = readonly (string | number)[];
export function wordList(texts: readonly Text[]): Uint8Array {
    const written = texts.map(t => [...t.flatMap(p => (typeof p === 'number' ? [0x0e, 0x20 + p] : LETTERS(p))), 0]);
    const from = 2 + 2 * texts.length;
    return join(u16(texts.length, ...written.map((_, i) => from + written.slice(0, i).reduce((sum, w) => sum + w.length, 0))), written.flat());
}

/** One face, a triangle over the north-west half of its block, in each of the 16 blocks. */
export function pieceBytes({ kind = 0, picture = 0, from = 0 }: { readonly kind?: number; readonly picture?: number; readonly from?: number } = {}): Uint8Array {
    const face = join([0, 1, 2, 0, 0, 0], [0, 0, 8, 0, 0, 8], [picture, kind, from, 0]);
    const block = join([1, 3, 0, 0], face, u16(0, -5, 0, 0), u16(2048, -5, 0, 0), u16(0, -5, -2048, 0));
    const out = new Uint8Array(0x9000);
    out.set(u32(0, ...Array.from({ length: 16 }, (_, i) => 68 + i * block.length)));
    for (let i = 0; i < 16; i++) out.set(block, 68 + i * block.length);
    return out;
}

export interface MadeUpFoe {
    readonly name: string;
    readonly health?: readonly [number, number, number, number];
    readonly isHpHidden?: boolean;
    readonly draws?: readonly number[];
    readonly mugs?: readonly number[];
    readonly drops?: readonly number[];
    /** The byte each element has, by its number: 80 is as usual. */
    readonly elements?: Readonly<Record<number, number>>;
    /** As the file has them: 200 and more never take. */
    readonly ills?: Readonly<Record<number, number>>;
    readonly isUndead?: boolean;
}
/** An enemy's file: seven parts, the last what it is. */
export function foeBytes({ name, health = [1, 2, 3, 4], isHpHidden = false, draws = [], mugs = [], drops = [], elements = {}, ills = {}, isUndead = false }: MadeUpFoe): Uint8Array {
    const info = new Uint8Array(380);
    info.set(LETTERS(name));
    info.set(health, 24);
    info[247] = isHpHidden ? 0x10 : 0;
    for (const [at, things] of [[260, draws], [284, mugs], [308, drops]] as const) info.set(things.flatMap(n => [n, 1]), at);
    for (let i = 0; i < 8; i++) info[352 + i] = elements[i] ?? 80;
    for (let i = 0; i < 20; i++) info[360 + i] = ills[i] ?? 200;
    info[247] = (info[247] ?? 0) | (isUndead ? 1 : 0);
    const parts = 7;
    return join(u32(parts, ...Array.from({ length: parts }, () => 4 + 4 * parts)), info);
}

/** An 8-bit sheet whose every square of `width` by `height` is all of one colour, its own number. */
export function sheetBytes(sheetWidth: number, sheetHeight: number, width: number, height: number): Uint8Array {
    const colours = u16(...Array.from({ length: 256 }, (_, i) => 0x8000 | i));
    const pixels = Uint8Array.from({ length: sheetWidth * sheetHeight }, (_, i) => Math.floor((i % sheetWidth) / width) + Math.floor(Math.floor(i / sheetWidth) / height) * Math.floor(sheetWidth / width));
    return join(u32(0x10, 9, 12 + colours.length), u16(0, 0, 256, 1), colours, u32(12 + pixels.length), u16(0, 0, sheetWidth / 2, sheetHeight), pixels);
}
/** The menu's pictures: two sheets of faces, then ten of cards. */
export function menuPictureBytes(): Uint8Array {
    const out = new Uint8Array(0xb8000 + 10 * 0xc800);
    for (const at of [0x13000, 0x19800]) out.set(sheetBytes(256, 96, 32, 48), at);
    for (let i = 0; i < 10; i++) out.set(sheetBytes(256, 192, 64, 64), 0xb8000 + i * 0xc800);
    return out;
}

export interface MadeUpWorld {
    readonly pieceAt?: (piece: number) => Uint8Array;
    readonly landings?: readonly (readonly [x: number, z: number])[];
    /** The field each way in goes to, by the way's number. */
    readonly entrances?: Readonly<Record<number, number>>;
    /** What comes by chance in each country, by its number; and later on in Esthar. */
    readonly fights?: Readonly<Record<number, readonly number[]>>;
    readonly laterFights?: readonly number[];
}
const CHANGED_AT = [[33, 34], [40, 40], [50, 50], [60, 60], [70, 70], [80, 80], [90, 90]] as const;
/** Where the made-up story changes the ground, and the pieces there until then. */
export const CHANGED = { place: 33, before: 768 } as const;

const eight = (fights: readonly number[]): Uint8Array => u16(...Array.from({ length: 8 }, (_, i) => fights[i % fights.length] ?? 0));
function worldFiles({ landings = [], fights = {}, laterFights = [] }: MadeUpWorld): { land: Uint8Array; rest: Uint8Array } {
    const land = new Uint8Array(20 * 0x12800);
    /* all of picture 0 is its first colour, all of picture 16 the first of its own */
    land.set(u16(0x03e0), 20);
    land.set(u16(0x001f), 0x12800 + 20);
    const empty = u32(0);
    const countries = Object.entries(fights);
    /* Esthar's rows are the only ones the later list is asked for, 80 rows on */
    const rowOf = (country: string, i: number): number => (Number(country) === 10 ? 80 : i);
    const rows = Array.from({ length: 81 }, (_, row) => eight(countries.find(([country], i) => rowOf(country, i) === row)?.[1] ?? [0]));
    const section = (n: number): Uint8Array => {
        if (n === 0) return join(u32(4 * countries.length), ...countries.map(([country], i) => join([Number(country), 0], u16(rowOf(country, i)))));
        if (n === 3) return join(...rows);
        return n === 5 ? eight(laterFights) : placed(n);
    };
    const placed = (n: number): Uint8Array => (n === 8 ? join(...landings.map(([x, z]) => join(u32(x, z), u16(-7, 0)))) : empty);
    const sections = Array.from({ length: 48 }, (_, n) => section(n));
    const starts = [...sections, empty].map((_, i) => 196 + sections.slice(0, i).reduce((sum, s) => sum + s.length, 0));
    return { land, rest: join(u32(...starts), ...sections) };
}

export interface MadeUpDisc {
    readonly fields: Readonly<Record<number, MadeUpField>>;
    readonly names?: readonly Text[];
    readonly words?: readonly Text[];
    /** By the draw point's number, the byte the boot program has for it. */
    readonly spells?: Readonly<Record<number, number>>;
    readonly world?: MadeUpWorld;
    /** The enemies by their number, and who is in each fight, by the fight's. */
    readonly foes?: readonly MadeUpFoe[];
    readonly fights?: Readonly<Record<number, readonly number[]>>;
    /** Who comes into a fight later, after those it begins with. */
    readonly joining?: Readonly<Record<number, readonly number[]>>;
    readonly menuPictures?: Uint8Array;
    /** What each shop sells, by its number: things by their number, below 0 for one only Familiar shows. */
    readonly shops?: Readonly<Record<number, readonly number[]>>;
}

/** A disc's one big file, listed as the game lists it. The first field on it is number 72, which is nobody's place. */
const SHOP_LIST = { at: 0x4970, bytes: 32, count: 20 } as const;
function shopList(shops: Readonly<Record<number, readonly number[]>>): Uint8Array {
    const file = new Uint8Array(SHOP_LIST.at + SHOP_LIST.bytes * SHOP_LIST.count);
    for (const [shop, wares] of Object.entries(shops)) wares.forEach((ware, i) => file.set([Math.abs(ware), ware < 0 ? 0 : 0xff], SHOP_LIST.at + SHOP_LIST.bytes * Number(shop) + 2 * i));
    return file;
}

export function discOf({ fields, names = [['Nowhere']], words = [['Town']], spells = {}, world = {}, foes = [], fights = {}, joining = {}, menuPictures = new Uint8Array(4), shops = {} }: MadeUpDisc): Ff8Disc {
    const files: { readonly lba: number; readonly bytes: Uint8Array }[] = [];
    let next = 200;
    const lay = (bytes: Uint8Array): { lba: number; size: number } => {
        const lba = next;
        files.push({ lba, bytes });
        next += Math.max(1, Math.ceil(bytes.length / SECTOR));
        return { lba, size: bytes.length };
    };
    const row = ({ lba, size }: { lba: number; size: number }): Uint8Array => u32(lba, size);

    const pixels = packed(pixelBytes());
    const numbers = [NUMBERS_FROM, ...Object.keys(fields).map(Number)];
    const rows = numbers.map(n => join(...[pixels, packed(fieldBytes(fields[n] ?? {})), new Uint8Array(SECTOR)].map(f => row(lay(f)))));
    const fieldProgram = new Uint8Array(FIELD_PROGRAM);
    const byNumber = new Uint16Array(1024);
    numbers.forEach((n, i) => { byNumber[n - NUMBERS_FROM] = i; });
    fieldProgram.set(join(...rows, u16(...byNumber.subarray(0, Math.max(...numbers) - NUMBERS_FROM + 1))), FIELDS_AT);

    const GROUND = 1_000_000;
    const { land, rest } = worldFiles(world);
    const worldProgram = new Uint8Array(WORLD_PROGRAM);
    worldProgram.set(join(u32(GROUND, 835 * 0x9000), u32(0, 0), row(lay(land)), u32(0, 0), row(lay(rest))), WORLD_FILES_AT);
    worldProgram.set(join(...CHANGED_AT.map(([a, b]) => u16(a, b)), ...[CHANGED.place, 34, 40, 50, 60, 70, 80, 90].map((place, i) => u16(place, CHANGED.before + i, 0))), CHANGES_AT);

    const menu = new Uint8Array(PLACE_NAMES_AT + 4096);
    menu.set(wordList(names), PLACE_NAMES_AT);
    const entrances = new Uint8Array(72 * 24);
    for (const [way, field] of Object.entries(world.entrances ?? {})) entrances.set(u16(field), 24 * Number(way) + 6);
    const allFights = new Uint8Array(1024 * 128);
    for (const [fight, enemies] of Object.entries(fights)) allFights.set(join([0, 0, 0, 0, 0, 0, 0, (0xff00 >> enemies.length) & 0xff], new Uint8Array(0x30), [...enemies, ...(joining[Number(fight)] ?? [])].map(n => n + 0x10)), 128 * Number(fight));
    const battle = new Uint8Array(ENEMIES_AT + 8 * foes.length);
    battle.set(row(lay(allFights)), FIGHTS_AT);
    foes.forEach((foe, i) => { battle.set(row(lay(foeBytes(foe))), ENEMIES_AT + 8 * i); });
    const list = new Uint8Array(SECTOR);
    const listed: readonly (readonly [at: number, bytes: Uint8Array])[] = [[0x10, packed(fieldProgram)], [0x18, entrances], [0x20, menu], [0x48, shopList(shops)], [0xa8, menuPictures], [0xc8, battle], [0xd0, packed(worldProgram)], [0x418, wordList(words)]];
    for (const [at, bytes] of listed) list.set(row(lay(bytes)), at);

    const boot = new Uint8Array(BOOT);
    for (const [n, byte] of Object.entries(spells)) boot[DRAW_POINTS_AT + Number(n)] = byte;
    const pieceAt = world.pieceAt ?? (() => pieceBytes());
    return {
        listDir: () => [{ name: 'FF8DISC1.IMG', lba: 100, size: SECTOR, isDirectory: false }],
        readRange: (lba, size) => {
            if (lba >= GROUND) return pieceAt(((lba - GROUND) * SECTOR) / 0x9000).subarray(0, size);
            if (lba === 100) return list.subarray(0, size);
            const out = new Uint8Array(size);
            const file = files.find(f => f.lba === lba);
            if (!file) throw new Error(`no made-up file at ${lba}`);
            out.set(file.bytes.subarray(0, size));
            return out;
        },
        exe: { bytes: boot },
    };
}

/* What things in a field do, as its scripts write it. */
export const stands = (x: number, y: number, triangle = 0): Line[] => [...push(x, y, 0), [OP.set3, triangle]];
export const watches = (a: Corner, b: Corner): Line[] => [...push(...a, ...b), [OP.setLine]];
export const leaves = (field: number): Line[] => [...push(field, 0, 0, 0), [OP.mapJump, 0], END];
export const leavesForWorld = (landing: number, ride: number): Line[] => [...push(landing, ride, 0), [OP.worldJump], END];
export const gives = (item: number, variable: number, bit: number): Line[] => [[OP.pushByte, variable], ...push(bit), [OP.calculate, 13], [OP.popByte, variable], ...push(1, item), [OP.addItem], END];
