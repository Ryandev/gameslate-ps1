import { guard, type AssetOutput, type Condition, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { emptyAtlas, paintTile, type AtlasTile } from '../world-drawing/face-atlas.js';
import { faceMesh, type MeshFaces } from '../world-drawing/face-mesh.js';
import type { SpyroFormat } from './formats.js';
import type { SpyroLevelFile } from './level-file.js';
import { SPYRO_GROUND, SPYRO_LID_STEP, spyroLid } from './lids.js';
import { spyroOutline, type SpyroInks } from './outline.js';
import { SPYRO_PICTURE_SIDE, spyroPictures, type SpyroPictures } from './pictures.js';
import { spyroAnywhere, spyroReach, type SpyroReach, type SpyroSpot } from './reach.js';
import { spyroFaces, spyroGround, type SpyroFaces, type SpyroGround } from './world.js';

/*
 * A level as the Map's: a mesh of its own faces with their pictures and colours, and a line drawing of the ground, both seen
 * from above with the north side up. North is the engine's own second axis.
 */
/** The app's metres: a thousand of the engine's units. */
export const SPYRO_METRE = 1000;
/** A map's longer side in the dots of its drawing, and what is clear round it. */
const [SIDE_DOTS, MARGIN_DOTS] = [600, 10];
/** Drawn past the outermost ground he can reach. */
const AROUND = 4000;
/** Over the ground he stands on, he is counted this much higher. */
const STANDS_OVER = 300;
/** His height, in the engine's units, for the cells that open over him. */
export const SPYRO_HEIGHT_COUNTER = 'height';
const NO_PLATES = { colour: [0, 0, 0], list: [] } as const;
/** A colour of this much leaves a dot as it is. */
const [PLAIN, FULL] = [128, 255];
/** A triangle wears half its picture, turned by quarters: where its three corners are in it. */
const TURNED = [[0, 0, 1, 0, 0, 1], [1, 0, 1, 1, 0, 0], [1, 1, 0, 1, 1, 0], [0, 1, 0, 0, 1, 1]] as const;
const [WHOLE_ROUND, WITH_LAST] = [[0, 1, 3, 2], [0, 1, 2, 2]] as const;
const SQUARE = [0, 0, 1, 0, 1, 1, 0, 1] as const;

export const spyroWorld = ({ x, y, z }: SpyroSpot): MapLandmark['world'] => [Math.round(x) / SPYRO_METRE, Math.round(z) / SPYRO_METRE, -Math.round(y) / SPYRO_METRE];
const cellName = (lid: number): string => (lid === SPYRO_GROUND ? 'ground' : `over_${lid}`);

interface Box {
    readonly left: number;
    readonly near: number;
    readonly right: number;
    readonly far: number;
}
interface Frame {
    readonly box: Box;
    readonly scale: number;
    readonly width: number;
    readonly height: number;
}

function frameOf({ at }: SpyroGround, triangles: readonly number[], spots: readonly SpyroSpot[]): Frame {
    let [left, near, right, far] = [Infinity, Infinity, -Infinity, -Infinity];
    const take = (x: number, y: number): void => {
        left = Math.min(left, x);
        right = Math.max(right, x);
        near = Math.min(near, y);
        far = Math.max(far, y);
    };
    for (const i of triangles) for (let k = 0; k < 3; k++) take(at[9 * i + 3 * k] ?? 0, at[9 * i + 3 * k + 1] ?? 0);
    for (const { x, y } of spots) take(x, y);
    guard(right > left && far > near, 'a level has ground to stand on');
    const box = { left: left - AROUND, near: near - AROUND, right: right + AROUND, far: far + AROUND };
    const scale = (SIDE_DOTS - 2 * MARGIN_DOTS) / Math.max(box.right - box.left, box.far - box.near);
    return { box, scale, width: Math.ceil((box.right - box.left) * scale + 2 * MARGIN_DOTS), height: Math.ceil((box.far - box.near) * scale + 2 * MARGIN_DOTS) };
}

interface Drawn {
    readonly faces: MeshFaces;
    readonly lids: readonly number[];
    /** The picture of each tile; -1 for plain colour. */
    readonly pictureOf: readonly number[];
    /** How far past white a picture is lit; 1 for none. */
    readonly over: (picture: number) => number;
}

/** The brightest dot of each picture decides how much of a corner's colour goes in the picture: none of either is cut off then. */
const brightestOf = (dots: Uint32Array): number => dots.reduce((most, dot) => Math.max(most, dot & 255, (dot >> 8) & 255, (dot >> 16) & 255), 1);

/**
 * The console lights a dot past white and stops there; the app only darkens. So a picture is kept as bright as its faces light it on the whole.
 * One measure for all of them: two would show as a seam where a face of the one meets a face of the other.
 */
function pastWhite({ colour, picture }: SpyroFaces, kept: readonly number[], brightest: (picture: number) => number): (picture: number) => number {
    const lit = new Map<number, { sum: number; count: number }>();
    for (const i of kept) {
        const which = picture[i] ?? -1;
        if (which < 0) continue;
        const so = lit.get(which) ?? { sum: 0, count: 0 };
        so.sum += brightestOf(colour.subarray(4 * i, 4 * i + 4));
        so.count++;
        lit.set(which, so);
    }
    return which => {
        const so = lit.get(which);
        return so ? Math.max(1, (so.sum / so.count / PLAIN / FULL) * brightest(which)) : 1;
    };
}

/** The faces the game would draw for someone looking down, those with their backs to the sky left out: ceilings, and the undersides of things. */
function drawnFaces(faces: SpyroFaces, brightest: (picture: number) => number, reach: SpyroReach, { box }: Frame): Drawn {
    const kept: number[] = [];
    for (let i = 0; i < faces.count; i++) {
        if (faces.up[i] === -1) continue;
        const beyond = (axis: 0 | 1, isPast: (n: number) => boolean): boolean => [0, 1, 2, 3].every(corner => isPast(faces.at[12 * i + 3 * corner + axis] ?? 0));
        if (beyond(0, x => x < box.left) || beyond(0, x => x > box.right) || beyond(1, y => y < box.near) || beyond(1, y => y > box.far)) continue;
        kept.push(i);
    }
    const over = pastWhite(faces, kept, brightest);
    const tiles: AtlasTile[] = [];
    const pictureOf: number[] = [];
    const tileOf = new Map<number, number>();
    const lids: number[] = [];
    const squareOf = new Map<number, number>();
    const count = kept.length;
    const out = { at: new Float32Array(12 * count), uv: new Uint8Array(8 * count), colour: new Uint32Array(4 * count), tile: new Uint16Array(count), square: new Uint16Array(count) };
    kept.forEach((i, to) => {
        const [picture = -1, isSeeThrough, isTriangle] = [faces.picture[i], faces.isSeeThrough[i] === 1, faces.isTriangle[i] === 1];
        const key = 2 * (picture + 1) + (isSeeThrough ? 1 : 0);
        let tile = tileOf.get(key);
        if (tile === undefined) {
            tile = tiles.length;
            tileOf.set(key, tile);
            const last = picture < 0 ? 0 : SPYRO_PICTURE_SIDE - 1;
            tiles.push({ isSeeThrough, left: 0, top: 0, right: last, bottom: last });
            pictureOf.push(picture);
        }
        out.tile[to] = tile;
        const lid = spyroLid(reach, faces.at, 12 * i, isTriangle ? 3 : 4);
        let square = squareOf.get(lid);
        if (square === undefined) {
            square = lids.length;
            squareOf.set(lid, square);
            lids.push(lid);
        }
        out.square[to] = square;
        const by = picture < 0 ? 1 : brightest(picture) / PLAIN / over(picture);
        const last = picture < 0 ? 0 : SPYRO_PICTURE_SIDE - 1;
        const uv = isTriangle ? TURNED[faces.turn[i] ?? 0] : SQUARE;
        /* the mesh wants a face's corners as two rows; the game has them round it */
        (isTriangle ? WITH_LAST : WHOLE_ROUND).forEach((corner, k) => {
            const [from, put] = [12 * i + 3 * corner, 12 * to + 3 * k];
            out.at[put] = (faces.at[from] ?? 0) / SPYRO_METRE;
            out.at[put + 1] = (faces.at[from + 2] ?? 0) / SPYRO_METRE;
            out.at[put + 2] = -(faces.at[from + 1] ?? 0) / SPYRO_METRE;
            out.uv[8 * to + 2 * k] = last * (uv?.[2 * corner] ?? 0);
            out.uv[8 * to + 2 * k + 1] = last * (uv?.[2 * corner + 1] ?? 0);
            const own = faces.colour[4 * i + corner] ?? 0;
            const part = (shift: number): number => Math.min(FULL, Math.round(((own >> shift) & FULL) * by)) << shift;
            out.colour[4 * to + k] = (0xff000000 | part(16) | part(8) | part(0)) >>> 0;
        });
    });
    return { faces: { count, ...out, tiles }, lids, pictureOf, over };
}

const WHITE = 0xffffffff;

function painted({ faces: { tiles }, pictureOf, over }: Drawn, { picture }: SpyroPictures, brightest: (picture: number) => number): ReturnType<typeof emptyAtlas> {
    const atlas = emptyAtlas(tiles);
    tiles.forEach((tile, i) => {
        const [spot, which] = [atlas.spots[i], pictureOf[i] ?? -1];
        if (!spot) return;
        if (which < 0) {
            paintTile(atlas, tile, spot, () => WHITE);
            return;
        }
        const [dots, most] = [picture(which, tile.isSeeThrough), brightest(which) / over(which)];
        const part = (dot: number, shift: number): number => Math.min(FULL, Math.round((((dot >> shift) & FULL) * FULL) / most)) << shift;
        const lit = dots.map(dot => (dot === 0 ? 0 : ((dot & 0xff000000) | part(dot, 16) | part(dot, 8) | part(dot, 0)) >>> 0));
        paintTile(atlas, tile, spot, (across, down) => lit[down * SPYRO_PICTURE_SIDE + across] ?? 0);
    });
    return atlas;
}

export interface SpyroLevelMap {
    readonly outputs: AssetOutput[];
    readonly layer: Omit<MapLayer, 'landmarks'>;
    /** Three corners of the drawing, which the app lays the level by. */
    readonly corners: MapLandmark[];
}

export interface SpyroLevelOptions {
    readonly format: SpyroFormat;
    readonly id: string;
    readonly name: string;
    /** Where he is known to get to: at what is there to take. */
    readonly stands: readonly SpyroSpot[];
    /** What else the map is to be wide enough for. */
    readonly alsoShown?: readonly SpyroSpot[];
    /** He flies all through it, so all of its ground is shown and nothing opens over him. */
    readonly isFlown?: boolean;
    readonly inks: SpyroInks;
    /** The ground of Outline is shaded by its height, up to so many metres over and under him. */
    readonly shadeMetres?: number;
}

export function spyroLevelMap(level: Pick<SpyroLevelFile, 'pictures' | 'world'>, { format, id, name, stands, alsoShown = [], isFlown = false, inks, shadeMetres }: SpyroLevelOptions): SpyroLevelMap {
    const world = level.world();
    const ground = spyroGround(world, format);
    const reach = isFlown ? spyroAnywhere(ground) : spyroReach(ground, stands);
    const frame = frameOf(ground, reach.triangles, [...stands, ...alsoShown]);
    const { box, scale, width, height } = frame;
    const pictures = spyroPictures(world, level.pictures(), format);
    const most = new Map<number, number>();
    const brightest = (picture: number): number => {
        /* as see-through: a picture that is added has its dots at their fullest then */
        const known = most.get(picture) ?? brightestOf(pictures.picture(picture, true));
        most.set(picture, known);
        return known;
    };
    const drawn = drawnFaces(spyroFaces(world, format), brightest, reach, frame);
    const atlas = painted(drawn, pictures, brightest);
    const [x0, y0] = [MARGIN_DOTS - box.left * scale, MARGIN_DOTS + box.far * scale];
    const drawing = spyroOutline({ ground, reach, frame: { width, height }, place: (x, y) => [x0 + x * scale, y0 - y * scale], cellName, inks, ...(shadeMetres === undefined ? {} : { shade: { reach: shadeMetres, heightOf: (z: number) => (z + STANDS_OVER) / SPYRO_METRE } }) });
    const lids = [...new Set([...drawn.lids, ...drawing.layers.flatMap(({ cells = [] }) => cells.map(cell => (cell === cellName(SPYRO_GROUND) ? SPYRO_GROUND : Number(cell.slice(cell.indexOf('_') + 1)))))])].filter(lid => lid !== SPYRO_GROUND).sort((a, b) => a - b);
    /* from another level all of it is there: his height is told in this one alone */
    const isHere: Condition = { at: id };
    const drawnWhen = Object.fromEntries(lids.map((lid): [string, Condition] => [cellName(lid), { any: [{ not: isHere }, { counter: SPYRO_HEIGHT_COUNTER, gte: lid * SPYRO_LID_STEP + STANDS_OVER }] }]));
    const perMetre = scale * SPYRO_METRE;
    const cornerAt = (left: number, top: number, i: number): MapLandmark => ({ id: `corner_${i}`, label: 'Map corner', world: [(left - x0) / perMetre, 0, (top - y0) / perMetre], kind: 'calibration' });
    return {
        outputs: [
            { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, width: atlas.width, height: atlas.height, pixels: atlas.pixels },
            { kind: 'floorplan', id, drawing },
            { kind: 'mesh', id, data: faceMesh(drawn.faces, atlas, NO_PLATES, drawn.lids.map(cellName)), atlas: id },
        ],
        layer: {
            id,
            name,
            priority: 1,
            rooms: [],
            svg: `maps/${id}.svg`,
            viewBox: [width, height],
            affine: [perMetre, 0, x0, 0, perMetre, y0],
            headingOffsetDeg: 0,
            headingSign: 1,
            ...(lids.length === 0 ? {} : { drawnWhen }),
        },
        corners: [cornerAt(0, 0, 0), cornerAt(width, 0, 1), cornerAt(0, height, 2)],
    };
}
