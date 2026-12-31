import zlib from 'node:zlib';
import type { IsoDirEntry, PsxDisc } from '../psx-iso.js';
import { OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';
import { FF7_FIELDS, type FieldPoint } from './field-file.js';

/* Made-up field files in the documented layouts: none of the game's data is here. */

export function join(...parts: readonly ArrayLike<number>[]): Uint8Array {
    return Uint8Array.from(parts.flatMap(p => Array.from(p)));
}
export const u16 = (...values: readonly number[]): Uint8Array => {
    const out = new DataView(new ArrayBuffer(2 * values.length));
    values.forEach((v, i) => out.setUint16(2 * i, v & 0xffff, true));
    return new Uint8Array(out.buffer);
};
export const u32 = (...values: readonly number[]): Uint8Array => {
    const out = new DataView(new ArrayBuffer(4 * values.length));
    values.forEach((v, i) => out.setUint32(4 * i, v >>> 0, true));
    return new Uint8Array(out.buffer);
};

/** Packs with plain bytes alone. */
export function packLzs(bytes: Uint8Array): Uint8Array {
    const groups: number[] = [];
    for (let i = 0; i < bytes.length; i += 8) groups.push(0xff, ...bytes.subarray(i, i + 8));
    return join(u32(groups.length), groups);
}

/** Looks down and forwards, tilted 3-4-5: the ground's far side is up the picture. */
export const TILTED = { rows: [[4096, 0, 0], [0, 2458, -3277], [0, 3277, 2458]], move: [10, 20, 1000], zoom: 500 } as const;

export function cameraBytes(rows: readonly (readonly number[])[] = TILTED.rows, zoom: number = TILTED.zoom): Uint8Array {
    return join(u16(...rows.flat(), rows[2]?.[2] ?? 0), u32(...TILTED.move, 0), u16(zoom, 0));
}

/** A square of ground 200 a side, its far half 40 up, in two triangles. */
export const SQUARE: readonly (readonly [FieldPoint, FieldPoint, FieldPoint])[] = [
    [[0, 0, 0], [200, 0, 0], [200, 200, 40]],
    [[0, 0, 0], [200, 200, 40], [0, 200, 40]],
];

export function floorBytes(triangles = SQUARE, across: readonly number[] = [-1, -1, 1, 0, -1, -1]): Uint8Array {
    return join(u32(triangles.length), u16(...triangles.flatMap(t => t.flatMap(([x, y, z]) => [x, y, z, 0]))), u16(...across));
}

export function triggerBytes(exits: readonly { slot: number; line: readonly number[]; toField: number }[], name = 'made_up'): Uint8Array {
    const out = new Uint8Array(SIZES.FieldTriggers);
    out.set([...name].map(c => c.charCodeAt(0)));
    /* a place that isn't used still has a line in it */
    for (let slot = 0; slot < 12; slot++) {
        const at = OFFSETS['FieldTriggers.gateways'] + slot * SIZES.FieldGateway;
        out.set(u16(1, 2, 3, 4, 5, 6), at);
        out.set(u16(0x7fff), at + OFFSETS['FieldGateway.fieldMapId']);
    }
    for (const { slot, line, toField } of exits) {
        const at = OFFSETS['FieldTriggers.gateways'] + slot * SIZES.FieldGateway;
        out.set(u16(...line), at);
        out.set(u16(toField), at + OFFSETS['FieldGateway.fieldMapId']);
    }
    return out;
}

const PAGE_8BIT = 1 << 7;
/** x page 5 on the lower half, 8 bits a pixel. */
export const LOWER_PAGE = PAGE_8BIT | (1 << 4) | 5;
export const UPPER_PAGE = PAGE_8BIT | 5;

export interface MadeTile { x: number; y: number; u: number; v: number; table: number; page?: number; group?: number; parameter?: number; choice?: number }

const tileHead = (t: MadeTile): Uint8Array => join(u16(t.x, t.y), [t.u, t.v], u16(t.table << 6));

/** What a made-up field's lists hold beside its ground: `runs` takes the place of all four. */
export interface MadeLayers { readonly standing?: readonly MadeTile[]; readonly sky?: readonly MadeTile[]; readonly runs?: Uint8Array }

/** The ground in two runs, a texture page after each; then what stands in front, and the sky. */
export function tileBytes(ground: readonly MadeTile[], { standing = [], sky = [], runs }: MadeLayers = {}): Uint8Array {
    const ends = u16(0x7fff);
    const forGround = join(u16(8, 0, 1), u16(0x7ffe, 0, 0), u16(24, 1, ground.length - 1), u16(0x7ffe, 1, 0), ends);
    const forStanding = join(u16(8, ground.length, standing.length), ends);
    const forSky = sky.length > 0 ? join(u16(8, ground.length + standing.length, sky.length), u16(0x7ffe, 0, 0), ends) : ends;
    const list = runs ? join(runs, ends, ends, ends) : join(forGround, forStanding, forSky, ends);
    const layer1 = join(...ground.map(tileHead));
    const pages = u16(LOWER_PAGE, UPPER_PAGE);
    const layer2 = join(...standing.map(t => join(tileHead(t), u16(t.page ?? LOWER_PAGE, 0x1000 | (t.group ?? 1)), [t.parameter ?? 0, t.choice ?? 0])));
    const layer3 = join(...sky.map(t => join(tileHead(t), [t.parameter ?? 0, 0])));
    const starts = [list, layer1, pages, layer2].reduce<number[]>((all, part) => [...all, (all.at(-1) ?? 0) + part.length], [16]);
    return join(u32(...starts.slice(1)), list, layer1, pages, layer2, layer3);
}

/** Two colour tables; pixels on page 5 in both halves, each byte its own column + 1, the upper's 100 more. */
export function mimBytes(): Uint8Array {
    const tables = u16(...Array.from({ length: 512 }, (_, i) => (i % 256 === 0 ? 0 : i < 256 ? i % 256 : 0x7c00 | (i % 256 & 31))));
    const block = (y: number, add: number): Uint8Array =>
        join(u32(12 + 2 * 16 * 16), u16(5 * 64, y, 16, 16), Array.from({ length: 2 * 16 * 16 }, (_, i) => (i % 32) + add));
    return join(u32(12 + 2 * 512), u16(0, 480, 256, 2), tables, block(256, 0), block(0, 100));
}

export const GROUND: readonly MadeTile[] = [
    { x: -32, y: -16, u: 0, v: 0, table: 0 },
    { x: -16, y: -16, u: 16, v: 0, table: 0 },
    { x: 0, y: 0, u: 0, v: 0, table: 1 },
];

/** The game's letters for plain text. */
export const letters = (text: string): number[] => [...[...text].map(c => c.charCodeAt(0) - 0x20), 0xff];

/** People, each by their own first scripts, the rest a lone return; then the field's texts. */
export function peopleBytes(people: readonly (readonly ArrayLike<number>[])[], texts: readonly ArrayLike<number>[] = [], names: readonly string[] = []): Uint8Array {
    const code = 32 + people.length * (8 + 64) + 4;
    const scripts = people.flatMap(own => Array.from({ length: 32 }, (_, i) => join(own[i] ?? [], [0])));
    let at = code;
    const starts = scripts.map(script => (at += script.length) - script.length);
    const offsets = texts.map((_, i) => 2 + 2 * texts.length + texts.slice(0, i).reduce((n, t) => n + t.length, 0));
    const head = join(u16(0x0502), [people.length, 0], u16(at, 1, 512), new Uint8Array(22));
    const called = people.flatMap((_, i) => [...(names[i] ?? '').padEnd(8, '\0')].map(c => c.charCodeAt(0)));
    return join(head, called, new Uint8Array(4), u16(...starts), ...scripts, u16(texts.length, ...offsets), ...texts);
}

/** One person whose first script is `orders`. */
export const scriptBytes = (orders: ArrayLike<number> = [0x43, 1], texts: readonly ArrayLike<number>[] = [letters('Not this'), letters('Made Up Town')]): Uint8Array =>
    peopleBytes([[orders]], texts);

export const SECTIONS = 7;
export function datBytes(parts: Partial<Record<'script' | 'floor' | 'tiles' | 'camera' | 'triggers', Uint8Array>> = {}): Uint8Array {
    const sections = [
        parts.script ?? scriptBytes(),
        parts.floor ?? floorBytes(),
        parts.tiles ?? tileBytes(GROUND),
        parts.camera ?? cameraBytes(),
        parts.triggers ?? triggerBytes([{ slot: 3, line: [0, 200, 40, 100, 200, 40], toField: 77 }]),
        new Uint8Array(4),
        new Uint8Array(4),
    ];
    /* the pointers are the console's own addresses */
    let at = 0x80115000;
    const pointers = sections.map(s => (at += s.length) - s.length);
    return join(u32(...pointers), ...sections);
}

/** A field's file as a disc holds a real place's: over a sector long. */
export const onDisc = (bytes: Uint8Array): Uint8Array => join(packLzs(bytes), new Uint8Array(2048));

/** The packed field program, its table naming the two files of field number `field`. */
export function fieldProgramBytes(field: number, floor: { lba: number; size: number }, pixels: { lba: number; size: number }): Uint8Array {
    const start = SYMBOLS.g_FieldFileInfo - 0x800a0000;
    const table = new Uint8Array(start + FF7_FIELDS * 24);
    table.set(u32(floor.lba, floor.size, pixels.lba, pixels.size, 503, 9), start + field * 24);
    return join(u32(table.length, 0), zlib.gzipSync(table));
}

/** A disc with a field program and the files of one field, number `field`. */
export function madeDisc(field: number, parts: Parameters<typeof datBytes>[0] = {}): Pick<PsxDisc, 'findFile' | 'listDir' | 'readRange'> {
    const contents = { 'MADE_UP.DAT': onDisc(datBytes(parts)), 'MADE_UP.MIM': onDisc(mimBytes()) };
    const program = fieldProgramBytes(field, { lba: 501, size: contents['MADE_UP.DAT'].length }, { lba: 502, size: contents['MADE_UP.MIM'].length });
    const files: Record<string, Uint8Array> = { 'FIELD.BIN': program, ...contents };
    const entries: IsoDirEntry[] = Object.entries(files).map(([name, bytes], i) => ({ name, lba: 500 + i, size: bytes.length, isDirectory: false }));
    return {
        findFile: path => entries.find(e => `FIELD/${e.name}` === path) ?? null,
        listDir: path => (path === 'FIELD' ? entries : []),
        readRange: (lba, length) => (Object.values(files)[lba - 500] ?? new Uint8Array()).subarray(0, length),
    };
}
