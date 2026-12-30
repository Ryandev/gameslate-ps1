import { extent, guardNotNull, type AssetOutput, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark, type PlaceName } from '@mabelguide/sdk';
import { VIEW_WIDTH } from '../topdown.js';
import { FF7_HEADING_OFFSET_DEG, FF7_HEADING_SIGN } from './map.js';
import { FF7_WORLD_WORDS } from './place-names.js';
import { FF7_NAMED_ONCE_SEEN, ff7NamedFrom, FF7_WORLD_NAMED, TELLS_NOTHING } from './place-story.js';
import { FF7_WORLD_NAMED_LATER, ff7WorldFromId } from './places.js';
import { ff7FieldLocation, FF7_WORLD_ID } from './source.js';
import { putColour } from './vram.js';
import type { Ff7Entrance } from './world-entrances.js';
import { FF7_WORLD, readFf7WorldBlock, readFf7WorldPictures, worldColourAt, type Ff7WorldPictures, type Ff7WorldTriangle } from './world-files.js';

/*
 * The World Map, drawn from above out of the game's own ground: north up, the whole world on one
 * picture. The state gives z northwards, so the world's z, which runs south, is its negative.
 */
const BLOCK_PIXELS = 256;
/** The ground's pictures are finer than the map's pixels: each pixel is 2 by 2 of them. */
const FINER = 2;
const PICTURE_QUALITY = 85;
/** A block's outline is cells of this many a side. */
const BLOCK_CELLS = 32;
const HYSTERESIS_MS = 500;
const [WIDTH, HEIGHT] = [FF7_WORLD.across * FF7_WORLD.blockUnits, FF7_WORLD.down * FF7_WORLD.blockUnits];
const SCALE = VIEW_WIDTH / WIDTH;
/** The wiki's walkmap: 2 mountain and 12 cliff stop nearly everyone; 3 to 6 are water. */
const WATER: ReadonlySet<number> = new Set([3, 4, 5, 6]);
const STEEP: ReadonlySet<number> = new Set([2, 12]);
const LAND_FILL = '#2f5d50';
const STEEP_FILL = '#5b5148';

const BLOCKS = Array.from({ length: FF7_WORLD.across * FF7_WORLD.down }, (_, block) => ({
    block,
    column: block % FF7_WORLD.across,
    row: Math.floor(block / FF7_WORLD.across),
}));

/** What a triangle has at each of its spots, made of its corners: `second` and `third` are the shares of the last two. */
type ValuesOf = (triangle: Ff7WorldTriangle) => (second: number, third: number) => number;

/** The triangle's reach over the block's spots, and how the two shares run: from the spot (0, 0), a spot across, a spot down. */
interface Spread {
    readonly x: readonly [number, number];
    readonly y: readonly [number, number];
    readonly second: readonly [number, number, number];
    readonly third: readonly [number, number, number];
}

