import { guardNotNull, parseMesh } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { openedDisc } from '../disc.fixtures.js';
import type { ShMaps } from '../map-sheets.js';
import { readShMaps } from '../map-tables.js';
import { SH_PLACED_MAPS } from '../places.js';
import { openShWorld, shSquareId, type ShWorld } from './block-sets.js';
import type { ShFaces } from './faces.js';
import { shFloorId, type ShDrawnSquare, type ShWorldFloor } from './floors.js';
import type * as Overlaps from './overlaps.js';
import { shIsOneFrame } from './placing.js';
import { shDrawnWorld } from './world-map.js';
import { isShStreets, SH_SHARED_WORLDS } from './worlds.js';

/** The last floor's faces, and where they were before any was put lower. */
const last = vi.hoisted((): { faces?: ShFaces; squares: readonly ShDrawnSquare[]; before: Float32Array } => ({ squares: [], before: new Float32Array() }));
vi.mock('./overlaps.js', async original => {
    const real = await original<typeof Overlaps>();
    return {
        ...real,
        shSinkHidden: (...[faces, squares, how]: Parameters<typeof real.shSinkHidden>) => {
            Object.assign(last, { faces, squares, before: Float32Array.from(faces.at) });
            real.shSinkHidden(faces, squares, how);
        },
    };
});

/* The player's own disc: every mesh as the app gets it, looked over for faces that would show through one another. */
const file = process.env.SH_ROM;
const SWEEP_MS = 600_000;
const VERTEX_BYTES = 36;
/** So much of two faces may lie in one plane: the rounding where they meet, and in the streets, at a dot to a metre, a strip where two squares' kerbs cross. */
const TOLERATED_M2 = { rooms: 0.05, streets: 0.15 } as const;
/** In dots of the drawing, less than this between two faces is none. */
const LEAST_DOTS = 0.015;
const PLACE_M = 2;
/** Nearer than this and two faces were in one plane on the disc. */
const SAME_M = 0.001;
/** Rising less than this in a metre. */
const LEVEL = 0.002;

type Dot = readonly [x: number, z: number];
interface Flat {
    readonly cell: string;
    readonly dots: readonly Dot[];
    readonly heightAt: (dot: Dot) => number;
    readonly isLevel: boolean;
    readonly box: readonly [left: number, near: number, right: number, far: number];
}

const twiceArea = (dots: readonly Dot[]): number => dots.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = dots[(i + 1) % dots.length] ?? [0, 0];
    return sum + x * nextZ - nextX * z;
}, 0);

/** What two triangles share, each going round the same way. */
function shared(a: readonly Dot[], b: readonly Dot[]): readonly Dot[] {
    return b.reduce<readonly Dot[]>((left, from, i) => {
        const to = b[(i + 1) % b.length] ?? from;
        const side = ([x, z]: Dot): number => (to[0] - from[0]) * (z - from[1]) - (to[1] - from[1]) * (x - from[0]);
        return left.flatMap((dot, k): Dot[] => {
            const next = left[(k + 1) % left.length] ?? dot;
            const [here, there] = [side(dot), side(next)];
            const cut = here / (here - there);
            return [...(here >= 0 ? [dot] : []), ...((here > 0 && there < 0) || (here < 0 && there > 0) ? [[dot[0] + cut * (next[0] - dot[0]), dot[1] + cut * (next[1] - dot[1])] as const] : [])];
        });
    }, a);
}

type Corner = readonly [x: number, y: number, z: number];
function flatOf(cell: string, corners: readonly [Corner, Corner, Corner]): Flat | undefined {
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = corners;
    const dots = corners.map(([x, , z]): Dot => [x, z]);
    const area = twiceArea(dots);
    if (Math.abs(area) < TOLERATED_M2.rooms) return undefined;
    const acrossX = ((by - ay) * (cz - az) - (cy - ay) * (bz - az)) / area;
    const acrossZ = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / area;
    return {
        cell,
        dots: area > 0 ? dots : dots.reverse(),
        heightAt: ([x, z]) => ay + acrossX * (x - ax) + acrossZ * (z - az),
        isLevel: Math.max(Math.abs(acrossX), Math.abs(acrossZ)) < LEVEL,
        box: [Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz)],
    };
}

function flatsOf(data: Uint8Array): Flat[] {
    const { vertices, indices, triangleCells } = parseMesh(data);
    guardNotNull(indices, 'a mesh has its triangles');
    const view = new DataView(vertices.buffer, vertices.byteOffset);
    const read = (at: number): number => view.getFloat32(at, true);
    const at = (corner = 0): Corner => [read(corner * VERTEX_BYTES), read(corner * VERTEX_BYTES + 4), read(corner * VERTEX_BYTES + 8)];
    return Array.from({ length: indices.length / 3 }, (_, i) => flatOf(triangleCells?.[i] ?? '', [at(indices[3 * i]), at(indices[3 * i + 1]), at(indices[3 * i + 2])])).flatMap(flat => flat ?? []);
}

