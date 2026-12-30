import { guard } from '@mabelguide/sdk';
import { OFFSETS, SIZES } from './decomp-addresses.js';

/*
 * A field's DAT file, unpacked: its floor, camera, exits and the list of its picture's tiles. The
 * layouts are the Final Fantasy Inside wiki's ("Field module", "Walkmesh", "Camera matrix",
 * "Triggers"), with the PlayStation's sizes from the probe of the decomp's headers. Neither the
 * decomp's loaders nor another tool's were read.
 */
const SECTIONS = 7;
const POINTER = 4;
const CORNER_BYTES = 8;
const TRIANGLE_BYTES = 3 * CORNER_BYTES;
const ACROSS_BYTES = 3 * 2;
/** The camera's turn is in 1/4096ths. */
const ONE = 4096;
/** How far off 1 an axis' length, or off 0 the turn of one against another, may be: it's rounded. */
const ROUNDING = 0.02;
const GATEWAYS = 12;
const NAME_BYTES = 9;
/** The fields the game has files for (the decomp's `g_FieldFileInfo`, 787 of them). */
export const FF7_FIELDS = 787;

/** x and y over the ground, z up, as the game's own fields are. */
export type FieldPoint = readonly [x: number, y: number, z: number];
export type FieldTriangle = readonly [FieldPoint, FieldPoint, FieldPoint];

export interface Ff7Camera {
    /** The three rows of the turn. */
    readonly turn: readonly [FieldPoint, FieldPoint, FieldPoint];
    readonly move: FieldPoint;
    /** The screen's distance, in the picture's pixels. */
    readonly zoom: number;
}

export interface Ff7Exit {
    /** Which of the field's 12 places for one: it names the exit for good. */
    readonly slot: number;
    readonly line: readonly [FieldPoint, FieldPoint];
    readonly toField: number;
}

