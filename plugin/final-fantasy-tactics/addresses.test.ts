import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    FFT_EXE_ITEM_PRIMARY_DATA_OFF,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_OPEN_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_OVERLAY_WORLD_MAGIC,
    FFT_US_BUILD,
    FFT_WLDCORE_LOC_DOTS_OFF,
} from './addresses.js';
import { FFT_WORLD_NODES } from './places.js';

describe('Final Fantasy Tactics binary signatures & disc offsets', () => {
    const romPath = process.env.FFT_ROM;

    it.skipIf(!romPath)(
        'verifies SCUS_942.21, OPEN.BIN, BATTLE.BIN, WLDCORE.BIN, WORLD.BIN magic words and 43 Ivalice coordinates on retail FFT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const disc = openPsxDisc({
                    name: 'FFT.bin',
                    size: stat.size,
                    read(offset, length) {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                expect(disc?.buildId).toBe(FFT_US_BUILD);

                const exeView = new DataView(
                    disc!.exe.bytes.buffer,
                    disc!.exe.bytes.byteOffset,
                    disc!.exe.bytes.byteLength,
                );
                /* PS-EXE header is 0x800 bytes -> payload @ 0x80010000 starts at file offset 0x800 */
                expect(exeView.getUint32(0x800, true)).toBe(FFT_EXE_MAGIC_0);
                expect(exeView.getUint32(0x804, true)).toBe(FFT_EXE_MAGIC_1);
                expect(disc!.exe.bytes.length).toBeGreaterThan(
                    FFT_EXE_ITEM_PRIMARY_DATA_OFF + 256 * 12,
                );

                const readFirstU32 = (discPath: string): number => {
                    const e = disc!.findFile(discPath);
                    expect(e, discPath).not.toBeNull();
                    const head = disc!.readRange(e!.lba, 4);
                    return new DataView(head.buffer, head.byteOffset, 4).getUint32(0, true);
                };

                expect(readFirstU32('OPEN/OPEN.BIN')).toBe(FFT_OVERLAY_OPEN_MAGIC);
                expect(readFirstU32('BATTLE.BIN')).toBe(FFT_OVERLAY_BATTLE_MAGIC);
                expect(readFirstU32('WORLD/WLDCORE.BIN')).toBe(FFT_OVERLAY_WLDCORE_MAGIC);
                expect(readFirstU32('WORLD/WORLD.BIN')).toBe(FFT_OVERLAY_WORLD_MAGIC);

                const wldcoreEntry = disc!.findFile('WORLD/WLDCORE.BIN')!;
                const wldcore = disc!.readRange(wldcoreEntry.lba, wldcoreEntry.size);
                const wldView = new DataView(wldcore.buffer, wldcore.byteOffset, wldcore.byteLength);

                for (const node of FFT_WORLD_NODES) {
                    const off = FFT_WLDCORE_LOC_DOTS_OFF + node.nodeId * 8;
                    expect(wldView.getInt16(off, true), `${node.id} X`).toBe(node.worldX);
                    expect(wldView.getInt16(off + 4, true), `${node.id} Y`).toBe(node.worldY);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
    );
});