/** Every pair of flats that lie over one another somewhere, once. */
function eachOver<T extends Pick<Flat, 'box'>>(flats: readonly T[], look: (flat: T, other: T) => void): void {
    const places = new Map<string, T[]>();
    for (const flat of flats) {
        const [left, near, right, far] = flat.box;
        const beside = new Set<T>();
        for (let x = Math.floor(left / PLACE_M); x <= right / PLACE_M; x++)
            for (let z = Math.floor(near / PLACE_M); z <= far / PLACE_M; z++) {
                const here = places.get(`${x},${z}`) ?? [];
                for (const other of here) if (other.box[0] < right && other.box[2] > left && other.box[1] < far && other.box[3] > near) beside.add(other);
                here.push(flat);
                places.set(`${x},${z}`, here);
            }
        for (const other of beside) look(flat, other);
    }
}

/** The markings of a floor that would be hidden by what they are painted on: their squares, and how much of each. */
function hiddenMarkings(): string[] {
    const { faces, squares, before } = last;
    guardNotNull(faces, 'a floor was drawn');
    const flats = Array.from({ length: faces.count }, (_, face) => face).flatMap(face => [[0, 1, 2], [2, 1, 3]].flatMap(([a = 0, b = 0, c = 0]) => {
        const corner = (at: Float32Array, k: number): Corner => [at[12 * face + 3 * k] ?? 0, at[12 * face + 3 * k + 1] ?? 0, at[12 * face + 3 * k + 2] ?? 0];
        const square = squares[faces.square[face] ?? 0];
        const [was, now] = [before, faces.at].map(at => flatOf(square?.cell ?? '', [corner(at, a), corner(at, b), corner(at, c)]));
        return square && was && now ? [{ ...was, square, nowAt: now.heightAt, isSeeThrough: faces.tiles[faces.tile[face] ?? 0]?.isSeeThrough === true }] : [];
    }));
    const hidden: string[] = [];
    eachOver(flats, (one, two) => {
        if (one.isSeeThrough === two.isSeeThrough || (one.square.yard === null) !== (two.square.yard === null) || !shIsOneFrame(one.square.placing, two.square.placing)) return;
        const [marking, road] = one.isSeeThrough ? [one, two] : [two, one];
        const both = shared(marking.dots, road.dots);
        const area = twiceArea(both) / 2;
        if (area > TOLERATED_M2.rooms && both.every(dot => Math.abs(marking.heightAt(dot) - road.heightAt(dot)) < SAME_M && marking.nowAt(dot) < road.nowAt(dot))) hidden.push(`${marking.cell} on ${road.cell}: ${area.toFixed(1)} m²`);
    });
    return hidden;
}

/** The two cells of each pair of faces that would flicker, with how much they share. */
function flickering(floor: ShWorldFloor, flats: readonly Flat[]): string[] {
    const homes = new Map(floor.squares.map(s => [s.cell, (s.yard ?? s.from)?.map(shSquareId)]));
    const areTogether = (a: string, b: string): boolean => {
        const [ofA, ofB] = [homes.get(a), homes.get(b)];
        return !ofA || !ofB || ofA.some(id => ofB.includes(id));
    };
    const tolerated = isShStreets(floor.world) ? TOLERATED_M2.streets : TOLERATED_M2.rooms;
    const leastM = LEAST_DOTS / Math.hypot(floor.affine[0], floor.affine[3]);
    const found: string[] = [];
    eachOver(flats, (flat, other) => {
        /* a heap of rubble is slopes that go through one another */
        if (!areTogether(flat.cell, other.cell) || (flat.cell === other.cell && !(flat.isLevel && other.isLevel))) return;
        const both = shared(flat.dots, other.dots);
        const area = twiceArea(both) / 2;
        if (area > tolerated && both.every(dot => Math.abs(flat.heightAt(dot) - other.heightAt(dot)) < leastM)) found.push(`${flat.cell} and ${other.cell}: ${area.toFixed(1)} m²`);
    });
    return found;
}

describe.runIf(file)('Silent Hill’s floors in the app', () => {
    let world: ShWorld;
    let maps: ShMaps;
    beforeAll(() => {
        guardNotNull(file, 'SH_ROM is set');
        const disc = openedDisc(file);
        world = openShWorld(disc);
        maps = readShMaps(disc, SH_PLACED_MAPS);
    });

    it.each(SH_SHARED_WORLDS.filter(w => !w.isOutlineOnly).map(w => [w.id, w] as const))('SH1-29: has no two rooms of %s, nor two level faces of one, in one plane, and no marking under its road', (_, w) => {
        const { floors, draw } = shDrawnWorld(world, w, maps);
        for (const floor of floors) {
            const mesh = draw(floor).find(o => o.kind === 'mesh');
            guardNotNull(mesh, 'a floor has a mesh');
            const flats = flatsOf(mesh.data);
            expect(flats.length).toBeGreaterThan(0);
            expect(flickering(floor, flats), shFloorId(floor)).toEqual([]);
            expect(hiddenMarkings(), shFloorId(floor)).toEqual([]);
        }
    }, SWEEP_MS);
});
