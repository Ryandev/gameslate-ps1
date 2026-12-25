import type { PsxDisc } from '../psx-iso.js';

/*
 * A battlefield's files (`MAP/MAPnnn.GNS`): rows of 20 bytes, each a file by what it holds and by the
 * state of the map it is for (the layout an event can change, the weather, day or night). The names and
 * layouts are facts from the decomp's loader (README), no code of it. This reads the state every map
 * starts from, 0: its first layout, by day, no weather. A row for another state can come first in the
 * file, as on MAP041, so the first mesh listed isn't always the map's own (FFT-20).
 */
const ROW_BYTES = 20;
const ROWS_END = 0x80;
const TEXTURE = 0x17;
/** the map's mesh, then what replaces parts of it in the same state */
const MESHES = [0x2e, 0x2f];
const SLOT_COUNT = 49;
const FIRST_SLOT = 0x10;

/** What a mesh file holds, by its place in the table of offsets the file starts with. */
export const SLOT = { geometry: 0x10, palettes: 0x11, light: 0x19, terrain: 0x1a, animations: 0x23, parts: 0x24, flags: 0x2c } as const;

export const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

export interface FftMapFiles {
    readonly name: string;
    /** the first sector of the map's texture */
    readonly textureLba: number;
    /** A part of the map's mesh from its start to its file's end; undefined where the map has none. */
    readonly find: (slot: number, bytes?: number) => Uint8Array | undefined;
    /** The same, for a part no map goes without. */
    readonly get: (slot: number, bytes?: number) => Uint8Array;
}

interface Row {
    readonly type: number;
    readonly state: number;
    readonly lba: number;
    readonly size: number;
}

function readRows(gns: Uint8Array): Row[] {
    const view = viewOf(gns);
    const rows: Row[] = [];
    for (let o = 0; o + ROW_BYTES <= gns.length; o += ROW_BYTES) {
        const type = gns[o + 5] ?? 0;
        if (type === 0 || type >= ROWS_END) break;
        rows.push({ type, state: view.getUint16(o + 2, true), lba: view.getUint32(o + 8, true), size: view.getUint32(o + 12, true) });
    }
    return rows;
}

export function readFftMapFiles(disc: Pick<PsxDisc, 'findFile' | 'readRange'>, mapId: number): FftMapFiles {
    const name = `MAP/MAP${mapId.toString().padStart(3, '0')}.GNS`;
    const entry = disc.findFile(name);
    if (!entry || entry.size <= 0) throw new Error(`${name} missing on Final Fantasy Tactics disc`);
    const rows = readRows(disc.readRange(entry.lba, entry.size)).filter(r => r.state === 0 && r.lba > 0);
    const texture = rows.find(r => r.type === TEXTURE);
    if (!texture) throw new Error(`${name} names no texture`);
    const meshes = MESHES.flatMap(type => rows.filter(r => r.type === type));
    if (meshes.length === 0) throw new Error(`${name} contains no mesh for the map as it starts`);

    const slots = new Map<number, { row: Row; at: number }>();
    for (const row of meshes) {
        const offsets = viewOf(disc.readRange(row.lba, SLOT_COUNT * 4));
        for (let slot = FIRST_SLOT; slot < SLOT_COUNT; slot++) {
            const at = offsets.getUint32(slot * 4, true);
            if (at >= row.size) throw new Error(`${name} mesh part 0x${slot.toString(16)} is past the end of its file`);
            if (at > 0) slots.set(slot, { row, at });
        }
    }
    const find = (slot: number, bytes = Infinity): Uint8Array | undefined => {
        const held = slots.get(slot);
        return held && disc.readRange(held.row.lba, Math.min(bytes, held.row.size - held.at), held.at);
    };
    return {
        name,
        textureLba: texture.lba,
        find,
        get(slot, bytes) {
            const part = find(slot, bytes);
            if (!part) throw new Error(`${name} has no mesh part 0x${slot.toString(16)}`);
            return part;
        },
    };
}
