import { guard, type Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { re3MarksIn } from '../resident-evil-3/flag-sets.js';
import { RE1_BUILD, RE1_PLAYER, RE1_RAM, RE1_SAVED, RE1_TITLE_STEPS, RE1_WHO } from './addresses.js';

export interface Re1Slot {
    readonly id: number;
    readonly count: number;
}

export interface Re1Raw {
    readonly system: number;
    readonly status: number;
    /** Whether the title's own program is in memory: the last game's values are left standing beside it. */
    readonly isTitle: boolean;
    /** Whether the player's own slot is in use at all. */
    readonly isInUse: boolean;
    /** From 0, in one game's own numbering, and the room there. */
    readonly stage: number;
    readonly room: number;
    readonly who: number;
    /** In the room's own units. */
    readonly x: number;
    readonly z: number;
    /** 4096 to a turn. */
    readonly facing: number;
    readonly life: number;
    readonly most: number;
    readonly condition: number;
    readonly bag: readonly Re1Slot[];
    readonly box: readonly Re1Slot[];
    /** The marks that are set, by the numbers the scripts have for them. */
    readonly been: readonly number[];
    readonly locks: readonly number[];
    /** The things that are still where they were. */
    readonly left: readonly number[];
    readonly story: readonly number[];
}

const at = (guest: number): bigint => BigInt(guest >>> 0);
const WORD_BITS = 32;

function slotsIn(saved: Bytes, { at: first, slots }: { readonly at: number; readonly slots: number }): Re1Slot[] {
    return Array.from({ length: slots }, (_, i) => ({ id: saved.readUInt8(first + 2 * i), count: saved.readUInt8(first + 2 * i + 1) }));
}

function readOnce(memory: GameMemory): Re1Raw | null {
    const words = memory.read(at(RE1_RAM.system), 8);
    const player = memory.read(at(RE1_RAM.player), RE1_PLAYER.bytes);
    const saved = memory.read(at(RE1_RAM.saved), RE1_SAVED.bytes);
    const program = memory.read(at(RE1_RAM.titleProgram), 12);
    if (!words || !player || !saved || !program) return null;
    const { marks } = RE1_SAVED;
    const who = player.readUInt8(RE1_PLAYER.who);
    const rowOf = ({ at: first, bits }: { readonly at: number; readonly bits: number }): number[] => re3MarksIn(saved, first, bits / WORD_BITS);
    return {
        system: words.readUInt32LE(0),
        status: words.readUInt32LE(4),
        isTitle: RE1_TITLE_STEPS.every(([offset, step]) => program.readUInt32LE(offset) === step),
        isInUse: player.readUInt8(RE1_PLAYER.inUse) !== 0,
        stage: saved.readUInt8(RE1_SAVED.stage),
        room: saved.readUInt8(RE1_SAVED.room),
        who,
        x: player.readInt32LE(RE1_PLAYER.x),
        z: player.readInt32LE(RE1_PLAYER.z),
        facing: player.readInt16LE(RE1_PLAYER.facing),
        life: player.readInt16LE(RE1_PLAYER.life),
        most: player.readUInt8(RE1_PLAYER.most),
        condition: player.readUInt8(RE1_PLAYER.condition),
        bag: slotsIn(saved, (who & RE1_WHO.bits) === RE1_WHO.jill ? RE1_SAVED.jillsBag : RE1_SAVED.bag),
        box: slotsIn(saved, RE1_SAVED.box),
        been: rowOf(marks.been),
        locks: rowOf(marks.locks),
        left: rowOf(marks.left),
        story: rowOf(marks.story),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readRe1Raw(memory: GameMemory): Re1Raw | null {
    guard(memory.buildId === RE1_BUILD, `not a build of Resident Evil that has been read: ${memory.buildId ?? 'no build id'}`);
    const tick = (): number | null => memory.read(at(RE1_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
