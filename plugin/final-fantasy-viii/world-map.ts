import type { AssetOutput, FloorplanDrawingOutput, LocationMeta, MapLandmark, MapLayer } from '@mabelguide/sdk';
import { blendFiner, FINER, highestGround, type ValuesOf } from '../highest-ground.js';
import { putColour } from '../psx-vram.js';
import { VIEW_WIDTH } from '../topdown.js';
import { FF8_HEADING_OFFSET_DEG, FF8_HEADING_SIGN } from './map.js';
import { FF8_WORLD_REDRAWN_AT, ff8FieldLocation, ff8WorldAt } from './places.js';
import { FF8_WORLD, type Ff8Landing, type Ff8WorldFace, type Ff8WorldFiles } from './world-files.js';

/*
 * The World Map, drawn from above out of the game's own ground: north up, the whole world on one picture. The
 * game's x runs east and its z south, both from the middle of the world.
 */
const PIECE_PIXELS = 96;
const PICTURE_QUALITY = 85;
/** A piece's outline is cells of this many a side. */
const PIECE_CELLS = 12;
const HYSTERESIS_MS = 500;
const [WIDTH, HEIGHT] = [FF8_WORLD.across * FF8_WORLD.pieceUnits, FF8_WORLD.down * FF8_WORLD.pieceUnits];
const SCALE = VIEW_WIDTH / WIDTH;
type PlaceName = NonNullable<MapLayer['placeNames']>[number];
/** The kind of ground nobody walks or drives over: mountains. */
const STEEP = 29;
const LAND_FILL = '#2f5d50';
const STEEP_FILL = '#5b5148';
const [LAND_CELL, STEEP_CELL] = [2, 3];

const PIECES = Array.from({ length: FF8_WORLD.across * FF8_WORLD.down }, (_, i) => ({ column: i % FF8_WORLD.across, row: Math.floor(i / FF8_WORLD.across) }));

const coloursOf = (files: Ff8WorldFiles): ValuesOf<Ff8WorldFace> => face => {
    const [a, b, c] = face.corners;
    const [uSecond, uThird, vSecond, vThird] = [b.u - a.u, c.u - a.u, b.v - a.v, c.v - a.v];
    return (second, third) => files.colourAt(face, Math.floor(a.u + second * uSecond + third * uThird), Math.floor(a.v + second * vSecond + third * vThird));
};

export function paintFf8World(files: Ff8WorldFiles, stage: number): AssetOutput {
    const [width, height] = [FF8_WORLD.across * PIECE_PIXELS, FF8_WORLD.down * PIECE_PIXELS];
    const size = PIECE_PIXELS * FINER;
    const pixels = new Uint8Array(4 * width * height);
    for (const { column, row } of PIECES) {
        const fine = highestGround(files.piece(column, row, stage), { size, units: FF8_WORLD.pieceUnits }, coloursOf(files));
        for (let y = 0; y < PIECE_PIXELS; y++) {
            const line = (row * PIECE_PIXELS + y) * width + column * PIECE_PIXELS;
            for (let x = 0; x < PIECE_PIXELS; x++) putColour(pixels, 4 * (line + x), blendFiner(fine, size, FINER * (y * size + x)));
        }
    }
    return { kind: 'image', id: ff8WorldAt(stage), purpose: 'map', encoding: { format: 'webp', quality: PICTURE_QUALITY }, width, height, pixels };
}

