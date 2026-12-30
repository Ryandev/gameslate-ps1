import { extent } from '@mabelguide/sdk';

/*
 * A world's ground seen from straight above, a square block of it at a time: what the highest ground over each
 * spot has there, its colour or its kind. For the games whose World Map is drawn out of their own ground.
 */
export interface GroundCorner {
    readonly x: number;
    readonly z: number;
    /** Up is up. */
    readonly height: number;
}
interface Ground {
    readonly corners: readonly [GroundCorner, GroundCorner, GroundCorner];
}

/** What a triangle has at each of its spots, made of its corners: `second` and `third` are the shares of the last two. */
export type ValuesOf<T extends Ground> = (triangle: T) => (second: number, third: number) => number;

/** The triangle's reach over the block's spots, and how the two shares run: from the spot (0, 0), a spot across, a spot down. */
interface Spread {
    readonly x: readonly [number, number];
    readonly y: readonly [number, number];
    readonly second: readonly [number, number, number];
    readonly third: readonly [number, number, number];
}

function spreadOf({ corners: [a, b, c] }: Ground, size: number, scale: number): Spread | null {
    const [abX, abY, acX, acY] = [(b.x - a.x) * scale, (b.z - a.z) * scale, (c.x - a.x) * scale, (c.z - a.z) * scale];
    const area = abX * acY - acX * abY;
    /* a wall seen from above covers nothing */
    if (area === 0) return null;
    const reach = (...corners: readonly number[]): readonly [number, number] => {
        const { min, max } = extent(corners, 'the corners of a piece of ground');
        return [Math.max(0, Math.floor(min * scale)), Math.min(size - 1, Math.ceil(max * scale))];
    };
    const across = (dx: number, dy: number): readonly [number, number, number] => [
        /* measured at the middle of a spot */
        dx * (0.5 - a.x * scale) + dy * (0.5 - a.z * scale), dx, dy,
    ];
    return { x: reach(a.x, b.x, c.x), y: reach(a.z, b.z, c.z), second: across(acY / area, -acX / area), third: across(-abY / area, abX / area) };
}

export interface Block {
    /** How many spots a side to look at, and how long a side is in the game's units. */
    readonly size: number;
    readonly units: number;
}

/** What the highest ground over each spot of a block has there; 0 where there is none. */
export function highestGround<T extends Ground>(triangles: readonly T[], { size, units }: Block, valuesOf: ValuesOf<T>): Uint16Array {
    const values = new Uint16Array(size * size);
    const heights = new Float32Array(size * size).fill(-Infinity);
    for (const triangle of triangles) {
        const spread = spreadOf(triangle, size, size / units);
        if (spread === null) continue;
        const [a, b, c] = triangle.corners;
        const valueAt = valuesOf(triangle);
        const { x: [left, right], y: [top, bottom], second: [second0, secondX, secondY], third: [third0, thirdX, thirdY] } = spread;
        for (let y = top; y <= bottom; y++) {
            /* stepped, not worked out afresh: a sandbox takes a minute longer over the whole world else */
            let second = second0 + left * secondX + y * secondY;
            let third = third0 + left * thirdX + y * thirdY;
            for (let x = left; x <= right; x++, second += secondX, third += thirdX) {
                if (second < 0 || third < 0 || second + third > 1) continue;
                const height = a.height + second * (b.height - a.height) + third * (c.height - a.height);
                const at = y * size + x;
                if (height <= (heights[at] ?? 0)) continue;
                const value = valueAt(second, third);
                if (value === 0) continue;
                heights[at] = height;
                values[at] = value;
            }
        }
    }
    return values;
}

/** The ground's pictures are finer than the map's pixels: each pixel is 2 by 2 of them. */
export const FINER = 2;

/** The colour the finer spots of a pixel make together, by the console's 5 bits of each; 0 when all are clear. */
export function blendFiner(fine: Uint16Array, size: number, at: number): number {
    let red = 0;
    let green = 0;
    let blue = 0;
    let seen = 0;
    for (let y = 0; y < FINER; y++)
        for (let x = 0; x < FINER; x++) {
            const colour = fine[at + y * size + x] ?? 0;
            if (colour === 0) continue;
            red += colour & 31;
            green += (colour >> 5) & 31;
            blue += (colour >> 10) & 31;
            seen++;
        }
    if (seen === 0) return 0;
    /* the top bit keeps black from reading as clear */
    return 0x8000 | Math.round(red / seen) | (Math.round(green / seen) << 5) | (Math.round(blue / seen) << 10);
}
