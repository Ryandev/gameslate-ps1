import fs from 'node:fs';
import { findCameraPoint, guardNotNull, type MapLayer } from '@mabelguide/sdk';
import { reachable, slotStart } from '../gift-flag.js';
import { openPsxDisc } from '../psx-iso.js';
import { readCcBackdrop, readCcView, type CcBackdrop, type CcView } from './backdrop.js';
import { MENU_PRD_RECORD, openCcDiscFs, roomPicturesRecordIndex, parseCpt, parseDrp, readStblChapters } from './disc-fs.js';
import { maybeDecompressSszl } from './sszl.js';
import { ccScriptReader, fieldOpLength, readFieldScript } from './field-script.js';
import { parseRoomWalkmesh, type RoomWalkmesh } from './walkmesh.js';

/** Where the app draws a spot on a floor: through its `camera`, or by its `affine` where it has none. */
export function pointOnFloor(layer: Pick<MapLayer, 'affine' | 'camera'>, { x, y, z }: { x: number; y: number; z: number }): [number, number] {
    const { camera } = layer;
    if (camera) {
        const at = findCameraPoint(camera, x, y, z);
        return at ? [at.u, at.v] : [NaN, NaN];
    }
    const [a, b, tx, c, d, ty] = layer.affine;
    return [a * x + b * z + tx, c * x + d * z + ty];
}

export interface TestDisc {
    /** a room as the map build reads it, `null` where the disc has none */
    room: (id: number) => RoomWalkmesh | null;
    /** the room's camera and picture frame */
    view: (id: number) => CcView;
    /** the room's painted picture, null where the game has none */
    backdrop: (id: number) => CcBackdrop | null;
    /** every script op in a room, in the order they lie on the disc */
    ops: (id: number) => Uint8Array[];
    /** the script ops in a room that something can run: the disc also holds some that nothing starts */
    opsRun: (id: number) => Uint8Array[];
    /** a room's unpacked script; null where the disc has no such room */
    script: (id: number) => Uint8Array | null;
    /** how many bones each of a room's own models has, as a script numbers them */
    modelBones: (id: number) => number[];
    /** which of the room's own models each entity is set up with; null for one with none, or another kind */
    modelsSetUp: (id: number) => (number | null)[];
    /** the SCENARIO values the save screen's chapters start at */
    chapterStarts: () => number[];
}

const HEADER_BYTES = 0x84;
const SLOTS = 32;

interface OpAt {
    readonly pc: number;
    readonly op: Uint8Array;
}

/** A room's script code, and its ops slot by slot in the order they lie on the disc. */
function slotsOf(roomBin: Uint8Array): { code: Uint8Array; slots: Array<{ start: number; ops: OpAt[] }> } {
    const script = maybeDecompressSszl(parseCpt(roomBin)[3] ?? new Uint8Array());
    if (script.length < HEADER_BYTES) return { code: script, slots: [] };
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const entities = view.getUint32(HEADER_BYTES - 4, true);
    const code = script.subarray(HEADER_BYTES + 2 * SLOTS * entities);
    const starts = new Set<number>([code.length]);
    for (let i = 0; i < SLOTS * entities; i++) starts.add(view.getUint16(HEADER_BYTES + 2 * i, true));
    const bounds = [...starts].sort((a, b) => a - b);
    const slots = bounds.slice(0, -1).map((start, i) => {
        const ops: OpAt[] = [];
        const end = bounds[i + 1] ?? 0;
        for (let pc = start; pc < end; ) {
            const length = fieldOpLength(code, pc);
            /* the bytes past a slot's last op: tables, or nothing */
            if (length === null || length < 1) break;
            ops.push({ pc, op: code.subarray(pc, pc + length) });
            pc += length;
        }
        return { start, ops };
    });
    return { code, slots };
}

