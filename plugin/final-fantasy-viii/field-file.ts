import { guard } from '@mabelguide/sdk';
import type { GroundTriangle } from '../height-shading.js';
import type { PaintedCamera } from '../painted-room.js';
import type { Vec3 } from '../topdown.js';

/*
 * A field's data file, unpacked: twelve pointers into the console's memory, then the parts. The order of the parts
 * is ff8-decomp's (CC0), and their layouts are its and the FF8 Modding Wiki's, the wiki's being the PC
 * release's, which these discs' files agree with. A place here is (x, height, y): the game's second and third
 * numbers change places, for its height comes last.
 */
const LOADED_AT = 0x800e1000;
const PARTS = 12;
const HEADER = 4 * PARTS;
const PART = { info: 0, cameras: 1, ground: 2, tiles: 3, fightRate: 5, fights: 6, script: 10 } as const;
const WAYS = { at: 0x64, bytes: 32, count: 12, unused: 0x7fff } as const;
/** The most letters its makers' name for a field has. */
const CODE_LETTERS = 9;
/** How far the screen can go over the picture, for the field's first camera. */
const REACH_AT = 0x14;
const [TRIANGLE_BYTES, CORNER_BYTES] = [24, 8];
const CAMERA = { move: 0x14, zoom: 0x24, bytes: 0x28, one: 4096 } as const;

/** A line on the floor that leads to another field. */
export interface Ff8Gateway {
    readonly slot: number;
    readonly line: readonly [Vec3, Vec3];
    readonly toField: number;
}
export interface Ff8Reach {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
export interface Ff8Field {
    /** The name its makers gave it. */
    readonly code: string;
    /** How the field was painted. */
    readonly camera: PaintedCamera;
    readonly reach: Ff8Reach;
    readonly ground: readonly GroundTriangle[];
    readonly gateways: readonly Ff8Gateway[];
    readonly tiles: Uint8Array;
    /** The fights that come by chance as one walks here. */
    readonly fights: readonly number[];
    readonly script: Uint8Array;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function partsOf(file: Uint8Array): (part: keyof typeof PART) => Uint8Array {
    guard(file.length > HEADER, `a field's data is ${file.length} bytes`);
    const view = viewOf(file);
    const starts = Array.from({ length: PARTS }, (_, i) => view.getUint32(4 * i, true) - LOADED_AT);
    guard(starts[0] === HEADER && starts.every((s, i) => s <= file.length && s >= (starts[i - 1] ?? 0)), () => `a field's parts lie at ${starts.join(', ')} of ${file.length}`);
    return part => file.subarray(starts[PART[part]], starts[PART[part] + 1]);
}

/** Three s16, as (x, height, y). */
const placeAt = (view: DataView, at: number): Vec3 => [view.getInt16(at, true), view.getInt16(at + 4, true), view.getInt16(at + 2, true)];

function readCamera(bytes: Uint8Array): PaintedCamera {
    guard(bytes.length >= CAMERA.bytes, 'a field has no camera');
    const view = viewOf(bytes);
    const row = (i: 0 | 1 | 2): PaintedCamera['rows'][number] => {
        const [x, height, y] = placeAt(view, 6 * i);
        return [x / CAMERA.one, height / CAMERA.one, y / CAMERA.one, view.getInt32(CAMERA.move + 4 * i, true)];
    };
    return { rows: [row(0), row(1), row(2)], zoom: view.getUint16(CAMERA.zoom, true) };
}

function readGround(bytes: Uint8Array): GroundTriangle[] {
    const view = viewOf(bytes);
    const count = bytes.length < 4 ? 0 : view.getUint32(0, true);
    guard(4 + count * TRIANGLE_BYTES <= bytes.length, `a field's ground of ${count} triangles takes ${bytes.length} bytes`);
    return Array.from({ length: count }, (_, i): GroundTriangle => {
        const corner = (k: number): Vec3 => placeAt(view, 4 + i * TRIANGLE_BYTES + k * CORNER_BYTES);
        return [corner(0), corner(1), corner(2)];
    });
}

function readGateways(bytes: Uint8Array): Ff8Gateway[] {
    const view = viewOf(bytes);
    guard(bytes.length >= WAYS.at + WAYS.count * WAYS.bytes, `a field's ways out end at ${bytes.length}`);
    return Array.from({ length: WAYS.count }, (_, slot) => {
        const at = WAYS.at + slot * WAYS.bytes;
        return { slot, line: [placeAt(view, at), placeAt(view, at + 6)] as const, toField: view.getUint16(at + 0x12, true) };
    }).filter(way => way.toField !== WAYS.unused);
}

function readReach(info: Uint8Array): Ff8Reach {
    const side = (i: number): number => viewOf(info).getInt16(REACH_AT + 2 * i, true);
    return { top: side(0), bottom: side(1), right: side(2), left: side(3) };
}

/** Four of them, of which any may come; none where the rate is 0. */
function readFights(rate: Uint8Array, fights: Uint8Array): number[] {
    if (rate.every(chance => chance === 0)) return [];
    const view = viewOf(fights);
    return [...new Set(Array.from({ length: fights.length >> 1 }, (_, i) => view.getUint16(2 * i, true)))];
}

export function readFf8Field(file: Uint8Array): Ff8Field {
    const part = partsOf(file);
    const info = part('info');
    const end = info.indexOf(0);
    return {
        code: Array.from(info.subarray(0, Math.min(CODE_LETTERS, end === -1 ? CODE_LETTERS : end)), letter => String.fromCharCode(letter)).join(''),
        camera: readCamera(part('cameras')),
        reach: readReach(info),
        ground: readGround(part('ground')),
        gateways: readGateways(info),
        tiles: part('tiles'),
        fights: readFights(part('fightRate'), part('fights')),
        script: part('script'),
    };
}
