import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SPYRO1_DOING, SPYRO1_EGG_LEVELS, SPYRO1_LEVELS, SPYRO1_RAM, SPYRO1_TAKEN_BYTES, SPYRO1_THING_RECORD } from './addresses.js';

/** A thing of the level that is about now: its number is the one it has in the level's file. */
export interface Spyro1Live {
    readonly index: number;
    readonly type: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly faces: number;
    readonly does: number;
}
export interface Spyro1Raw {
    readonly doing: number;
    readonly demo: number;
    readonly level: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
    readonly lives: number;
    readonly sparx: number;
    readonly treasure: number;
    readonly dragons: number;
    readonly eggs: number;
    readonly key: number;
    /** Of each level, in the game's order; the eggs of the first three worlds alone. */
    readonly treasureIn: readonly number[];
    readonly dragonsIn: readonly number[];
    readonly eggsIn: readonly number[];
    readonly treasureMost: readonly number[];
    readonly dragonsMost: readonly number[];
    readonly eggsMost: readonly number[];
    readonly visited: readonly number[];
    readonly exited: readonly number[];
    readonly taken: readonly number[];
    /** None but while he is in a level: as one is loaded the list is another's. */
    readonly things: readonly Spyro1Live[];
}

/** What the game does with a level there. */
const IN_A_LEVEL: readonly number[] = [SPYRO1_DOING.play, SPYRO1_DOING.pause, SPYRO1_DOING.lists, SPYRO1_DOING.menuOpens, SPYRO1_DOING.save];

const WORD = 4;
const listed = (count: number, at: (index: number) => number): number[] => Array.from({ length: count }, (_, i) => at(i));

/** Null when any read failed. */
function readOnce(memory: GameMemory): Spyro1Raw | null {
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
    const most = read(SPYRO1_RAM.treasureMost, 2 * SPYRO1_LEVELS);
    const [x = 0, y = 0, z = 0] = words(SPYRO1_RAM.position, 3);
    const doing = word(SPYRO1_RAM.doing);
    const thingsNow = (): Spyro1Live[] => {
        const { bytes, does, down, drawnFrom, faces, most: mostThings, type, ...spot } = SPYRO1_THING_RECORD;
        const [from, to] = [word(SPYRO1_RAM.things) >>> 0, word(SPYRO1_RAM.thingsEnd) >>> 0];
        const count = (to - from) / bytes;
        /* not a list of whole records, so not a whole sample */
        if (!Number.isInteger(count) || count < 1 || count > mostThings) isWhole = false;
        const list = isWhole ? read(from, count * bytes) : null;
        if (!list) return [];
        return listed(count, index => index)
            .filter(index => list.readUInt8(index * bytes + does) < down && list.readUInt8(index * bytes + drawnFrom) > 0)
            .map(index => {
                const at = index * bytes;
                return { index, type: list.readInt16LE(at + type), x: list.readInt32LE(at + spot.x), y: list.readInt32LE(at + spot.y), z: list.readInt32LE(at + spot.z), faces: list.readUInt8(at + faces), does: list.readUInt8(at + does) };
            });
    };
    const raw: Spyro1Raw = {
        doing,
        demo: word(SPYRO1_RAM.demo),
        level: word(SPYRO1_RAM.level),
        x,
        y,
        z,
        facing: word(SPYRO1_RAM.facing),
        lives: word(SPYRO1_RAM.lives),
        sparx: word(SPYRO1_RAM.sparx),
        treasure: word(SPYRO1_RAM.treasure),
        dragons: word(SPYRO1_RAM.dragons),
        eggs: word(SPYRO1_RAM.eggs),
        key: word(SPYRO1_RAM.key),
        treasureIn: words(SPYRO1_RAM.treasureIn, SPYRO1_LEVELS),
        dragonsIn: words(SPYRO1_RAM.dragonsIn, SPYRO1_LEVELS),
        eggsIn: words(SPYRO1_RAM.eggsIn, SPYRO1_EGG_LEVELS),
        treasureMost: most ? listed(SPYRO1_LEVELS, i => most.readInt16LE(2 * i)) : [],
        dragonsMost: bytesAt(SPYRO1_RAM.dragonsMost, SPYRO1_LEVELS),
        eggsMost: bytesAt(SPYRO1_RAM.eggsMost, SPYRO1_EGG_LEVELS),
        visited: bytesAt(SPYRO1_RAM.visited, SPYRO1_LEVELS),
        exited: bytesAt(SPYRO1_RAM.exited, SPYRO1_LEVELS),
        taken: bytesAt(SPYRO1_RAM.taken, SPYRO1_TAKEN_BYTES * SPYRO1_LEVELS),
        things: IN_A_LEVEL.includes(doing) ? thingsNow() : [],
    };
    return isWhole ? raw : null;
}

/** One whole sample, or null when a read failed or a frame went by while it was taken. */
export function readSpyro1Raw(memory: GameMemory): Spyro1Raw | null {
    const tick = (): number | null => memory.read(BigInt(SPYRO1_RAM.frames), WORD)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
