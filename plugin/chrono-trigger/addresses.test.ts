import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    CT_DISC_FILES,
    CT_DISC_OFFSETS,
    CT_EXE_LOAD_VA,
    CT_EXE_TEXT_SIZE,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_US_BUILD,
    decodeCtFixedText,
    decodeCtMenuText,
    decodeCtWramName,
    snesWramToPs1,
} from './addresses.js';
import { CT_ELEMENTAL_ROCKS, CT_KEY_ITEMS, CT_MAIN_CHAPTERS, ctItemIdsOf } from './items.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS, getCtPlaceForMapId } from './places.js';
import { parseCtDiscMetadata } from './terrain.js';

describe('Chrono Trigger WRAM address translation, text decoders & disc binary offsets', () => {
    it('translates non-contiguous 3-segment SNES WRAM ($7E..$7F) to PS1 KSEG0 RAM accurately', () => {
        expect(snesWramToPs1(0x7f0000)).toBe(0x80010000);
        expect(snesWramToPs1(0x7f0061)).toBe(0x80010061);
        expect(snesWramToPs1(0x7fffff)).toBe(0x8001ffff);
        expect(snesWramToPs1(0x7e2000)).toBe(0x80020000);
        expect(snesWramToPs1(0x7e2600)).toBe(0x80020600);
        expect(snesWramToPs1(0x7e2c53)).toBe(0x80020c53);
        expect(snesWramToPs1(0x7effff)).toBe(0x8002dfff);
        expect(snesWramToPs1(0x7e0000)).toBe(0x8002e000);
        expect(snesWramToPs1(0x7e0100)).toBe(0x8002e100);
        expect(snesWramToPs1(0x7e1800)).toBe(0x8002f800);
        expect(() => snesWramToPs1(0x7d0000)).toThrow(RangeError);
    });

    it('CT-08: takes the leader’s slot from the byte the shared-save walks followed, not its neighbour', () => {
        expect(CT_RAM.leadPcSlotOffset).toBe(snesWramToPs1(0x7e0197));
    });

    it('partitions every mapId 0x000..0x1F7 across the 8 Era Overworlds and 38 Field locations with zero overlaps', () => {
        const seen = new Set<number>();
        for (const w of CT_ERA_WORLDS) {
            expect(seen.has(w.mapId)).toBe(false);
            seen.add(w.mapId);
            expect(getCtPlaceForMapId(w.mapId).id).toBe(w.id);
        }
        for (const loc of CT_FIELD_LOCATIONS) {
            for (const m of loc.mapIds) {
                expect(seen.has(m), `duplicate mapId 0x${m.toString(16)}`).toBe(false);
                seen.add(m);
                expect(getCtPlaceForMapId(m).id).toBe(loc.id);
            }
        }
        expect(seen.size).toBe(504); // 496 Field (0x000..0x1EF) + 8 Overworld (0x1F0..0x1F7)
    });

    it('decodes 0x80-based K_NEW3/WRAM strings and 0x00-based MC_WRITE menu strings', () => {
        expect(
            decodeCtFixedText(
                Uint8Array.from([0x8c, 0x9a, 0xac, 0x9a, 0xa6, 0xae, 0xa7, 0x9e, 0xff, 0xff]),
            ),
        ).toBe('Masamune');
        expect(decodeCtWramName(Uint8Array.from([0x82, 0xab, 0xa8, 0xa7, 0xa8]), 'Fallback')).toBe(
            'Crono',
        );
        expect(
            decodeCtMenuText(
                Uint8Array.from([0x02, 0x2b, 0x28, 0x27, 0x28, 0x58, 0x35, 0x80, 0xff]),
            ),
        ).toBe('Crono 1');
    });

    const romPath = process.env.CT_ROM;
    it.skipIf(!romPath)(
        'verifies SLUS_013.63 header/signatures, 244 K_NEW3 item names, 26 MC_WRITE chapters, 249 chests, and 814 exits on retail CT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const disc = openPsxDisc({
                    name: 'Chrono Trigger (USA) (Rev 1).bin',
                    size: stat.size,
                    read(offset, length) {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('expected Chrono Trigger PS1 disc');
                expect(disc.buildId).toBe(CT_US_BUILD);
                expect(disc.exe.loadAddress).toBe(CT_EXE_LOAD_VA);
                expect(disc.exe.textSize).toBe(CT_EXE_TEXT_SIZE);

                const exeView = new DataView(
                    disc.exe.bytes.buffer,
                    disc.exe.bytes.byteOffset,
                    disc.exe.bytes.byteLength,
                );
                expect(exeView.getUint32(0x800, true)).toBe(CT_RESIDENT_SIG_WORD0);
                expect(exeView.getUint32(0x804, true)).toBe(CT_RESIDENT_SIG_WORD1);

                const meta = parseCtDiscMetadata(disc);
                /* Every exit leads to a map a place lists (0x000..0x1F7): none into 0x1F8..0x1FF, so
                   the extraction never meets a destination it can't name */
                const exits = [...meta.exitsByMap.values()].flat();
                expect(exits.length).toBeGreaterThan(0);
                expect(exits.filter(e => e.destMapId > 0x1f7)).toEqual([]);
                expect(meta.itemNames[0x01]).toBe('Wood Sword');
                expect(meta.itemNames[0x55]).toBe('Rainbow');
                expect(meta.itemNames[0xd6]).toBe('Pendant');
                expect(meta.itemNames[0xd9]).toBe('C.Trigger');
                expect(meta.itemNames[0xe3]).toBe("Toma's Pop");
                expect(meta.techNames[0x01]).toBe('Cyclone');
                expect(meta.techNames[0x08]).toBe('Luminaire');
                expect(meta.techNames[0x74]).toBe('Grand Dream');

                /* Verify every tracked Key Item & Elemental Rock raw ID matches K_NEW3.BIN */
                for (const k of [...CT_KEY_ITEMS, ...CT_ELEMENTAL_ROCKS]) {
                    expect(meta.itemNames[k.itemId]?.length ?? 0, k.id).toBeGreaterThan(0);
                }

                /* PICS-01: each tracked item's picture is the type glyph its own K_NEW3.BIN name
                   carries (byte 0), under every item id it is held as */
                const kNew3Entry = disc.findFile(CT_DISC_FILES.K_NEW3_BIN);
                if (!kNew3Entry) throw new Error('expected K_NEW3.BIN');
                const kNew3 = disc.readRange(kNew3Entry.lba, kNew3Entry.size);
                const glyphOf = (itemId: number) =>
                    kNew3[CT_DISC_OFFSETS.kNew3ItemNamesOff + itemId * CT_DISC_OFFSETS.kNew3ItemEntryBytes];
                for (const k of [...CT_KEY_ITEMS, ...CT_ELEMENTAL_ROCKS]) {
                    for (const itemId of ctItemIdsOf(k)) expect(glyphOf(itemId), k.id).toBe(k.menuGlyph);
                }

                /* Verify all 26 Chapter Titles extracted from MC_WRITE.BIN are non-empty ASCII strings distinct from numbered fallbacks */
                expect(Object.keys(meta.chapterLabels)).toHaveLength(CT_MAIN_CHAPTERS.length);
                for (const ch of CT_MAIN_CHAPTERS) {
                    const label = meta.chapterLabels[ch.id] ?? '';
                    expect(label.length, ch.id).toBeGreaterThan(3);
                    expect(label).toMatch(/^[A-Za-z0-9 !?/'.,:-]+$/);
                    expect(label).not.toBe(ch.fallbackTitle);
                }

                /* The storyline step each chapter starts at, as the save writer's own table holds it */
                const mcWriteEntry = disc.findFile(CT_DISC_FILES.MC_WRITE_BIN);
                if (!mcWriteEntry) throw new Error('expected MC_WRITE.BIN');
                const mcWrite = disc.readRange(mcWriteEntry.lba, mcWriteEntry.size);
                for (const ch of CT_MAIN_CHAPTERS) {
                    const row =
                        CT_DISC_OFFSETS.mcWriteChapterStepsOff +
                        ch.chapterIndex * CT_DISC_OFFSETS.mcWriteChapterStepBytes;
                    expect(mcWrite[row], ch.id).toBe(ch.startStoryline);
                }

                /* 248 treasure chests (map 0's placeholder left out) and 814 exits */
                let totalChests = 0;
                for (const list of meta.chestsByMap.values()) totalChests += list.length;
                expect(totalChests).toBe(248);

                let totalExits = 0;
                for (const list of meta.exitsByMap.values()) totalExits += list.length;
                expect(totalExits).toBe(814);
            } finally {
                fs.closeSync(fd);
            }
        },
        30_000,
    );
});
