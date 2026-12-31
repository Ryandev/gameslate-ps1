import type { MeshFaces } from '../../world-drawing/face-mesh.js';
import type { AtlasTile } from '../../world-drawing/face-atlas.js';
import type { MgsPlaceFloor } from './floors.js';
import type { MgsPart } from './model.js';
import { mgsIsBlack, mgsPicture, type MgsPicture } from './pictures.js';
import type { MgsPlace, MgsPlaced } from './place.js';

/*
 * Every face of a floor that can be seen from above, where the game puts it, in metres. What stands wholly over his
 * head is left out: the floor above this one, with all that is on it.
 */
export interface MgsTile extends AtlasTile {
    readonly picture: number;
    /** Black all over: a lid. */
    readonly isLid: boolean;
}
export interface MgsFaces extends MeshFaces {
    readonly tiles: readonly MgsTile[];
}

/** The game lists a face's corners round it, with the clock seen from its front; the Map draws them across, against it. */
const ACROSS = [0, 3, 1, 2] as const;
const METRE = 1000;
const TURN = 4096;
/** A picture is 256 across to its faces, whatever its size. */
const UV_SIDE = 256;
/** Less than this of a face to be seen from above and it stands upright. */
const UPRIGHT = 1e-4;

type Place = (x: number, y: number, z: number) => readonly [number, number, number];

/** The console's own order: about z, then x, then y. */
function placeBy({ at, turn }: Pick<MgsPlaced, 'at' | 'turn'>): Place {
    const [ax, ay, az] = turn.map(angle => (angle * 2 * Math.PI) / TURN);
    const [sx, cx, sy, cy, sz, cz] = [Math.sin(ax ?? 0), Math.cos(ax ?? 0), Math.sin(ay ?? 0), Math.cos(ay ?? 0), Math.sin(az ?? 0), Math.cos(az ?? 0)];
    return (x, y, z) => {
        const [x1, y1] = [x * cz - y * sz, x * sz + y * cz];
        const [y2, z2] = [y1 * cx - z * sx, y1 * sx + z * cx];
        return [(x1 * cy + z2 * sy + at[0]) / METRE, (y2 + at[1]) / METRE, (z2 * cy - x1 * sy + at[2]) / METRE];
    };
}

/** Where each part of a thing with joints is from the thing's own middle. */
function movesOf(parts: readonly MgsPart[]): readonly (readonly [number, number, number])[] {
    const moves: (readonly [number, number, number])[] = [];
    for (const { move, parent } of parts) {
        const [x, y, z] = moves[parent] ?? [0, 0, 0];
        moves.push([x + move[0], y + move[1], z + move[2]]);
    }
    return moves;
}

interface Face {
    readonly corners: readonly number[];
    readonly uv: readonly number[];
    readonly tile: number;
}

/** Turned to the ground: a ceiling, or the underside of something, which the game doesn't draw from above either. */
function isUnderside([ax = 0, , az = 0, bx = 0, , bz = 0, cx = 0, , cz = 0, dx = 0, , dz = 0]: readonly number[]): boolean {
    const seen = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const other = (bz - cz) * (dx - cx) - (bx - cx) * (dz - cz);
    return Math.max(seen, other) < 0 - UPRIGHT;
}

class Tiles {
    readonly list: MgsTile[] = [];
    private readonly known = new Map<string, number>();
    private readonly pictures = new Map<number, MgsPicture | null>();
    constructor(private readonly place: Pick<MgsPlace, 'picture'>) {}
    picture(name: number): MgsPicture | null {
        const known = this.pictures.get(name);
        if (known !== undefined) return known;
        const bytes = this.place.picture(name);
        const made = bytes ? mgsPicture(bytes) : null;
        this.pictures.set(name, made);
        return made;
    }
    for(name: number, isLid: boolean, isSeeThrough: boolean): number {
        const key = `${name}:${isLid}:${isSeeThrough}`;
        const known = this.known.get(key);
        if (known !== undefined) return known;
        const made = this.list.push({ picture: name, isLid, isSeeThrough, left: UV_SIDE, top: UV_SIDE, right: 0, bottom: 0 }) - 1;
        this.known.set(key, made);
        return made;
    }
}

const round4 = [0, 1, 2, 3] as const;

function facesOf(part: MgsPart, { place, move, tiles, from, below }: { place: Place; move: readonly [number, number, number]; tiles: Tiles; from: number; below: number }): Face[] {
    const faces: Face[] = [];
    part.pictures.forEach((name, face) => {
        /* the disc has no picture of one: the game draws nothing there */
        const picture = tiles.picture(name);
        if (!picture) return;
        const corners = ACROSS.flatMap(k => {
            const corner = 3 * (part.faces[4 * face + k] ?? 0);
            return place((part.corners[corner] ?? 0) + move[0], (part.corners[corner + 1] ?? 0) + move[1], (part.corners[corner + 2] ?? 0) + move[2]);
        });
        const isOff = round4.every(k => (corners[3 * k + 1] ?? 0) >= below) || round4.every(k => (corners[3 * k + 1] ?? 0) < from);
        if (isOff || (isUnderside(corners) && !part.isBothSides)) return;
        const uv = ACROSS.flatMap(k => [((part.uv[8 * face + 2 * k] ?? 0) * picture.width) / UV_SIDE, ((part.uv[8 * face + 2 * k + 1] ?? 0) * picture.height) / UV_SIDE]);
        const tile = tiles.for(name, !part.isSeeThrough && mgsIsBlack(picture, uv), part.isSeeThrough);
        const bounds = tiles.list[tile];
        for (const k of bounds ? round4 : []) {
            const [u, v] = [Math.floor(uv[2 * k] ?? 0), Math.floor(uv[2 * k + 1] ?? 0)];
            if (!bounds) continue;
            bounds.left = Math.min(bounds.left, u);
            bounds.right = Math.max(bounds.right, u);
            bounds.top = Math.min(bounds.top, v);
            bounds.bottom = Math.max(bounds.bottom, v);
        }
        faces.push({ corners, uv, tile });
    });
    return faces;
}

const STILL = { at: [0, 0, 0], turn: [0, 0, 0] } as const;

export interface MgsDrawn {
    readonly faces: MgsFaces;
    readonly picture: (name: number) => MgsPicture | null;
}

export function mgsFaces(place: Pick<MgsPlace, 'model' | 'picture'>, floor: Pick<MgsPlaceFloor, 'parts' | 'placed' | 'to' | 'drawnFrom'>): MgsDrawn {
    const tiles = new Tiles(place);
    const all: Face[] = [];
    const add = (name: number, by: Place): void => {
        const parts = place.model(name) ?? [];
        const moves = movesOf(parts);
        parts.forEach((part, i) => {
            for (const face of facesOf(part, { place: by, move: moves[i] ?? [0, 0, 0], tiles, from: floor.drawnFrom, below: floor.to })) all.push(face);
        });
    };
    for (const part of floor.parts) for (const model of part.models) add(model, placeBy(STILL));
    for (const thing of floor.placed) add(thing.model, placeBy(thing));
    return {
        faces: {
            count: all.length,
            at: Float32Array.from(all.flatMap(face => face.corners)),
            uv: Float32Array.from(all.flatMap(face => face.uv)),
            tile: Uint16Array.from(all, face => face.tile),
            square: new Uint16Array(all.length),
            tiles: tiles.list,
        },
        picture: name => tiles.picture(name),
    };
}
