/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';

/*
 * How Spyro's engine keeps a level on the disc: one big file of numbered slots, and in a level's slot its pictures, its
 * world and what stands in it. The format as open-spyro's loader reads it (theMagicalKarp/open-spyro, CC0-1.0).
 */
/** Reads a stretch of the big file. */
export type SpyroRead = (offset: number, length: number) => Uint8Array;

export const SPYRO_SECTOR = 2048;
const [WORD, SLOT_BYTES] = [4, 8];
/** The parts a level's slot is cut in, by their place in its first sector. */
const PART = { pictures: 0, world: 1, shapes: 2, things: 3 } as const;
/** In the same sector, where each shape begins in the slot, up to a zero, and then the kind of thing each one is of. The first is the player's own moves. */
const SHAPES = { at: 0x50, kinds: 0x150, most: 64 } as const;

export const spyroView = ({ buffer, byteOffset, byteLength }: Uint8Array): DataView => new DataView(buffer, byteOffset, byteLength);

export interface SpyroLevelFile {
    /** The right half of the console's picture memory: 512 words a row, 512 rows. */
    readonly pictures: () => Uint8Array;
    readonly world: () => Uint8Array;
    readonly things: () => Uint8Array;
    /** The shape of each kind of thing that comes with the level, by the kind's number. */
    readonly shapes: () => ReadonlyMap<number, Uint8Array>;
}
export const SPYRO_PICTURE_BYTES = 0x80000;

export function openSpyroSlot(read: SpyroRead, slot: number): SpyroLevelFile {
    const place = spyroView(read(slot * SLOT_BYTES, SLOT_BYTES));
    const [start, bytes] = [place.getUint32(0, true), place.getUint32(WORD, true)];
    guard(start > 0 && start % SPYRO_SECTOR === 0 && bytes >= SPYRO_SECTOR, () => `slot ${slot} of the disc's big file is empty`);
    const parts = spyroView(read(start, SPYRO_SECTOR));
    const part = (which: number): Uint8Array => {
        const [at, length] = [parts.getUint32(which * SLOT_BYTES, true), parts.getUint32(which * SLOT_BYTES + WORD, true)];
        guard(at >= SPYRO_SECTOR && length > 0 && at + length <= bytes, () => `part ${which} of slot ${slot} lies outside it`);
        return read(start + at, length);
    };
    const shapes = (): ReadonlyMap<number, Uint8Array> => {
        const [file, from] = [part(PART.shapes), parts.getUint32(PART.shapes * SLOT_BYTES, true)];
        const found = new Map<number, Uint8Array>();
        for (let i = 1; i < SHAPES.most; i++) {
            const at = parts.getUint32(SHAPES.at + WORD * i, true);
            if (at === 0) break;
            guard(at >= from && at < from + file.length, () => `shape ${i} of slot ${slot} lies outside its part`);
            found.set(parts.getInt16(SHAPES.kinds + 2 * i, true), file.subarray(at - from));
        }
        return found;
    };
    return {
        shapes,
        pictures: () => part(PART.pictures).subarray(0, SPYRO_PICTURE_BYTES),
        world: () => part(PART.world),
        things: () => part(PART.things),
    };
}

/** Where each of a file's sections begins: every one starts with its own length, and the next follows it. */
export function spyroSections(file: Uint8Array, from: number, count: number): number[] {
    const view = spyroView(file);
    const starts: number[] = [];
    let at = from;
    for (let i = 0; i < count; i++) {
        guard(at + WORD <= file.length, () => `the level's file ends before its section ${i}`);
        starts.push(at);
        const length = view.getUint32(at, true);
        guard(length >= WORD && length % WORD === 0 && at + length <= file.length, () => `section ${i} of the level's file is ${length} bytes long`);
        at += length;
    }
    return starts;
}

/** The records a section lists: how many, then where each is, counted from the word after the section's length. A table may go before them. */
export function spyroListed(file: Uint8Array, section: number, table = 0): number[] {
    const view = spyroView(file);
    const [from, end] = [section + WORD + table, section + view.getUint32(section, true)];
    guard(from + WORD <= end, 'a table runs past its section');
    const count = view.getUint32(from, true);
    guard(from + WORD * (1 + count) <= end, () => `a list of ${count} runs past its section`);
    return Array.from({ length: count }, (_, i) => {
        const at = section + WORD + view.getUint32(from + WORD * (1 + i), true);
        guard(at < end, 'a listed record lies past its section');
        return at;
    });
}
