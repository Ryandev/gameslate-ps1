import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SR_FULL_TURN, SR_LEVEL, SR_MODE, SR_MOST_COILS, SR_MOST_PIECES, SR_PLANE, SR_PLAYER, SR_RAM, SR_RAZIEL, SR_SAVED, SR_TRACKER, SR_UNITS } from './addresses.js';
import { SR_FOUND_BYTES } from './finds.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface SrRaw {
    readonly mode: number;
    /** The level he is in, by the game's own number. */
    readonly level: number;
    readonly isSpectral: boolean;
    /** In the level's own frame: the game moves whole levels about, and that is taken off again. */
    readonly x: number;
    readonly y: number;
    readonly height: number;
    readonly turnDeg: number;
    readonly health: number;
    readonly coils: number;
    readonly pieces: number;
    readonly glyph: number;
    readonly glyphMost: number;
    readonly abilities: number;
    /** One bit for each thing placed in the world: it is gone for good. */
    readonly found: readonly number[];
}

const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const MODES: ReadonlySet<number> = new Set(Object.values(SR_MODE));
const read = (memory: GameMemory, address: number, bytes: number): Bytes | null => memory.read(BigInt(address >>> 0), bytes);
const pointerIn = (block: Bytes, at: number): number | null => {
    const word = block.readUInt32LE(at);
    return word >= RAM_START && word < RAM_END && word % 4 === 0 ? word : null;
};

/** How far the game has moved the level he is in; null when it isn't there, or a read fails. */
function movedOf(memory: GameMemory, level: number): readonly [number, number, number] | null {
    const units = read(memory, SR_RAM.units, SR_UNITS.count * SR_UNITS.bytes);
    if (units === null) return null;
    const at = Array.from({ length: SR_UNITS.count }, (_, i) => i * SR_UNITS.bytes).find(u => units.readInt16LE(u + SR_UNITS.used) === SR_UNITS.loaded && units.readInt32LE(u + SR_UNITS.id) === level);
    const file = at === undefined ? null : pointerIn(units, at + SR_UNITS.level);
    const head = file === null ? null : read(memory, file + SR_LEVEL.terrain, 4);
    const terrain = head && pointerIn(head, 0);
    const list = terrain === null ? null : read(memory, terrain + SR_LEVEL.trees, 4);
    const tree = list && pointerIn(list, 0);
    const moved = tree === null ? null : read(memory, tree + SR_LEVEL.moved, 6);
    return moved && [moved.readInt16LE(0), moved.readInt16LE(2), moved.readInt16LE(4)];
}

function razielOf(memory: GameMemory): Pick<SrRaw, 'health' | 'coils' | 'pieces' | 'glyph' | 'glyphMost' | 'abilities' | 'isSpectral'> | null {
    const block = read(memory, SR_RAM.raziel + SR_RAZIEL.from, SR_RAZIEL.bytes);
    if (block === null) return null;
    const [plane, coils, pieces] = [block.readInt32LE(SR_RAZIEL.plane), block.readInt16LE(SR_RAZIEL.coils), block.readInt16LE(SR_RAZIEL.pieces)];
    if ((plane !== SR_PLANE.material && plane !== SR_PLANE.spectral) || coils < 1 || coils > SR_MOST_COILS || pieces < 0 || pieces > SR_MOST_PIECES) return null;
    return {
        isSpectral: plane === SR_PLANE.spectral, coils, pieces,
        health: block.readInt32LE(SR_RAZIEL.health),
        glyph: block.readUInt16LE(SR_RAZIEL.glyph), glyphMost: block.readUInt16LE(SR_RAZIEL.glyphMost),
        abilities: block.readUInt32LE(SR_RAZIEL.abilities),
    };
}

/** The marks of what is gone, in the save the game keeps in memory; null when they aren't there, or a read fails. */
function foundIn(memory: GameMemory): number[] | null {
    const ends = read(memory, SR_RAM.saved, 8);
    const [start, end] = ends ? [pointerIn(ends, 0), pointerIn(ends, 4)] : [null, null];
    if (start === null || end === null || end <= start || end - start > SR_SAVED.most) return null;
    const save = read(memory, start, end - start);
    if (save === null) return null;
    for (let at = 0; at + SR_SAVED.marks <= save.length; ) {
        const bytes = save.readUInt8(at + SR_SAVED.words) * 4;
        if (bytes === 0) return null;
        const marks = at + SR_SAVED.marks;
        if (save.readUInt8(at + SR_SAVED.kind) === SR_SAVED.gone) return marks + SR_FOUND_BYTES <= save.length ? Array.from({ length: SR_FOUND_BYTES }, (_, i) => save.readUInt8(marks + i)) : null;
        at += bytes;
    }
    return null;
}

function readOnce(memory: GameMemory): SrRaw | null {
    const tracker = read(memory, SR_RAM.tracker, SR_TRACKER.bytes);
    if (tracker === null || !MODES.has(tracker.readInt16LE(SR_TRACKER.mode))) return null;
    const him = pointerIn(tracker, SR_TRACKER.player);
    const player = him === null ? null : read(memory, him, SR_PLAYER.bytes);
    if (player === null) return null;
    const level = player.readInt32LE(SR_PLAYER.unit);
    const [moved, raziel, found] = [movedOf(memory, level), razielOf(memory), foundIn(memory)];
    if (moved === null || raziel === null || found === null) return null;
    const along = (axis: 0 | 1 | 2): number => player.readInt16LE(SR_PLAYER.position + 2 * axis) - moved[axis];
    return { mode: tracker.readInt16LE(SR_TRACKER.mode), level, x: along(0), y: along(1), height: along(2), turnDeg: (player.readInt16LE(SR_PLAYER.turn) * 360) / SR_FULL_TURN, found, ...raziel };
}

/** One sample, whole, or null: the game's count of its pictures says whether it moved on while it was read. */
export function readSrRaw(memory: GameMemory): SrRaw | null {
    const tick = (): number | null => read(memory, SR_RAM.tracker + SR_TRACKER.frames, 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
