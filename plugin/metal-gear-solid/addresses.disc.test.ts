import { describe, expect, it } from 'vitest';
import { decodeItype, opName } from '../mips.js';
import { MGS_ALERT, MGS_BUILDS, MGS_KEPT, MGS_ON_RADAR, MGS_RADAR_OFF, MGS_PLAYER, MGS_RAM, MGS_STOPS } from './addresses.js';
import { DISCS, openedMgsDisc } from './discs.fixtures.js';

/*
 * Each address in `addresses.ts`, in the program on the player's own disc: the routine named beside it there is read, and
 * must load or store it. A register that holds the middle of the game's small numbers (`gp`) is written out here.
 */
const EXE_HEAD = 0x800;
const GP = 0x800b0000 - 9732;

describe.skipIf(DISCS.length === 0)('Metal Gear Solid: its program', () => {
    for (const [i, path] of DISCS.entries()) {
        const { exe, buildId } = openedMgsDisc(path);
        const view = new DataView(exe.bytes.buffer, exe.bytes.byteOffset);
        const word = (address: number): number => view.getUint32(address - exe.loadAddress + EXE_HEAD, true);
        /** What the loads and stores of a run of code reach, by a whole address or from `gp`. */
        const reaches = (from: number, to: number): number[] => {
            const found: number[] = [];
            const high = new Map<number, number>([[28, GP]]);
            for (let at = from; at <= to; at += 4) {
                const { op, rs, rt, imm } = decodeItype(word(at));
                const base = high.get(rs);
                if (opName(word(at)) === 'lui') high.set(rt, ((imm & 0xffff) << 16) >>> 0);
                else if (opName(word(at)) === 'addiu' && base !== undefined) { high.set(rt, base + imm); found.push(base + imm); }
                else if (op >= 0x20 && base !== undefined) found.push(base + imm);
            }
            return found;
        };

        it(`MGS-14: disc ${i + 1} is a build that is read, and its program keeps things where the reader looks`, () => {
            expect(MGS_BUILDS.map(b => b.id)).toContain(buildId);
            /* loading a saved game: the numbers go from 56 bytes into the save to where the game uses them */
            expect(reaches(0x80022178, 0x80022190)).toContain(MGS_RAM.kept);
            expect(decodeItype(word(0x80022180)).imm).toBe(56);
            expect(reaches(0x80022544, 0x80022564)).toContain(MGS_RAM.marks);
            expect(reaches(0x80014c30, 0x80014c40)).toEqual([MGS_RAM.frames, MGS_RAM.frames]);
            expect(reaches(0x8002bf78, 0x8002bfa4)).toEqual(expect.arrayContaining([MGS_RAM.status, MGS_RAM.alert]));
            expect(reaches(0x80030308, 0x8003030c)).toContain(MGS_RAM.status);
            expect(reaches(0x8002c684, 0x8002c688)).toEqual([MGS_RAM.loading, MGS_RAM.loading]);
            expect(reaches(0x8002bd84, 0x8002bda0)).toContain(MGS_RAM.stage);
            expect(reaches(0x8005d76c, 0x8005d770)).toContain(MGS_RAM.player);
        });

        it(`MGS-14: disc ${i + 1} counts the time only while its pause is off, in the last two of the numbers kept`, () => {
            const found = reaches(0x8002c538, 0x8002c5c4);
            expect(found[0]).toBe(MGS_RAM.stops);
            expect(decodeItype(word(0x8002c544)).imm).toBe(MGS_STOPS.paused);
            expect(found.slice(-2)).toEqual([MGS_RAM.kept + 2 * MGS_KEPT.hours, MGS_RAM.kept + 2 * MGS_KEPT.seconds]);
        });

        it(`MGS-14: disc ${i + 1} draws its radar from the list the reader takes everyone from`, () => {
            expect(reaches(0x8003b568, 0x8003b570)).toContain(MGS_RAM.everyone);
            expect(reaches(0x8003b73c, 0x8003b740)).toEqual([MGS_RAM.everyoneCount]);
            const imm = (at: number, name: string): number => {
                expect(opName(word(at))).toBe(name);
                return decodeItype(word(at)).imm;
            };
            expect(imm(0x8003b788, 'lhu')).toBe(MGS_ON_RADAR.at);
            expect([imm(0x8003b7d0, 'andi'), imm(0x8003b7d8, 'andi'), imm(0x8003b828, 'andi')]).toEqual([MGS_ON_RADAR.seen, MGS_ON_RADAR.everywhere, MGS_ON_RADAR.noise]);
            expect(reaches(0x8003b7e8, 0x8003b7ec)).toEqual([MGS_RAM.partsDrawn]);
            expect([imm(0x8003b76c, 'lh'), imm(0x8003b79c, 'lh'), imm(0x8003b7e4, 'lw')]).toEqual([MGS_PLAYER.x, MGS_PLAYER.z, MGS_PLAYER.part]);
        });

        it(`MGS-29: disc ${i + 1} asks the reader's questions before it draws its radar`, () => {
            const low = (at: number): number => decodeItype(word(at)).imm & 0xffff;
            const bitsFrom = (lui: number, ori: number): number => {
                expect([opName(word(lui)), opName(word(ori))]).toEqual(['lui', 'ori']);
                return ((low(lui) << 16) | low(ori)) >>> 0;
            };
            expect(reaches(0x8003d778, 0x8003d77c)).toEqual([MGS_RAM.status]);
            expect(bitsFrom(0x8003d774, 0x8003d780)).toBe(MGS_RADAR_OFF.status);
            expect(reaches(0x8003d214, 0x8003d218)).toEqual([MGS_RAM.alert]);
            expect(low(0x8003d24c)).toBe(MGS_ALERT.most + 1);
            expect(reaches(0x8003d264, 0x8003d264)).toEqual([MGS_RAM.cornerTaken]);
            expect(reaches(0x8003d274, 0x8003d278)).toEqual([MGS_RAM.doing]);
            expect(low(0x8003d280)).toBe(MGS_RADAR_OFF.crawling);
            expect(reaches(0x8003d28c, 0x8003d290)).toEqual([MGS_RAM.kept + 2 * MGS_KEPT.settings]);
            expect(low(0x8003d298)).toBe(MGS_RADAR_OFF.never);
            expect(reaches(0x8003d320, 0x8003d324)).toEqual([MGS_RAM.status]);
            expect(bitsFrom(0x8003d31c, 0x8003d328)).toBe(MGS_RADAR_OFF.jammed);
        });

        it(`MGS-14: disc ${i + 1} looks for his facing, his part and the floor under him where the reader does`, () => {
            const reads = (at: number): [string, number] => [opName(word(at)), decodeItype(word(at)).imm];
            expect(reads(0x8006d828)).toEqual(['lhu', MGS_PLAYER.facing]);
            expect(reads(0x8006dd50)).toEqual(['lw', MGS_PLAYER.part]);
            /* his record starts 32 bytes into the thing it is a part of */
            expect(reads(0x8005d46c)).toEqual(['lh', 32 + MGS_PLAYER.floor]);
        });
    }
});
