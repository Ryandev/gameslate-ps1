import { guard, guardNotNull, type Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { RE2_BUILDS, RE2_OTHERS, RE2_PLAYER, RE2_RAM, RE2_SAVE, RE2_SLOT, type Re2Build } from './addresses.js';

export interface Re2Slot {
    readonly id: number;
    readonly count: number;
}

export interface Re2Raw {
    /** Whose disc is in. */
    readonly disc: Re2Build['character'];
    /** Claire, or Sherry in her story: the map asks by whom it is read. */
    readonly isClaires: boolean;
    /** Ada or Sherry is played for a while: the bag and the health are theirs, not the story's own character's. */
    readonly isOtherPlayed: boolean;
    readonly system: number;
    readonly status: number;
    /** 0 to 6: the first figure of a room's number, less one. */
    readonly stage: number;
    readonly room: number;
    /** The room they came from and the camera this one opened on, by which the game tells some of its pages. */
    readonly cameFrom: number;
    readonly entry: number;
    /** How high up they stand. */
    readonly level: number;
    readonly x: number;
    readonly z: number;
    readonly facing: number;
    readonly life: number;
    readonly maxLife: number;
    readonly isPoisoned: boolean;
    readonly bag: readonly Re2Slot[];
    readonly box: readonly Re2Slot[];
    readonly pickups: readonly number[];
    readonly latePickups: readonly number[];
    readonly floorsSeen: readonly number[];
    readonly roomsSeen: readonly number[];
    readonly floorMaps: readonly number[];
    readonly changes: readonly number[];
    readonly story: readonly number[];
    readonly scenes: readonly number[];
    readonly doorsUnlocked: readonly number[];
}

export const re2BuildOf = (buildId: string | null): Re2Build | undefined => RE2_BUILDS.find(b => b.id === buildId);

const at = (guest: number): bigint => BigInt(guest >>> 0);

/** The things in a row of slots. A wide one lies in two and is counted once. */
function slotsIn(save: Bytes, { at: first, slots }: { readonly at: number; readonly slots: number }): Re2Slot[] {
    return Array.from({ length: slots }, (_, i) => first - RE2_SAVE.first + i * RE2_SLOT.bytes)
        .filter(slot => save.readUInt8(slot + RE2_SLOT.id) !== 0 && save.readUInt8(slot + RE2_SLOT.size) !== RE2_SLOT.secondHalf)
        .map(slot => ({ id: save.readUInt8(slot + RE2_SLOT.id), count: save.readUInt8(slot + RE2_SLOT.count) }));
}

const BITS_IN_BYTE = 8;
const BITS_IN_WORD = 32;

/** Whether mark `mark` is set in the game's words, which count from the top bit down. */
function isMarkSet(save: Bytes, first: number, mark: number): boolean {
    const word = save.readUInt32LE(first - RE2_SAVE.first + 4 * Math.floor(mark / BITS_IN_WORD));
    return ((word >>> (BITS_IN_WORD - 1 - (mark % BITS_IN_WORD))) & 1) === 1;
}

/** The game's marks as a flag set has them: mark n is bit n % 8 of byte n / 8. */
function marksIn(save: Bytes, { at: first, words }: { readonly at: number; readonly words: number }): number[] {
    return Array.from({ length: words * 4 }, (_, byte) =>
        Array.from({ length: BITS_IN_BYTE }, (_unused, bit) => (isMarkSet(save, first, byte * BITS_IN_BYTE + bit) ? 1 << bit : 0)).reduce((a, b) => a | b, 0),
    );
}

export function isMarked(marks: readonly number[], mark: number): boolean {
    const byte = marks[mark >> 3];
    guardNotNull(byte, 'a mark past the end of its set');
    return ((byte >> (mark & 7)) & 1) === 1;
}

function readOnce(memory: GameMemory, { dataBelow, character }: Re2Build): Re2Raw | null {
    const system = memory.read(at(RE2_RAM.system - dataBelow), 4);
    const status = memory.read(at(RE2_RAM.status - dataBelow), 4);
    const player = memory.read(at(RE2_RAM.player - dataBelow), RE2_PLAYER.bytes);
    const save = memory.read(at(RE2_RAM.save + RE2_SAVE.first - dataBelow), RE2_SAVE.end - RE2_SAVE.first);
    if (!system || !status || !player || !save) return null;
    return {
        disc: character,
        isClaires: (player.readUInt8(RE2_PLAYER.who) & 1) === 1,
        isOtherPlayed: RE2_OTHERS.includes(player.readUInt8(RE2_PLAYER.who)),
        system: system.readUInt32LE(0),
        status: status.readUInt32LE(0),
        stage: save.readInt16LE(RE2_SAVE.stage - RE2_SAVE.first),
        room: save.readInt16LE(RE2_SAVE.room - RE2_SAVE.first),
        cameFrom: save.readInt16LE(RE2_SAVE.cameFrom - RE2_SAVE.first),
        entry: save.readUInt8(RE2_SAVE.entry - RE2_SAVE.first),
        level: player.readUInt8(RE2_PLAYER.level),
        x: player.readInt32LE(RE2_PLAYER.x),
        z: player.readInt32LE(RE2_PLAYER.z),
        facing: player.readInt16LE(RE2_PLAYER.facing),
        life: player.readInt16LE(RE2_PLAYER.life),
        maxLife: player.readInt16LE(RE2_PLAYER.maxLife),
        isPoisoned: player.readUInt16LE(RE2_PLAYER.poison) !== 0,
        bag: slotsIn(save, RE2_SAVE.bag),
        box: slotsIn(save, RE2_SAVE.box),
        pickups: marksIn(save, RE2_SAVE.pickups),
        latePickups: marksIn(save, RE2_SAVE.latePickups),
        floorsSeen: marksIn(save, RE2_SAVE.floorsSeen),
        roomsSeen: marksIn(save, RE2_SAVE.roomsSeen),
        floorMaps: marksIn(save, RE2_SAVE.floorMaps),
        changes: marksIn(save, RE2_SAVE.changes),
        story: marksIn(save, RE2_SAVE.story),
        scenes: marksIn(save, RE2_SAVE.scenes),
        doorsUnlocked: marksIn(save, RE2_SAVE.doorsUnlocked),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readRe2Raw(memory: GameMemory): Re2Raw | null {
    const build = re2BuildOf(memory.buildId);
    guard(build !== undefined, `not a build of Resident Evil 2 that has been read: ${memory.buildId ?? 'no build id'}`);
    const tick = (): number | null => memory.read(at(build.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory, build))?.value ?? null;
}