function spreadOf({ corners: [a, b, c] }: Ff7WorldTriangle, size: number): Spread | null {
    const scale = size / FF7_WORLD.blockUnits;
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

/** What the highest ground over each of `size` by `size` spots of a block has there; 0 where there is none. */
function fromAbove(triangles: readonly Ff7WorldTriangle[], size: number, valuesOf: ValuesOf): Uint16Array {
    const values = new Uint16Array(size * size);
    const heights = new Float32Array(size * size).fill(-Infinity);
    for (const triangle of triangles) {
        const spread = spreadOf(triangle, size);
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

function groundColour(pictures: Ff7WorldPictures): ValuesOf {
    return ({ corners: [a, b, c], texture }) => {
        const picture = pictures.textures[texture];
        guardNotNull(picture, 'a texture past the table');
        const [u0, uSecond, uThird, v0, vSecond, vThird] = [a.u, b.u - a.u, c.u - a.u, a.v, b.v - a.v, c.v - a.v];
        const { words } = pictures;
        return (second, third) => worldColourAt(words, picture, Math.floor(u0 + second * uSecond + third * uThird), Math.floor(v0 + second * vSecond + third * vThird));
    };
}

/** The colour the finer spots of a pixel make together, by the console's 5 bits of each; 0 when all are clear. */
function blendAt(fine: Uint16Array, size: number, at: number): number {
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

/** The whole world's picture, a block at a time. */
export function paintFf7World(map: Uint8Array, txz: Uint8Array): AssetOutput {
    const colourOf = groundColour(readFf7WorldPictures(txz));
    const width = FF7_WORLD.across * BLOCK_PIXELS;
    const height = FF7_WORLD.down * BLOCK_PIXELS;
    const pixels = new Uint8Array(4 * width * height);
    const size = BLOCK_PIXELS * FINER;
    for (const { block, column, row } of BLOCKS) {
        const fine = fromAbove(readFf7WorldBlock(map, block), size, colourOf);
        for (let y = 0; y < BLOCK_PIXELS; y++)
            for (let x = 0; x < BLOCK_PIXELS; x++) {
                const colour = blendAt(fine, size, FINER * (y * size + x));
                if (colour !== 0) putColour(pixels, 4 * ((row * BLOCK_PIXELS + y) * width + column * BLOCK_PIXELS + x), colour);
            }
    }
    return { kind: 'image', id: FF7_WORLD_ID, purpose: 'map', encoding: { format: 'webp', quality: PICTURE_QUALITY }, width, height, pixels };
}

type Ground = 'water' | 'land' | 'steep';
const groundOf = (walk: number): Ground => (WATER.has(walk) ? 'water' : STEEP.has(walk) ? 'steep' : 'land');

/** Each row's runs of one kind of ground, as boxes of the drawing. */
function groundRuns(map: Uint8Array): Record<Ground, string[]> {
    const runs: Record<Ground, string[]> = { water: [], land: [], steep: [] };
    const cell = (FF7_WORLD.blockUnits / BLOCK_CELLS) * SCALE;
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    for (const { block, column, row } of BLOCKS) {
        /* one more than the kind, for 0 is no ground at all */
        const walks = fromAbove(readFf7WorldBlock(map, block), BLOCK_CELLS, t => () => t.walk + 1);
        for (let y = 0; y < BLOCK_CELLS; y++) {
            const kinds = Array.from(walks.subarray(y * BLOCK_CELLS, (y + 1) * BLOCK_CELLS), w => (w === 0 ? 'water' : groundOf(w - 1)));
            const starts = kinds.flatMap((kind, x) => (kind === kinds[x - 1] ? [] : [x]));
            for (const [i, start] of starts.entries()) {
                const long = (starts[i + 1] ?? BLOCK_CELLS) - start;
                const [left, top] = [(column * BLOCK_CELLS + start) * cell, (row * BLOCK_CELLS + y) * cell];
                runs[kinds[start] ?? 'water'].push(`M${tenth(left)} ${tenth(top)}H${tenth(left + long * cell)}V${tenth(top + cell)}H${tenth(left)}Z`);
            }
        }
    }
    return runs;
}

/**
 * The names over the World Map, from where each place is entered. The app draws one once its place is reached,
 * which the story's number says (`ff7ReachedWhen`, or later: `FF7_WORLD_NAMED_LATER`): the save keeps no mark for
 * the towns seen (README). One the story has no number for is left out, but for those to be found by looking,
 * and so is one whose name tells nothing.
 */
export function ff7WorldNames(entrances: readonly Ff7Entrance[], nameOf: (field: number) => string): PlaceName[] {
    const names = entrances.flatMap(({ field, x, z }): PlaceName[] => {
        const story = ff7NamedFrom(field);
        const label = FF7_WORLD_WORDS.get(field) ?? nameOf(field);
        const isTold = story !== undefined && story !== TELLS_NOTHING;
        if ((!isTold && !FF7_NAMED_ONCE_SEEN.has(field)) || !/\p{L}/u.test(label)) return [];
        const later = FF7_WORLD_NAMED_LATER.get(field);
        return [{ label, world: [Math.round(x), 0, 0 - Math.round(z)], area: later === undefined ? ff7FieldLocation(field) : ff7WorldFromId(later) }];
    });
    /* the app gives room to the first ones first: a second way in to a mountain comes after every town */
    const isAgain = (name: PlaceName, i: number): boolean => names.findIndex(n => n.label === name.label) < i;
    return [...names.filter((n, i) => !isAgain(n, i)), ...names.filter(isAgain)];
}

export interface Ff7WorldMap {
    readonly drawing: FloorplanDrawingOutput;
    readonly location: LocationMeta;
}

/** `placeNames` are drawn over it, each once the story has reached its place (`ff7WorldNames`). */
export function ff7WorldMap(map: Uint8Array, placeNames: PlaceName[] = []): Ff7WorldMap {
    const viewBox: [number, number] = [VIEW_WIDTH, HEIGHT * SCALE];
    const { land, steep } = groundRuns(map);
    const corners: readonly (readonly [string, MapLandmark['world']])[] = [
        ['nw', [0, 0, 0]],
        ['ne', [WIDTH, 0, 0]],
        ['sw', [0, 0, 0 - HEIGHT]],
    ];
    return {
        drawing: {
            width: viewBox[0],
            height: viewBox[1],
            /* one path each: thousands of boxes a phone would else draw one by one */
            layers: [{ fill: LAND_FILL, paths: [land.join('')] }, { fill: STEEP_FILL, paths: [steep.join('')] }].filter(l => l.paths[0] !== ''),
        },
        location: {
            name: 'World Map',
            reachedWhen: FF7_WORLD_NAMED,
            map: {
                viewBox,
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id: FF7_WORLD_ID,
                        name: 'World Map',
                        priority: 1,
                        rooms: [],
                        svg: `maps/${FF7_WORLD_ID}.svg`,
                        affine: [SCALE, 0, 0, 0, 0 - SCALE, 0],
                        viewBox,
                        headingOffsetDeg: FF7_HEADING_OFFSET_DEG,
                        headingSign: FF7_HEADING_SIGN,
                        landmarks: corners.map(([id, world]): MapLandmark => ({ id: `cal_world_${id}`, label: 'Map corner', world, kind: 'calibration' })),
                        ...(placeNames.length > 0 ? { placeNames } : {}),
                    },
                ],
            },
        },
    };
}
