import fs from 'node:fs';
import path from 'node:path';
import { Bytes, type InputFile } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';

/** The player's own two discs, with a colon between, for the tests that read them. None is in the repository. */
export const DISCS = (process.env.RE2_DISCS ?? '').split(':').filter(Boolean);

export function fileAt(at: string): InputFile {
    const handle = fs.openSync(at, 'r');
    return {
        name: path.basename(at),
        size: fs.fstatSync(handle).size,
        read: (offset, length) => {
            const bytes = Buffer.alloc(length);
            fs.readSync(handle, bytes, 0, length, offset);
            return new Uint8Array(bytes);
        },
    };
}

/* the program's own table of the doors its map marks: eight bytes a row, by the first disc's address */
const LOCKS = { at: 0x800a1ed4, rows: 14, bytes: 8, lock: 0, floor: 1, hidden: 2, x: 4, y: 6 } as const;
const HIDDEN = { inA: 0x40, inB: 0x80 } as const;

export interface Lock {
    readonly lock: number;
    readonly floor: number;
    /** The top left corner of the little coloured door on the page, four dots by six or six by four. */
    readonly x: number;
    readonly y: number;
    isHiddenIn(scenario: 'a' | 'b'): boolean;
}

/** The doors the program itself marks on its map: what the Map's pins are held to, never what they are made from. */
export function locksOn(disc: PsxDisc): Lock[] {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    if (!build) throw new Error('not a disc of the game');
    const program = new Bytes(disc.exe.bytes);
    const from = LOCKS.at - build.tablesBelow - disc.exe.loadAddress + disc.exe.bytes.length - disc.exe.textSize;
    const inB = build.character === 'claire' ? HIDDEN.inA | HIDDEN.inB : HIDDEN.inB;
    return Array.from({ length: LOCKS.rows }, (_, i) => program.subarray(from + i * LOCKS.bytes, from + (i + 1) * LOCKS.bytes)).map(row => ({
        lock: row.readUInt8(LOCKS.lock),
        floor: row.readUInt8(LOCKS.floor),
        x: row.readInt16LE(LOCKS.x),
        y: row.readInt16LE(LOCKS.y),
        isHiddenIn: scenario => (row.readUInt8(LOCKS.hidden) & (scenario === 'a' ? HIDDEN.inA : inB)) !== 0,
    }));
}
