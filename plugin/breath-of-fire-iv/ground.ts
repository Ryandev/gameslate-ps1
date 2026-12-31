import { BOF4_CELL, BOF4_TILE, isBof4Stair, isBof4Wall, type Bof4Block, type Bof4Corner, type Bof4Face, type Bof4Floor } from './block.js';
import type { Bof4Spot } from './program.js';

/*
 * Where one can walk, by the game's own rules: what a cell allows, and how high its ground is. The ground is the first
 * thing there that can be stood on, else the first face of its tile that can, else the tile's own.
 */

/** A height, and how it climbs to the right and down the map: all in cells. */
export interface Bof4Slope {
    readonly height: number;
    readonly acrossX: number;
    readonly acrossZ: number;
}
export interface Bof4Ground {
    readonly floor: Bof4Floor;
    readonly width: number;
    readonly height: number;
    /** 1 for each cell somebody can come to. */
    readonly walked: Uint8Array;
    /** The ground in the middle of each cell; null where there is none. */
    readonly slopes: readonly (Bof4Slope | null)[];
    readonly cells: Uint8Array;
}

type Slopes = (Bof4Slope | null)[];
interface Area {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
const TILE_CELLS = BOF4_TILE / BOF4_CELL;

function standOn(slopes: Slopes, width: number, [a, b, c]: readonly [Bof4Corner, Bof4Corner, Bof4Corner], { left, top, right, bottom }: Area): void {
    const [ax, az, bx] = [a.x / BOF4_CELL, a.z / BOF4_CELL, b.x / BOF4_CELL];
    const [bz, cx, cz] = [b.z / BOF4_CELL, c.x / BOF4_CELL, c.z / BOF4_CELL];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (area <= 0) return;
    const [p, q] = [(b.y - a.y) / BOF4_CELL, (c.y - a.y) / BOF4_CELL];
    const acrossX = (p * (cz - az) - q * (bz - az)) / area;
    const acrossZ = (q * (bx - ax) - p * (cx - ax)) / area;
    const isIn = (x: number, z: number): boolean =>
        (bx - ax) * (z - az) - (x - ax) * (bz - az) >= 0 && (cx - bx) * (z - bz) - (x - bx) * (cz - bz) >= 0 && (ax - cx) * (z - cz) - (x - cx) * (az - cz) >= 0;
    const [x0, x1] = [Math.max(left, Math.floor(Math.min(ax, bx, cx))), Math.min(right, Math.ceil(Math.max(ax, bx, cx)))];
    const [z0, z1] = [Math.max(top, Math.floor(Math.min(az, bz, cz))), Math.min(bottom, Math.ceil(Math.max(az, bz, cz)))];
    for (let z = z0; z < z1; z++)
        for (let x = x0; x < x1; x++)
            if (slopes[z * width + x] === null && isIn(x + 0.5, z + 0.5)) slopes[z * width + x] = { height: a.y / BOF4_CELL + acrossX * (x + 0.5 - ax) + acrossZ * (z + 0.5 - az), acrossX, acrossZ };
}

function slopesOf(block: Bof4Block, floor: Bof4Floor): Slopes {
    const { width, height } = floor;
    const slopes: Slopes = Array.from({ length: width * height }, () => null);
    const all: Area = { left: 0, top: 0, right: width, bottom: height };
    const { ground, faces } = block.facesOf(floor);
    for (const { corners: [a, b, c, d], stands, tile } of [...block.thingsOf(floor), ...faces, ...ground] satisfies readonly Bof4Face[]) {
        if (stands === 0) continue;
        const [left, top] = tile ? [tile.x / BOF4_CELL, tile.z / BOF4_CELL] : [0, 0];
        const within = tile ? { left, top, right: left + TILE_CELLS, bottom: top + TILE_CELLS } : all;
        if ((stands & 1) !== 0) standOn(slopes, width, [a, b, c], within);
        if ((stands & 2) !== 0) standOn(slopes, width, [c, b, d], within);
    }
    return slopes;
}

/** Two cells side by side that can't be walked between: a rail's side, a ramp's. */
const [SIDES, LEVELS] = [new Map([[0x2f, 0xa0], [0x2e, 0xb0], [0x2d, 0x70], [0x2c, 0xe0], [0x2b, 0xc0]]), 0x20];
export function isBof4StepOpen(from: number, to: number): boolean {
    if (isBof4Wall(to)) return false;
    if (SIDES.get(from) === (to & 0xf0) || SIDES.get(to) === (from & 0xf0)) return false;
    return !((from & 0xf0) === LEVELS && (to & 0xf0) === LEVELS && ((from ^ to) & 1) !== 0);
}
/** As far up or down as one steps. */
const HIGHEST_STEP = 1;
const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const [STAIR_WAY, STAIR_DOWN] = [3, 4];

const isStepLow = (from: Bof4Slope | null, to: Bof4Slope | null): boolean => from !== null && to !== null && Math.abs(from.height - to.height) <= HIGHEST_STEP;

/** Whether one walks from one cell of a floor to the one beside it. */
export const isBof4Open = ({ cells, slopes }: Bof4Ground, from: number, to: number): boolean =>
    isBof4StepOpen(cells[from] ?? 0, cells[to] ?? 0) && isStepLow(slopes[from] ?? null, slopes[to] ?? null);

/** Where one comes in: on one of the section's floors, or on any that has the spot. */
export interface Bof4Start extends Bof4Spot {
    readonly floor?: number;
}

/**
 * The floors of a section that have cells of their own, each with what can be come to from `starts`. Where nothing is
 * said of how one comes in, every cell that isn't a wall counts.
 */
export function readBof4Ground(block: Bof4Block, section: readonly Bof4Floor[], starts: readonly Bof4Start[]): Bof4Ground[] {
    const levels = section
        .filter((floor, i) => section.findIndex(f => f.cells === floor.cells) === i)
        .map(floor => ({ floor, width: floor.width, height: floor.height, walked: new Uint8Array(floor.width * floor.height), slopes: slopesOf(block, floor), cells: block.cellsOf(floor) }));
    const queue: { level: number; cell: number }[] = [];
    const visit = (level: number, cell: number): void => {
        const ground = levels[level];
        if (!ground || ground.walked[cell] !== 0) return;
        ground.walked[cell] = 1;
        queue.push({ level, cell });
    };
    const startAt = ({ x, z, floor: only }: Bof4Start): void => levels.forEach(({ floor, width, height, cells, slopes }, level) => {
        if (only !== undefined && section[only]?.cells !== floor.cells) return;
        const cell = Math.floor(z) * width + Math.floor(x);
        if (x >= 0 && z >= 0 && x < width && z < height && !isBof4Wall(cells[cell] ?? 0) && slopes[cell]) visit(level, cell);
    });
    /** A stair's cell leads to the floor above or below it, where the next cell is a stair with ground too. */
    const takeStair = (level: number, kind: number, x: number, z: number): void => {
        const step = (kind & STAIR_DOWN) !== 0 ? -1 : 1;
        for (let to = level + step; to >= 0 && to < levels.length; to += step) {
            const ground = levels[to];
            const cell = z * (ground?.width ?? 0) + x;
            if (ground && x < ground.width && isBof4Stair(ground.cells[cell] ?? 0) && ground.slopes[cell]) return visit(to, cell);
        }
    };
    const flood = (): void => {
        for (let next = queue.pop(); next; next = queue.pop()) {
            const { level, cell } = next;
            const ground = levels[level];
            if (!ground) continue;
            const [x, z, kind] = [cell % ground.width, Math.floor(cell / ground.width), ground.cells[cell] ?? 0];
            WAYS.forEach(([dx, dz], way) => {
                const [nx, nz] = [x + dx, z + dz];
                if (nx < 0 || nz < 0 || nx >= ground.width || nz >= ground.height) return;
                if (isBof4Stair(kind) && (kind & STAIR_WAY) === way) takeStair(level, kind, nx, nz);
                else if (isBof4Open(ground, cell, nz * ground.width + nx)) visit(level, nz * ground.width + nx);
            });
        }
    };
    starts.forEach(startAt);
    flood();
    if (levels.every(({ walked }) => !walked.includes(1))) levels.forEach(({ cells, slopes }, level) => cells.forEach((kind, cell) => (!isBof4Wall(kind) && slopes[cell] ? visit(level, cell) : undefined)));
    flood();
    return levels;
}
