import { guardNotNull, type AssetOutput, type FloorplanDrawingOutput, type LocationMeta, type MapLandmark } from '@mabelguide/sdk';
import { blendFiner, FINER, highestGround, type ValuesOf } from '../highest-ground.js';
import { putColour } from '../psx-vram.js';
import { VIEW_WIDTH } from '../topdown.js';
import { FF9_HEADING_OFFSET_DEG, FF9_HEADING_SIGN } from './map.js';
import { ff9ColourAt, isOwnPicture, type Ff9WorldBlock, type Ff9WorldGround, type Ff9WorldTriangle } from './world-files.js';
import { FF9_WORLD, type Ff9World } from './world-times.js';

/*
 * The World Map, drawn from above out of the game's own ground: north up, the whole world on one picture. The
 * game's x runs east and its z south from 0 down, so north is up in z as it is in a field.
 */
const BLOCK_PIXELS = 128;
const PICTURE_QUALITY = 85;
/** A block's outline is cells of this many a side. */
const BLOCK_CELLS = 16;
const HYSTERESIS_MS = 500;
/** The story's number as the party first comes out on it. */
const FIRST_OUTSIDE = 2400;
const [WIDTH, HEIGHT] = [FF9_WORLD.across * FF9_WORLD.blockUnits, FF9_WORLD.down * FF9_WORLD.blockUnits];
const SCALE = VIEW_WIDTH / WIDTH;
/** The kinds that are mountain sides, by how steep they lie and how they are painted (README). */
const STEEP: ReadonlySet<number> = new Set([49, 58, 59]);
const LAND_FILL = '#2f5d50';
const STEEP_FILL = '#5b5148';

const BLOCKS = Array.from({ length: FF9_WORLD.across * FF9_WORLD.down }, (_, i) => ({ column: i % FF9_WORLD.across, row: Math.floor(i / FF9_WORLD.across) }));

function groundColour({ own }: Ff9WorldBlock, shared: Uint16Array): ValuesOf<Ff9WorldTriangle> {
    return triangle => {
        const words = isOwnPicture(triangle) ? own : shared;
        guardNotNull(words, 'a town whose pictures are nowhere on the World Map');
        const [a, b, c] = triangle.corners;
        const [uSecond, uThird, vSecond, vThird] = [b.u - a.u, c.u - a.u, b.v - a.v, c.v - a.v];
        return (second, third) => ff9ColourAt(words, triangle, Math.floor(a.u + second * uSecond + third * uThird), Math.floor(a.v + second * vSecond + third * vThird));
    };
}

/** The open sea, as a block that is nothing but the sea has it: for the blocks the game leaves out for being that. */
function openSea(blocks: readonly { readonly block: Ff9WorldBlock; readonly colours: Uint16Array }[]): Uint16Array {
    const kinds = new Map<number, number>();
    for (const { block } of blocks) for (const t of block.triangles) if (t.isWater) kinds.set(t.kind, (kinds.get(t.kind) ?? 0) + 1);
    const deep = [...kinds].sort(([, a], [, b]) => b - a)[0]?.[0];
    const open = blocks.find(({ block }) => block.triangles.every(t => t.isWater && t.kind === deep));
    guardNotNull(open, 'no block of the World Map is open sea');
    return open.colours;
}

/** The whole world's picture, a block at a time. */
export function paintFf9World(id: string, ground: Ff9WorldGround, shared: Uint16Array): AssetOutput {
    const [width, height] = [FF9_WORLD.across * BLOCK_PIXELS, FF9_WORLD.down * BLOCK_PIXELS];
    const size = BLOCK_PIXELS * FINER;
    const painted = BLOCKS.map(({ column, row }) => {
        const block = ground.block(column, row);
        if (block === null) return null;
        const fine = highestGround(block.triangles, { size, units: FF9_WORLD.blockUnits }, groundColour(block, shared));
        const colours = new Uint16Array(BLOCK_PIXELS * BLOCK_PIXELS);
        for (let y = 0; y < BLOCK_PIXELS; y++) for (let x = 0; x < BLOCK_PIXELS; x++) colours[y * BLOCK_PIXELS + x] = blendFiner(fine, size, FINER * (y * size + x));
        return { block, colours };
    });
    const sea = openSea(painted.filter(p => p !== null));
    const pixels = new Uint8Array(4 * width * height);
    for (const [i, { column, row }] of BLOCKS.entries()) {
        const colours = painted[i]?.colours ?? sea;
        for (let y = 0; y < BLOCK_PIXELS; y++) {
            const line = (row * BLOCK_PIXELS + y) * width + column * BLOCK_PIXELS;
            for (let x = 0; x < BLOCK_PIXELS; x++) {
                const spot = y * BLOCK_PIXELS + x;
                const colour = colours[spot] ?? 0;
                putColour(pixels, 4 * (line + x), colour === 0 ? (sea[spot] ?? 0) : colour);
            }
        }
    }
    return { kind: 'image', id, purpose: 'map', encoding: { format: 'webp', quality: PICTURE_QUALITY }, width, height, pixels };
}

