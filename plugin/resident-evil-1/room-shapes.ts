import { guard, type Bytes } from '@mabelguide/sdk';
import type { Re3Shape } from '../resident-evil-3/room-shapes.js';

/*
 * What stands in a room, from the room's own file: boxes and rounds, each with a height or a wall's. They are told as Resident Evil 3's
 * shapes are, whose rule for the ground this game's simpler one is a part of. Up is less.
 */
/** The file has the shapes by quarters of the room, so one that lies across has a row in each. */
const LIST = { counts: 4, quarters: 4, first: 24, bytes: 12 } as const;
const SHAPE = { farX: 0, farZ: 2, x: 4, z: 6, kind: 8, thousands: 9, flags: 10 } as const;
/** What is known of a kind that doesn't stop the player is only that; the rest are boxes, and one is round. */
const ROUND = 3, STOPS_NOBODY = 4;
/** What is thrown or shot stops at a wall, and goes over what is lower. */
const IS_WALL = 0x100;
const HEIGHT = { thousand: 1000, hundred: 100, bits: 0x7f, hundreds: 0xff } as const;
/** Higher than anything in a room. */
const WALL_TOP = -30_000;
/** What has no height of its own is as high as a table. */
const TABLE_TOP = -900;

export interface Re1Shape extends Re3Shape {
    readonly isWall: boolean;
}

export function re1ShapesIn(part: Bytes): Re1Shape[] {
    let count = 0;
    for (let i = 0; i < LIST.quarters; i++) count += part.readUInt32LE(LIST.counts + 4 * i);
    guard(LIST.first + count * LIST.bytes <= part.length, () => `${count} shapes don't fit the part`);
    const seen = new Set<string>();
    return Array.from({ length: count }, (_, i) => part.subarray(LIST.first + i * LIST.bytes, LIST.first + (i + 1) * LIST.bytes)).flatMap((row): Re1Shape[] => {
        const kind = row.readUInt8(SHAPE.kind);
        const [x, z, farX, farZ, flags] = [row.readUInt16LE(SHAPE.x), row.readUInt16LE(SHAPE.z), row.readUInt16LE(SHAPE.farX), row.readUInt16LE(SHAPE.farZ), row.readUInt16LE(SHAPE.flags)];
        const same = [kind, x, z, farX, farZ, flags].join();
        if (kind === STOPS_NOBODY || farX <= x || farZ <= z || seen.has(same)) return [];
        seen.add(same);
        const isWall = (flags & IS_WALL) !== 0;
        const height = (row.readUInt8(SHAPE.thousands) & HEIGHT.bits) * HEIGHT.thousand + (flags & HEIGHT.hundreds) * HEIGHT.hundred;
        return [{
            x, z, width: farX - x, depth: farZ - z, isWall,
            figure: kind === ROUND ? 'round' : 'box', corner: 'far-right', rises: 'left', isTurned: false, stops: true,
            bottom: 0,
            top: isWall ? WALL_TOP : height > 0 ? 0 - height : TABLE_TOP,
        }];
    });
}
