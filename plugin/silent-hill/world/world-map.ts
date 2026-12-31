import { guard, guardNotNull, type AssetOutput, type Condition, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMaps } from '../map-sheets.js';
import type { ShPlace } from '../places.js';
import { SH_BLOCK_M, type ShPart, type ShPlacedPiece } from './block.js';
import { shSquareId, type ShSet, type ShSquare, type ShWorld } from './block-sets.js';
import { shFaces, type ShFaces } from './faces.js';
import { shFloorId, shWorldFloors, type ShDrawnSquare, type ShWorldFloor } from './floors.js';
import { SH_GRID_M, shDrawnNear, shFillHouses, shGround, shHouses, type ShBounds, type ShGround } from './ground.js';
import { faceMesh } from '../../world-drawing/face-mesh.js';
import { shOutline, shWalkedOn, type ShOutlined } from './outline.js';
import { shBySize, shNowhereFloor, shRoomDoors, shRoomsOf } from './nowhere.js';
import { shSinkHidden } from './overlaps.js';
import { shHeadingOffset, shIsOneFrame, shPlaced, shSquareOf } from './placing.js';
import { shPiecesHeIsIn } from './scenery.js';
import { shAtlas } from './textures.js';
import { isShByRoom, isShStreets, shMapsOf, type ShSharedWorld } from './worlds.js';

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

/** Clear of the page's edge, of the longer side, and the step past a face that is still floor (`shDrawnNear`). */
const MARGIN = 0.03;

/** A floor's longer side, in the dots of its drawing. */
const SIDE_DOTS = 480;

interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
/** Round the faces of the squares that count, as they lie on the sheet. */
function boxOf({ affine: [a, b, , c, d], squares }: Pick<ShWorldFloor, 'affine' | 'squares'>, { at, count, square }: ShFaces, counts: (square: ShDrawnSquare) => boolean): Box {
    const isIn = squares.map(counts);
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let corner = 0; corner < 4 * count; corner++) {
        if (isIn[square[corner >> 2] ?? 0] !== true) continue;
        const [x, z] = [at[3 * corner] ?? 0, at[3 * corner + 2] ?? 0];
        const [across, down] = [a * x + b * z, c * x + d * z];
        if (across < box.left) box.left = across;
        if (across > box.right) box.right = across;
        if (down < box.top) box.top = down;
        if (down > box.bottom) box.bottom = down;
    }
    return box;
}
const around = (boxes: readonly Box[]): Box =>
    boxes.reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }));

/**
 * Each floor framed by what is in it. The floors of a building lie over one another, so they have one frame, but for one
 * that has more outside it, off its plan.
 */
function framed(floors: readonly ShWorldFloor[], faces: readonly ShFaces[]): ShWorldFloor[] {
    const boxes = floors.map((floor, i) => {
        const own = faces[i];
        guardNotNull(own, 'a floor has its faces');
        return { planned: boxOf(floor, own, s => s.yard === null), whole: boxOf(floor, own, () => true) };
    });
    const building = around(boxes.map(box => box.planned));
    return floors.map((floor, i) => {
        const [a, b, , c, d] = floor.affine;
        const own = boxes[i]?.whole ?? building;
        const { left, top, right, bottom } = floor.world.kind === 'building' ? around([building, own]) : own;
        guard(right > left && bottom > top, () => `${shFloorId(floor)} has something in it`);
        const side = Math.max(right - left, bottom - top);
        const dots = SIDE_DOTS / side;
        const margin = MARGIN * SIDE_DOTS + SH_GRID_M * dots;
        return {
            ...floor,
            affine: [a * dots, b * dots, margin - left * dots, c * dots, d * dots, margin - top * dots],
            frame: { width: Math.ceil((right - left) * dots + 2 * margin), height: Math.ceil((bottom - top) * dots + 2 * margin) },
        };
    });
}

/** A world's floors, and what the Map draws each from. */
export interface ShDrawnWorld {
    readonly floors: readonly ShWorldFloor[];
    readonly draw: (floor: ShWorldFloor) => AssetOutput[];
}

