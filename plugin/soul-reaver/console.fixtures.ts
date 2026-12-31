import { consolePsx } from '../fake-psx.js';
import { SR_BUILD, SR_EVENT, SR_GATE_LIT, SR_MODE, SR_PLANE, SR_PLAYER, SR_RAM, SR_RAZIEL, SR_SAVED, SR_TRACKER, SR_UNITS } from './addresses.js';
import { SR_ROOMS } from './marks.js';
import { srLevelNumber } from './places.js';

/* A console with made-up values in it. The level he is in is the second loaded, and has been moved. */
export const [SR_HIM, SR_SAVE] = [0x80150000, 0x80180000];
const [FILE, TERRAIN, TREE, OTHER] = [0x80160000, 0x80161000, 0x80162000, 0x80170000];
const LEVEL = srLevelNumber('under2');
export function seedSrConsole(plane: number = SR_PLANE.material) {
    const psx = consolePsx(SR_BUILD);
    const { write, writeU32 } = psx;
    const raziel = (at: number, size: 2 | 4, value: number): void => write(SR_RAM.raziel + SR_RAZIEL.from + at, size, value);
    writeU32(SR_RAM.tracker + SR_TRACKER.frames, 500);
    writeU32(SR_RAM.tracker + SR_TRACKER.player, SR_HIM);
    write(SR_RAM.tracker + SR_TRACKER.mode, 2, SR_MODE.playing);
    writeU32(SR_RAM.tracker + SR_TRACKER.unit, 99);
    /* the save in memory: a block of another kind, 12 bytes long and with marks of its own, then the marks */
    writeU32(SR_RAM.saved, SR_SAVE);
    writeU32(SR_RAM.saved + 4, SR_SAVE + 12 + 844 + 4 * 16);
    [[0, 6], [1, 3], [2 + 5, 0xff], [12, SR_SAVED.gone], [13, 211], [12 + 2 + 200, 0b100]].forEach(([at = 0, value = 0]) => write(SR_SAVE + at, 1, value));
    /* what happened in four levels: a gate that is lit, a pit, one the game lists with nothing in it, and one it lists from the start */
    const event = (i: number, level: string, number: number, five: readonly number[]): void => {
        const at = SR_SAVE + 12 + 844 + 16 * i;
        const isWide = five.some(value => value > 127);
        [[0, isWide ? SR_EVENT.wide : SR_EVENT.small], [1, 4]].forEach(([to = 0, value = 0]) => write(at + to, 1, value));
        write(at + SR_EVENT.level, 2, srLevelNumber(level) & 0xffff);
        write(at + SR_EVENT.number, isWide ? 2 : 1, number);
        five.forEach((value, n) => (isWide ? write(at + SR_EVENT.wideValues + 2 * n, 2, value) : write(at + SR_EVENT.smallValues + n, 1, value)));
    };
    event(0, 'hubb4', SR_GATE_LIT.event, [SR_GATE_LIT.value, 0, 0, 0, 0]);
    event(1, SR_ROOMS.pit, 3, [0, 0, 900, 0, 0]);
    event(2, 'oracle1', SR_GATE_LIT.event, [0, 0, 0, 0, 0]);
    event(3, 'out1', 1, [1, 0, 0, 0, 0]);
    const unit = (i: number, id: number, used: number, level: number): void => {
        writeU32(SR_RAM.units + i * SR_UNITS.bytes, id >>> 0);
        write(SR_RAM.units + i * SR_UNITS.bytes + SR_UNITS.used, 2, used);
        writeU32(SR_RAM.units + i * SR_UNITS.bytes + SR_UNITS.level, level);
    };
    /* one still being loaded has the same number, and nothing behind it */
    unit(0, LEVEL, 1, OTHER);
    unit(3, LEVEL, SR_UNITS.loaded, FILE);
    writeU32(FILE, TERRAIN);
    writeU32(TERRAIN + 0x48, TREE);
    [100, 200, 300].forEach((n, i) => write(TREE + 0xc + 2 * i, 2, n));
    writeU32(SR_HIM + SR_PLAYER.unit, LEVEL >>> 0);
    [1100, 1250, 1330].forEach((n, i) => write(SR_HIM + SR_PLAYER.position + 2 * i, 2, n));
    write(SR_HIM + SR_PLAYER.turn, 2, 512);
    raziel(SR_RAZIEL.coils, 2, 2);
    raziel(SR_RAZIEL.pieces, 2, 6);
    raziel(SR_RAZIEL.health, 4, plane === SR_PLANE.material ? 250_000 : 60_000);
    raziel(SR_RAZIEL.abilities, 4, 0x0104_0009);
    raziel(SR_RAZIEL.glyph, 2, 3);
    raziel(SR_RAZIEL.glyphMost, 2, 8);
    raziel(SR_RAZIEL.plane, 4, plane);
    return psx;
}
