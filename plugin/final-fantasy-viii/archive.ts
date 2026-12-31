import { guard, guardNotNull } from '@mabelguide/sdk';
import { unpackLzs } from '../lzs.js';
import type { PsxDisc } from '../psx-iso.js';
import { FF8_FIRST_FIELD } from './places.js';
import { readFf8Words, type Ff8Words } from './text.js';

/*
 * What a disc holds. Everything is in one big file with no names: its first sector lists where the programs and
 * the shared files are, and the fields' own list is inside the field program. Which entry is which file, and that
 * a field's three files are its pixels, its data and its models, is ff8-decomp's (CC0); that the list is
 * found right is checked by the files themselves, which lie one after another on the disc.
 */
const SECTOR = 2048;
const LIST_ROW = 8;
/** The big file's own list: a place (u32) and a size (u32), at these offsets. */
const LISTED = { fieldProgram: 0x10, worldEntrances: 0x18, menuProgram: 0x20, shops: 0x48, menuPictures: 0xa8, battleProgram: 0xc8, worldProgram: 0xd0, words: 0x418 } as const;
/** The programs are packed, and the list's size for them is not to be trusted by a few bytes. */
const SPARE = SECTOR;
/** Where the fields' list is in the unpacked field program: the same on all four discs. */
const FIELDS_AT = 0x28900;
const FIELD_ROW = 3 * LIST_ROW;
/** A field that was never made has a file of one sector, with nothing of a place in it. */
const LEFTOVER = SECTOR;
/** What each shop sells, in the file of the shops' own program: so many shops of 16 things, each a thing's number and 0 where only Familiar shows it. */
const SHOPS = { at: 0x4970, count: 20, goods: 16 } as const;
/** Where the menu program keeps the names of places: their count, then a u16 offset for each. */
const PLACE_NAMES_AT = 0x93b8;

/** One thing a shop sells. */
export interface Ff8Ware {
    readonly item: number;
    /** Only shown once a Guardian Force has learned Familiar. */
    readonly isFamiliar: boolean;
}
export interface Ff8File {
    readonly lba: number;
    readonly size: number;
}
export interface Ff8FieldFiles {
    readonly pixels: Ff8File;
    readonly data: Ff8File;
}

/** What is asked of a disc: its files, and the boot program. */
export type Ff8Disc = Pick<PsxDisc, 'listDir' | 'readRange'> & { readonly exe: Pick<PsxDisc['exe'], 'bytes'> };

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const fileAt = (view: DataView, at: number): Ff8File => ({ lba: view.getUint32(at, true), size: view.getUint32(at + 4, true) });
const after = ({ lba, size }: Ff8File): number => lba + Math.ceil(size / SECTOR);

/**
 * The fields on this disc, by number. The list has a row for each field that is here; a table after it gives each
 * number its row, or 0 for a field another disc has. The first row's own number is the one 0 that means it.
 */
export function readFf8FieldList(program: Uint8Array): Map<number, Ff8FieldFiles> {
    const view = viewOf(program);
    const rows: Ff8FieldFiles[] = [];
    let at = FIELDS_AT;
    for (; at + FIELD_ROW <= program.length; at += FIELD_ROW) {
        const [pixels, data, models] = [fileAt(view, at), fileAt(view, at + LIST_ROW), fileAt(view, at + 2 * LIST_ROW)];
        if (pixels.lba === 0 || after(pixels) !== data.lba || after(data) !== models.lba) break;
        rows.push({ pixels, data });
    }
    guard(rows.length > 1, 'the field program has no list of fields where it should be');
    const fields = new Map<number, Ff8FieldFiles>();
    const [first] = rows;
    guardNotNull(first, 'the list of fields has a first row');
    fields.set(FF8_FIRST_FIELD, first);
    /* a row or two has no number: a second try at a field nobody can go to */
    for (let number = 1, last = 0; last < rows.length - 1; number++) {
        guard(at + 2 * number + 2 <= program.length, () => `the fields' numbers end at row ${last} of ${rows.length}`);
        const row = view.getUint16(at + 2 * number, true);
        if (row === 0) continue;
        const files = rows[row];
        guard(files !== undefined && row > last, () => `field ${FF8_FIRST_FIELD + number} has row ${row}, after ${last} of ${rows.length}`);
        last = row;
        if (files.data.size > LEFTOVER) fields.set(FF8_FIRST_FIELD + number, files);
    }
    return fields;
}

export class Ff8Archive {
    readonly fields: ReadonlyMap<number, Ff8FieldFiles>;
    private readonly list: DataView;

    constructor(private readonly disc: Pick<Ff8Disc, 'listDir' | 'readRange'>) {
        const file = disc.listDir('').find(f => /^FF8DISC\d\.IMG$/.test(f.name));
        guardNotNull(file, 'no FF8DISC file on this disc');
        this.list = viewOf(disc.readRange(file.lba, SECTOR));
        this.fields = readFf8FieldList(this.program('fieldProgram'));
    }

    private readonly listed = (what: keyof typeof LISTED): Ff8File => fileAt(this.list, LISTED[what]);
    private program(what: 'fieldProgram' | 'worldProgram'): Uint8Array {
        const { lba, size } = this.listed(what);
        return unpackLzs(this.disc.readRange(lba, size + SPARE));
    }

    /** A file as it lies on the disc. */
    readonly read = ({ lba, size }: Ff8File): Uint8Array => this.disc.readRange(lba, size);
    readonly unpack = (file: Ff8File): Uint8Array => unpackLzs(this.read(file));
    readonly worldProgram = (): Uint8Array => this.program('worldProgram');
    /** The one program that isn't packed. */
    readonly battleProgram = (): Uint8Array => this.read(this.listed('battleProgram'));
    /** The menu's own pictures, one after another. */
    readonly menuPictures = (): Uint8Array => this.read(this.listed('menuPictures'));
    /** For each way onto the World Map, 24 bytes. */
    readonly worldEntrances = (): Uint8Array => this.read(this.listed('worldEntrances'));

    /** What each shop sells, by the number a field's script opens it with. */
    shops(): Ff8Ware[][] {
        const file = this.read(this.listed('shops'));
        guard(file.length >= SHOPS.at + 2 * SHOPS.goods * SHOPS.count, 'the shops’ file ends inside the list of what they sell');
        return Array.from({ length: SHOPS.count }, (_, shop) => Array.from({ length: SHOPS.goods }, (__, i): Ff8Ware => {
            const at = SHOPS.at + 2 * (shop * SHOPS.goods + i);
            return { item: file[at] ?? 0, isFamiliar: file[at + 1] === 0 };
        }).filter(w => w.item !== 0));
    }

    /** The names of places, by the number a field's script gives; what the menu and a save show. */
    placeNames(): Ff8Words {
        const words = readFf8Words(this.read(this.listed('words')), 0);
        return readFf8Words(this.read(this.listed('menuProgram')), PLACE_NAMES_AT, words);
    }
}
