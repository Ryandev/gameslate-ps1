import { guard, guardNotNull, type AssetOutput, type Condition, type LocationMeta, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { emptyAtlas, paintTile, type Atlas } from '../../world-drawing/face-atlas.js';
import { faceMesh } from '../../world-drawing/face-mesh.js';
import type { GridKinds } from '../../world-drawing/grid-edges.js';
import { MGS_LOOK } from '../look.js';
import { mgsPins } from '../pins.js';
import { mgsFlightAt, mgsFlightNumber, mgsPlaceOnMap, mgsRoomOf, mgsSeenFlag, type MgsDrawnFrom, type MgsPlaceId } from '../places.js';
import { mgsReachedWhen } from '../steps.js';
import type { MgsSpot } from './collision.js';
import { mgsFaces, type MgsDrawn, type MgsFaces } from './faces.js';
import { mgsPlaceFloors, mgsSceneryOf, mgsWaterMm, mgsWithoutCatch, type MgsPlaceFloor } from './floors.js';
import { mgsOutline, type MgsAffine } from './outline.js';
import { mgsColours } from './pictures.js';
import { mgsSpots, mgsThing, MGS_THING, type MgsPlace } from './place.js';
import { mgsWithoutScenery } from './scenery.js';
import { mgsWholeShaft } from './tower.js';
import { mgsFlightCell, mgsFlightsDrawn, mgsOnFlight, mgsStacked, mgsStackedLines } from './tower-map.js';
import { MGS_NOTHING, MGS_SPOT_M, mgsWalked, type MgsGrid } from './walked.js';
import { mgsOption } from './walk.js';

/*
 * A place of the base as the Map's: each floor a mesh of the game's own faces and a line drawing, lying as the game's
 * own camera sees it, with the far side at the top.
 */
/** A floor's longer side, in the dots of its drawing, and what is clear round it. */
const [SIDE_DOTS, MARGIN_DOTS] = [480, 14];
/** Shown past the outermost place he can stand at: enough for the walls round it, and not the whole of the hills. */
const AROUND_M = 3;
/** The game counts its angles from the near side, against the clock of a map with the far side up. */
const HEADING = { headingOffsetDeg: 180, headingSign: -1 } as const;
const NO_PLATES = { colour: [0, 0, 0], list: [] } as const;
/** The app draws a picture on the Map lighter than it is, each part of a colour from 0 to 1 raised to this. */
const APP_LIFTS = 0.72;
/** The byte that the app's lift turns into `shown`. */
export const mgsBeforeLift = (shown: number): number => Math.round(255 * (shown / 255) ** (1 / APP_LIFTS));
/** What the app shows as the Map's own background, as the bytes red, green, blue, alpha of a number. */
const BACKGROUND = ((): number => {
    const { mapBg } = MGS_LOOK.colors;
    guardNotNull(mapBg, 'the game’s look has a colour for the Map');
    return (0xff000000 | [5, 3, 1].reduce((all, at) => (all << 8) | mgsBeforeLift(Number.parseInt(mapBg.slice(at, at + 2), 16)), 0)) >>> 0;
})();
/** A floor is one cell, shown with the place; one that the story opens more of is two, and shows one of them. */
const [WHOLE, SHUT, OPEN] = ['whole', 'shut', 'open'];

interface Box {
    readonly left: number;
    readonly near: number;
    readonly right: number;
    readonly far: number;
}
const isBox = ({ left, right, near, far }: Box): boolean => right > left && far > near;

/** Round what is drawn. */
function drawnBox({ at, count }: MgsFaces): Box {
    let [left, near, right, far] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 4 * count; i++) {
        const [x, z] = [at[3 * i] ?? 0, at[3 * i + 2] ?? 0];
        left = Math.min(left, x);
        right = Math.max(right, x);
        near = Math.min(near, z);
        far = Math.max(far, z);
    }
    return { left, near, right, far };
}

function walkedBox({ kinds: [kinds], side }: GridKinds, grid: MgsGrid): Box {
    let [left, near, right, far] = [Infinity, Infinity, -Infinity, -Infinity];
    kinds?.forEach((kind, i) => {
        if (kind === MGS_NOTHING) return;
        const [column, row] = [i % side, Math.floor(i / side)];
        left = Math.min(left, grid.left + column * MGS_SPOT_M);
        right = Math.max(right, grid.left + (column + 1) * MGS_SPOT_M);
        near = Math.min(near, grid.near + row * MGS_SPOT_M);
        far = Math.max(far, grid.near + (row + 1) * MGS_SPOT_M);
    });
    return { left, near, right, far };
}

const around = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), near: Math.min(a.near, b.near), right: Math.max(a.right, b.right), far: Math.max(a.far, b.far) });
const within = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), near: Math.max(a.near, b.near), right: Math.min(a.right, b.right), far: Math.min(a.far, b.far) });

