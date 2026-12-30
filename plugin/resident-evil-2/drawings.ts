import { guardNotNull, type FloorplanDrawingOutput } from '@gameslate/sdk';
import { RE2_NARROWED } from './map-rules.js';
import { HALF_THROUGH, re2GroundOf, re2Picture, type Re2MapDisc } from './map-disc.js';
import { re2CellsOf, type Re2Cut } from './places.js';

/*
 * A page of the game's map as a drawing: every room in every look it can have, each a cell, in the disc's own colours. The Map
 * draws the one look a room has now (`places.ts`), so looks of one room may lie over each other here.
 */

type Layer = FloorplanDrawingOutput['layers'][number];

const FIVE_BITS = 31;
const FULL = 255;

/** What the game's colour is on its own black page, where one marked half through shows at half its strength. */
export function re2ColourHex(colour: number): string {
    const part = (shift: number): string => {
        const full = (((colour >> shift) & FIVE_BITS) * FULL) / FIVE_BITS;
        return Math.round((colour & HALF_THROUGH) === 0 ? full : full / 2).toString(16).padStart(2, '0');
    };
    return `#${part(0)}${part(5)}${part(10)}`;
}

interface Box {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    height: number;
}

/** The dots that are `isIn`, as boxes: runs along a row, joined to the same run of the row above. */
function boxesOf(width: number, height: number, isIn: (x: number, y: number) => boolean): Box[] {
    const done: Box[] = [];
    let open: Box[] = [];
    for (let y = 0; y < height; y++) {
        const next: Box[] = [];
        for (let x = 0; x < width; x++) {
            if (!isIn(x, y)) continue;
            const from = x;
            while (x + 1 < width && isIn(x + 1, y)) x++;
            const above = open.find(b => b.x === from && b.width === x + 1 - from);
            if (above) above.height++;
            next.push(above ?? { x: from, y, width: x + 1 - from, height: 1 });
        }
        for (const box of open) if (!next.includes(box)) done.push(box);
        open = next;
    }
    return done.concat(open);
}

interface Shape {
    readonly cell: string;
    readonly isFloor: boolean;
    readonly fill: string;
    readonly path: string;
}

function shapesOf(disc: Re2MapDisc, floor: number, index: number, cut: Re2Cut): Shape[] {
    const piece = disc.floors[floor]?.pieces[index];
    guardNotNull(piece, `no piece ${index} on page ${floor}`);
    const { width, height } = piece;
    const isNarrowed = floor === RE2_NARROWED.floor && index === RE2_NARROWED.piece;
    return re2CellsOf(floor, index).flatMap(({ id, drawn, isRest }) => {
        const picture = re2Picture(disc, floor, index, drawn);
        const colourAt = (x: number, y: number): number => {
            const isHeld = !isNarrowed || x < disc.narrowedWidth !== isRest;
            return isHeld ? (picture[y * width + x] ?? 0) : 0;
        };
        const ground = re2GroundOf(picture);
        return [...new Set(picture)].filter(colour => colour !== 0).flatMap((colour): Shape[] => {
            /* the floor goes on under the walls and doors, or a hair of the page would show between the two */
            const isFloor = colour === ground;
            const boxes = boxesOf(width, height, (x, y) => (isFloor ? colourAt(x, y) !== 0 : colourAt(x, y) === colour));
            if (boxes.length === 0) return [];
            const [left, top] = [piece.x - cut.x, piece.y - cut.y];
            const path = boxes.map(b => `M${left + b.x} ${top + b.y}h${b.width}v${b.height}h${-b.width}z`).join('');
            return [{ cell: id, isFloor, fill: re2ColourHex(colour), path }];
        });
    });
}

/** A layer a colour: every room's floor first, then the walls, stairs and doors over them. */
function layersOf(shapes: readonly Shape[]): Layer[] {
    const ordered = [...shapes.filter(s => s.isFloor), ...shapes.filter(s => !s.isFloor)];
    return [...new Set(ordered.map(s => s.fill))].map(fill => {
        const on = ordered.filter(s => s.fill === fill);
        return { fill, paths: on.map(s => s.path), cells: on.map(s => s.cell) };
    });
}

export function re2Drawing(disc: Re2MapDisc, floor: number, cut: Re2Cut): FloorplanDrawingOutput {
    const pieces = disc.floors[floor]?.pieces ?? [];
    return { width: cut.width, height: cut.height, layers: layersOf(pieces.flatMap((_, i) => shapesOf(disc, floor, i, cut))) };
}
