/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import type { GroundEdge, GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';

/*
 * A Vagrant Story room's walkable ground with its heights, y up, from `collisionMapSection`
 * (`func_80099514` and `getTerrainHeight`, `BATTLE.PRG`):
 * - each 128-unit tile is 4x4 cells of 32 units; its `u16` holds a block index (11 bits) and a
 *   base height (5 bits, times 4), and the block a signed byte a cell, added to the base;
 * - a height counts 16 units a step from the room's own base (`+4`), and bit 7 is no floor;
 * - 127, the most a height can be, is a wall's or a pillar's column.
 * The game slopes the floor between cells less than 64 units apart (`func_8008DA24`), and so does
 * this: anything steeper is a ledge. The section's second layer is the ceiling, so not ground.
 */

const TILE_CELLS = 4;
const CELL_UNITS = 32;
const HEIGHT_UNITS = 16;
const ROOM_BASE_UNITS = 8;
const NO_FLOOR_BIT = 0x80;
const WALL_HEIGHT = 0x7f;
const LEDGE_UNITS = 64;

/** `MpdTile.shape` (`mpd.h`): a whole tile, half of one, or none that can be walked. */
export const SHAPE_FULL = 0;

/** The corners of a cell, round it: (x0,z0), (x1,z0), (x1,z1), (x0,z1). */
type Corner = 0 | 1 | 2 | 3;
const CORNERS: Readonly<Record<Corner, readonly [number, number]>> = {
    0: [0, 0],
    1: [1, 0],
    2: [1, 1],
    3: [0, 1],
};

/** A cell's ground: whole, or the triangle left of a cell the tile's diagonal crosses. */
interface Cell {
    readonly height: number;
    readonly corners: readonly Corner[];
}

export interface VsGround {
    readonly triangles: readonly GroundTriangle[];
    /** Where the ground ends, y up. */
    readonly edges: readonly GroundEdge[];
}

const WHOLE: readonly Corner[] = [0, 1, 2, 3];
/** The corners the next cell has on a shared side, by the side's first corner here. */
const BEYOND: Readonly<Record<Corner, readonly [Corner, Corner]>> = {
    0: [3, 2],
    1: [0, 3],
    2: [1, 0],
    3: [2, 1],
};

/** What of the cell `(i, j)` of a tile can be walked (`getWalkableTileAtPosition`). */
function walkableCorners(shape: number, i: number, j: number): readonly Corner[] {
    const last = TILE_CELLS - 1;
    const half = (side: number, crossed: readonly Corner[]): readonly Corner[] =>
        side < 0 ? WHOLE : side === 0 ? crossed : [];
    switch (shape) {
        case SHAPE_FULL:
            return WHOLE;
        case 1: /* x + z up to a tile */
            return half(i + j - last, [0, 1, 3]);
        case 2: /* x up to z */
            return half(i - j, [0, 2, 3]);
        case 3: /* x + z from a tile on */
            return half(last - i - j, [1, 2, 3]);
        case 4: /* x from z on */
            return half(j - i, [0, 1, 2]);
        default: /* blocked, and two values the game's own switch has no case for */
            return [];
    }
}

export function vsGround(
    colSec: Uint8Array,
    shapeOf: (tx: number, tz: number) => number,
): VsGround {
    const view = new DataView(colSec.buffer, colSec.byteOffset, colSec.byteLength);
    const [width, height, base] = [0, 2, 4].map(o => view.getInt16(o, true));
    if (width === undefined || height === undefined || base === undefined)
        throw new Error('Vagrant Story collision section has no header');
    const blocks = 8 + width * height * 4;
    const [cols, rows] = [width * TILE_CELLS, height * TILE_CELLS];

    const readCell = (x: number, z: number): Cell | null => {
        const [tx, tz] = [Math.floor(x / TILE_CELLS), Math.floor(z / TILE_CELLS)];
        const [i, j] = [x % TILE_CELLS, z % TILE_CELLS];
        const corners = walkableCorners(shapeOf(tx, tz), i, j);
        if (corners.length === 0) return null;
        const tile = view.getUint16(8 + (tz * width + tx) * 2, true);
        const at = blocks + (tile & 0x07ff) * 16 + j * TILE_CELLS + i;
        /* a block past the section is no floor, as in `tileHasFloor` */
        const sub = at < colSec.length ? view.getUint8(at) : NO_FLOOR_BIT;
        const steps = (sub + ((tile & 0xf800) >> 9)) & 0x7f;
        if ((sub & NO_FLOOR_BIT) !== 0 || steps === WALL_HEIGHT) return null;
        return { height: steps * HEIGHT_UNITS - base * ROOM_BASE_UNITS, corners };
    };
    const cells = Array.from({ length: cols * rows }, (_, n) =>
        readCell(n % cols, Math.floor(n / cols)),
    );
    const cellAt = (x: number, z: number): Cell | null =>
        x >= 0 && z >= 0 && x < cols && z < rows ? (cells[z * cols + x] ?? null) : null;

    /* a corner's height as this cell has it: evened out with the cells round it, but for a ledge */
    const cornerOf = (cell: Cell, x: number, z: number, corner: Corner): Vec3 => {
        const [right, far] = CORNERS[corner];
        const [cx, cz] = [x + right, z + far];
        let [sum, count] = [0, 0];
        for (let n = 0; n < 4; n++) {
            const near = cellAt(cx - (n & 1), cz - (n >> 1));
            if (!near || Math.abs(near.height - cell.height) >= LEDGE_UNITS) continue;
            sum += near.height;
            count += 1;
        }
        return [cx * CELL_UNITS, sum / count, cz * CELL_UNITS];
    };

    /* the height of a tile that is whole and level, with nothing round it sloping its sides */
    const levelOf = (x0: number, z0: number): number | null => {
        const height = cellAt(x0, z0)?.height;
        if (height === undefined) return null;
        for (let z = z0 - 1; z <= z0 + TILE_CELLS; z++)
            for (let x = x0 - 1; x <= x0 + TILE_CELLS; x++) {
                const cell = cellAt(x, z);
                const inside = x >= x0 && z >= z0 && x < x0 + TILE_CELLS && z < z0 + TILE_CELLS;
                if (inside && cell?.corners !== WHOLE) return null;
                const step = cell ? Math.abs(cell.height - height) : 0;
                if (step > 0 && (inside || step < LEDGE_UNITS)) return null;
            }
        return height;
    };

    const triangles: GroundTriangle[] = [];
    const edges: GroundEdge[] = [];
    /* a cell's side from one corner to the next: does its ground reach all along it? */
    const reaches = (cell: Cell | null, a: Corner, b: Corner): boolean =>
        cell !== null && cell.corners.includes(a) && cell.corners.includes(b);
    const pushCell = (cell: Cell, x: number, z: number): void => {
        const [a, b, c, d] = cell.corners.map(corner => cornerOf(cell, x, z, corner));
        if (a && b && c) triangles.push([a, b, c]);
        if (a && c && d) triangles.push([a, c, d]);
    };
    const pushEdges = (cell: Cell, x: number, z: number): void => {
        const { corners } = cell;
        const at = (n: number): Cell | null =>
            cellAt(x + (n === 1 ? 1 : n === 3 ? -1 : 0), z + (n === 0 ? -1 : n === 2 ? 1 : 0));
        corners.forEach((from, n) => {
            const to = corners[(n + 1) % corners.length] ?? from;
            /* a side of the cell, or the tile's diagonal across it */
            const isSide = (to - from + 4) % 4 === 1;
            const [near, far] = BEYOND[from];
            if (isSide && reaches(at(from), near, far)) return;
            edges.push([cornerOf(cell, x, z, from), cornerOf(cell, x, z, to)]);
        });
    };

    for (let tz = 0; tz < height; tz++)
        for (let tx = 0; tx < width; tx++) {
            const [x0, z0] = [tx * TILE_CELLS, tz * TILE_CELLS];
            const y = levelOf(x0, z0);
            for (let z = z0; z < z0 + TILE_CELLS; z++)
                for (let x = x0; x < x0 + TILE_CELLS; x++) {
                    const cell = cellAt(x, z);
                    if (!cell) continue;
                    pushEdges(cell, x, z);
                    if (y === null) pushCell(cell, x, z);
                }
            if (y === null) continue;
            const [xa, za] = [x0 * CELL_UNITS, z0 * CELL_UNITS];
            const [xb, zb] = [xa + TILE_CELLS * CELL_UNITS, za + TILE_CELLS * CELL_UNITS];
            triangles.push([[xa, y, za], [xb, y, za], [xb, y, zb]], [[xa, y, za], [xb, y, zb], [xa, y, zb]]);
        }
    return { triangles, edges };
}