/** Where he is known to be able to stand: at what is there to take, and at the doors. */
export function mgsStands(place: Pick<MgsPlace, 'things'>): MgsSpot[] {
    const kinds: readonly (number | undefined)[] = [MGS_THING.item, MGS_THING.door, MGS_THING.door2, MGS_THING.shutter, MGS_THING.mine];
    return place.things.flatMap(found => (kinds.includes(mgsThing(found)) ? mgsSpots(mgsOption(found.step, 'p')).slice(0, 1) : []));
}

/** In the boxes on the floor that start something when he walks into them. */
const mgsMayStand = ({ parts }: Pick<MgsPlaceFloor, 'parts'>): MgsSpot[] => parts.flatMap(({ collision }) => collision.boxes.map(({ low, high }): MgsSpot => [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]));

interface Frame {
    readonly affine: MgsAffine;
    readonly frame: { readonly width: number; readonly height: number };
}
export interface MgsFloorMap extends Frame {
    readonly floor: MgsPlaceFloor;
    /** The flights of a tower's stairs in it, where it shows one of several. */
    readonly flights: readonly number[];
    /** What the story opens of it later: from when, and what is on the Map before. */
    readonly opens?: { readonly when: Condition; readonly before: Box };
    readonly outputs: () => AssetOutput[];
}

function framed({ left, near, right, far }: Box): Frame {
    const scale = SIDE_DOTS / Math.max(right - left, far - near);
    return {
        affine: [scale, 0, MARGIN_DOTS - left * scale, 0, scale, MARGIN_DOTS - near * scale],
        frame: { width: Math.ceil((right - left) * scale + 2 * MARGIN_DOTS), height: Math.ceil((far - near) * scale + 2 * MARGIN_DOTS) },
    };
}

function atlasOf({ faces: { tiles }, picture }: MgsDrawn): Atlas {
    const atlas = emptyAtlas(tiles);
    tiles.forEach((tile, i) => {
        const [own, spot] = [picture(tile.picture), atlas.spots[i]];
        if (!own || !spot) return;
        if (tile.isLid) {
            paintTile(atlas, tile, spot, () => BACKGROUND);
            return;
        }
        const colours = mgsColours(own, tile.isSeeThrough);
        paintTile(atlas, tile, spot, (across, down) => colours[own.dots[Math.min(down, own.height - 1) * own.width + Math.min(across, own.width - 1)] ?? 0] ?? 0);
    });
    return atlas;
}

interface Laid {
    readonly floor: MgsPlaceFloor;
    readonly drawn: MgsDrawn;
    readonly walked: GridKinds;
    readonly grid: MgsGrid;
    readonly box: Box;
}

/** Null for a floor with nothing on it: under the first flight of a tower. */
function lay(place: MgsPlace, floor: MgsPlaceFloor): Laid | null {
    const drawn = mgsFaces(place, floor);
    const all = drawnBox(drawn.faces);
    if (!isBox(all)) return null;
    const grid = { left: all.left - 1, near: all.near - 1, side: Math.ceil((Math.max(all.right - all.left, all.far - all.near) + 2) / MGS_SPOT_M) };
    const reach = { collisions: floor.parts.map(({ collision }) => ({ ...collision, floors: mgsWithoutCatch(place, collision.floors) })), faces: drawn.faces, spots: mgsStands(place), maybe: mgsMayStand(floor), deepMm: mgsWaterMm(place) };
    const walked = mgsWalked(grid, { ...reach, from: floor.from, to: floor.to });
    const anywhere = mgsWalked(grid, { ...reach, from: floor.drawnFrom, to: Infinity });
    const on = walkedBox(walked, grid);
    const box = isBox(on) ? within(all, { left: on.left - AROUND_M, near: on.near - AROUND_M, right: on.right + AROUND_M, far: on.far + AROUND_M }) : all;
    return { floor, drawn: { ...drawn, faces: mgsWithoutScenery(drawn.faces, { walked, anywhere, grid }, mgsSceneryOf(place)) }, walked, grid, box };
}

/** What is one entry in the Map's list: a floor, or in a tower the flights of one part of it. */
function listed(laid: readonly Laid[]): Laid[][] {
    const lists = new Map<string, Laid[]>();
    for (const one of laid) {
        const key = one.floor.flight?.part ?? one.floor.id;
        lists.set(key, [...(lists.get(key) ?? []), one]);
    }
    return [...lists.values()];
}

function mapOf(all: readonly Laid[], frame: Frame, when: Condition | undefined): MgsFloorMap {
    const [first, last] = [all[0], all[all.length - 1]];
    guard(first !== undefined && last !== undefined, 'a floor of the list');
    const flights = all.flatMap(({ floor }) => floor.flight?.number ?? []);
    const id = first.floor.flight?.part ?? first.floor.id;
    const cells = flights.length > 1 ? flights.map(mgsFlightCell) : when ? [SHUT, OPEN] : [WHOLE];
    return {
        floor: { ...first.floor, id, to: last.floor.to },
        flights: flights.length > 1 ? flights : [],
        ...(when ? { opens: { when, before: first.box } } : {}),
        ...frame,
        outputs: () => {
            const drawn = mgsStacked(all.map(one => one.drawn));
            const atlas = atlasOf(drawn);
            const { width, height, pixels } = atlas;
            const lines = all.map(({ floor, walked, grid }, i) => ({ cell: cells[i] ?? WHOLE, drawing: mgsOutline({ floor, walked, grid, ...frame }) }));
            return [
                { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, width, height, pixels },
                { kind: 'floorplan', id, drawing: mgsStackedLines(lines, frame.frame) },
                { kind: 'mesh', id, data: faceMesh(drawn.faces, atlas, NO_PLATES, cells), atlas: id },
            ];
        },
    };
}

