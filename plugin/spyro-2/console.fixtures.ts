import { consolePsx } from '../fake-psx.js';
import { SPYRO2_RAM, SPYRO2_TAKEN_BYTES, SPYRO2_TOLL_BYTES } from './addresses.js';

/* A console with made-up values in it: no save or dump of the game's is here. */
export const COLOSSUS = { number: 13, at: 3 } as const;
export const STANDS = { x: 50000, y: 30000, z: 9000, facing: 1024 } as const;
export const COUNTS = { held: 312, orbs: 7, talismans: 2, lives: 5, sparx: 2, inForest: 90, inColossus: 150 } as const;
/** Thing 37 of the level is taken. */
export const TAKEN = 37;
export const SWIM = 4;

export type Console = ReturnType<typeof seedSpyro2Console>;

/** In the fourth level of the lists, been in the first home, with all of its lists told apart. */
export function seedSpyro2Console(doing = 0) {
    const psx = consolePsx('test');
    const { write } = psx;
    const word = (address: number, value: number): void => write(address, 4, value);
    word(SPYRO2_RAM.doing, doing);
    word(SPYRO2_RAM.frames, 1234);
    word(SPYRO2_RAM.level, COLOSSUS.number);
    [STANDS.x, STANDS.y, STANDS.z].forEach((n, i) => word(SPYRO2_RAM.position + 4 * i, n));
    word(SPYRO2_RAM.facing, STANDS.facing);
    word(SPYRO2_RAM.lives, COUNTS.lives);
    word(SPYRO2_RAM.sparx, COUNTS.sparx);
    word(SPYRO2_RAM.gemsHeld, COUNTS.held);
    word(SPYRO2_RAM.orbs, COUNTS.orbs);
    word(SPYRO2_RAM.talismans, COUNTS.talismans);
    word(SPYRO2_RAM.gemsIn, COUNTS.inForest);
    word(SPYRO2_RAM.gemsIn + 4 * COLOSSUS.at, COUNTS.inColossus);
    write(SPYRO2_RAM.orbsIn, 1, 0b0010);
    /* two of its three, and a bit past them that is none */
    write(SPYRO2_RAM.orbsIn + COLOSSUS.at, 1, 0b1101);
    write(SPYRO2_RAM.talismansIn + COLOSSUS.at, 1, 1);
    write(SPYRO2_RAM.visited, 1, 1);
    write(SPYRO2_RAM.taken + SPYRO2_TAKEN_BYTES * COLOSSUS.at + (TAKEN >> 3), 1, 1 << (TAKEN & 7));
    /* the price is in the first half of each, and only the second says it is paid */
    for (let toll = 0; toll < 19; toll++) write(SPYRO2_RAM.tolls + SPYRO2_TOLL_BYTES * toll, 2, 100);
    write(SPYRO2_RAM.tolls + SPYRO2_TOLL_BYTES * SWIM + 2, 2, 1);
    return psx;
}
