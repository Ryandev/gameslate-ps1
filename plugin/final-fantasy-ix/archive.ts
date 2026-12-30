import { guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';

/*
 * The disc's one big file, FF9.IMG, and the boxes in it. A file is a box: a list of parts by kind, each part
 * a list of numbered things, and one kind of part holds whole boxes again (docs: README, "Where it's from").
 */
const SECTOR = 2048;
const ARCHIVE = 'FF9.IMG';
const MAGIC = 'FF9 ';
const FOLDERS_FROM = 16;
const FOLDER_BYTES = 16;
const FILE_BYTES = 8;
const NUMBERED_FILES = 2;
const BOX = 0xdb;

export const FF9_FOLDER = { programs: 0, shared: 1, texts: 2, worlds: 3, fields: 4, battles: 5, models: 7, ground: 12 } as const;
export const FF9_PART = { model: 0x02, motion: 0x03, pictures: 0x04, script: 0x05, text: 0x06, scene: 0x0a, ground: 0x0b, battle: 0x10, skins: 0x12, boxes: 0x1b, world: 0x1d } as const;

export interface Ff9File {
    readonly id: number;
    /** For a place, the number of its texts. */
    readonly texts: number;
    /** Where it starts, in sectors from the archive's own start, and how many it takes. */
    readonly sector: number;
    readonly sectors: number;
}

export type Ff9Disc = Pick<PsxDisc, 'findFile' | 'readRange'>;

export interface Ff9Archive {
    readonly filesIn: (folder: number) => readonly Ff9File[];
    readonly read: (file: Ff9File) => Uint8Array;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export function openFf9Archive(disc: Ff9Disc): Ff9Archive {
    const entry = disc.findFile(ARCHIVE);
    guardNotNull(entry, `no ${ARCHIVE} on this disc`);
    const read = (sector: number, bytes: number): Uint8Array => {
        guard(sector * SECTOR + bytes <= entry.size, `${ARCHIVE} ends before sector ${sector}`);
        return disc.readRange(entry.lba + sector, bytes);
    };
    const head = viewOf(read(0, SECTOR));
    guard(MAGIC.split('').every((c, i) => head.getUint8(i) === c.charCodeAt(0)), `${ARCHIVE} doesn’t begin as one`);
    const folder = (i: number): { kind: number; count: number; list: number; first: number } => {
        const at = FOLDERS_FROM + i * FOLDER_BYTES;
        return { kind: head.getUint32(at, true), count: head.getUint32(at + 4, true), list: head.getUint32(at + 8, true), first: head.getUint32(at + 12, true) };
    };
    return {
        filesIn: wanted => {
            const { kind, count, list } = folder(wanted);
            guard(wanted < head.getUint32(8, true) && kind === NUMBERED_FILES, `folder ${wanted} has no numbered files`);
            /* one more than there are says where the last one ends */
            const view = viewOf(read(list, (count + 1) * FILE_BYTES));
            const sector = (i: number): number => view.getUint32(i * FILE_BYTES + 4, true);
            return Array.from({ length: count }, (_, i) => ({ id: view.getUint16(i * FILE_BYTES, true), texts: view.getUint16(i * FILE_BYTES + 2, true), sector: sector(i), sectors: sector(i + 1) - sector(i) }));
        },
        read: ({ sector, sectors }) => read(sector, sectors * SECTOR),
    };
}

export interface Ff9Part {
    readonly kind: number;
    readonly things: ReadonlyArray<{ readonly id: number; readonly bytes: Uint8Array }>;
}

function partAt(box: Uint8Array, at: number, kind: number): Ff9Part {
    const view = viewOf(box);
    guard(at + 4 <= box.length && box[at] === kind, `a box has kind ${box[at]} where its list says ${kind}`);
    const count = view.getUint8(at + 1);
    const table = at + 4 + 2 * (count + (count % 2));
    guard(table + 4 * (count + 1) <= box.length, `a box ends inside its part ${kind}`);
    /* a thing's start is told from its own line of the table, the end of the last from the table */
    const edges = Array.from({ length: count + 1 }, (_, i) => table + view.getUint32(table + 4 * i, true) + (i < count ? 4 * i : 0));
    return {
        kind,
        things: Array.from({ length: count }, (_, i) => {
            const [from, to] = [edges[i] ?? 0, edges[i + 1] ?? 0];
            guard(from <= to && to <= box.length, `thing ${i} of part ${kind} lies at ${from} to ${to} of ${box.length}`);
            return { id: view.getUint16(at + 4 + 2 * i, true), bytes: box.subarray(from, to) };
        }),
    };
}

export function readFf9Box(box: Uint8Array): Ff9Part[] {
    guard(box[0] === BOX, `a box begins with ${box[0]}`);
    const view = viewOf(box);
    return Array.from({ length: view.getUint8(1) }, (_, i) => {
        const line = view.getUint32(4 + 4 * i, true);
        return partAt(box, 4 + 4 * i + (line & 0xffffff), line >>> 24);
    });
}

/** The boxes a place's file holds: its pictures, then all the rest. */
export function readFf9Place(file: Uint8Array): Ff9Part[] {
    const boxes = readFf9Box(file).find(p => p.kind === FF9_PART.boxes);
    guardNotNull(boxes, 'a place’s file holds no boxes');
    return boxes.things.flatMap(t => readFf9Box(t.bytes));
}

export function firstOf(parts: readonly Ff9Part[], kind: number): Uint8Array {
    const [first] = parts.find(p => p.kind === kind)?.things ?? [];
    guardNotNull(first, `a place has no part of kind ${kind}`);
    return first.bytes;
}