export interface Ff7Field {
    /** The name the game's makers gave it: for us, never shown to a player. */
    readonly name: string;
    readonly triangles: readonly FieldTriangle[];
    /** For each triangle, the one across each of its sides; null where nobody can pass. */
    readonly across: readonly (readonly (number | null)[])[];
    /** The one the field opens with first. */
    readonly cameras: readonly [Ff7Camera, ...Ff7Camera[]];
    readonly exits: readonly Ff7Exit[];
    /** Its scripts and words, for `field-script.ts`. */
    readonly script: Uint8Array;
    /** The picture's tiles, for `background.ts`. */
    readonly tiles: Uint8Array;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** The file starts with where the console keeps each part: a part's place is its pointer less the first. */
function sectionsOf(dat: Uint8Array): Uint8Array[] {
    const header = SECTIONS * POINTER;
    guard(dat.length > header, `a field file of ${dat.length} bytes has no parts`);
    const view = viewOf(dat);
    const first = view.getUint32(0, true);
    const starts = upTo(SECTIONS).map(i => view.getUint32(i * POINTER, true) - first + header);
    return starts.map((start, i) => {
        const end = starts[i + 1] ?? dat.length;
        guard(start >= header && start <= end && end <= dat.length, `part ${i} of a field file lies from ${start} to ${end} of ${dat.length}`);
        return dat.subarray(start, end);
    });
}

function readFloor(bytes: Uint8Array): Pick<Ff7Field, 'triangles' | 'across'> {
    const view = viewOf(bytes);
    guard(bytes.length >= 4, 'a field has no floor');
    const count = view.getUint32(0, true);
    guard(4 + count * (TRIANGLE_BYTES + ACROSS_BYTES) <= bytes.length, `a floor of ${count} triangles doesn't fit in ${bytes.length} bytes`);
    const corner = (at: number): FieldPoint => [view.getInt16(at, true), view.getInt16(at + 2, true), view.getInt16(at + 4, true)];
    const triangles = upTo(count).map((t): FieldTriangle => {
        const at = 4 + t * TRIANGLE_BYTES;
        return [corner(at), corner(at + CORNER_BYTES), corner(at + 2 * CORNER_BYTES)];
    });
    const across = upTo(count).map(t =>
        upTo(3).map(side => {
            const other = view.getInt16(4 + count * TRIANGLE_BYTES + t * ACROSS_BYTES + 2 * side, true);
            guard(other < count, () => `triangle ${t} of a floor of ${count} leads to ${other}`);
            return other < 0 ? null : other;
        }),
    );
    return { triangles, across };
}

const dot = (a: FieldPoint, b: FieldPoint): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function readCamera(view: DataView, at: number): Ff7Camera {
    const row = (i: number): FieldPoint => {
        const [x, y, z] = [0, 2, 4].map(o => view.getInt16(at + 6 * i + o, true) / ONE);
        return [x ?? 0, y ?? 0, z ?? 0];
    };
    const turn = [row(0), row(1), row(2)] as const;
    const [x, y, z] = turn;
    /* three axes a unit long and square to each other, or it isn't a camera and nothing would fit */
    /* spread-ok: three axes */
    const off = Math.max(...turn.map(r => Math.abs(dot(r, r) - 1)), Math.abs(dot(x, y)), Math.abs(dot(y, z)), Math.abs(dot(x, z)));
    guard(off <= ROUNDING, `a field's camera isn't a turn: ${off.toFixed(3)} off`);
    const move = 20;
    const zoom = view.getUint16(at + OFFSETS['FieldCamera.zoom'], true);
    guard(zoom > 0, "a field's camera has no zoom");
    return { turn, move: [view.getInt32(at + move, true), view.getInt32(at + move + 4, true), view.getInt32(at + move + 8, true)], zoom };
}

function readCameras(bytes: Uint8Array): Ff7Field['cameras'] {
    /* how many isn't written: some fields have more than one */
    const count = Math.floor(bytes.length / SIZES.FieldCamera);
    guard(count > 0, `a field's cameras take ${bytes.length} bytes, less than one`);
    const view = viewOf(bytes);
    const [first, ...more] = [readCamera(view, 0), ...upTo(count - 1).map(i => readCamera(view, (i + 1) * SIZES.FieldCamera))] as const;
    return [first, ...more];
}

function readExits(view: DataView): Ff7Exit[] {
    return upTo(GATEWAYS).flatMap(slot => {
        const at = OFFSETS['FieldTriggers.gateways'] + slot * SIZES.FieldGateway;
        const point = (o: number): FieldPoint => [view.getInt16(at + o, true), view.getInt16(at + o + 2, true), view.getInt16(at + o + 4, true)];
        const line = [point(OFFSETS['FieldGateway.pos.x1']), point(OFFSETS['FieldGateway.pos.x2'])] as const;
        const toField = view.getUint16(at + OFFSETS['FieldGateway.fieldMapId'], true);
        /* a place for an exit that the field doesn't use names no field, or has no length */
        const isUsed = toField < FF7_FIELDS && line[0].some((n, i) => n !== line[1][i]);
        return isUsed ? [{ slot, line, toField }] : [];
    });
}

export function readFf7Field(dat: Uint8Array): Ff7Field {
    const [script, floor, tiles, cameras, triggers] = sectionsOf(dat);
    guard(script !== undefined && floor !== undefined && tiles !== undefined && cameras !== undefined && triggers !== undefined, 'a field file has too few parts');
    guard(triggers.length >= SIZES.FieldTriggers, `a field's exits take ${triggers.length} bytes, not ${SIZES.FieldTriggers}`);
    const letters = [...triggers.subarray(0, NAME_BYTES)];
    const end = letters.indexOf(0);
    /* spread-ok: a name is at most NAME_BYTES long */
    const name = String.fromCharCode(...(end === -1 ? letters : letters.slice(0, end)));
    return {
        name,
        ...readFloor(floor),
        cameras: readCameras(cameras),
        exits: readExits(viewOf(triggers)),
        script,
        tiles,
    };
}
