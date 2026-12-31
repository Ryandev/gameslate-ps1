import type { FloorplanDrawingOutput } from '@mabelguide/sdk';
import { spyroLid } from './lids.js';
import type { SpyroReach } from './reach.js';
import type { SpyroGround } from './world.js';

/*
 * The Map's line drawing: the ground the game holds him up with, and a line along each of its sides where it ends or turns too
 * steep to stand on. The lines are the triangles' own.
 */
export interface SpyroInks {
    readonly floor: string;
    readonly lid: string;
    readonly edge: string;
}
const WIDTH = 0.8;
/** A corner's place as one number: each is a whole count of sixteenths. */
const [SIXTEENTH, SPAN] = [16, 16384];

export interface SpyroOutlined {
    readonly ground: SpyroGround;
    readonly reach: SpyroReach;
    readonly frame: { readonly width: number; readonly height: number };
    readonly place: (x: number, y: number) => readonly [number, number];
    readonly cellName: (lid: number) => string;
    readonly inks: SpyroInks;
}

interface Side {
    readonly from: number;
    readonly to: number;
}

/** The sides that only one of the triangles has, going round it: together they are closed rings. */
function looseSides(triangles: readonly number[], corners: Float64Array): Side[] {
    const sides = new Map<number, Map<number, number>>();
    const count = (from: number, to: number): number => sides.get(from)?.get(to) ?? 0;
    const add = (from: number, to: number, by: number): void => {
        const row = sides.get(from) ?? new Map<number, number>();
        row.set(to, count(from, to) + by);
        sides.set(from, row);
    };
    for (const i of triangles)
        for (let k = 0; k < 3; k++) {
            const [from = 0, to = 0] = [corners[3 * i + k], corners[3 * i + ((k + 1) % 3)]];
            if (count(to, from) > 0) add(to, from, -1);
            else add(from, to, 1);
        }
    return [...sides].flatMap(([from, row]) => [...row].flatMap(([to, times]) => Array.from({ length: times }, () => ({ from, to }))));
}

/** Sides that follow one another, as lines; back at its start, one is a ring. */
function chained(sides: readonly Side[]): number[][] {
    const next = new Map<number, number[]>();
    for (const { from, to } of sides) {
        const list = next.get(from);
        if (list) list.push(to);
        else next.set(from, [to]);
    }
    const arrives = new Set(sides.map(({ to }) => to));
    const starts = [...sides.filter(({ from }) => !arrives.has(from)), ...sides];
    return starts.flatMap(({ from }) => {
        const line = [from];
        for (let to = next.get(from)?.pop(); to !== undefined; to = next.get(to)?.pop()) line.push(to);
        return line.length > 1 ? [line] : [];
    });
}

export function spyroOutline({ ground: { at, count }, reach, frame, place, cellName, inks }: SpyroOutlined): FloorplanDrawingOutput {
    const corners = new Float64Array(3 * count);
    for (const i of reach.triangles)
        for (let k = 0; k < 3; k++) {
            const [x = 0, y = 0, z = 0] = [at[9 * i + 3 * k], at[9 * i + 3 * k + 1], at[9 * i + 3 * k + 2]].map(n => (n ?? 0) / SIXTEENTH);
            corners[3 * i + k] = (x * SPAN + y) * SPAN + z;
        }
    const written = new Map<number, string>();
    const text = (corner: number): string => {
        const known = written.get(corner);
        if (known !== undefined) return known;
        const flat = Math.floor(corner / SPAN);
        const [u, v] = place(Math.floor(flat / SPAN) * SIXTEENTH, (flat % SPAN) * SIXTEENTH);
        const made = `${Math.round(u * 10) / 10} ${Math.round(v * 10) / 10}`;
        written.set(corner, made);
        return made;
    };
    const pathOf = (lines: readonly number[][]): string => lines.map(line => `M${line.map(text).join('L')}`).join('');
    const lidOf = new Map<number, number>();
    const byLid = new Map<number, number[]>();
    for (const i of reach.triangles) {
        const lid = spyroLid(reach, at, 9 * i, 3);
        lidOf.set(i, lid);
        const list = byLid.get(lid);
        if (list) list.push(i);
        else byLid.set(lid, [i]);
    }
    const lids = [...byLid.keys()].sort((a, b) => a - b);
    const owner = new Map<number, Map<number, number>>();
    for (const i of reach.triangles)
        for (let k = 0; k < 3; k++) {
            const from = corners[3 * i + k] ?? 0;
            const row = owner.get(from) ?? new Map<number, number>();
            row.set(corners[3 * i + ((k + 1) % 3)] ?? 0, lidOf.get(i) ?? 0);
            owner.set(from, row);
        }
    /* where two of these cells meet is no edge, so the lines are those of all the ground together */
    const edges = looseSides(reach.triangles, corners);
    return {
        ...frame,
        /* from the lowest up, each cell's ground and then its lines, so that a bridge lies over what is under it */
        layers: lids.flatMap(lid => {
            const cells = [cellName(lid)];
            const own = edges.filter(({ from, to }) => owner.get(from)?.get(to) === lid);
            const fill = pathOf(chained(looseSides(byLid.get(lid) ?? [], corners)));
            return [
                { fill: lid < 0 ? inks.floor : inks.lid, fillRule: 'nonzero' as const, paths: [fill], cells },
                ...(own.length === 0 ? [] : [{ stroke: inks.edge, strokeWidth: WIDTH, lineCap: 'round' as const, paths: [pathOf(chained(own))], cells }]),
            ];
        }),
    };
}
