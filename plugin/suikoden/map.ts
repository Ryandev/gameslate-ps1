import type { FloorplanDrawingOutput, MapLandmark, MapLayer } from '@mabelguide/sdk';
import { cornersFor, drawingOf, frameOf } from '../tile-map.js';
import type { Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import type { Spot, SuikodenGround } from './ground.js';
import { SUIKODEN_ITEMS } from './names.js';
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
export const LAND = '#4c5a3c';
const TREASURE = 'Treasure';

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