/** Each row's runs of land and of mountains, as boxes of the drawing. */
function groundRuns(files: Ff8WorldFiles, stage: number): { land: string; steep: string } {
    const runs = new Map([[LAND_CELL, ''], [STEEP_CELL, '']]);
    const cell = (FF8_WORLD.pieceUnits / PIECE_CELLS) * SCALE;
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    for (const { column, row } of PIECES) {
        const kinds = highestGround(files.piece(column, row, stage), { size: PIECE_CELLS, units: FF8_WORLD.pieceUnits }, face => () => (face.from === 'sea' ? 1 : face.kind === STEEP ? STEEP_CELL : LAND_CELL));
        for (let y = 0; y < PIECE_CELLS; y++) {
            const line = Array.from(kinds.subarray(y * PIECE_CELLS, (y + 1) * PIECE_CELLS));
            const starts = line.flatMap((kind, x) => (kind === line[x - 1] ? [] : [x]));
            for (const [i, start] of starts.entries()) {
                const kind = line[start] ?? 0;
                const before = runs.get(kind);
                if (before === undefined) continue;
                const [left, right] = [start, starts[i + 1] ?? PIECE_CELLS].map(n => tenth((n + column * PIECE_CELLS) * cell));
                const top = (y + row * PIECE_CELLS) * cell;
                runs.set(kind, `${before}M${left} ${tenth(top)}H${right}V${tenth(top + cell)}H${left}Z`);
            }
        }
    }
    return { land: runs.get(LAND_CELL) ?? '', steep: runs.get(STEEP_CELL) ?? '' };
}

/** A place that lets the player out onto the World Map, and which of its ways out that is. */
export interface Ff8WorldPlace {
    readonly field: number;
    readonly landing: number;
    readonly name: string;
}

/** Each place's name where it lets the player out, drawn once they have been there. The app gives room to the first ones first, so a second way out of a place comes after every other. */
export function ff8WorldNames(places: readonly Ff8WorldPlace[], landings: readonly (Ff8Landing | null)[]): PlaceName[] {
    const names = places.flatMap(({ field, landing, name }): PlaceName[] => {
        const at = landings[landing];
        return at && /\p{L}/u.test(name) ? [{ label: name, world: [at.x, at.height, at.z], area: ff8FieldLocation(field) }] : [];
    });
    const isAgain = (name: PlaceName, i: number): boolean => names.findIndex(n => n.label === name.label) < i;
    return [...names.filter((n, i) => !isAgain(n, i)), ...names.filter(isAgain)];
}

/** A name is left out where a pin says the same. */
export function ff8WorldMap(files: Ff8WorldFiles, stage: number, { names, pins }: { readonly names: readonly PlaceName[]; readonly pins: readonly MapLandmark[] }): { readonly drawing: FloorplanDrawingOutput; readonly location: LocationMeta } {
    const viewBox: [number, number] = [VIEW_WIDTH, HEIGHT * SCALE];
    const { land, steep } = groundRuns(files, stage);
    const id = ff8WorldAt(stage);
    const from = FF8_WORLD_REDRAWN_AT[stage - 1];
    const placeNames = names.filter(n => !pins.some(p => p.label === n.label));
    const { west, north } = FF8_WORLD;
    const corners: readonly (readonly [string, MapLandmark['world']])[] = [['nw', [west, 0, north]], ['ne', [west + WIDTH, 0, north]], ['sw', [west, 0, north + HEIGHT]]];
    return {
        /* one path each: thousands of boxes a phone would else draw one by one */
        drawing: { width: viewBox[0], height: viewBox[1], layers: [{ fill: LAND_FILL, paths: [land] }, { fill: STEEP_FILL, paths: [steep] }] },
        location: {
            name: 'World Map',
            ...(from === undefined ? {} : { reachedWhen: { counter: 'storyProgress', gte: from } }),
            map: {
                viewBox,
                hysteresisMs: HYSTERESIS_MS,
                layers: [{
                    id,
                    name: 'World Map',
                    priority: 1,
                    rooms: [],
                    svg: `maps/${id}.svg`,
                    affine: [SCALE, 0, 0 - SCALE * west, 0, SCALE, 0 - SCALE * north],
                    viewBox,
                    headingOffsetDeg: FF8_HEADING_OFFSET_DEG,
                    headingSign: FF8_HEADING_SIGN,
                    landmarks: [...pins, ...corners.map(([corner, world]): MapLandmark => ({ id: `cal_world_${corner}`, label: 'Map corner', world, kind: 'calibration' }))],
                    ...(placeNames.length > 0 ? { placeNames } : {}),
                }],
            },
        },
    };
}
