import { consolePsx } from '../fake-psx.js';
import {
    SUIKODEN_AREA, SUIKODEN_FIGHT, SUIKODEN_HERO_AT, SUIKODEN_MODE, SUIKODEN_NOBODY, SUIKODEN_PLAYING, SUIKODEN_PROGRAM, SUIKODEN_RAM, SUIKODEN_RECORD, SUIKODEN_SAVE, SUIKODEN_WORLD_AT,
} from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. Values that could be read
 * from two places differ between them, so a test tells which was read. */
const [PROGRAM, ROOT, SCREENS, WORLD, FIGHT, WORKING] = [0x80190000, 0x80011000, 0x80012000, 0x80191000, 0x80192000, 0x8018a000];
export const [FIGURE, WORLD_FIGURE] = [0x80013000, 0x80013100];
/** Zone 1's fourth place is Garan, seen on its third screen. */
export const AT = { zone: 1, area: 3, screen: 2 } as const;
/** Who has a record, in the records' own order. */
export const RECORDS = [8, 35, 2, 6, 20] as const;
/** The party's list, and the order they stand in: Hero, nobody, Gremio, Pahn. */
const [LIST, ORDER] = [[8, 6, 2], [0, SUIKODEN_NOBODY, 2, 1, SUIKODEN_NOBODY, SUIKODEN_NOBODY]] as const;
export const LOST = 33;

export function seedSuikodenConsole(mode: number = SUIKODEN_MODE.area) {
    const psx = consolePsx('test');
    const { write, writeU32, writeBytes } = psx;
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => write(SUIKODEN_RAM.save + offset, size, value);
    const record = (number: number): number => SUIKODEN_RAM.save + SUIKODEN_SAVE.records + number * SUIKODEN_RECORD.bytes;
    writeU32(SUIKODEN_RAM.running, SUIKODEN_PLAYING);
    /* 61 seconds and a bit since the time was last counted, at 100 seconds */
    writeU32(SUIKODEN_RAM.frames, 9000 + 61 * 60 + 5);
    writeU32(SUIKODEN_RAM.program, PROGRAM);
    writeU32(PROGRAM + SUIKODEN_PROGRAM.countedFrom, 9000);
    write(PROGRAM + SUIKODEN_PROGRAM.loaded, 2, 103);
    save(SUIKODEN_SAVE.playtime, 4, 6000);

    for (const [name, value] of Object.entries(AT)) save({ zone: SUIKODEN_SAVE.zone, area: SUIKODEN_SAVE.area, screen: SUIKODEN_SAVE.screen }[name] ?? 0, 1, value);
    save(SUIKODEN_SAVE.spot, 2, 70);
    save(SUIKODEN_SAVE.spot + 2, 2, 80);
    save(SUIKODEN_SAVE.mode, 4, mode);
    save(SUIKODEN_SAVE.onWorld, 1, mode === SUIKODEN_MODE.world ? 1 : 0);
    save(SUIKODEN_SAVE.potch, 4, 123_456);
    save(SUIKODEN_SAVE.castle, 1, 2);
    save(SUIKODEN_SAVE.behind, 1, SUIKODEN_NOBODY);
    for (let i = 0; i < SUIKODEN_SAVE.slots; i++) {
        save(SUIKODEN_SAVE.people + i, 1, LIST[i] ?? SUIKODEN_NOBODY);
        save(SUIKODEN_SAVE.order + i, 1, ORDER[i] ?? SUIKODEN_NOBODY);
    }
    /* the bag's third thing is past its count */
    save(SUIKODEN_SAVE.bagCount, 1, 2);
    writeBytes(SUIKODEN_RAM.save + SUIKODEN_SAVE.bag, Uint8Array.from([82, 90, 83]));
    save(SUIKODEN_SAVE.vault + 114, 1, 4);
    save(SUIKODEN_SAVE.marks + 170, 1, 0b100);

    for (const [i, who] of RECORDS.entries()) {
        const at = record(i);
        writeU32(at + SUIKODEN_RECORD.id, who);
        write(at + SUIKODEN_RECORD.maxHp, 2, 400 + who);
        write(at + SUIKODEN_RECORD.hp, 2, 300 + who);
        writeBytes(at + SUIKODEN_RECORD.magic, Uint8Array.from([4 + i, 3, 2, 1]));
        write(at + SUIKODEN_RECORD.level, 1, 10 + i);
        write(at + SUIKODEN_RECORD.weaponLevel, 1, 5 + i);
        /* six Medicines in one slot, a helmet of their own that can't come off, a shield; then what was once there */
        write(at + SUIKODEN_RECORD.itemCount, 1, 3);
        writeBytes(at + SUIKODEN_RECORD.items, Uint8Array.from([25, 0, 0, 6, 1 + i, 0, 0x81, 0, 67, 0, 3, 0, 178, 0, 0, 9]));
    }
    /* Hero, Viktor and Gen have joined; Viktor has gone for good; Pahn and Gremio are only with the hero */
    for (const [who, mark] of [[8, 1], [35, 3], [20, 1], [0, 0]] as const) save(SUIKODEN_SAVE.joined + who, 1, mark);

    writeU32(SUIKODEN_AREA.root, ROOT);
    writeU32(ROOT + SUIKODEN_AREA.screens, SCREENS);
    writeU32(SUIKODEN_RAM.screen, SCREENS + SUIKODEN_AREA.screenBytes * AT.screen);
    write(SUIKODEN_RAM.hero + SUIKODEN_HERO_AT.x, 1, 40);
    write(SUIKODEN_RAM.hero + SUIKODEN_HERO_AT.y, 1, 22);
    writeU32(SUIKODEN_RAM.hero + SUIKODEN_HERO_AT.figure, FIGURE);
    write(FIGURE, 1, 3);
    /* a number beside it follows him too, but isn't the way he looks */
    write(SUIKODEN_RAM.hero + 4, 1, 2);

    write(SUIKODEN_RAM.worldCorner, 2, 50);
    write(SUIKODEN_RAM.worldCorner + 2, 2, 60);
    writeU32(SUIKODEN_RAM.world, WORLD);
    writeU32(WORLD + SUIKODEN_WORLD_AT.figure, WORLD_FIGURE);
    write(WORLD_FIGURE, 1, 2);
    write(WORLD + 0x23, 1, 0);

    /* the fight has them in another order than the records, each with some health lost */
    writeU32(SUIKODEN_RAM.fight, mode === SUIKODEN_MODE.fight ? FIGHT : 0);
    write(FIGHT + SUIKODEN_FIGHT.count, 1, 3);
    for (const [i, number] of [0, 2, 3].entries()) {
        const [fighter, working] = [FIGHT + SUIKODEN_FIGHT.fighters + i * SUIKODEN_FIGHT.fighterBytes, WORKING + i * 0x5000];
        const who = RECORDS[number] ?? 0;
        writeU32(FIGHT + SUIKODEN_FIGHT.working + i * SUIKODEN_FIGHT.workingBytes, i < 2 ? working : 0x8018e000);
        writeU32((i < 2 ? working : 0x8018e000) + SUIKODEN_FIGHT.record, record(number));
        write(fighter + SUIKODEN_FIGHT.maxHp, 2, 400 + who);
        write(fighter + SUIKODEN_FIGHT.hp, 2, 300 + who - LOST);
    }
    return { ...psx, record };
}
export const FIGHTER_MAX = FIGHT + SUIKODEN_FIGHT.fighters + SUIKODEN_FIGHT.fighterBytes + SUIKODEN_FIGHT.maxHp;
export const LOADED = PROGRAM + SUIKODEN_PROGRAM.loaded;
