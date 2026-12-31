import { append, Bytes, guard } from '@mabelguide/sdk';
import { ISO_SECTOR_BYTES, type PsxDisc } from '../../psx-iso.js';

/*
 * The disc keeps every place of the game in one archive, MGS/STAGE.DIR: a list of names and sectors, and at each a list
 * of files. A file is known by a number made from its name (`mgsNameCode`) and a letter for its kind.
 */
const ARCHIVE = 'MGS/STAGE.DIR';
const ROW_BYTES = 12;
const NAME_BYTES = 8;
const LIST_VERSION = 1;
const TAG_BYTES = 8;
/** The list's last row for the files kept together: how long they are in all. */
const END_OF_TOGETHER = 0xff;

export interface MgsFile {
    readonly name: number;
    readonly kind: string;
    readonly bytes: Uint8Array;
}
export interface MgsStageFiles {
    readonly id: string;
    readonly files: readonly MgsFile[];
}

/** The number the game knows a name by. */
export function mgsNameCode(name: string): number {
    let code = 0;
    for (let i = 0; i < name.length; i++) code = (((code << 5) | (code >>> 11)) + name.charCodeAt(i)) & 0xffff;
    return code;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const sectors = (bytes: number): number => Math.ceil(bytes / ISO_SECTOR_BYTES) * ISO_SECTOR_BYTES;

/** Every place on a disc, by name, with the sector it starts at. */
export function mgsStageSectors(disc: PsxDisc): ReadonlyMap<string, number> {
    const archive = disc.findFile(ARCHIVE);
    guard(archive !== null, 'the disc has no archive of places');
    const head = disc.readSector(archive.lba);
    const size = viewOf(head).getUint32(0, true);
    guard(size % ROW_BYTES === 0 && size + 4 <= ISO_SECTOR_BYTES, () => `a list of places of ${size} bytes`);
    const list = new Map<string, number>();
    for (let at = 4; at < size + 4; at += ROW_BYTES) {
        const name = new Bytes(head).toString('ascii', at, at + NAME_BYTES).replace(/\0.*$/, '');
        list.set(name, archive.lba + viewOf(head).getUint32(at + NAME_BYTES, true));
    }
    return list;
}

/** Files one after another, each with its own name, kind and length before it. */
function filesInRow(bytes: Uint8Array): MgsFile[] {
    const view = viewOf(bytes);
    const files: MgsFile[] = [];
    for (let at = 0; at + TAG_BYTES <= bytes.length;) {
        const size = view.getUint32(at + 4, true);
        guard(size > 0 && at + TAG_BYTES + size <= bytes.length, () => `a file of ${size} bytes in ${bytes.length}`);
        files.push({ name: view.getUint16(at, true), kind: String.fromCharCode(bytes[at + 2] ?? 0), bytes: bytes.subarray(at + TAG_BYTES, at + TAG_BYTES + size) });
        at += TAG_BYTES + size;
    }
    return files;
}

interface Tag {
    readonly name: number;
    readonly group: string;
    readonly kind: number;
    readonly size: number;
}

/** What a place's own bytes hold: the list of its files, then the files, each from a sector's start. */
export function mgsStageFiles(id: string, bytes: Uint8Array): MgsStageFiles {
    const view = viewOf(bytes);
    guard(bytes[0] === LIST_VERSION, () => `the place ${id} has a list of another version`);
    const tags: Tag[] = [];
    let at = 4;
    for (; bytes[at + 2] !== 0; at += TAG_BYTES) {
        tags.push({ name: view.getUint16(at, true), group: String.fromCharCode(bytes[at + 2] ?? 0), kind: bytes[at + 3] ?? 0, size: view.getUint32(at + 4, true) });
    }
    at = sectors(at + TAG_BYTES);
    const files: MgsFile[] = [];
    const together = tags.filter(tag => tag.group === 'c');
    let isTogetherRead = false;
    for (const tag of tags) {
        if (tag.group !== 'c') {
            const body = bytes.subarray(at, at + tag.size);
            if (tag.group === 's') files.push({ name: tag.name, kind: `s${String.fromCharCode(tag.kind)}`, bytes: body });
            else append(files, filesInRow(body));
            at += sectors(tag.size);
        } else if (!isTogetherRead) {
            isTogetherRead = true;
            const last = together.at(-1);
            guard(last?.kind === END_OF_TOGETHER, () => `the place ${id} has no end to its files`);
            /* here a row's number is where its file starts, not how long it is */
            together.slice(0, -1).forEach((file, i) => {
                files.push({ name: file.name, kind: String.fromCharCode(file.kind), bytes: bytes.subarray(at + file.size, at + (together[i + 1]?.size ?? 0)) });
            });
            at += sectors(last.size);
        }
    }
    return { id, files };
}

export function readMgsStage(disc: PsxDisc, id: string, sector: number): MgsStageFiles {
    const head = disc.readSector(sector);
    return mgsStageFiles(id, disc.readRange(sector, viewOf(head).getUint16(2, true) * ISO_SECTOR_BYTES));
}
