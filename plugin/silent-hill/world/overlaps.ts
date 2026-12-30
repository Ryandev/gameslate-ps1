import { SH_BLOCK_M } from './block.js';
import type { ShFaces } from './faces.js';
import { shSquareId, type ShSquare } from './block-sets.js';
import type { ShDrawnSquare } from './floors.js';
import { shIsOneFrame, shPlaced } from './placing.js';
import { SH_NOTHING, type ShWalkable } from './walkable.js';

/*
 * Two faces in one plane show through one another in the app, in patches that change as the Map turns. The game's rooms
 * have many: each has its own copy of the hall outside its door, and a patch in a road lies in the road. So all but the top one are
 * put a hair lower. None is left out: a room can be shown alone, and would have a hole there.
 */
/** How far one lies under the next, in dots of the drawing: a screen rounds a corner's place, and its depth by as much. */
const APART_DOTS = 0.03;
/** Faces this many times as far apart are looked at too, so that one put lower stays over what it lay on. */
const LOOKED_AT = 4;
/** The files' own least step in height. */
const FILE_STEP_M = 1 / 256;
/** Nearer than this and two heights are one, whatever turning a piece did to the last digits. */
const SAME_HEIGHT_M = 0.002;
const SAME_SLOPE = 0.002;
/** Two rooms' copies of one slope are further off one another than that. */
const LIKE_SLOPE = 0.01;
/** Faces that meet at an edge lie this far into one another at most. */
const INTO_M = 0.02;
/** Looked up by places this wide. */
const PLACE_M = 2;
/** Seen from above as less than this and a triangle stands upright. */
const LEAST_M2 = 1e-3;

const CORNERS = [[0, 1, 2], [2, 1, 3]] as const;

/** A triangle of a face, from above, and the plane it is in. */
interface Triangle {
    readonly face: number;
    /** x and z of the three. */
    readonly at: readonly [number, number, number, number, number, number];
    readonly left: number;
    readonly right: number;
    readonly near: number;
    readonly far: number;
    readonly slopeX: number;
    readonly slopeZ: number;
    /** The plane's height at the world's zero. */
    readonly height: number;
    readonly area: number;
}

function triangleOf({ at }: ShFaces, face: number, [a, b, c]: readonly [number, number, number]): Triangle | null {
    const of = (corner: number, axis: number): number => at[12 * face + 3 * corner + axis] ?? 0;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [of(a, 0), of(a, 1), of(a, 2), of(b, 0), of(b, 1), of(b, 2), of(c, 0), of(c, 1), of(c, 2)];
    const twice = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(twice) < 2 * LEAST_M2) return null;
    const slopeX = ((by - ay) * (cz - az) - (cy - ay) * (bz - az)) / twice;
    const slopeZ = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / twice;
    return {
        face, slopeX, slopeZ, at: [ax, az, bx, bz, cx, cz], height: ay - slopeX * ax - slopeZ * az, area: Math.abs(twice) / 2,
        left: Math.min(ax, bx, cx), right: Math.max(ax, bx, cx), near: Math.min(az, bz, cz), far: Math.max(az, bz, cz),
    };
}

/** Whether one side of `a` has all of `b` outside it. */
function isApartAt({ at: a }: Triangle, { at: b }: Triangle): boolean {
    for (let i = 0; i < 6; i += 2) {
        const [x, z, nextX, nextZ, otherX, otherZ] = [a[i] ?? 0, a[i + 1] ?? 0, a[(i + 2) % 6] ?? 0, a[(i + 3) % 6] ?? 0, a[(i + 4) % 6] ?? 0, a[(i + 5) % 6] ?? 0];
        const length = Math.hypot(nextX - x, nextZ - z);
        const inTo = (px: number, pz: number): number => ((nextX - x) * (pz - z) - (nextZ - z) * (px - x)) / length;
        const side = inTo(otherX, otherZ) > 0 ? 1 : -1;
        if (Math.max(side * inTo(b[0], b[1]), side * inTo(b[2], b[3]), side * inTo(b[4], b[5])) < INTO_M) return true;
    }
    return false;
}

const isLevel = ({ slopeX, slopeZ }: Triangle): boolean => Math.abs(slopeX) < SAME_SLOPE && Math.abs(slopeZ) < SAME_SLOPE;

/**
 * How far `a` lies over `b`, where one lies on the other or no further from it than `withinM`.
 * Two slopes of one room are a heap of rubble unless they are in one plane.
 */
