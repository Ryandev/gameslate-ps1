import fs from 'node:fs';
import { guardNotNull, type MapLayer } from '@gameslate/sdk';
import { openPsxDisc } from '../psx-iso.js';
import { readCcBackdrop, readCcView, throughMatrix, type CameraMatrix, type CcBackdrop, type CcView } from './backdrop.js';
import { MENU_PRD_RECORD, openCcDiscFs, roomPicturesRecordIndex, parseCpt, parseDrp, readStblChapters } from './disc-fs.js';
import { maybeDecompressSszl } from './sszl.js';
import { fieldOpLength } from './field-script.js';
import { parseRoomWalkmesh, type RoomWalkmesh } from './walkmesh.js';

/** Where the app draws a spot on a floor: through its `camera`, or by its `affine` where it has none.
 * The sdk's own layer has no `camera` yet (Ryandev/gameslate#829), so it's asked for here. */
export function pointOnFloor(layer: Pick<MapLayer, 'affine'> & { camera?: CameraMatrix }, { x, y, z }: { x: number; y: number; z: number }): [number, number] {
    const { camera } = layer;
    if (camera) return throughMatrix(camera, [x, y, z]) ?? [NaN, NaN];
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
    /** the SCENARIO values the save screen's chapters start at */
    chapterStarts: () => number[];
}

const HEADER_BYTES = 0x84;
const SLOTS = 32;

function opsOf(roomBin: Uint8Array): Uint8Array[] {
    const script = maybeDecompressSszl(parseCpt(roomBin)[3] ?? new Uint8Array());
    if (script.length < HEADER_BYTES) return [];
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const entities = view.getUint32(HEADER_BYTES - 4, true);
    const code = script.subarray(HEADER_BYTES + 2 * SLOTS * entities);
    const starts = new Set<number>([code.length]);
    for (let i = 0; i < SLOTS * entities; i++) starts.add(view.getUint16(HEADER_BYTES + 2 * i, true));
    const bounds = [...starts].sort((a, b) => a - b);
    const ops: Uint8Array[] = [];
    bounds.slice(0, -1).forEach((start, i) => {
        const end = bounds[i + 1] ?? 0;
        for (let pc = start; pc < end; ) {
            const length = fieldOpLength(code, pc);
            /* the bytes past a slot's last op: tables, or nothing */
            if (length === null || length < 1) break;
            ops.push(code.subarray(pc, pc + length));
            pc += length;
        }
    });
    return ops;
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
        const view = (id: number): CcView => {
            const bytes = ccFs.readRoomBin(id);
            guardNotNull(bytes, `room ${id} is not on the disc`);
            return readCcView(bytes);
        };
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
