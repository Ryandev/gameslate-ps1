import { guard, type Bytes } from '@gameslate/sdk';

/*
 * What stands in the way in a room, from the room's own file on the disc: each a figure on the floor, and the storeys it is there on.
 */

/** Among the parts the file's header lists. */
export const RE2_SHAPES_PART = 6;
const LIST = { count: 4, first: 16, bytes: 16 } as const;
const SHAPE = { x: 0, z: 2, width: 4, depth: 6, figure: 8, storeys: 12 } as const;
const FIGURE_BITS = 0xf;
/** On a figure that stops the player; the others are steps, slopes and things to climb. */
const STOPS = 0x80;
const STOREYS = 16;
const FIGURES = { round: 6, longRound: [7, 8], steps: [0xb, 0xc] } as const;

export interface Re2Shape {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
    /** A corner cut off (the kinds 1 to 5, about a hundred in the game) isn't told: it is a box here. */
    readonly figure: 'box' | 'round' | 'long-round';
    readonly stops: boolean;
    readonly isSteps: boolean;
    readonly storeys: readonly number[];
}

export function re2ShapesIn(part: Bytes): Re2Shape[] {
    /* the list's count has its own header in it */
    const count = part.readUInt32LE(LIST.count) - 1;
    guard(count >= 0 && LIST.first + count * LIST.bytes <= part.length, () => `${count} shapes don't fit the part`);
    return Array.from({ length: count }, (_, i): Re2Shape => {
        const at = LIST.first + i * LIST.bytes;
        const kind = part.readUInt8(at + SHAPE.figure);
        const figure = kind & FIGURE_BITS;
        const storeys = part.readUInt32LE(at + SHAPE.storeys);
        return {
            x: part.readInt16LE(at + SHAPE.x),
            z: part.readInt16LE(at + SHAPE.z),
            width: part.readUInt16LE(at + SHAPE.width),
            depth: part.readUInt16LE(at + SHAPE.depth),
            figure: figure === FIGURES.round ? 'round' : FIGURES.longRound.some(f => f === figure) ? 'long-round' : 'box',
            stops: (kind & STOPS) !== 0,
            isSteps: (kind & STOPS) === 0 && FIGURES.steps.some(f => f === figure),
            storeys: Array.from({ length: STOREYS }, (__, s) => s).filter(s => (storeys & (1 << s)) !== 0),
        };
    });
}

/** Whether a spot is in the figure. */
export function isInShape({ x, z, width, depth, figure }: Re2Shape, [atX, atZ]: readonly [x: number, z: number]): boolean {
    if (atX < x || atZ < z || atX > x + width || atZ > z + depth) return false;
    if (figure === 'box') return true;
    if (figure === 'round') return ((2 * (atX - x)) / width - 1) ** 2 + ((2 * (atZ - z)) / depth - 1) ** 2 <= 1;
    const radius = Math.min(width, depth) / 2;
    const between = (at: number, from: number, size: number): number => Math.max(from + radius, Math.min(from + size - radius, at));
    return Math.hypot(atX - between(atX, x, width), atZ - between(atZ, z, depth)) <= radius;
}