/** The floors of a place lie over one another, so they have one frame. */
export function mgsFloorMaps(place: MgsPlace, only?: readonly number[]): MgsFloorMap[] {
    const { opens } = place;
    const asItWas = opens ? [{ ...place, parts: opens.before }] : [];
    const laid = [...asItWas, place].flatMap(one => mgsPlaceFloors(one).filter((_, i) => only?.includes(i) !== false).flatMap(floor => lay(one, floor) ?? []));
    const [first] = laid;
    guard(first !== undefined, () => `${place.id} has a floor`);
    const frame = framed(laid.reduce((box, next) => around(box, next.box), first.box));
    return listed(laid).map(all => mapOf(all, frame, opens?.when));
}

function cornersOf({ floor: { id }, affine: [a, , x0, , d, y0], frame }: MgsFloorMap): MapLandmark[] {
    return [[0, 0], [frame.width, 0], [0, frame.height]].map(([left = 0, top = 0], i): MapLandmark => ({ id: `corner_${id}_${i}`, label: 'Map corner', world: [(left - x0) / a, 0, (top - y0) / d], kind: 'calibration' }));
}

const isIn = ({ left, right, near, far }: Box, { world: [x, , z] }: MapLandmark): boolean => z !== undefined && x >= left && x <= right && z >= near && z <= far;

function layerOf(map: MgsFloorMap, from: MgsDrawnFrom, pins: readonly MapLandmark[], placeName: string): MapLayer {
    const { floor, flights, opens, affine, frame } = map;
    const files = [from.stage, ...(from.also ?? [])];
    const isOn = ({ world: [x, y, z] }: MapLandmark): boolean => {
        const [across, down] = [affine[0] * x + affine[2], affine[4] * z + affine[5]];
        return y >= floor.from && y < floor.to && across >= 0 && down >= 0 && across <= frame.width && down <= frame.height;
    };
    /* below the lowest or over the highest flight drawn, it is on that one */
    const flightOf = ({ world: [, y] }: MapLandmark): number => Math.min(flights[flights.length - 1] ?? 0, Math.max(flights[0] ?? 0, mgsFlightNumber(from.stage, mgsFlightAt(y))));
    /* what is past the walls of the shut room would give away that there is more: it isn't there before, at any spoiler level */
    const opened = (pin: MapLandmark): MapLandmark => (!opens || isIn(opens.before, pin) ? pin : { ...pin, hiddenWhen: pin.hiddenWhen ? { any: [pin.hiddenWhen, { not: opens.when }] } : { not: opens.when } });
    return {
        id: floor.id,
        name: [from.name, floor.name].filter(part => part).join(', ') || placeName,
        priority: 1,
        rooms: files.map(mgsRoomOf),
        yRange: [floor.from, floor.to],
        svg: `maps/${floor.id}.svg`,
        viewBox: [frame.width, frame.height],
        affine: [...affine],
        ...HEADING,
        ...(from.isLater ? { revealWhen: { any: files.map(file => ({ flag: mgsSeenFlag(file) })) } } : {}),
        ...(flights.length === 0 ? {} : { drawnWhen: mgsFlightsDrawn(flights) }),
        ...(opens ? { drawnWhen: { [SHUT]: { not: opens.when }, [OPEN]: opens.when } } : {}),
        landmarks: [...cornersOf(map), ...pins.filter(isOn).map(pin => (flights.length === 0 ? opened(pin) : mgsOnFlight(pin, flightOf(pin), flights)))],
    };
}

/** A place with all its floors, from the lowest. */
export function mgsPlaceMap(id: MgsPlaceId, open: (stage: string) => MgsPlace): AssetOutput[] {
    const { name, from } = mgsPlaceOnMap(id);
    const drawn = from.map(one => {
        const files = [one.stage, ...(one.also ?? [])].map(stage => mgsWholeShaft(open(stage)));
        const [own] = files;
        guard(own !== undefined, () => `${id} is drawn from a file`);
        return { one, pins: mgsPins(files, id), maps: mgsFloorMaps(own, one.floors) };
    });
    const layers = drawn.flatMap(({ one, pins, maps }) => maps.map(map => layerOf(map, one, pins, name)));
    const [first] = layers;
    const reachedWhen = mgsReachedWhen(id);
    const location: LocationMeta = { name, ...(reachedWhen ? { reachedWhen } : {}), map: { viewBox: first?.viewBox ?? [1, 1], hysteresisMs: 500, layers } };
    return [...drawn.flatMap(({ maps }) => maps.flatMap(map => map.outputs())), { kind: 'location', id, location }];
}
