import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SPYRO2_LEVELS, SPYRO2_RAM, SPYRO2_SKILLS, SPYRO2_TAKEN_BYTES, SPYRO2_TOLL_BYTES, SPYRO2_TOLLS } from './addresses.js';

export interface Spyro2Raw {
    readonly doing: number;
    readonly demo: number;
    readonly level: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
    readonly lives: number;
    readonly sparx: number;
    readonly gemsHeld: number;
    readonly orbs: number;
    readonly talismans: number;
    /** Of each level, in the game's order. */
    readonly gemsIn: readonly number[];
    readonly orbsIn: readonly number[];
    readonly talismansIn: readonly number[];
    readonly visited: readonly number[];
    readonly taken: readonly number[];
    /** 1 for each thing of Moneybags' that is paid for. */
    readonly paid: readonly number[];
    /** Not 0 for each skill point that is done. */
    readonly skills: readonly number[];
}

const WORD = 4;
const listed = (count: number, at: (index: number) => number): number[] => Array.from({ length: count }, (_, i) => at(i));

/** Null when any read failed. */
function readOnce(memory: GameMemory): Spyro2Raw | null {
    let isWhole = true;
    const read = (guest: number, bytes: number): Bytes | null => {
        const found = memory.read(BigInt(guest), bytes);
        if (!found) isWhole = false;
        return found;
    };
    const word = (guest: number): number => read(guest, WORD)?.readInt32LE(0) ?? 0;
    const words = (guest: number, count: number): number[] => {
        const bytes = read(guest, WORD * count);
        return bytes ? listed(count, i => bytes.readInt32LE(WORD * i)) : [];
    };
    const bytesAt = (guest: number, count: number): number[] => {
        const bytes = read(guest, count);
        return bytes ? listed(count, i => bytes.readUInt8(i)) : [];
    };
    const tolls = read(SPYRO2_RAM.tolls, SPYRO2_TOLL_BYTES * SPYRO2_TOLLS);
    const [x = 0, y = 0, z = 0] = words(SPYRO2_RAM.position, 3);
    const raw: Spyro2Raw = {
        doing: word(SPYRO2_RAM.doing),
        demo: word(SPYRO2_RAM.demo),
        level: word(SPYRO2_RAM.level),
        x,
        y,
        z,
        facing: word(SPYRO2_RAM.facing),
        lives: word(SPYRO2_RAM.lives),
        sparx: word(SPYRO2_RAM.sparx),
        gemsHeld: word(SPYRO2_RAM.gemsHeld),
        orbs: word(SPYRO2_RAM.orbs),
        talismans: word(SPYRO2_RAM.talismans),
        gemsIn: words(SPYRO2_RAM.gemsIn, SPYRO2_LEVELS),
        orbsIn: bytesAt(SPYRO2_RAM.orbsIn, SPYRO2_LEVELS),
        talismansIn: bytesAt(SPYRO2_RAM.talismansIn, SPYRO2_LEVELS),
        visited: bytesAt(SPYRO2_RAM.visited, SPYRO2_LEVELS),
        taken: bytesAt(SPYRO2_RAM.taken, SPYRO2_TAKEN_BYTES * SPYRO2_LEVELS),
        paid: tolls ? listed(SPYRO2_TOLLS, i => (tolls.readInt16LE(SPYRO2_TOLL_BYTES * i + 2) === 0 ? 0 : 1)) : [],
        skills: bytesAt(SPYRO2_RAM.skills, SPYRO2_SKILLS),
    };
    return isWhole ? raw : null;
}

/** One whole sample, or null when a read failed or a turn went by while it was taken. */
export function readSpyro2Raw(memory: GameMemory): Spyro2Raw | null {
    const tick = (): number | null => memory.read(BigInt(SPYRO2_RAM.frames), WORD)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
