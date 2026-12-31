import type { AssetOutput, FloorplanDrawingOutput, MapLandmark, MapLayer } from '@mabelguide/sdk';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import type { Spot, SuikodenGround } from './ground.js';
import { SUIKODEN_ITEMS } from './names.js';
import type { SuikodenPicture } from './paint.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SUIKODEN_MARKS_SET, suikodenFileOf, suikodenPlaceOf, suikodenRoom, suikodenRoomName, SUIKODEN_ZONES, suikodenWorldOf, type SuikodenPlace, type SuikodenWorldPart } from './places.js';
import type { SuikodenGift, SuikodenWay } from './script.js';
import type { SuikodenDoor, SuikodenTreasure } from './ways.js';
import { WORLD_TILES, type SuikodenWorld, type SuikodenWorldPoint } from './world-files.js';

/*
 * A screen on the Map is the game's own ground, seen as the game shows it: from above, up is up. The state's place is
 * (x, 0, y) in halves of a tile, and in whole tiles on the World Map, so a layer only makes it larger.
 */
export const FLOOR = '#3b3358';
const WALL = '#e6d9b8';
const WALL_WIDTH = 2.2;
export const LAND = '#4c5a3c';
const MIN_PINS = 3;
const TREASURE = 'Treasure';
/** A small screen's pixels are drawn double, so the app's own smoothing keeps their edges. */
const DOUBLED_UP_TO_PX = 640;

interface Frame {
    readonly scale: number;
    readonly viewBox: [number, number];
}
export const frameOf = (width: number, height: number): Frame => {
    const scale = VIEW_WIDTH / Math.max(width, height);
    return { scale, viewBox: [width * scale, height * scale] };
};
const tenth = (n: number): number => Math.round(n * 10) / 10;

/** The cells that are 1, as one drawing: each row's runs filled, and a line wherever one ends. */
export function outlineOf(cells: Uint8Array, width: number, height: number, scale: number): { fill: string[]; edges: string[] } {
    const isIn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && cells[y * width + x] === 1;
    const point = (x: number, y: number): string => `${tenth(x * scale)} ${tenth(y * scale)}`;
    /** The stretches of a line of `count` where `test` holds. */
    const runs = (count: number, test: (i: number) => boolean): [number, number][] => {
        const found: [number, number][] = [];
        for (let i = 0, from = -1; i <= count; i++) {
            const holds = i < count && test(i);
            if (holds && from < 0) from = i;
            if (!holds && from >= 0) {
                found.push([from, i]);
                from = -1;
            }
        }
        return found;
    };
    const rows = Array.from({ length: height + 1 }, (_, y) => y);
    const columns = Array.from({ length: width + 1 }, (_, x) => x);
    return {
        fill: rows.flatMap(y => runs(width, x => isIn(x, y)).map(([from, to]) => `M${point(from, y)}L${point(to, y)}L${point(to, y + 1)}L${point(from, y + 1)}Z`)),
        edges: [
            ...rows.flatMap(y => runs(width, x => isIn(x, y) !== isIn(x, y - 1)).map(([from, to]) => `M${point(from, y)}L${point(to, y)}`)),
            ...columns.flatMap(x => runs(height, y => isIn(x, y) !== isIn(x - 1, y)).map(([from, to]) => `M${point(x, from)}L${point(x, to)}`)),
        ],
    };
}

export function drawingOf(cells: Uint8Array, width: number, height: number, { scale, viewBox }: Frame, fill: string): FloorplanDrawingOutput {
    const outline = outlineOf(cells, width, height, scale);
    const isEmpty = outline.fill.length === 0;
    return {
        width: viewBox[0], height: viewBox[1],
        layers: isEmpty ? [{ stroke: WALL, strokeWidth: WALL_WIDTH, paths: [`M0 0L${viewBox[0]} 0L${viewBox[0]} ${viewBox[1]}L0 ${viewBox[1]}Z`] }]
            : [{ fill, paths: outline.fill }, { stroke: WALL, strokeWidth: WALL_WIDTH, lineCap: 'round', paths: outline.edges }],
    };
}

export const cornersFor = (id: string, pins: readonly MapLandmark[], width: number, height: number): MapLandmark[] => {
    const corners: Vec3[] = [[0, 0, 0], [width, 0, 0], [0, 0, height]];
    return corners.slice(0, Math.max(0, MIN_PINS - pins.length)).map((world, i): MapLandmark => ({ id: `cal_${id}_${i}`, label: 'Map corner', world, kind: 'calibration' }));
};

const worldOf = ({ x, y }: Spot): Vec3 => [x, 0, y];
const contentsOf = (gifts: readonly SuikodenGift[]): string => gifts.map(gift => ('item' in gift ? (SUIKODEN_ITEMS[gift.item] ?? 'something') : `${gift.potch} potch`)).join(' and ');

/** The files a way out can lead to: a place in two zones doesn't say from which it was come to. */
function filesOf(file: string, way: Exclude<SuikodenWay, { to: 'world' }>): string {
    if (way.to === 'castle') return `${/^VB5[ABC]/.test(file) ? file.slice(0, 4) : 'VB5A'}${'G1234ABC'.charAt(way.part)}`;
    if (way.area === null) return file;
    const { area } = way;
    const zones = way.zone === null ? SUIKODEN_ZONES.flatMap((files, zone) => (files.includes(file) ? [zone] : [])) : [way.zone];
    return zones.map(zone => suikodenFileOf(zone, area)).find(f => f !== null) ?? file;
}