/** As wide as the water between two walks of the sewers. */
const CHANNEL_M = 6;

/** For each square, whether the game draws anything at a place: it, or one he walks on into from it. */
function drawnIn(squares: readonly ShDrawnSquare[], faces: ShFaces, streets: ShGround | null): ((x: number, z: number) => boolean)[] {
    const inStreets = streets && shDrawnNear(streets);
    return squares.map(square => {
        if (inStreets && square.yard === null) return inStreets;
        const isWithIt = squares.map(other => (square.yard === null) === (other.yard === null) && shIsOneFrame(square.placing, other.placing));
        return shDrawnNear(shGround(faces, boundsOf(square), i => isWithIt[i] === true), CHANNEL_M / 2);
    });
}

function drawFloor(world: ShWorld, set: ShSet, { floor, faces, maps }: { floor: ShWorldFloor; faces: ShFaces; maps: ShMaps }): AssetOutput[] {
    const { squares } = floor;
    const id = shFloorId(floor);
    const isStreet = (square: number): boolean => squares[square]?.yard === null;
    const ground = isShStreets(floor.world) ? shGround(faces, streetBounds(squares), isStreet) : null;
    const spots = spotsBySquare(floor.world, maps);
    const isDrawn = drawnIn(squares, faces, ground);
    const outlined = squares.map((square, i): ShOutlined => ({ ...square, block: set.block(square.square), spots: spots.get(shSquareId(square.square)) ?? [], isDrawn: isDrawn[i] ?? (() => true) }));
    const walkable = shWalkedOn(floor, outlined, ground);
    const drawing = shOutline(floor, outlined, ground, walkable);
    if (floor.world.isOutlineOnly) return [{ kind: 'floorplan', id, drawing }];
    const [a, , , c] = floor.affine;
    shSinkHidden(faces, squares, { walkable, dotsPerMetre: Math.hypot(a, c) });
    const atlas = shAtlas(faces.tiles, world.picture);
    if (ground && floor.world.kind === 'streets') shFillHouses(ground);
    const houses = ground ? squares.flatMap((square, i) => (square.yard === null ? shHouses(ground, boundsOf(square), i) : [])) : [];
    return [
        { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, width: atlas.width, height: atlas.height, pixels: atlas.pixels },
        { kind: 'floorplan', id, drawing },
        { kind: 'mesh', id, data: faceMesh(faces, atlas, { colour: HOUSE_GREY, list: houses }, squares.map(s => s.cell)), atlas: id },
    ];
}

/** Two rooms that lie this far into one another are in one place; at a door, a wall's width. */
const INTO_M = 1;

/** The box round what is drawn of a room, where it is put. */
function placedBoxes(world: ShWorld, set: ShSet): (square: ShDrawnSquare) => Box {
    const known = new Map<string, Box>();
    const ownBox = (square: ShDrawnSquare): Box => {
        const box = known.get(shSquareId(square.square)) ?? boxOf({ affine: [1, 0, 0, 0, 1, 0], squares: [square] }, shFaces(world, set, [{ ...square, placing: { x: 0, z: 0, quarters: 0, isByDoor: false } }]), () => true);
        known.set(shSquareId(square.square), box);
        return box;
    };
    return square => {
        const { left, top, right, bottom } = ownBox(square);
        const [a, b] = [shPlaced(square.placing, { x: left, z: top }), shPlaced(square.placing, { x: right, z: bottom })];
        return { left: Math.min(a.x, b.x), top: Math.min(a.z, b.z), right: Math.max(a.x, b.x), bottom: Math.max(a.z, b.z) };
    };
}

const isOver = (a: Box, b: Box): boolean => Math.min(a.right, b.right) - Math.max(a.left, b.left) > INTO_M && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > INTO_M;

