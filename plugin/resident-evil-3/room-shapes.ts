import { guard, type Bytes } from '@mabelguide/sdk';

/*
 * What stands in a room, from the room's own file: each a figure on the floor with a height. Read from the program's own routines that
 * stop the player and that find the ground under them. Up is less, as it is in the game.
 */

/** Among the parts the file's header lists. */
export const RE3_SHAPES_PART = 6;
const LIST = { first: 16, bytes: 16 } as const;
const SHAPE = { x: 0, z: 2, farX: 4, farZ: 6, kind: 8, turned: 11, storey: 12, top: 14 } as const;
const FIGURE_BITS = 0xf, STOPS_PLAYER = 0x40, TURNED = 0x10;
const WAY_SHIFT = 4, WAY_BITS = 3;
/** A storey is this high. */
export const RE3_STOREY = 1800;

/** By the number the file has; the rest are none that a player walks on or into. A handful are of three numbers taken for boxes. */
const FIGURES = ['round', 'box', 'long-round', 'deep-round', 'diamond', 'box', 'half', 'box', 'box', 'ramp', 'stairs'] as const;
/** One that doesn't stop the player is ground to stand on up to this number. */
const LAST_GROUND = 6;
export type Re3Figure = (typeof FIGURES)[number];
/** The corner a half box fills. */
const CORNERS = ['far-right', 'far-left', 'near-right', 'near-left'] as const;
/** The side a slope rises from. */
const RISES = ['left', 'right', 'near', 'far'] as const;

export interface Re3Shape {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
    readonly figure: Re3Figure;
    readonly corner: (typeof CORNERS)[number];
    readonly rises: (typeof RISES)[number];
    /** Turned an eighth round its near left corner. */
    readonly isTurned: boolean;
    /** Whether the player is stopped by it, or only stands on it. */
    readonly stops: boolean;
    readonly bottom: number;
    readonly top: number;
}

export function re3ShapesIn(part: Bytes): Re3Shape[] {
    const count = part.readUInt32LE(0);
    guard(LIST.first + count * LIST.bytes <= part.length, () => `${count} shapes don't fit the part`);
    return Array.from({ length: count }, (_, i) => part.subarray(LIST.first + i * LIST.bytes, LIST.first + (i + 1) * LIST.bytes)).flatMap((row): Re3Shape[] => {
        const kind = row.readUInt8(SHAPE.kind);
        const figure = FIGURES[kind & FIGURE_BITS];
        if (!figure) return [];
        const way = (kind >> WAY_SHIFT) & WAY_BITS;
        const [x, z] = [row.readInt16LE(SHAPE.x), row.readInt16LE(SHAPE.z)];
        const isSlope = figure === 'ramp' || figure === 'stairs';
        const stops = !isSlope && (kind & STOPS_PLAYER) !== 0;
        if (!stops && !isSlope && (kind & FIGURE_BITS) > LAST_GROUND) return [];
        return [{
            x,
            z,
            width: row.readInt16LE(SHAPE.farX) - x,
            depth: row.readInt16LE(SHAPE.farZ) - z,
            figure,
            corner: CORNERS[way] ?? 'far-right',
            rises: RISES[way] ?? 'left',
            isTurned: (row.readUInt8(SHAPE.turned) & TURNED) !== 0,
            stops,
            bottom: -RE3_STOREY * row.readInt8(SHAPE.storey),
            top: row.readInt16LE(SHAPE.top),
        }];
    });
}

/** The program's own number for an eighth of a turn. */
const EIGHTH = 181 / 256;

/** How far across a figure and how far into it a spot is, each from 0 to 1. */
function within({ x, z, width, depth, isTurned }: Re3Shape, atX: number, atZ: number): readonly [across: number, deep: number] {
    const [dx, dz] = [atX - x, atZ - z];
    return isTurned ? [((dx - dz) * EIGHTH) / width, ((dx + dz) * EIGHTH) / depth] : [dx / width, dz / depth];
}

/** Two half rounds with a box between, `long` times as long as it is wide. */
const isInLong = (along: number, over: number, long: number): boolean => {
    const at = along * long;
    return Math.hypot(at - Math.max(0.5, Math.min(long - 0.5, at)), over - 0.5) <= 0.5;
};

function isInHalf(corner: Re3Shape['corner'], across: number, deep: number): boolean {
    switch (corner) {
        case 'far-right': return across + deep >= 1;
        case 'far-left': return deep >= across;
        case 'near-right': return across >= deep;
        case 'near-left': return across + deep <= 1;
    }
}

/** Whether a spot is in a figure, or `by` inside of its sides. */
export function isInRe3Shape(shape: Re3Shape, atX: number, atZ: number, by = 0): boolean {
    const [a, d] = within(shape, atX, atZ);
    const [across, deep] = by === 0 ? [a, d] : [(a * shape.width - by) / (shape.width - 2 * by), (d * shape.depth - by) / (shape.depth - 2 * by)];
    if (shape.width <= 2 * by || shape.depth <= 2 * by) return false;
    if (!(across >= 0 && deep >= 0 && across <= 1 && deep <= 1)) return false;
    switch (shape.figure) {
        case 'box': case 'ramp': case 'stairs': return true;
        case 'round': return (2 * across - 1) ** 2 + (2 * deep - 1) ** 2 <= 1;
        case 'long-round': return isInLong(across, deep, Math.max(1, shape.width / shape.depth));
        case 'deep-round': return isInLong(deep, across, Math.max(1, shape.depth / shape.width));
        case 'diamond': return Math.abs(2 * across - 1) + Math.abs(2 * deep - 1) <= 1;
        case 'half': return isInHalf(shape.corner, across, deep);
    }
}

/** How high it is at a spot of it: a slope goes from its bottom to its top. */
export function re3TopAt(shape: Re3Shape, atX: number, atZ: number): number {
    if (shape.figure !== 'ramp' && shape.figure !== 'stairs') return shape.top;
    const [across, deep] = within(shape, atX, atZ);
    const up = { left: across, right: 1 - across, near: deep, far: 1 - deep }[shape.rises];
    return shape.bottom + Math.max(0, Math.min(1, up)) * (shape.top - shape.bottom);
}

/** The box round it, corner to corner. */
export function re3BoxOf({ x, z, width, depth, isTurned }: Re3Shape): { readonly left: number; readonly right: number; readonly near: number; readonly far: number } {
    if (!isTurned) return { left: x, right: x + width, near: z, far: z + depth };
    /* the way back round: along its width it goes right and nearer, along its depth right and farther */
    return { left: x, right: x + (width + depth) * EIGHTH, near: z - width * EIGHTH, far: z + depth * EIGHTH };
}
