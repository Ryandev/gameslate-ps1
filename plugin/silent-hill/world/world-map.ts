import { guard, guardNotNull, type AssetOutput, type Condition, type MapLandmark, type MapLayer } from '@gameslate/sdk';
import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMaps } from '../map-sheets.js';
import type { ShPlace } from '../places.js';
import { SH_BLOCK_M } from './block.js';
import { shSquareId, type ShSet, type ShSquare, type ShWorld } from './block-sets.js';
import { shFaces, type ShFaces } from './faces.js';
import { shFloorId, shWorldFloors, type ShDrawnSquare, type ShWorldFloor } from './floors.js';
import { shGround, shHouses, type ShBounds, type ShGround } from './ground.js';
import { shWorldMesh } from './mesh.js';
import { shOutline, type ShOutlined } from './outline.js';
import { shHeadingOffset, shPlaced, shSquareOf } from './placing.js';
import { shAtlas } from './textures.js';
import { shMapsOf, type ShSharedWorld } from './worlds.js';

/*
 * The floors of a world as the Map's: each a mesh of the game's own faces, a line drawing, and the conditions that say
 * how much of it is shown. A square is a cell of both.
 */
export const SH_IN = 'in_';
/** The state's flag for the square he is in. */
export const shInFlag = ({ id }: Pick<ShSharedWorld, 'id'>, { x, z }: ShSquare): string => `${SH_IN}${id}_${x}_${z}`;

/** Under the app's lift this comes out as the grey of the inside of a block of houses. */
const HOUSE_GREY = [32, 34, 37] as const;

function boundsOf({ square, placing }: ShDrawnSquare): ShBounds {
    const corners = [0, 1].flatMap(x => [0, 1].map(z => shPlaced(placing, { x: (square.x + x) * SH_BLOCK_M, z: (square.z + z) * SH_BLOCK_M })));
    const [xs, zs] = [corners.map(c => c.x), corners.map(c => c.z)];
    /* spread-ok: four corners */
    return { left: Math.min(...xs), right: Math.max(...xs), near: Math.min(...zs), far: Math.max(...zs) };
}

/** Round all the streets, and no yard. */
function streetBounds(squares: readonly ShDrawnSquare[]): ShBounds {
    const all = squares.filter(s => s.yard === null).map(boundsOf);
    return all.reduce((a, b) => ({ left: Math.min(a.left, b.left), near: Math.min(a.near, b.near), right: Math.max(a.right, b.right), far: Math.max(a.far, b.far) }));
}

/** Where in a square, from its corner, the doors and the events of the world's maps are. */
function spotsBySquare(shared: ShSharedWorld, maps: ShMaps): ReadonlyMap<string, readonly (readonly [number, number])[]> {
    const spots = new Map<string, (readonly [number, number])[]>();
    for (const { map } of shMapsOf(shared)) {
        for (const { at, to, state } of maps.get(map) ?? []) {
            for (const spot of [at, state === CONSTANTS.SysState_LoadRoom ? to : null]) {
                if (!spot) continue;
                const square = shSquareOf(spot);
                const id = shSquareId(square);
                spots.set(id, [...(spots.get(id) ?? []), [spot.x - square.x * SH_BLOCK_M, spot.z - square.z * SH_BLOCK_M]]);
            }
        }
    }
    return spots;
}

/** Clear of the page's edge, of the longer side. */
const MARGIN = 0.03;

/** One frame for all the floors of a world, round everything that is in them, at the size their sheets have it. */
function framed(floors: readonly ShWorldFloor[], faces: readonly ShFaces[]): ShWorldFloor[] {
    const [first] = floors;
    guardNotNull(first, 'a world has a floor');
    const { affine: [a, b, , c, d] } = first;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { at, count } of faces) {
        for (let corner = 0; corner < 4 * count; corner++) {
            const [x, z] = [at[3 * corner] ?? 0, at[3 * corner + 2] ?? 0];
            const [across, down] = [a * x + b * z, c * x + d * z];
            if (across < left) left = across;
            if (across > right) right = across;
            if (down < top) top = down;
            if (down > bottom) bottom = down;
        }
    }
    guard(right > left && bottom > top, 'a world has something in it');
    const margin = MARGIN * Math.max(right - left, bottom - top);
    const frame = { width: Math.ceil(right - left + 2 * margin), height: Math.ceil(bottom - top + 2 * margin) };
    return floors.map(floor => ({ ...floor, affine: [a, b, margin - left, c, d, margin - top], frame }));
}