function nowhereFloors(world: ShWorld, set: ShSet, shared: ShSharedWorld, maps: ShMaps): ShWorldFloor[] {
    const boxOn = placedBoxes(world, set);
    /* a square of the last fight's has nothing in it at all */
    const rooms = shRoomsOf(shared, world, maps).filter(square => set.block(square).placed.length > 0);
    const floor = shNowhereFloor(shared, rooms, shRoomDoors(shared, maps), (a, b) => isOver(boxOn(a), boxOn(b)));
    return shBySize(floor, square => {
        const { left, top, right, bottom } = boxOn(square);
        return Math.max(-left, -top, right, bottom);
    });
}

/** The same squares with only the rooms he can be in: in the streets a tree stands clear of all else and still belongs. */
function withoutScenery(set: ShSet, spots: ReturnType<typeof spotsBySquare>): ShSet {
    return {
        ...set,
        block: square => {
            const block = set.block(square);
            const partsOf = ({ name, isShared }: ShPlacedPiece): readonly ShPart[] => (isShared ? set.shared() : block.pieces)?.models.get(name) ?? [];
            return { ...block, placed: shPiecesHeIsIn(block.placed, partsOf, spots.get(shSquareId(square)) ?? []) };
        },
    };
}

export function shDrawnWorld(world: ShWorld, shared: ShSharedWorld, maps: ShMaps): ShDrawnWorld {
    const [first] = shMapsOf(shared);
    guardNotNull(first, () => `${shared.id} has no map`);
    const whole = world.setOf(first.map);
    const set = shared.kind === 'indoors' ? withoutScenery(whole, spotsBySquare(shared, maps)) : whole;
    const bare = shared.kind === 'nowhere'
        ? nowhereFloors(world, set, shared, maps)
        : shWorldFloors(shared, set.squares, world.program, maps);
    const faces = bare.map(floor => shFaces(world, set, floor.squares));
    const floors = framed(bare, faces);
    return {
        floors,
        draw: floor => {
            const own = faces[floors.indexOf(floor)];
            guardNotNull(own, () => `${shFloorId(floor)} is a floor of ${shared.id}`);
            return drawFloor(world, set, { floor, faces: own, maps });
        },
    };
}

/** The Map's number for the floor he is on: the sheet's own, or in rooms with no plan the room's, clear of the sheets'. */
export const shRoomId = (world: ShSharedWorld, sheet: number, { x, z }: ShSquare): number => (isShByRoom(world) ? ROOM_IDS.from + ROOM_IDS.across * (x + ROOM_IDS.across / 2) + z + ROOM_IDS.across / 2 : sheet);
const ROOM_IDS = { from: 1000, across: 256 } as const;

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
    const isAlone = !isShStreets(world) && own.length > 0 && own.every(s => s.yard !== null);
    const isIn = (square: ShSquare): Condition => ({ flag: shInFlag(world, square) });
    const isNear = ({ square, from }: ShDrawnSquare): Condition => {
        if (from) return { any: from.map(isIn) };
        return isAlone ? isIn(square) : { any: [isHeld, ...nearTo(square, isShStreets(world)).filter(s => streets.has(shSquareId(s))).map(isIn)] };
    };
    /* a room of Nowhere is drawn round others too, on floors he isn't on when he is in it */
    const homes = world.kind === 'nowhere' ? squares.flatMap(s => s.yard ?? []) : squares.map(s => s.square);
    const seen = [...new Map(homes.map(square => [shSquareId(square), square])).values()].map(isIn);
    return {
        id: shFloorId(floor),
        name,
        priority: 2,
        rooms: [...new Set(homes.map(square => shRoomId(world, sheet, square)))],
        svg: `maps/${shFloorId(floor)}.svg`,
        viewBox: [frame.width, frame.height],
        affine: [...affine],
        headingOffsetDeg: shHeadingOffset(affine),
        headingSign: 1,
        /* rooms with no plan aren't on the sheet, and there is nothing to show of them from outside */
        revealWhen: { any: isShByRoom(world) ? seen : [isHeld, ...seen] },
        secretWhen: Object.fromEntries(squares.filter(s => s.yard === null).map(s => [s.cell, isNear(s)])),
        drawnWhen: Object.fromEntries(squares.flatMap(s => (s.yard ? [[s.cell, { any: s.yard.map(isIn) }]] : []))),
        landmarks: [...landmarks],
    };
}
