import { guard } from '@mabelguide/sdk';
import { FF7_ITEM } from './addresses.js';
import { gunzip } from './gunzip.js';
import { readFf7Text, unpackFf7Text } from './text.js';

/*
 * The names of items, materia and key items as a disc has them, which `item-names.ts` is held to
 * (`fields.disc.test.ts`): INIT/KERNEL.BIN, 27 packed sections one after the other
 * (Final Fantasy Inside wiki, "Kernel.bin" and "BIN-GZIP"). Each follows three u16: its packed length, its length unpacked, and its kind.
 */
export const FF7_KERNEL_FILE = 'INIT/KERNEL.BIN';
const SECTIONS = 27;
const HEADER = 6;

/** Which section names what, counted from 1 as the wiki does, and the first id it names. */
const NAMED = [
    { list: 'items', section: 20, prefix: 'item_', first: 0 },
    { list: 'items', section: 21, prefix: 'item_', first: FF7_ITEM.weapons },
    { list: 'items', section: 22, prefix: 'item_', first: FF7_ITEM.armour },
    { list: 'items', section: 23, prefix: 'item_', first: FF7_ITEM.accessories },
    { list: 'materia', section: 24, prefix: 'materia_', first: 0 },
    { list: 'key_items', section: 25, prefix: 'key_', first: 0 },
] as const;
type NameList = (typeof NAMED)[number]['list'];

export function readFf7Kernel(file: Uint8Array): Uint8Array[] {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    let at = 0;
    return Array.from({ length: SECTIONS }, (_, i) => {
        guard(at + HEADER <= file.length, () => `the kernel ends before section ${i + 1}`);
        const [packed, unpacked] = [view.getUint16(at, true), view.getUint16(at + 2, true)];
        const section = gunzip(file.subarray(at + HEADER, at + HEADER + packed));
        guard(section.length === unpacked, () => `the kernel's section ${i + 1} unpacks to ${section.length} bytes, not ${unpacked}`);
        at += HEADER + packed;
        return section;
    });
}

/** A section of texts: where each starts, as u16s, then the texts. An empty one is null. */
export function readFf7Texts(section: Uint8Array): (string | null)[] {
    const view = new DataView(section.buffer, section.byteOffset, section.byteLength);
    guard(section.length >= 2, 'a section of texts is empty');
    const table = view.getUint16(0, true);
    guard(table % 2 === 0 && table > 0 && table <= section.length, `a section of ${section.length} bytes says its texts start at ${table}`);
    return Array.from({ length: table / 2 }, (_, i) => {
        const letters = unpackFf7Text(section, view.getUint16(2 * i, true));
        const text = readFf7Text(letters);
        /* an id the game never uses has an empty name; one that can't be read is a fault */
        guard(text !== null || letters.every(b => b === 0), () => `text ${i} of a section has something that is no letter`);
        return text;
    });
}

/** Everything the disc names, by the id the state gives it. */
export function ff7NameLists(kernel: readonly Uint8Array[]): Record<NameList, { id: string; name: string }[]> {
    const lists: Record<NameList, { id: string; name: string }[]> = { items: [], materia: [], key_items: [] };
    for (const { list, section, prefix, first } of NAMED) {
        for (const [i, name] of readFf7Texts(kernel[section - 1] ?? new Uint8Array()).entries()) {
            if (name === null) continue;
            lists[list].push({ id: `${prefix}${first + i}`, name });
        }
    }
    return lists;
}
