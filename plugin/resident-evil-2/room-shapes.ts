import { guard, type Bytes } from '@mabelguide/sdk';

/*
 * What stands in the way in a room, from the room's own file on the disc: each a figure on the floor, and the storeys it is there on.
 */

/** Among the parts the file's header lists. */
export const RE2_SHAPES_PART = 6;
const LIST = { count: 4, first: 16, bytes: 16 } as const;
const SHAPE = { x: 0, z: 2, width: 4, depth: 6, figure: 8, whom: 9, storeys: 12 } as const;
const FIGURE_BITS = 0xf;
/**
 * Of whom a figure stops, the player's: of the 641 spots where the doors of both discs let the player in, a handful are in one that has
 * it, before a door that opens.
 */
const STOPS_PLAYER = 0x04;
/** The figures from the tenth on are ways: up on a box and off it, stairs with a rail on one side or both, and a tunnel to crawl. */
const LAST_SOLID = 8;
const STAIRS: readonly number[] = [0xb, 0xc];
const TUNNEL = 0xd;
/** The stairs that lead to another room, used as a door is, have neither of these, one beside the figure and one among those stopped. */
const NOT_DOOR_STAIRS = { figure: 0x80, whom: 0x20 } as const;
const STOREYS = 16;

/**
 * A box, half a box by one of its corners, and the round ones. Which corner each number is of was told by where the player comes in
 * through the doors: with these, none of those 641 spots is in a slanted figure.
 */
const FIGURES = ['box', 'far-right', 'far-left', 'near-right', 'near-left', 'diamond', 'round', 'long-round', 'long-round'] as const;
export type Re2Figure = (typeof FIGURES)[number];

export interface Re2Shape {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
    readonly figure: Re2Figure;
    readonly stops: boolean;
    /** What a way is, and what a solid may be; null for any other. */
    readonly way: 'stairs' | 'door-stairs' | 'tunnel' | null;
    readonly storeys: readonly number[];
}

function wayOf(kind: number, whom: number, stops: boolean): Re2Shape['way'] {
    const figure = kind & FIGURE_BITS;
    if (figure === TUNNEL) return 'tunnel';
    if (STAIRS.includes(figure)) return 'stairs';
    return stops && figure === 0 && (kind & NOT_DOOR_STAIRS.figure) === 0 && (whom & NOT_DOOR_STAIRS.whom) === 0 ? 'door-stairs' : null;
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
        const whom = part.readUInt8(at + SHAPE.whom);
        const stops = (whom & STOPS_PLAYER) !== 0 && figure <= LAST_SOLID;
        return {
            x: part.readInt16LE(at + SHAPE.x),
            z: part.readInt16LE(at + SHAPE.z),
            width: part.readUInt16LE(at + SHAPE.width),
            depth: part.readUInt16LE(at + SHAPE.depth),
            figure: FIGURES[figure] ?? 'box',
            stops,
            way: wayOf(kind, whom, stops),
            storeys: Array.from({ length: STOREYS }, (__, s) => s).filter(s => (storeys & (1 << s)) !== 0),
        };
    });
}

/** Two half rounds with a box between. */
function isInLongRound({ x, z, width, depth }: Pick<Re2Shape, 'x' | 'z' | 'width' | 'depth'>, [atX, atZ]: readonly [number, number]): boolean {
    const radius = Math.min(width, depth) / 2;
    const between = (at: number, from: number, size: number): number => Math.max(from + radius, Math.min(from + size - radius, at));
    return Math.hypot(atX - between(atX, x, width), atZ - between(atZ, z, depth)) <= radius;
}

/** Whether a spot is in the figure. */
export function isInShape({ x, z, width, depth, figure }: Re2Shape, [atX, atZ]: readonly [x: number, z: number]): boolean {
    if (atX < x || atZ < z || atX > x + width || atZ > z + depth) return false;
    /* how far across it and how far in, each from 0 to 1 */
    const [across, deep] = [(atX - x) / width, (atZ - z) / depth];
    switch (figure) {
        case 'box': return true;
        case 'far-right': return across + deep >= 1;
        case 'far-left': return across <= deep;
        case 'near-right': return across >= deep;
        case 'near-left': return across + deep <= 1;
        case 'diamond': return Math.abs(2 * across - 1) + Math.abs(2 * deep - 1) <= 1;
        case 'round': return (2 * across - 1) ** 2 + (2 * deep - 1) ** 2 <= 1;
        case 'long-round': return isInLongRound({ x, z, width, depth }, [atX, atZ]);
    }
}
