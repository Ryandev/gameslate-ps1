import { type AssetOutput, type Bytes } from '@mabelguide/sdk';
import { emptyAtlas, paintTile, type Atlas, type AtlasTile } from '../world-drawing/face-atlas.js';
import { faceMesh, type MeshFaces } from '../world-drawing/face-mesh.js';
import type { Vec3 } from '../topdown.js';
import type { SrPlaced } from './layout.js';
import type { SrDrawnFace, SrRealm } from './level.js';
import { srBlend, srPicture } from './pictures.js';
import { srSpot, upwardOf } from './spots.js';
import { srCell } from './stacked.js';

/*
 * A place as the game draws it: its own faces, their pictures and the light on each corner, which the game has twice, once for each side of
 * the world. The two sides wear the same pictures, so they share one.
 */
/** Pictures are taken in squares of this many dots, as the game mostly lays them. */
const SQUARE_DOTS = 32;
/** A light of this much leaves a picture as it is. */
const [PLAIN, FULL] = [128, 255];
/** Faces nearer to upright than this show as no more than a line from above. */
const LEAST_UP = 0.01;
/** How much of the ground water hides, and how much a beam of light does. */
const [WATER_HIDES, LIGHT_HIDES] = [0xa0, 0x50];
const NO_PLATES = { colour: [0, 0, 0], list: [] } as const;

interface Worn extends AtlasTile {
    readonly level: string;
    readonly page: number;
    readonly palette: number;
    readonly alpha: number;
    /** The strongest light on a corner that wears it, and its own brightest dot. */
    light: number;
    brightest: number;
}

interface Seen {
    readonly face: SrDrawnFace;
    readonly at: Vec3;
    readonly tile: number;
    /** Which of the place's levels it is in. */
    readonly part: number;
}

const strongest = ([red, green, blue]: Vec3): number => Math.max(red, green, blue);

/** What can be seen from above of one side, and what it wears. */
function seenOf(placed: readonly SrPlaced[], realm: SrRealm, tiles: Worn[], known: Map<string, number>): Seen[] {
    return placed.flatMap(({ level, at }, part) => level.drawn(realm).flatMap((face): Seen[] => {
        const [a, b, c] = face.corners;
        if (upwardOf([a.at, b.at, c.at]) < LEAST_UP) return [];
        const span = (axis: 0 | 1): [number, number] => {
            const [p, q, r] = [a.dot[axis], b.dot[axis], c.dot[axis]];
            return [Math.floor(Math.min(p, q, r) / SQUARE_DOTS) * SQUARE_DOTS, Math.ceil((Math.max(p, q, r) + 1) / SQUARE_DOTS) * SQUARE_DOTS - 1];
        };
        const [[left, right], [top, bottom]] = [span(0), span(1)];
        const alpha = face.isWater ? WATER_HIDES : srBlend(face.page) !== 0 ? LIGHT_HIDES : FULL;
        const key = [level.name, face.page, face.palette, alpha, left, right, top, bottom].join();
        const found = known.get(key);
        const tile = found ?? tiles.length;
        if (found === undefined) {
            known.set(key, tile);
            tiles.push({ level: level.name, page: face.page, palette: face.palette, alpha, isSeeThrough: alpha !== FULL, left, right, top, bottom, light: PLAIN, brightest: 1 });
        }
        const worn = tiles[tile];
        if (worn) worn.light = Math.max(worn.light, strongest(a.light), strongest(b.light), strongest(c.light));
        return [{ face, at, tile, part }];
    }));
}

const share = (dot: number, shift: number): number => (dot >>> shift) & FULL;

/** The console lights a dot past white; the app only darkens. So a picture is brightened as far as it can be, and its faces' light made less by as much. */
const brightenedBy = ({ light, brightest }: Worn): number => Math.min(light / PLAIN, FULL / brightest);

function paint(tiles: readonly Worn[], picturesOf: (level: string) => Bytes): Atlas {
    const atlas = emptyAtlas(tiles);
    tiles.forEach((tile, i) => {
        const spot = atlas.spots[i];
        if (!spot) return;
        const dotAt = srPicture(picturesOf(tile.level), tile);
        for (let down = tile.top; down <= tile.bottom; down++) for (let across = tile.left; across <= tile.right; across++) {
            const dot = dotAt(across, down);
            tile.brightest = Math.max(tile.brightest, share(dot, 0), share(dot, 8), share(dot, 16));
        }
        const by = brightenedBy(tile);
        const lit = (dot: number, shift: number): number => Math.min(FULL, Math.round(share(dot, shift) * by)) << shift;
        paintTile(atlas, tile, spot, (across, down) => {
            const dot = dotAt(across, down);
            return dot === 0 ? 0 : ((tile.alpha << 24) | lit(dot, 16) | lit(dot, 8) | lit(dot, 0)) >>> 0;
        });
    });
    return atlas;
}

function facesOf(seen: readonly Seen[], tiles: readonly Worn[]): MeshFaces {
    const count = seen.length;
    const out = { at: new Float32Array(12 * count), uv: new Uint8Array(8 * count), colour: new Uint32Array(4 * count), tile: new Uint16Array(count), square: new Uint16Array(count) };
    seen.forEach(({ face: { corners }, at, tile, part }, i) => {
        const worn = tiles[tile];
        if (!worn) return;
        out.tile[i] = tile;
        out.square[i] = part;
        const by = FULL / PLAIN / brightenedBy(worn);
        /* the mesh takes faces of four corners; the last said twice makes three */
        [0, 1, 2, 2].forEach((from, k) => {
            const corner = corners[from];
            if (!corner) return;
            out.at.set(srSpot(corner.at, at), 12 * i + 3 * k);
            out.uv.set(corner.dot, 8 * i + 2 * k);
            const [red, green, blue] = corner.light.map(n => Math.min(FULL, Math.round(n * by)));
            out.colour[4 * i + k] = (0xff000000 | ((blue ?? 0) << 16) | ((green ?? 0) << 8) | (red ?? 0)) >>> 0;
        });
    });
    return { count, ...out, tiles };
}

export interface SrSide {
    readonly id: string;
    readonly realm: SrRealm;
}

/** A mesh for each side, and the one picture they share. */
export function srRender(id: string, sides: readonly SrSide[], placed: readonly SrPlaced[], picturesOf: (level: string) => Bytes): AssetOutput[] {
    const tiles: Worn[] = [];
    const known = new Map<string, number>();
    const seen = sides.map(side => ({ ...side, seen: seenOf(placed, side.realm, tiles, known) }));
    const atlas = paint(tiles, picturesOf);
    return [
        { kind: 'image', id, purpose: 'atlas', encoding: { format: 'webp', lossless: true }, width: atlas.width, height: atlas.height, pixels: atlas.pixels },
        ...seen.map((side): AssetOutput => ({ kind: 'mesh', id: side.id, data: faceMesh(facesOf(side.seen, tiles), atlas, NO_PLATES, placed.map((_, i) => srCell(i))), atlas: id })),
    ];
}