/* a room file's parts from here on are its models: 12 bytes, then a count, six offsets (the second the bones') and the model */
const FIRST_MODEL_PART = 11;
const MODEL_AT = 12;
const [LOAD_MODEL, LITERAL] = [0x0f, 0x80];

function bonesOf(packed: Uint8Array): number {
    const model = maybeDecompressSszl(packed);
    const view = new DataView(model.buffer, model.byteOffset, model.byteLength);
    return view.getUint32(MODEL_AT + view.getUint32(MODEL_AT + 8, true), true);
}

const opsOf = (roomBin: Uint8Array): Uint8Array[] => slotsOf(roomBin).slots.flatMap(s => s.ops.map(o => o.op));

function opsRunOf(roomBin: Uint8Array): Uint8Array[] {
    const { code, slots } = slotsOf(roomBin);
    const run = new Map<number, Uint8Array>();
    for (const { start, ops } of slots) {
        if (slotStart(start) === null) continue;
        const steps = reachable({ reader: ccScriptReader, code, slots: [] }, start);
        /* a slot that can't be followed to its end counts whole */
        if (!steps) for (const { pc, op } of ops) run.set(pc, op);
        for (const { pc, after } of steps ?? []) run.set(pc, code.subarray(pc, after));
    }
    return [...run.values()];
}

/** Opens a disc image for one test, and closes it after. */
export function withDisc<T>(file: string, use: (disc: TestDisc) => T): T {
    const fd = fs.openSync(file, 'r');
    try {
        const disc = openPsxDisc({
            name: 'disc',
            size: fs.fstatSync(fd).size,
            read(offset: number, length: number) {
                const b = new Uint8Array(length);
                return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
            },
        });
        if (!disc) throw new Error('not a PlayStation disc');
        const ccFs = openCcDiscFs(disc);
        const roomBin = (id: number): Uint8Array => {
            const bytes = ccFs.readRoomBin(id);
            guardNotNull(bytes, `room ${id} is not on the disc`);
            return bytes;
        };
        const view = (id: number): CcView => readCcView(roomBin(id));
        return use({
            view,
            backdrop: id => {
                const [room, pictures] = [ccFs.readRoomBin(id), ccFs.readRecord(roomPicturesRecordIndex(id))];
                return room && pictures ? readCcBackdrop(room, pictures) : null;
            },
            room: id => {
                const bytes = ccFs.readRoomBin(id);
                return bytes ? parseRoomWalkmesh(id, bytes) : null;
            },
            ops: id => {
                const bytes = ccFs.readRoomBin(id);
                return bytes ? opsOf(bytes) : [];
            },
            opsRun: id => {
                const bytes = ccFs.readRoomBin(id);
                return bytes ? opsRunOf(bytes) : [];
            },
            script: id => {
                const bytes = ccFs.readRoomBin(id);
                return bytes ? maybeDecompressSszl(parseCpt(bytes)[3] ?? new Uint8Array()) : null;
            },
            modelBones: id => parseCpt(roomBin(id)).slice(FIRST_MODEL_PART).map(bonesOf),
            modelsSetUp: id => {
                const script = readFieldScript(maybeDecompressSszl(parseCpt(roomBin(id))[3] ?? new Uint8Array()));
                guardNotNull(script, `room ${id} has no script`);
                return script.slots.map(([start]) => {
                    const steps = start == null ? null : reachable(script, start);
                    const model = steps?.map(s => script.code.subarray(s.pc, s.after)).find(op => op[0] === LOAD_MODEL && op[2] === LITERAL);
                    return model?.[1] ?? null;
                });
            },
            chapterStarts: () => {
                const stbl = parseDrp(ccFs.readRecord(MENU_PRD_RECORD) ?? new Uint8Array()).find(e => e.tag === 'stbl');
                if (!stbl) throw new Error('no chapter table on the disc');
                return readStblChapters(stbl.payload).map(c => c.scenario);
            },
        });
    } finally {
        fs.closeSync(fd);
    }
}