function overIt(a: Triangle, b: Triangle, withinM: number, isOneRoom: boolean): number | undefined {
    const [left, right, near, far] = [Math.max(a.left, b.left), Math.min(a.right, b.right), Math.max(a.near, b.near), Math.min(a.far, b.far)];
    if (right - left < INTO_M || far - near < INTO_M) return undefined;
    const [x, z] = [a.slopeX - b.slopeX, a.slopeZ - b.slopeZ];
    const slope = isOneRoom ? SAME_SLOPE : LIKE_SLOPE;
    if (Math.abs(x) > slope || Math.abs(z) > slope) return undefined;
    const over = (x * (left + right) + z * (near + far)) / 2 + a.height - b.height;
    if (Math.abs(over) > (!isOneRoom || (isLevel(a) && isLevel(b)) ? withinM : SAME_HEIGHT_M) || isApartAt(a, b) || isApartAt(b, a)) return undefined;
    return over;
}

/** Whether there is a moment that both are drawn. */
function isEverWith(a: ShDrawnSquare, b: ShDrawnSquare): boolean {
    const [ofA, ofB] = [a.yard ?? a.from, b.yard ?? b.from];
    const isIn = (list: readonly ShSquare[], square: ShSquare): boolean => list.some(s => shSquareId(s) === shSquareId(square));
    return !ofA || !ofB || ofA.some(square => isIn(ofB, square));
}

/** For each face that lies on another or under it, those it does so with, and how far it is over each. */
function onOneAnother(faces: ShFaces, triangles: readonly Triangle[], squares: readonly ShDrawnSquare[], withinM: number): Map<number, Map<number, number>> {
    const areTogether = squares.map(a => squares.map(b => isEverWith(a, b)));
    const met = new Map<number, Map<number, number>>();
    const meet = (a: number, b: number, over: number): void => {
        const known = met.get(a) ?? new Map<number, number>();
        met.set(a, known.set(b, Math.max(over, known.get(b) ?? -Infinity)));
    };
    const places = new Map<number, Triangle[]>();
    for (const triangle of triangles) {
        const square = faces.square[triangle.face] ?? 0;
        for (let x = Math.floor(triangle.left / PLACE_M); x <= triangle.right / PLACE_M; x++)
            for (let z = Math.floor(triangle.near / PLACE_M); z <= triangle.far / PLACE_M; z++) {
                const place = x * 65_536 + z;
                const here = places.get(place) ?? [];
                for (const other of here) {
                    if (other.face === triangle.face) continue;
                    const next = faces.square[other.face] ?? 0;
                    const over = areTogether[square]?.[next] === true ? overIt(triangle, other, withinM, square === next) : undefined;
                    if (over === undefined) continue;
                    meet(triangle.face, other.face, over);
                    meet(other.face, triangle.face, 0 - over);
                }
                here.push(triangle);
                places.set(place, here);
            }
    }
    return met;
}

/** For each square, the first that it is one place with: the streets go on over the edge of a square, and so does what is painted on them. */
const placesOf = (squares: readonly ShDrawnSquare[]): number[] =>
    squares.map(a => squares.findIndex(b => (a.yard === null) === (b.yard === null) && shIsOneFrame(a.placing, b.placing)));

/** Whether he can walk, or something he walks round stands, on most of a face, in its own room. */
function walkedOn(faces: ShFaces, squares: readonly ShDrawnSquare[], { side, kinds }: ShWalkable): (face: number) => boolean {
    const toOwn = squares.map(({ square, placing }) => {
        const [zero, along, on] = [shPlaced(placing, { x: 0, z: 0 }), shPlaced(placing, { x: 1, z: 0 }), shPlaced(placing, { x: 0, z: 1 })];
        return (x: number, z: number): readonly [number, number] => [
            (x - zero.x) * (along.x - zero.x) + (z - zero.z) * (along.z - zero.z) - square.x * SH_BLOCK_M,
            (x - zero.x) * (on.x - zero.x) + (z - zero.z) * (on.z - zero.z) - square.z * SH_BLOCK_M,
        ];
    });
    const TIMES = 5;
    return face => {
        const square = faces.square[face] ?? 0;
        const of = (corner: number, axis: number): number => faces.at[12 * face + 3 * corner + axis] ?? 0;
        let walked = 0;
        for (let i = 0; i < TIMES * TIMES; i++) {
            const [u, v] = [((i % TIMES) + 0.5) / TIMES, (Math.floor(i / TIMES) + 0.5) / TIMES];
            const mid = (axis: number): number => (1 - v) * ((1 - u) * of(0, axis) + u * of(1, axis)) + v * ((1 - u) * of(2, axis) + u * of(3, axis));
            const [x, z] = toOwn[square]?.(mid(0), mid(2)) ?? [-1, -1];
            const [column, row] = [Math.floor((x * side) / SH_BLOCK_M), Math.floor((z * side) / SH_BLOCK_M)];
            if (column >= 0 && column < side && row >= 0 && row < side && kinds[square]?.[row * side + column] !== SH_NOTHING) walked++;
        }
        return 2 * walked >= TIMES * TIMES;
    };
}

