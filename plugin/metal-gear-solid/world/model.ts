import { guard } from '@mabelguide/sdk';

/*
 * The game's models: a list of parts, each with its corners, and faces of four corners with a picture on them. A place's
 * own ground is such a model, and so is all that stands on it.
 */
const HEAD_BYTES = 32;
const PART_BYTES = 88;
const CORNER_BYTES = 8;
const PART = { flags: 0, faces: 4, move: 32, parent: 44, corners: 52, cornersAt: 56, listAt: 60, uvAt: 76, picturesAt: 80 } as const;
const SEE_THROUGH = 0x2;
/** Drawn from behind too. */
const BOTH_SIDES = 0x400;

export interface MgsPart {
    readonly isSeeThrough: boolean;
    readonly isBothSides: boolean;
    /** Where the part is from its parent, for a thing with joints. */
    readonly move: readonly [number, number, number];
    readonly parent: number;
    /** x, y and z of each corner, in millimetres; y is up. */
    readonly corners: Int16Array;
    /** For each face its four corners, round it. */
    readonly faces: Uint8Array;
    /** For each face the u and v of the four, each of 256 parts of the picture. */
    readonly uv: Uint8Array;
    /** For each face the name of its picture. */
    readonly pictures: Uint16Array;
}

function partAt(bytes: Uint8Array, view: DataView, at: number, data: number): MgsPart {
    const word = (offset: number): number => view.getInt32(at + offset, true);
    const count = word(PART.faces);
    const corners = new Int16Array(3 * word(PART.corners));
    const cornersAt = data + word(PART.cornersAt);
    for (let i = 0; i < corners.length; i++) corners[i] = view.getInt16(cornersAt + CORNER_BYTES * Math.floor(i / 3) + 2 * (i % 3), true);
    const listAt = data + word(PART.listAt);
    const faces = bytes.slice(listAt, listAt + 4 * count);
    guard(faces.every(corner => 3 * corner < corners.length), 'a face of a model of Metal Gear Solid has a corner that isn’t there');
    const uvAt = data + word(PART.uvAt);
    const picturesAt = data + word(PART.picturesAt);
    return {
        isSeeThrough: (word(PART.flags) & SEE_THROUGH) !== 0,
        isBothSides: (word(PART.flags) & BOTH_SIDES) !== 0,
        move: [word(PART.move), word(PART.move + 4), word(PART.move + 8)],
        parent: word(PART.parent),
        corners,
        faces,
        uv: bytes.slice(uvAt, uvAt + 8 * count),
        pictures: Uint16Array.from({ length: count }, (_, i) => view.getUint16(picturesAt + 2 * i, true)),
    };
}

/** A model; `data` is where its lists are counted from, for one kept with others in one file. */
export function mgsModel(bytes: Uint8Array, start = 0, data = start): readonly MgsPart[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(start + 4, true);
    guard(start + HEAD_BYTES + count * PART_BYTES <= bytes.length, 'a model of Metal Gear Solid is cut short');
    return Array.from({ length: count }, (_, i) => partAt(bytes, view, start + HEAD_BYTES + i * PART_BYTES, data));
}

/** Several models in one file, by name. */
export function mgsModels(bytes: Uint8Array): ReadonlyMap<number, readonly MgsPart[]> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [count, listsAt] = [view.getUint32(4, true), 16 + view.getUint32(8, true)];
    const models = new Map<number, readonly MgsPart[]>();
    let at = 16;
    for (let i = 0; i < count; i++) {
        const parts = mgsModel(bytes, at + 4, listsAt);
        models.set(view.getUint32(at, true) & 0xffff, parts);
        at += 4 + HEAD_BYTES + parts.length * PART_BYTES;
    }
    return models;
}
