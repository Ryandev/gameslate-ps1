import { consolePsx } from '../fake-psx.js';
import { SPYRO1_LEVELS, SPYRO1_RAM, SPYRO1_TAKEN_BYTES } from './addresses.js';

/* A console with made-up values in it: no save or dump of the game's is here. */
export const HILL = { number: 11, at: 1 } as const;
export const STANDS = { x: 50000, y: 30000, z: 9000, facing: 1024 } as const;
export const COUNTS = { treasure: 312, dragons: 7, eggs: 2, lives: 5, sparx: 2, inHill: 150, hillMost: 210, dragonsMost: 4 } as const;
/** Thing 37 of the hill is taken. */
export const TAKEN = 37;

export type Console = ReturnType<typeof seedSpyro1Console>;

/** In the second level of the first world, with all of its lists told apart. */
export function seedSpyro1Console(doing = 0) {
    const psx = consolePsx('test');
    const { write } = psx;
    const word = (address: number, value: number): void => write(address, 4, value);
    for (let i = 0; i < SPYRO1_LEVELS; i++) {
        write(SPYRO1_RAM.treasureMost + 2 * i, 2, 100 + 10 * i);
        write(SPYRO1_RAM.dragonsMost + i, 1, i === 5 ? 0 : 3);
    }
    word(SPYRO1_RAM.doing, doing);
    word(SPYRO1_RAM.frames, 1234);
    word(SPYRO1_RAM.level, HILL.number);
    [STANDS.x, STANDS.y, STANDS.z].forEach((n, i) => word(SPYRO1_RAM.position + 4 * i, n));
    word(SPYRO1_RAM.facing, STANDS.facing);
    word(SPYRO1_RAM.lives, COUNTS.lives);
    word(SPYRO1_RAM.sparx, COUNTS.sparx);
    word(SPYRO1_RAM.treasure, COUNTS.treasure);
    word(SPYRO1_RAM.dragons, COUNTS.dragons);
    word(SPYRO1_RAM.eggs, COUNTS.eggs);
    word(SPYRO1_RAM.key, 1);
    word(SPYRO1_RAM.treasureIn, 12);
    word(SPYRO1_RAM.treasureIn + 4 * HILL.at, COUNTS.inHill);
    word(SPYRO1_RAM.dragonsIn + 4 * HILL.at, 3);
    word(SPYRO1_RAM.eggsIn + 4 * HILL.at, 1);
    write(SPYRO1_RAM.treasureMost + 2 * HILL.at, 2, COUNTS.hillMost);
    write(SPYRO1_RAM.dragonsMost + HILL.at, 1, COUNTS.dragonsMost);
    write(SPYRO1_RAM.eggsMost + HILL.at, 1, 1);
    write(SPYRO1_RAM.visited, 1, 1);
    write(SPYRO1_RAM.visited + 5, 1, 1);
    write(SPYRO1_RAM.taken + SPYRO1_TAKEN_BYTES * HILL.at + (TAKEN >> 3), 1, 1 << (TAKEN & 7));
    return psx;
}