type Ground = 'water' | 'land' | 'steep';
const GROUNDS: readonly Ground[] = ['water', 'land', 'steep'];
const groundOf = ({ isWater, kind }: Ff9WorldTriangle): number => (isWater ? 0 : STEEP.has(kind) ? 2 : 1);

/** Each row's runs of one kind of ground, as boxes of the drawing. */
function groundRuns(ground: Ff9WorldGround): Record<Ground, string[]> {
    const runs: Record<Ground, string[]> = { water: [], land: [], steep: [] };
    const cell = (FF9_WORLD.blockUnits / BLOCK_CELLS) * SCALE;
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    for (const { column, row } of BLOCKS) {
        const block = ground.block(column, row);
        if (block === null) continue;
        /* one more than the kind, for 0 is no ground at all */
        const kinds = highestGround(block.triangles, { size: BLOCK_CELLS, units: FF9_WORLD.blockUnits }, t => () => groundOf(t) + 1);
        for (let y = 0; y < BLOCK_CELLS; y++) {
            const line = Array.from(kinds.subarray(y * BLOCK_CELLS, (y + 1) * BLOCK_CELLS), k => GROUNDS[Math.max(0, k - 1)] ?? 'water');
            const starts = line.flatMap((kind, x) => (kind === line[x - 1] ? [] : [x]));
            for (const [i, start] of starts.entries()) {
                const end = starts[i + 1] ?? BLOCK_CELLS;
                const [left, right, top] = [start, end, y].map((n, side) => (n + (side === 2 ? row : column) * BLOCK_CELLS) * cell);
                runs[line[start] ?? 'water'].push(`M${tenth(left ?? 0)} ${tenth(top ?? 0)}H${tenth(right ?? 0)}V${tenth((top ?? 0) + cell)}H${tenth(left ?? 0)}Z`);
            }
        }
    }
    return runs;
}

export interface Ff9WorldMap {
    readonly drawing: FloorplanDrawingOutput;
    readonly location: LocationMeta;
}

/** `places` are the pins of the ways into places (`ff9WorldPins`). */
export function ff9WorldMap(ground: Ff9WorldGround, { id, from }: Ff9World, places: readonly MapLandmark[] = []): Ff9WorldMap {
    const viewBox: [number, number] = [VIEW_WIDTH, HEIGHT * SCALE];
    const { land, steep } = groundRuns(ground);
    const corners: readonly (readonly [string, MapLandmark['world']])[] = [['nw', [0, 0, 0]], ['ne', [WIDTH, 0, 0]], ['sw', [0, 0, 0 - HEIGHT]]];
    return {
        drawing: {
            width: viewBox[0],
            height: viewBox[1],
            /* one path each: thousands of boxes a phone would else draw one by one */
            layers: [{ fill: LAND_FILL, paths: [land.join('')] }, { fill: STEEP_FILL, paths: [steep.join('')] }].filter(l => l.paths[0] !== ''),
        },
        location: {
            name: 'World Map',
            reachedWhen: { counter: 'storyProgress', gte: Math.max(from, FIRST_OUTSIDE) },
            map: {
                viewBox,
                hysteresisMs: HYSTERESIS_MS,
                layers: [{
                    id,
                    name: 'World Map',
                    priority: 1,
                    rooms: [],
                    svg: `maps/${id}.svg`,
                    affine: [SCALE, 0, 0, 0, 0 - SCALE, 0],
                    viewBox,
                    headingOffsetDeg: FF9_HEADING_OFFSET_DEG,
                    headingSign: FF9_HEADING_SIGN,
                    landmarks: [...places, ...corners.map(([corner, world]): MapLandmark => ({ id: `cal_world_${corner}`, label: 'Map corner', world, kind: 'calibration' }))],
                }],
            },
        },
    };
}
