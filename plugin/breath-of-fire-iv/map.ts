import type { AssetOutput, FloorplanDrawingOutput, MapLandmark, MapLayer } from '@mabelguide/sdk';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { isBof4Exit, type Bof4Block, type Bof4Floor } from './block.js';
import type { Bof4Ground } from './ground.js';
import { bof4Drawing } from './outline.js';
import { BOF4_CELL_PIXELS, paintBof4Floor, type Bof4Window } from './paint.js';
import { bof4PlaceOf, bof4Room, type Bof4Place } from './places.js';
import { bof4MapName, type Bof4Exit, type Bof4Spot } from './program.js';

/*
 * A floor on the Map is the game's own ground from straight above, as its cells lie: x to the right and z down. The
 * state's place is in cells too, so a layer only moves it and makes it larger. The game's own view is an eighth of a
 * turn from it.
 */
const MARGIN_CELLS = 6;
const MIN_PINS = 3;
const HEAD_ROOM = 256;
/** A small room is drawn at twice its textures' size, and a wide field at less, so that no picture is past this. */
const [SMALL_PX, MOST_PX] = [1024, 1600];
const WORLD_MAP = 'E005';

export interface Bof4Level {
    readonly place: Bof4Place;
    readonly file: string;
    readonly map: number;
    /** The section, and which of its floors with cells of its own this is. */
    readonly section: number;
    readonly level: number;
    readonly name: string;
    readonly floors: readonly number[];
    readonly ground: Bof4Ground;
    readonly exits: readonly Bof4Exit[];
}
export const bof4LayerId = ({ file, section, level }: Pick<Bof4Level, 'file' | 'section' | 'level'>): string => `${file.toLowerCase()}-${section}-${level}`;

/** What of a floor is drawn: all that can be walked, and some way round it. */
export function bof4WindowOf({ width, height, walked }: Bof4Ground): Bof4Window {
    let [left, top, right, bottom] = [width, height, 0, 0];
    walked.forEach((is, cell) => {
        if (is === 0) return;
        const [x, z] = [cell % width, Math.floor(cell / width)];
        [left, top, right, bottom] = [Math.min(left, x), Math.min(top, z), Math.max(right, x + 1), Math.max(bottom, z + 1)];
    });
    if (right === 0) return { x: 0, z: 0, width, height };
    const [x, z] = [Math.max(0, left - MARGIN_CELLS), Math.max(0, top - MARGIN_CELLS)];
    return { x, z, width: Math.min(width, right + MARGIN_CELLS) - x, height: Math.min(height, bottom + MARGIN_CELLS) - z };
}

interface Way {
    readonly to: string | null;
    readonly cells: readonly Bof4Spot[];
}
/** The ways out, with those that lie side by side and lead to the same made one. */
function waysOf(exits: readonly Bof4Exit[]): Way[] {
    const ways: Way[] = [];
    for (const { map, section, cells } of exits) {
        const to = `${map}:${section}`;
        const beside = ways.findIndex(w => w.to === to && w.cells.some(a => cells.some(b => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) <= 2)));
        const known = ways[beside];
        if (known) ways[beside] = { to, cells: [...known.cells, ...cells] };
        else ways.push({ to, cells });
    }
    return ways;
}

function wayOut(here: Bof4Place, to: string | null): Pick<MapLandmark, 'label' | 'area'> {
    const file = to === null ? null : bof4MapName(Number(to.split(':')[0]));
    if (file === WORLD_MAP) return { label: 'To the World Map' };
    const there = bof4PlaceOf(file);
    if (there === undefined) return { label: 'Way out' };
    return there === here ? { label: 'To another part', area: here.id } : { label: `To ${there.name}`, area: there.id };
}

function exitPins({ place, file, section, level, ground, exits }: Bof4Level): MapLandmark[] {
    const { width, walked, cells, slopes } = ground;
    const id = bof4LayerId({ file, section, level });
    return waysOf(exits).flatMap(({ to, cells: spots }, i): MapLandmark[] => {
        const open = spots.filter(({ x, z }) => walked[z * width + x] === 1 && isBof4Exit(cells[z * width + x] ?? 0));
        const middle = open[open.length >> 1];
        if (!middle) return [];
        const { x, z } = middle;
        return [{ id: `exit_${id}_${i}`, ...wayOut(place, to), world: [x + 0.5, slopes[z * width + x]?.height ?? 0, z + 0.5], kind: 'exit' }];
    });
}

export interface Bof4Drawn {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}
export function bof4Layer(level: Bof4Level): Bof4Drawn {
    const { map, floors, ground, name } = level;
    const [id, window] = [bof4LayerId(level), bof4WindowOf(ground)];
    const scale = VIEW_WIDTH / Math.max(window.width, window.height);
    const viewBox: [number, number] = [window.width * scale, window.height * scale];
    const pins = exitPins(level);
    const corners: Vec3[] = [[window.x, 0, window.z], [window.x + window.width, 0, window.z], [window.x, 0, window.z + window.height]];
    const marks = corners.slice(0, Math.max(0, MIN_PINS - pins.length)).map((world, i): MapLandmark => ({ id: `cal_${id}_${i}`, label: 'Map corner', world, kind: 'calibration' }));
    const rooms = floors.map(floor => bof4Room(map, floor));
    return {
        layer: {
            id, name, priority: rooms.reduce((least, room) => Math.min(least, room)), rooms, svg: `maps/${id}.svg`,
            affine: [scale, 0, 0 - window.x * scale, 0, scale, 0 - window.z * scale], viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...marks],
        },
        drawing: bof4Drawing(ground, ([x, , z]) => [(x - window.x) * scale, (z - window.z) * scale], viewBox),
    };
}

const cellPixels = (cells: number): number => (cells * BOF4_CELL_PIXELS * 2 <= SMALL_PX ? BOF4_CELL_PIXELS * 2 : Math.min(BOF4_CELL_PIXELS, Math.floor(MOST_PX / cells)));

export function bof4Picture(level: Bof4Level, block: Bof4Block, vram: Uint16Array, section: readonly Bof4Floor[]): AssetOutput {
    const { ground } = level;
    const window = bof4WindowOf(ground);
    const heights = Float32Array.from(ground.slopes, (slope, cell) => (ground.walked[cell] === 1 && slope ? slope.height * (HEAD_ROOM / 2) + HEAD_ROOM : Infinity));
    const picture = paintBof4Floor(block, vram, section, { ceiling: { width: ground.width, heights }, window, cellPixels: cellPixels(Math.max(window.width, window.height)) });
    return { kind: 'image', id: bof4LayerId(level), purpose: 'map', encoding: { format: 'webp', lossless: true }, ...picture };
}
