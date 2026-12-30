import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SH_CHARACTER, SH_COMBAT, SH_ITEM, SH_RAM, SH_SAVE, SH_WORK } from './addresses.js';

/** Harry, a creature or a person, as the game's record has them; places in metres. */
export interface ShCharacter {
    readonly kind: number;
    readonly x: number;
    /** Up is positive here, the other way round from the game's. */
    readonly height: number;
    readonly z: number;
    /** From above, clockwise from +z. */
    readonly facingDeg: number;
    readonly health: number;
}

export interface ShRaw {
    readonly gameState: number;
    readonly prevGameState: number;
    readonly sysState: number;
    readonly sysFlags: number;
    readonly map: number;
    readonly room: number;
    /** The number in each slot that holds something, by item number. */
    readonly items: ReadonlyMap<number, number>;
    /** The item number of the weapon in hand; 0 for none. */
    readonly weapon: number;
    readonly rounds: number;
    readonly toggles: number;
    /** The sheet of the paper maps he is on; 0 for none. */
    readonly sheet: number;
    /** The sheets he has, one bit each. */
    readonly sheets: number;
    readonly eventFlags: readonly number[];
    readonly timesFinished: number;
    readonly seconds: number;
    /** -1, 0 or 1. */
    readonly difficulty: number;
    readonly player: ShCharacter;
    readonly others: readonly ShCharacter[];
}

const at = (guest: number): bigint => BigInt(guest >>> 0);

function itemsIn(save: Bytes): Map<number, number> {
    const held = new Map<number, number>();
    for (let slot = 0; slot < SH_SAVE.itemSlots; slot++) {
        const base = SH_SAVE.items + slot * SH_SAVE.itemBytes;
        const id = save.readUInt8(base + SH_ITEM.id);
        if (id !== SH_ITEM.empty) held.set(id, save.readUInt8(base + SH_ITEM.count));
    }
    return held;
}

function characterAt(work: Bytes, base: number): ShCharacter {
    const number = (offset: number): number => work.readInt32LE(base + offset) / SH_CHARACTER.one;
    return {
        kind: work.readInt8(base + SH_CHARACTER.kind),
        x: number(SH_CHARACTER.x),
        height: 0 - number(SH_CHARACTER.y),
        z: number(SH_CHARACTER.z),
        facingDeg: ((work.readInt16LE(base + SH_CHARACTER.facing) & (SH_CHARACTER.turn - 1)) * 360) / SH_CHARACTER.turn,
        health: number(SH_CHARACTER.health),
    };
}

const readSave = (save: Bytes) => ({
    map: save.readInt8(SH_SAVE.map),
    room: save.readInt8(SH_SAVE.room),
    items: itemsIn(save),
    weapon: save.readUInt8(SH_SAVE.weapon),
    sheet: save.readUInt8(SH_SAVE.sheet),
    toggles: save.readUInt32LE(SH_SAVE.toggles),
    sheets: save.readUInt32LE(SH_SAVE.sheets),
    eventFlags: Array.from({ length: SH_SAVE.eventFlagWords }, (_, i) => save.readUInt32LE(SH_SAVE.eventFlags + 4 * i)),
    timesFinished: save.readUInt8(SH_SAVE.timesFinished),
    seconds: save.readUInt32LE(SH_SAVE.time) / SH_CHARACTER.one,
    difficulty: save.readInt32LE(SH_SAVE.difficulty) >> SH_SAVE.difficultyShift,
});

function readOnce(memory: GameMemory): ShRaw | null {
    const states = memory.read(at(SH_RAM.prevGameState), 8);
    const save = memory.read(at(SH_RAM.save), SH_SAVE.bytes);
    const work = memory.read(at(SH_RAM.sysWork), SH_WORK.bytesRead);
    const sysFlags = memory.read(at(SH_RAM.sysFlags), 4);
    if (!states || !save || !work || !sysFlags) return null;
    return {
        prevGameState: states.readInt32LE(0),
        gameState: states.readInt32LE(SH_RAM.gameState - SH_RAM.prevGameState),
        sysState: work.readInt32LE(SH_WORK.sysState),
        sysFlags: sysFlags.readUInt32LE(0),
        ...readSave(save),
        rounds: work.readUInt8(SH_WORK.combat + SH_COMBAT.rounds),
        player: characterAt(work, SH_WORK.player),
        others: Array.from({ length: SH_WORK.otherCount }, (_, i) => characterAt(work, SH_WORK.others + i * SH_CHARACTER.bytes)),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readShRaw(memory: GameMemory): ShRaw | null {
    const tick = (): number | null => memory.read(at(SH_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