/** Where a way out leads, named once the player has been there; within a place, by the part it is. */
function wayOut(file: string, screen: number, way: SuikodenWay): Pick<MapLandmark, 'label' | 'area'> {
    if (way.to === 'world') {
        const zone = SUIKODEN_ZONES.findIndex(files => files.includes(file));
        const world = suikodenWorldOf(zone);
        return { label: 'To the World Map', ...(world ? { area: world.id } : {}) };
    }
    const target = filesOf(file, way);
    const [here, there] = [suikodenPlaceOf(file), suikodenPlaceOf(target)];
    if (here === undefined || there === undefined) return { label: 'Way out' };
    if (there !== here) return { label: `To ${there.name}`, area: there.id };
    const name = suikodenRoomName(there, target, way.screen);
    return { label: name === suikodenRoomName(here, file, screen) ? 'To another part' : `To ${name}`, area: there.id };
}

export interface SuikodenRoom {
    readonly place: SuikodenPlace;
    readonly file: string;
    readonly screen: number;
    readonly ground: SuikodenGround;
    readonly doors: readonly SuikodenDoor[];
    readonly treasures: readonly SuikodenTreasure[];
}
export interface SuikodenFloor {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}
export const suikodenLayerId = (file: string, screen: number): string => `${file.toLowerCase()}-${screen}`;

export function suikodenFloor({ place, file, screen, ground, doors, treasures }: SuikodenRoom): SuikodenFloor {
    const { width, height, floor } = ground;
    const [id, frame] = [suikodenLayerId(file, screen), frameOf(width, height)];
    const pins = [
        ...doors.map(({ event, way, at }): MapLandmark => ({ id: `exit_${id}_${event}`, ...wayOut(file, screen, way), world: worldOf(at), kind: 'exit' })),
        ...treasures.flatMap(({ event, at, gifts, mark }) => treasurePins({
            id: `treasure_${id}_${event}`, label: TREASURE, world: worldOf(at), kind: 'poi', category: PIN_CATEGORIES.treasure, tint: 'yellow',
            collectedBy: { bit: { set: SUIKODEN_MARKS_SET, index: mark.index, mask: mark.mask } }, contents: contentsOf(gifts),
        })),
    ];
    const room = suikodenRoom(file, screen);
    return {
        layer: {
            id, name: suikodenRoomName(place, file, screen), priority: room + 1, rooms: [room], svg: `maps/${id}.svg`,
            affine: [frame.scale, 0, 0, 0, frame.scale, 0], viewBox: frame.viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...cornersFor(id, pins, width, height)],
        },
        drawing: drawingOf(floor, width, height, frame, FLOOR),
    };
}

/** The World Map's part: whole tiles, and a pin for each place that is gone into from it. */
export function suikodenWorldFloor({ id, name, zone }: SuikodenWorldPart, { tiles, isLand }: SuikodenWorld, points: readonly SuikodenWorldPoint[]): SuikodenFloor {
    const { across, down } = WORLD_TILES;
    const frame = frameOf(across, down);
    const seen = new Set<string>();
    const pins = points.flatMap(({ area, tile }): MapLandmark[] => {
        const place = suikodenPlaceOf(suikodenFileOf(zone, area) ?? '');
        /* many of the castle's own numbers share the one spot */
        if (tile === null || place === undefined || seen.has(`${tile.x} ${tile.y}`)) return [];
        seen.add(`${tile.x} ${tile.y}`);
        return [{ id: `place_${id}_${area}`, label: place.name, world: [tile.x + 0.5, 0, tile.y + 0.5], kind: 'exit', area: place.id }];
    });
    return {
        layer: {
            id, name, priority: 1, rooms: [0], svg: `maps/${id}.svg`,
            affine: [frame.scale, 0, 0, 0, frame.scale, 0], viewBox: frame.viewBox, headingOffsetDeg: 0, headingSign: 1,
            landmarks: [...pins, ...cornersFor(id, pins, across, down)],
        },
        drawing: drawingOf(Uint8Array.from(tiles, t => (isLand(t) ? 1 : 0)), across, down, frame, LAND),
    };
}

export function suikodenPictureOutput(id: string, picture: SuikodenPicture): AssetOutput {
    const { width, height, pixels } = Math.max(picture.width, picture.height) <= DOUBLED_UP_TO_PX ? doubled(picture) : picture;
    return { kind: 'image', id, purpose: 'map', encoding: { format: 'webp', lossless: true }, width, height, pixels };
}

function doubled({ width, height, pixels }: SuikodenPicture): SuikodenPicture {
    const from = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height);
    const to = new Uint32Array(4 * width * height);
    for (let y = 0; y < 2 * height; y++) for (let x = 0; x < 2 * width; x++) to[y * 2 * width + x] = from[(y >> 1) * width + (x >> 1)] ?? 0;
    return { width: 2 * width, height: 2 * height, pixels: new Uint8Array(to.buffer) };
}