/** A world's floors, and what the Map draws each from. */
export interface ShDrawnWorld {
    readonly floors: readonly ShWorldFloor[];
    readonly draw: (floor: ShWorldFloor) => AssetOutput[];
}

function drawFloor(world: ShWorld, set: ShSet, { floor, faces, maps }: { floor: ShWorldFloor; faces: ShFaces; maps: ShMaps }): AssetOutput[] {
    const { squares } = floor;
    const id = shFloorId(floor);
    const atlas = shAtlas(faces.tiles, world.picture);
    const isStreet = (square: number): boolean => squares[square]?.yard === null;
    const ground: ShGround | null = floor.world.isStreets ? shGround(faces, streetBounds(squares), isStreet) : null;
    const houses = ground ? squares.flatMap((square, i) => (square.yard === null ? shHouses(ground, boundsOf(square), i) : [])) : [];
    const spots = spotsBySquare(floor.world, maps);
    const outlined = squares.map((square): ShOutlined => ({ ...square, block: set.block(square.square), spots: spots.get(shSquareId(square.square)) ?? [] }));
    return [
        { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, width: atlas.width, height: atlas.height, pixels: atlas.pixels },
        { kind: 'floorplan', id, drawing: shOutline(floor, outlined, ground, floor.frame) },
        { kind: 'mesh', id, data: shWorldMesh(faces, atlas, { colour: HOUSE_GREY, list: houses }, squares.map(s => shSquareId(s.square))), atlas: id },
    ];
}

export function shDrawnWorld(world: ShWorld, shared: ShSharedWorld, maps: ShMaps): ShDrawnWorld {
    const [first] = shMapsOf(shared);
    guardNotNull(first, () => `${shared.id} has no map`);
    const set = world.setOf(first.map);
    const onSheets = shWorldFloors(shared, set.squares, world.program, maps);
    const faces = onSheets.map(floor => shFaces(world, set, floor.squares));
    const floors = framed(onSheets, faces);
    return {
        floors,
        draw: floor => {
            const own = faces[floors.indexOf(floor)];
            guardNotNull(own, () => `${shFloorId(floor)} is a floor of ${shared.id}`);
            return drawFloor(world, set, { floor, faces: own, maps });
        },
    };
}

/** The squares he sees from one: in the streets those around it too, and a room alone. */
const NEAR = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => ({ x, z })));
const nearTo = ({ x, z }: ShSquare, isStreets: boolean): ShSquare[] => (isStreets ? NEAR.map(near => ({ x: x + near.x, z: z + near.z })) : [{ x, z }]);

export interface ShFloorLook {
    /** Whose Map it is on: several places share a floor. */
    readonly place: ShPlace;
    readonly name: string;
    readonly isHeld: Condition;
    readonly landmarks: readonly MapLandmark[];
}

/** Until he has the sheet a floor is no more than where he is. Then it is all there, but for the yards. */
export function shFloorLayer(floor: ShWorldFloor, { place, name, isHeld, landmarks }: ShFloorLook): MapLayer {
    const { world, sheet, affine, frame, squares } = floor;
    const streets = new Set(squares.filter(s => s.yard === null).map(s => shSquareId(s.square)));
    /* a cellar on no sheet, where the scenes of a place are all there is of it: the floor it would lie on isn't shown */
    const own = squares.filter(s => s.places.includes(place));
    const isAlone = !world.isStreets && own.length > 0 && own.every(s => s.yard !== null);
    const isIn = (square: ShSquare): Condition => ({ flag: shInFlag(world, square) });
    const isNear = ({ square }: ShDrawnSquare): Condition => (isAlone ? isIn(square) : { any: [isHeld, ...nearTo(square, world.isStreets).filter(s => streets.has(shSquareId(s))).map(isIn)] });
    return {
        id: shFloorId(floor),
        name,
        priority: 2,
        rooms: [sheet],
        svg: `maps/${shFloorId(floor)}.svg`,
        viewBox: [frame.width, frame.height],
        affine: [...affine],
        headingOffsetDeg: shHeadingOffset(affine),
        headingSign: 1,
        revealWhen: { any: [isHeld, ...squares.map(s => isIn(s.square))] },
        secretWhen: Object.fromEntries(squares.filter(s => s.yard === null).map(s => [shSquareId(s.square), isNear(s)])),
        drawnWhen: Object.fromEntries(squares.flatMap(s => (s.yard ? [[shSquareId(s.square), { any: s.yard.map(isIn) }]] : []))),
        landmarks: [...landmarks],
    };
}
