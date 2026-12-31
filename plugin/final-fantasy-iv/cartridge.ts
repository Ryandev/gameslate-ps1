import { guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { FFIV_CARTRIDGE } from './addresses.js';

/*
 * The older console's cartridge, which the disc has as one file: read by the cartridge's own numbers. The file has
 * every two words of four bytes the other way round.
 */
export class FfivCartridge {
    private readonly bytes: Uint8Array;

    constructor(file: Uint8Array) {
        guard(file.length >= FFIV_CARTRIDGE.bytes, () => `${FFIV_CARTRIDGE.file} is ${file.length} bytes, not ${FFIV_CARTRIDGE.bytes}`);
        this.bytes = new Uint8Array(FFIV_CARTRIDGE.bytes);
        for (let at = 0; at < this.bytes.length; at += 8) {
            this.bytes.set(file.subarray(at + 4, at + 8), at);
            this.bytes.set(file.subarray(at, at + 4), at + 4);
        }
    }

    part(at: number, count: number): Uint8Array {
        const from = at - FFIV_CARTRIDGE.from;
        guard(from >= 0 && from + count <= this.bytes.length, () => `0x${at.toString(16)} is outside the cartridge`);
        return this.bytes.subarray(from, from + count);
    }

    byte(at: number): number {
        return this.part(at, 1)[0] ?? 0;
    }

    word(at: number): number {
        return this.byte(at) | (this.byte(at + 1) << 8);
    }
}

export function readFfivCartridge(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): FfivCartridge {
    const file = disc.findFile(FFIV_CARTRIDGE.file);
    guardNotNull(file, () => `no ${FFIV_CARTRIDGE.file} on this disc`);
    return new FfivCartridge(disc.readRange(file.lba, file.size));
}
