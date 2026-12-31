import { guardNotNull, type AssetOutput, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark, type PlaceName } from '@mabelguide/sdk';
import { blendFiner, FINER, highestGround, type ValuesOf } from '../highest-ground.js';
import { VIEW_WIDTH } from '../topdown.js';
import { FF7_HEADING_OFFSET_DEG, FF7_HEADING_SIGN } from './map.js';
import { FF7_WORLD_WORDS } from './place-names.js';
import { FF7_NAMED_ONCE_SEEN, ff7NamedFrom, FF7_WORLD_NAMED, TELLS_NOTHING } from './place-story.js';
import { FF7_WORLD_NAMED_LATER, ff7WorldFromId, ff7FieldLocation, FF7_WORLD_ID } from './places.js';
import { putColour } from '../psx-vram.js';
import type { Ff7Entrance } from './world-entrances.js';
import { FF7_WORLD, readFf7WorldBlock, readFf7WorldPictures, worldColourAt, type Ff7WorldPictures, type Ff7WorldTriangle } from './world-files.js';

/*
 * The World Map, drawn from above out of the game's own ground: north up, the whole world on one
 * picture. The state gives z northwards, so the world's z, which runs south, is its negative.
 */
const BLOCK_PIXELS = 256;
const PICTURE_QUALITY = 85;
/** A block's outline is cells of this many a side. */
const BLOCK_CELLS = 32;
const HYSTERESIS_MS = 500;
const [WIDTH, HEIGHT] = [FF7_WORLD.across * FF7_WORLD.blockUnits, FF7_WORLD.down * FF7_WORLD.blockUnits];
const SCALE = VIEW_WIDTH / WIDTH;
/** The wiki's walkmap: 2 mountain and 12 cliff stop nearly everyone; 3 to 6 are water. */
const WATER: ReadonlySet<number> = new Set([3, 4, 5, 6]);
const STEEP: ReadonlySet<number> = new Set([2, 12]);
const MARSH = 7;
const LAND_FILL = '#2f5d50';
const STEEP_FILL = '#5b5148';

const BLOCKS = Array.from({ length: FF7_WORLD.across * FF7_WORLD.down }, (_, block) => ({
    block,
    column: block % FF7_WORLD.across,
    row: Math.floor(block / FF7_WORLD.across),
}));

function groundColour(pictures: Ff7WorldPictures): ValuesOf<Ff7WorldTriangle> {
    return ({ corners: [a, b, c], texture }) => {
        const picture = pictures.textures[texture];
        guardNotNull(picture, 'a texture past the table');
        const [u0, uSecond, uThird, v0, vSecond, vThird] = [a.u, b.u - a.u, c.u - a.u, a.v, b.v - a.v, c.v - a.v];
        const { words } = pictures;
        return (second, third) => worldColourAt(words, picture, Math.floor(u0 + second * uSecond + third * uThird), Math.floor(v0 + second * vSecond + third * vThird));
    };
}

/** The whole world's picture, a block at a time. */
export function paintFf7World(map: Uint8Array, txz: Uint8Array): AssetOutput {
    const colourOf = groundColour(readFf7WorldPictures(txz));
    const width = FF7_WORLD.across * BLOCK_PIXELS;
    const height = FF7_WORLD.down * BLOCK_PIXELS;
    const pixels = new Uint8Array(4 * width * height);
    const size = BLOCK_PIXELS * FINER;
    for (const { block, column, row } of BLOCKS) {
        const fine = highestGround(readFf7WorldBlock(map, block), { size, units: FF7_WORLD.blockUnits }, colourOf);
        for (let y = 0; y < BLOCK_PIXELS; y++)
            for (let x = 0; x < BLOCK_PIXELS; x++) {
                const colour = blendFiner(fine, size, FINER * (y * size + x));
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
        const walks = highestGround(readFf7WorldBlock(map, block), { size: BLOCK_CELLS, units: FF7_WORLD.blockUnits }, t => () => t.walk + 1);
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

/** The middle of the one marsh the world has; null for a made-up world without. */
export function ff7Marsh(map: Uint8Array): { readonly x: number; readonly z: number } | null {
    const corners = BLOCKS.flatMap(({ block }) => {
        const [column, row] = [block % FF7_WORLD.across, Math.floor(block / FF7_WORLD.across)];
        const wet = readFf7WorldBlock(map, block).filter(({ walk }) => walk === MARSH);
        return wet.flatMap(t => t.corners.map(({ x, z }) => ({ x: column * FF7_WORLD.blockUnits + x, z: row * FF7_WORLD.blockUnits + z })));
    });
    const middle = (of: 'x' | 'z'): number => corners.reduce((sum, corner) => sum + corner[of], 0) / corners.length;
    return corners.length === 0 ? null : { x: middle('x'), z: middle('z') };
}

export interface Ff7WorldMap {
    readonly drawing: FloorplanDrawingOutput;
    readonly location: LocationMeta;
}

/** `placeNames` are drawn over it, each once the story has reached its place (`ff7WorldNames`). */
export function ff7WorldMap(map: Uint8Array, placeNames: PlaceName[] = [], pins: readonly MapLandmark[] = []): Ff7WorldMap {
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
                        landmarks: [...corners.map(([id, world]): MapLandmark => ({ id: `cal_world_${id}`, label: 'Map corner', world, kind: 'calibration' })), ...pins],
                        ...(placeNames.length > 0 ? { placeNames } : {}),
                    },
                ],
            },
        },
    };
}