/**
 * Of faces in one plane, or all but, puts each under the one over it. On top is the room he is brought to alone (a yard); then the one whose floor
 * he can walk on there; then of two such the bigger room's. In one room, and of two
 * where he walks on neither, what can be seen through is on top, as the lines on a road are, and then the smaller face.
 */
export function shSinkHidden(faces: ShFaces, squares: readonly ShDrawnSquare[], { walkable, dotsPerMetre }: { walkable: ShWalkable; dotsPerMetre: number }): void {
    const apartM = APART_DOTS / dotsPerMetre;
    const triangles: Triangle[] = [];
    const area = new Map<number, number>();
    /** How high a level face is, in the files' own steps. */
    const level = new Map<number, number>();
    for (let face = 0; face < faces.count; face++)
        for (const corners of CORNERS) {
            const triangle = triangleOf(faces, face, corners);
            if (!triangle) continue;
            triangles.push(triangle);
            if (isLevel(triangle)) level.set(face, Math.round(triangle.height / FILE_STEP_M));
            area.set(face, (area.get(face) ?? 0) + triangle.area);
        }
    const met = onOneAnother(faces, triangles, squares, Math.max(SAME_HEIGHT_M, LOOKED_AT * apartM));
    const places = placesOf(squares);
    const placeOf = (face: number): number => places[faces.square[face] ?? 0] ?? 0;
    const isSeeThrough = (face: number): boolean => faces.tiles[faces.tile[face] ?? 0]?.isSeeThrough === true;
    /* what is under goes first: a patch goes where any of what it lies on goes */
    const fromUnder = [...met.keys()].sort((a, b) => Number(isSeeThrough(a)) - Number(isSeeThrough(b)) || (area.get(b) ?? 0) - (area.get(a) ?? 0) || a - b);
    const isWalked = walkedOn(faces, squares, walkable);
    const walked = new Map<number, boolean>();
    for (const face of fromUnder) walked.set(face, isWalked(face) || [...(met.get(face)?.keys() ?? [])].some(other => placeOf(other) === placeOf(face) && walked.get(other) === true));
    const sizes = new Map<number, number>();
    walkable.kinds.forEach((kinds, square) => { sizes.set(places[square] ?? 0, kinds.reduce((all, kind) => all + (kind === SH_NOTHING ? 0 : 1), sizes.get(places[square] ?? 0) ?? 0)); });
    const rank = (face: number): readonly number[] => {
        const place = placeOf(face);
        const isWalkedOn = walked.get(face) === true;
        return [0 - (level.get(face) ?? 0), squares[place]?.yard ? 0 : 1, isWalkedOn ? 0 : 1, isWalkedOn ? 0 - (sizes.get(place) ?? 0) : 0, isWalkedOn ? place : 0, isSeeThrough(face) ? 0 : 1, area.get(face) ?? 0, face];
    };
    const ranked = fromUnder.map(face => ({ face, rank: rank(face) })).sort((a, b) => a.rank.reduce((off, own, i) => off || own - (b.rank[i] ?? 0), 0));
    /* how much lower each is put, from the top one down */
    const down = new Map<number, number>();
    for (const { face } of ranked) {
        let by = 0;
        for (const [other, over] of met.get(face) ?? []) {
            const put = down.get(other);
            if (put !== undefined) by = Math.max(by, put + apartM + over);
        }
        down.set(face, by);
    }
    for (const [face, by] of down) for (let k = 0; k < 4; k++) faces.at[12 * face + 3 * k + 1] = (faces.at[12 * face + 3 * k + 1] ?? 0) - by;
}
