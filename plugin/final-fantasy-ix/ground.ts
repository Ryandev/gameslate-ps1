import { guard, guardNotNull } from '@mabelguide/sdk';
import type { GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';

/*
 * Where one can walk in a field: triangles, in floors that each lie at a spot of their own. Heights run down in
 * the game, so a place here has the game's three numbers with the second turned: (x, height, z).
 */
const MAGIC_BYTES = 4;
const MAGIC = 0xacdcdead;
const [TRIANGLE_BYTES, FLOOR_BYTES, CORNER_BYTES] = [0x28, 0x20, 6];
const WALKABLE = 1;

export interface Ff9Ground {
    /** Every triangle, by the number the game gives it. */
    readonly triangles: ReadonlyArray<{ readonly corners: GroundTriangle; readonly floor: number; readonly isOpen: boolean }>;
}

export function readFf9Ground(bytes: Uint8Array): Ff9Ground {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    guard(bytes.length > 0x40 && view.getUint32(0, true) === MAGIC, 'a field’s ground doesn’t begin as one');
    const [u16, s16] = [(at: number) => view.getUint16(MAGIC_BYTES + at, true), (at: number) => view.getInt16(MAGIC_BYTES + at, true)];
    const three = (at: number): Vec3 => [s16(at), s16(at + 2), s16(at + 4)];
    const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const origin = three(0x02);
    const [triangles, trianglesAt, floors, floorsAt, corners, cornersAt] = [u16(0x24), u16(0x26), u16(0x30), u16(0x32), u16(0x38), u16(0x3a)];
    const origins = Array.from({ length: floors }, (_, i) => add(origin, three(floorsAt + i * FLOOR_BYTES + 4)));
    return {
        triangles: Array.from({ length: triangles }, (_, i) => {
            const at = trianglesAt + i * TRIANGLE_BYTES;
            const floor = s16(at + 4);
            const from = origins[floor];
            guardNotNull(from, `triangle ${i} is on floor ${floor} of ${floors}`);
            const corner = (k: number): Vec3 => {
                const n = s16(at + 0x0c + 2 * k);
                guard(n >= 0 && n < corners, () => `triangle ${i} has corner ${n} of ${corners}`);
                const [x, y, z] = add(from, three(cornersAt + n * CORNER_BYTES));
                return [x, 0 - y, z];
            };
            return { corners: [corner(0), corner(1), corner(2)] as const, floor, isOpen: (u16(at) & WALKABLE) !== 0 };
        }),
    };
}
