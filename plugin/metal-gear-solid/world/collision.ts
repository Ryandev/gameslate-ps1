import { Bytes, guard } from '@mabelguide/sdk';

/*
 * What the game stops the player with: walls that stand straight up, floors, and the named boxes that start something
 * when he walks into them. A file has a group of these for each part of a place.
 */
/** The older one lies the same way; the game only grumbles at it. */
const VERSIONS: readonly number[] = [1, 2];
const GROUPS_AT = 16;
const GROUP_BYTES = 24;
const WALL_BYTES = 16;
const FLOOR_BYTES = 48;
const BOX_BYTES = 32;
const NAME_BYTES = 12;
/** A row that is a view for the camera, not a named box. */
const IS_VIEW = 0xff;
const FLAT = 2;

/** x, y and z, in millimetres; y is up. */
export type MgsSpot = readonly [x: number, y: number, z: number];

export interface MgsWall {
    readonly from: MgsSpot;
    readonly to: MgsSpot;
    /** how high it is at each end */
    readonly heights: readonly [number, number];
    /** the game's marks: 1 lets the player through, 0x80 leaves it off his radar */
    readonly marks: number;
}
export interface MgsFloor {
    readonly corners: readonly [MgsSpot, MgsSpot, MgsSpot, MgsSpot];
    readonly isFlat: boolean;
}
export interface MgsBox {
    readonly name: string;
    readonly low: MgsSpot;
    readonly high: MgsSpot;
}
export interface MgsCollision {
    readonly walls: readonly MgsWall[];
    readonly floors: readonly MgsFloor[];
    readonly boxes: readonly MgsBox[];
}

export function mgsCollision(bytes: Uint8Array): readonly MgsCollision[] {
    const file = new Bytes(bytes);
    guard(VERSIONS.includes(file.readUInt16LE(0)), () => `walls and floors of version ${file.readUInt16LE(0)}`);
    const groupsAt = file.readUInt32LE(GROUPS_AT);
    /* x, z and then the height, each two bytes */
    const spot = (at: number): MgsSpot => [file.readInt16LE(at), file.readInt16LE(at + 4), file.readInt16LE(at + 2)];
    const group = (at: number): MgsCollision => {
        const [boxCount, wallCount, floorCount] = [file.readUInt16LE(at), file.readUInt16LE(at + 2), file.readUInt16LE(at + 4)];
        const [wallsAt, floorsAt, boxesAt, marksAt] = [8, 12, 16, 20].map(row => file.readUInt32LE(at + row));
        const row = (from: number | undefined, size: number, i: number): number => (from ?? 0) + size * i;
        return {
            walls: Array.from({ length: wallCount }, (_, i) => {
                const here = row(wallsAt, WALL_BYTES, i);
                return { from: spot(here), to: spot(here + 8), heights: [file.readInt16LE(here + 6), file.readInt16LE(here + 14)], marks: bytes[row(marksAt, 1, i)] ?? 0 };
            }),
            floors: Array.from({ length: floorCount }, (_, i) => {
                const here = row(floorsAt, FLOOR_BYTES, i);
                return { corners: [spot(here + 16), spot(here + 24), spot(here + 32), spot(here + 40)], isFlat: (file.readUInt16LE(here + 6) & FLAT) !== 0 };
            }),
            boxes: Array.from({ length: boxCount }, (_, i) => row(boxesAt, BOX_BYTES, i))
                .filter(here => bytes[here + 16 + NAME_BYTES + 1] !== IS_VIEW)
                .map(here => ({ low: spot(here), high: spot(here + 8), name: file.toString('latin1', here + 16, here + 16 + NAME_BYTES).replace(/[ \0].*$/s, '') })),
        };
    };
    return Array.from({ length: file.readUInt16LE(10) }, (_, i) => group(groupsAt + GROUP_BYTES * i));
}
