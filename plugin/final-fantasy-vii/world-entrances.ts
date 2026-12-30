import { guard, guardNotNull } from '@mabelguide/sdk';
import { FF7_WORLD, readFf7WorldBlock } from './world-files.js';

/*
 * Where one enters a place from the World Map, and which field that opens. The ground's program
 * (WM0.EV) has a script for some of its meshes, each run by the triangles that carry its number, and the
 * script asks for a row of FIELD.TBL, which names the field. WM0.EV's and FIELD.TBL's layouts are the Final
 * Fantasy Inside wiki's ("Worldmap module"). That a triangle's number is the script's and three more was read
 * off the disc: `fields.disc.test.ts` finds the ground of each script, on its mesh and no other.
 */
const SCRIPTS = 256;
const ENTRY = 4;
const CODE = SCRIPTS * ENTRY;
/** The top two bits of a script's id: one that belongs to a mesh. */
const OF_A_MESH = 2;
const MESHES_WIDE = 36;
/** A triangle numbered lower runs no script. */
export const FF7_FIRST_SCRIPT = 3;

const PUSH_NUMBER = 0x110;
const ENTER_FIELD = 0x318;
const RETURN = 0x203;

const ROW = { bytes: 24, field: 6 } as const;

export interface Ff7MeshScript {
    /** The mesh, counted along each of the world's rows from the north-west. */
    readonly mesh: number;
    /** Which of the mesh's scripts. */
    readonly script: number;
    /** The row of FIELD.TBL it enters, from 1; none where it does something else. */
    readonly row: number | null;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The row a script enters last, where the story has it choose: the others are the place on one day of the story. */
function rowEntered(view: DataView, start: number): number | null {
    const orders: number[] = [];
    for (let at = CODE + 2 * start; orders.at(-1) !== RETURN; at += 2) {
        guard(at + 2 <= view.byteLength, () => `the World Map's script at ${start} has no end`);
        orders.push(view.getUint16(at, true));
    }
    const rows = orders.flatMap((order, i) => {
        if (order !== ENTER_FIELD) return [];
        const [pushRow, row, pushChoice] = orders.slice(Math.max(0, i - 4), i);
        guard(pushRow === PUSH_NUMBER && pushChoice === PUSH_NUMBER && row !== undefined, () => `the World Map's script at ${start} enters no plain row`);
        return [row];
    });
    return rows.at(-1) ?? null;
}

export function readFf7MeshScripts(ev: Uint8Array): Ff7MeshScript[] {
    guard(ev.length >= CODE, `the World Map's scripts take ${ev.length} bytes`);
    const view = viewOf(ev);
    return Array.from({ length: SCRIPTS }, (_, i) => ({ id: view.getUint16(ENTRY * i, true), start: view.getUint16(ENTRY * i + 2, true) }))
        .filter(({ id }) => id >> 14 === OF_A_MESH)
        .map(({ id, start }) => ({ mesh: (id >> 4) & 0x3ff, script: id & 15, row: rowEntered(view, start) }));
}

/** The middle of the ground that runs each script, by `mesh.script`, in the world's own units. */
export function ff7ScriptedGround(map: Uint8Array): Map<string, { readonly x: number; readonly z: number }> {
    const sums = new Map<string, { x: number; z: number; corners: number }>();
    const { across, down, blockUnits, meshesAcross } = FF7_WORLD;
    for (let block = 0; block < across * down; block++) {
        const [column, row] = [block % across, Math.floor(block / across)];
        for (const { mesh, script, corners } of readFf7WorldBlock(map, block)) {
            if (script < FF7_FIRST_SCRIPT) continue;
            const inWorld = (row * meshesAcross + Math.floor(mesh / meshesAcross)) * MESHES_WIDE + column * meshesAcross + (mesh % meshesAcross);
            const key = `${inWorld}.${script - FF7_FIRST_SCRIPT}`;
            const sum = sums.get(key) ?? { x: 0, z: 0, corners: 0 };
            for (const { x, z } of corners) {
                sum.x += column * blockUnits + x;
                sum.z += row * blockUnits + z;
                sum.corners++;
            }
            sums.set(key, sum);
        }
    }
    return new Map([...sums].map(([key, { x, z, corners }]) => [key, { x: x / corners, z: z / corners }]));
}

export interface Ff7Entrance {
    readonly field: number;
    readonly x: number;
    readonly z: number;
}

/** Each field one enters from the World Map, where; one with two ways in (a town's front and back) has the first. */
export function ff7Entrances(map: Uint8Array, ev: Uint8Array, table: Uint8Array): Ff7Entrance[] {
    const ground = ff7ScriptedGround(map);
    const rows = viewOf(table);
    const entrances = new Map<number, Ff7Entrance>();
    for (const { mesh, script, row } of readFf7MeshScripts(ev)) {
        if (row === null) continue;
        const at = (row - 1) * ROW.bytes;
        guard(row >= 1 && at + ROW.bytes <= table.length, () => `the World Map enters row ${row}, and its table has ${table.length / ROW.bytes}`);
        const field = rows.getUint16(at + ROW.field, true);
        const spot = ground.get(`${mesh}.${script}`);
        guardNotNull(spot, `no ground runs script ${script} of mesh ${mesh}`);
        if (!entrances.has(field)) entrances.set(field, { field, ...spot });
    }
    return [...entrances.values()];
}
