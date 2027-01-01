import type { AssetOutput, FloorplanDrawingOutput, MapLandmark, MapLayer } from '@mabelguide/sdk';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import { isBof4Exit, type Bof4Block, type Bof4Floor } from './block.js';
import type { Bof4Goal } from './goals.js';
import type { Bof4Ground } from './ground.js';
import type { Bof4Keeper, Bof4Trade } from './keepers.js';
import { bof4Drawing } from './outline.js';
import { BOF4_CELL_PIXELS, paintBof4Floor, type Bof4Window } from './paint.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { bof4Room, BOF4_WORLD, type Bof4Place } from './places.js';
import { bof4MapName } from './map-number.js';
import { type Bof4Spot } from './program.js';
import { bof4RoomKey, bof4WayOut, type Bof4RoomNames } from './rooms.js';
import { bof4GoalPin } from './story.js';
import type { Bof4Figure } from './there.js';
import type { Bof4Treasure } from './treasure.js';
import type { Bof4Exit } from './ways.js';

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

/** Something to pick up on a floor, with the disc's own name of it. */
export interface Bof4Prize extends Bof4Treasure {
    readonly holds: string;
}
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
    /** The place's rooms by what they are called. */
    readonly names: Bof4RoomNames;
    readonly prizes: readonly Bof4Prize[];
    readonly figures: readonly Bof4Figure[];
    readonly keepers: readonly Bof4Keeper[];
    readonly goals: readonly Bof4Goal[];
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

/** How far apart, in cells, two ways to the same place are still one: along a clearing's edge every gap in the trees is a way to the World Map. */
const [NEAR, NEAR_WORLD] = [2, 9];
const isToWorld = ({ to, leads: [first] }: Bof4Exit): boolean => to === 'world' || (first !== undefined && bof4MapName(first.map) === BOF4_WORLD.file);

/** The ways out, with those that lie side by side and lead to the same made one. */
function waysOf(exits: readonly Bof4Exit[]): Bof4Exit[] {
    const ways: Bof4Exit[] = [];
    const keyOf = ({ to, leads }: Bof4Exit): string => `${to} ${leads.map(({ map, section }) => `${map}:${section}`).join(' ')}`;
    for (const exit of exits) {
        const beside = ways.findIndex(w => keyOf(w) === keyOf(exit) && w.cells.some(a => exit.cells.some(b => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) <= (isToWorld(exit) ? NEAR_WORLD : NEAR))));
        const known = ways[beside];
        if (known) ways[beside] = { ...known, cells: [...known.cells, ...exit.cells] };
        else ways.push(exit);
    }
    return ways;
}

const spotOn = ({ slopes, width }: Bof4Ground, { x, z }: Bof4Spot): Vec3 => [x + 0.5, slopes[z * width + x]?.height ?? 0, z + 0.5];

function exitPins(id: string, { place, file, section, ground, exits, names }: Bof4Level): MapLandmark[] {
    const { width, walked, cells } = ground;
    return waysOf(exits).flatMap((way, i): MapLandmark[] => {
        const open = way.cells.filter(({ x, z }) => walked[z * width + x] === 1 && isBof4Exit(cells[z * width + x] ?? 0));
        const middle = open[open.length >> 1];
        return middle ? [{ id: `exit_${id}_${i}`, ...bof4WayOut(place, bof4RoomKey({ file, section }), way, names), world: spotOn(ground, middle), kind: 'exit' }] : [];
    });
}

const LOOKS = { chest: 'Treasure chest', bag: 'Bag', hidden: 'Something hidden' } as const;
const prizePins = (id: string, { ground, prizes }: Bof4Level): MapLandmark[] => prizes.flatMap(({ set, mark, look, at, holds, goneWhen }) => treasurePins({
    id: `${set}_${id}_${mark}`, label: LOOKS[look], world: spotOn(ground, at), kind: 'poi', category: PIN_CATEGORIES.treasure, tint: 'yellow',
    collectedBy: { bit: { set, index: mark >> 3, mask: 1 << (mark & 7) } }, contents: holds, ...(goneWhen ? { hiddenWhen: goneWhen } : {}),
}));

const TRADES: Readonly<Record<Bof4Trade, { readonly label: string; readonly says: string }>> = { shop: { label: 'Shop', says: 'Sells' }, inn: { label: 'Inn', says: '' }, fish: { label: 'Fish trader', says: 'Gives' } };
const keeperPins = (id: string, { ground, keepers }: Bof4Level): MapLandmark[] => keepers.map(({ trade, at, has, goneWhen }, i) => ({
    id: `${trade}_${id}_${i}`, label: TRADES[trade].label, world: spotOn(ground, at), kind: 'npc', category: PIN_CATEGORIES.trade,
    ...(has.length > 0 ? { context: `${TRADES[trade].says} ${has.join(trade === 'fish' ? '; ' : ', ')}.` } : {}), ...(goneWhen ? { hiddenWhen: goneWhen } : {}),
}));

/** Drawn only while Next is that step. */
const goalPins = ({ ground, goals }: Bof4Level): MapLandmark[] => goals.map(({ step: { id, at: locationId, title }, at }) => (
    { id: bof4GoalPin(id), label: title, world: spotOn(ground, at), kind: 'poi', goal: { locationId, pinId: bof4GoalPin(id) } }
));

export interface Bof4Drawn {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}
export function bof4Layer(level: Bof4Level): Bof4Drawn {
    const { map, floors, ground, name } = level;
    const [id, window] = [bof4LayerId(level), bof4WindowOf(ground)];
    const scale = VIEW_WIDTH / Math.max(window.width, window.height);
    const viewBox: [number, number] = [window.width * scale, window.height * scale];
    const pins = [...exitPins(id, level), ...prizePins(id, level), ...keeperPins(id, level), ...goalPins(level)];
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
    const { ground, figures } = level;
    const window = bof4WindowOf(ground);
    const heights = Float32Array.from(ground.slopes, (slope, cell) => (ground.walked[cell] === 1 && slope ? slope.height * (HEAD_ROOM / 2) + HEAD_ROOM : Infinity));
    const picture = paintBof4Floor(block, vram, section, { ceiling: { width: ground.width, heights }, window, figures, cellPixels: cellPixels(Math.max(window.width, window.height)) });
    return { kind: 'image', id: bof4LayerId(level), purpose: 'map', encoding: { format: 'webp', lossless: true }, ...picture };
}
