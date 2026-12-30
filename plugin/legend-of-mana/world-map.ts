/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { guard, type FloorplanDrawingOutput, type MapLandmark } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { decodePsxTim } from '../psx-tim.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { decompressLomStream } from './decompress.js';
import { LOM_HEADING_OFFSET_DEG, LOM_HEADING_SIGN, LOM_MAP_COLOURS, type LomLocationMeta } from './map.js';
import type { LomPicture } from './scene-picture.js';

/*
 * Fa'Diel's World Map. As a game starts the player picks a part of the world (`wsel.c`), six cells a
 * side, and the World Map is the paper of that part (`wmap_run_loop`): `WM/WMTIM` holds one for each
 * pick, with a cell to spare all round. A pick is one cell from its neighbour, so all the papers are
 * windows on one painting of the world. That painting is the map, and the player's part is a place on
 * it. The game tilts the paper on its table; the map lays it flat, as the pick's own screen does.
 *
 * No land is painted on it: the game stands each on the paper once the player places it.
 */

/** the parts of the world to pick from, a side, and the cells of one */
export const LOM_WORLD_PICKS = 19;
export const LOM_WORLD_PART_CELLS = 6;
/** the cells a land can be placed on, a side, in the whole world */
const WORLD_CELLS = LOM_WORLD_PICKS - 1 + LOM_WORLD_PART_CELLS;
const MARGIN_CELLS = 1;
const SPAN_CELLS = WORLD_CELLS + 2 * MARGIN_CELLS;
/** units of the map's x and z to a cell */
const CELL_SIZE = 100;
const CELL_PX = 48;
export const LOM_PAPER_PX = (LOM_WORLD_PART_CELLS + 2 * MARGIN_CELLS) * CELL_PX;
export const LOM_WORLD_PX = SPAN_CELLS * CELL_PX;
const HYSTERESIS_MS = 250;
const WORLD_MAP_ID = 'world-map';

/** Where a cell of the player's part of the world is on the map: its middle. */
export function lomWorldMapCellToWorld(pick: number, col: number, row: number): Vec3 {
    const across = (pick % LOM_WORLD_PICKS) + col;
    const down = Math.floor(pick / LOM_WORLD_PICKS) + row;
    return [(across + 0.5) * CELL_SIZE, 0, (WORLD_CELLS - down - 0.5) * CELL_SIZE];
}

export const isLomWorldPick = (pick: number): boolean => pick >= 0 && pick < LOM_WORLD_PICKS * LOM_WORLD_PICKS;

/** The whole world, from as few of its papers as cover it. */
export function drawLomWorld(paperOf: (pick: number) => LomPicture): LomPicture {
    const side = LOM_WORLD_PX;
    const pixels = new Uint8Array(side * side * 4);
    const step = LOM_PAPER_PX / CELL_PX;
    const picks: number[] = [];
    for (let at = 0; at < LOM_WORLD_PICKS - 1; at += step) picks.push(at);
    picks.push(LOM_WORLD_PICKS - 1);
    for (const down of picks) for (const across of picks) {
        const paper = paperOf(down * LOM_WORLD_PICKS + across);
        guard(paper.width === LOM_PAPER_PX && paper.height === LOM_PAPER_PX, () => `a World Map paper is ${paper.width} x ${paper.height}`);
        for (let y = 0; y < LOM_PAPER_PX; y++) {
            const row = paper.pixels.subarray(y * LOM_PAPER_PX * 4, (y + 1) * LOM_PAPER_PX * 4);
            pixels.set(row, ((down * CELL_PX + y) * side + across * CELL_PX) * 4);
        }
    }
    return { width: side, height: side, pixels };
}

/** The papers on the disc, by pick. */
export function lomWorldPapers(disc: PsxDisc): (pick: number) => LomPicture {
    return pick => {
        const folder = String(Math.floor(pick / LOM_WORLD_PICKS)).padStart(2, '0');
        const path = `WM/WMTIM/WMAPT${folder}/WM_D${String(pick).padStart(3, '0')}.PIM`;
        const entry = disc.findFile(path);
        guard(entry && entry.size > 0, () => `${path} missing on Legend of Mana disc`);
        return decodePsxTim(decompressLomStream(disc.readRange(entry.lba, entry.size)));
    };
}

const PX_PER_CELL = VIEW_WIDTH / SPAN_CELLS;
const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();
/** a box of the drawing between two cell corners, counted from the paper's top left */
const box = (left: number, top: number, right: number, bottom: number): string => {
    const [x0, y0, x1, y1] = [fmt(left * PX_PER_CELL), fmt(top * PX_PER_CELL), fmt(right * PX_PER_CELL), fmt(bottom * PX_PER_CELL)];
    return `M${x0} ${y0} L${x1} ${y0} L${x1} ${y1} L${x0} ${y1} Z`;
};

/** The world's grid of cells, and its map, which the painting shares. */
export function buildLomWorldMap(): { id: string; drawing: FloorplanDrawingOutput; location: LomLocationMeta } {
    const [first, last] = [MARGIN_CELLS, MARGIN_CELLS + WORLD_CELLS];
    const lines: string[] = [];
    for (let at = first; at < last; at++) lines.push(box(at, first, at + 1, last), box(first, at, last, at + 1));
    const outer = box(first, first, last, last);
    const scale = PX_PER_CELL / CELL_SIZE;
    const corners: Array<[string, Vec3]> = [
        ['nw', lomWorldMapCellToWorld(0, 0, 0)],
        ['ne', lomWorldMapCellToWorld(LOM_WORLD_PICKS - 1, LOM_WORLD_PART_CELLS - 1, 0)],
        ['sw', lomWorldMapCellToWorld(LOM_WORLD_PICKS * (LOM_WORLD_PICKS - 1), 0, LOM_WORLD_PART_CELLS - 1)],
    ];
    return {
        id: WORLD_MAP_ID,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            layers: [
                { fill: LOM_MAP_COLOURS.groundFloor, paths: [outer] },
                { stroke: LOM_MAP_COLOURS.gridStroke, strokeWidth: 1, paths: lines },
                { stroke: LOM_MAP_COLOURS.wallStroke, strokeWidth: 2.6, paths: [outer] },
            ],
        },
        location: {
            name: "Fa'Diel World Map",
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id: WORLD_MAP_ID,
                        name: "Fa'Diel",
                        priority: 1,
                        rooms: [],
                        svg: `maps/${WORLD_MAP_ID}.svg`,
                        affine: [scale, 0, MARGIN_CELLS * PX_PER_CELL, 0, -scale, last * PX_PER_CELL],
                        headingOffsetDeg: LOM_HEADING_OFFSET_DEG,
                        headingSign: LOM_HEADING_SIGN,
                        landmarks: corners.map(
                            ([corner, world]): MapLandmark => ({ id: `wmap_${corner}`, label: corner.toUpperCase(), world, kind: 'calibration' }),
                        ),
                    },
                ],
            },
        },
    };
}
