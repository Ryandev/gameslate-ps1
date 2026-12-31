import { consolePsx } from '../fake-psx.js';
import { SPYRO1_LEVELS, SPYRO1_RAM, SPYRO1_TAKEN_BYTES, SPYRO1_THING_RECORD } from './addresses.js';

/* A console with made-up values in it: no save or dump of the game's is here. */
export const HILL = { number: 11, at: 1 } as const;
export const STANDS = { x: 50000, y: 30000, z: 9000, facing: 1024 } as const;
export const COUNTS = { treasure: 312, dragons: 7, eggs: 2, lives: 5, sparx: 2, inHill: 150, hillMost: 210, dragonsMost: 4 } as const;
/** Thing 37 of the hill is taken. */
export const TAKEN = 37;

/** What stands in the hill: a ram, a gem, another ram that is gone, and a keeper of its own kind. */
export const LIVE = [{ type: 121, at: [51000, 31000, 9100], faces: 64, does: 2 }, { type: 0x53, at: [52000, 32000, 9000], faces: 0, does: 1 }, { type: 121, at: [53000, 33000, 9000], faces: 0, does: 0x80 }, { type: 113, at: [54000, 34000, 9000], faces: 128, does: 0 }] as const;
const LIST_AT = 0x80100000;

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
    seedSpyro1Things(psx, LIVE);
    return psx;
}

export interface MadeLive {
    readonly type: number;
    readonly at: readonly [x: number, y: number, z: number];
    readonly faces: number;
    readonly does: number;
    /** From how far it is drawn; 0 is one nobody sees. */
    readonly drawnFrom?: number;
}
export function seedSpyro1Things({ write, writeU32 }: Pick<Console, 'write' | 'writeU32'>, things: readonly MadeLive[]): void {
    const R = SPYRO1_THING_RECORD;
    writeU32(SPYRO1_RAM.things, LIST_AT);
    writeU32(SPYRO1_RAM.thingsEnd, LIST_AT + R.bytes * things.length);
    things.forEach(({ type, at: [x, y, z], faces, does, drawnFrom = 0x10 }, i) => {
        const at = LIST_AT + R.bytes * i;
        write(at + R.x, 4, x);
        write(at + R.y, 4, y);
        write(at + R.z, 4, z);
        write(at + R.type, 2, type);
        write(at + R.faces, 1, faces);
        write(at + R.does, 1, does);
        write(at + R.drawnFrom, 1, drawnFrom);
    });
}
