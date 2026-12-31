import type { Bytes } from '@mabelguide/sdk';
import { SR_EVENT, SR_GATE_LIT, SR_SAVED } from './addresses.js';
import { SR_FOUND_BYTES } from './finds.js';

/* What the game's save tells, block by block: the same in memory and on a memory card. */
export interface SrKept {
    /** One bit for each thing placed in the world: it is gone for good. */
    readonly found: readonly number[];
    /** The levels something has happened in. A new game lists some with nothing in them, so a level counts by its values. */
    readonly marked: readonly number[];
    /** The levels whose first event is on: in one with a warp gate, the gate is lit. */
    readonly lit: readonly number[];
}

/** The number and the five values of an event's block; null for a block of another kind. */
function eventAt(save: Bytes, at: number): { number: number; values: number[] } | null {
    const kind = save.readUInt8(at + SR_SAVED.kind);
    const five = Array.from({ length: SR_EVENT.values }, (_, i) => i);
    if (kind === SR_EVENT.small) return { number: save.readUInt8(at + SR_EVENT.number), values: five.map(i => save.readUInt8(at + SR_EVENT.smallValues + i)) };
    if (kind === SR_EVENT.wide) return { number: save.readInt16LE(at + SR_EVENT.number), values: five.map(i => save.readInt16LE(at + SR_EVENT.wideValues + 2 * i)) };
    return null;
}

/** Null when a block has no length or runs over the end, or the marks of what is gone aren't there. */
export function srKeptIn(save: Bytes): SrKept | null {
    const [marked, lit] = [new Set<number>(), new Set<number>()];
    let found: number[] | null = null;
    for (let at = 0; at + SR_SAVED.marks <= save.length; ) {
        const bytes = save.readUInt8(at + SR_SAVED.words) * 4;
        if (bytes === 0 || at + bytes > save.length) return null;
        if (save.readUInt8(at + SR_SAVED.kind) === SR_SAVED.gone) {
            if (bytes < SR_SAVED.marks + SR_FOUND_BYTES) return null;
            const marks = at + SR_SAVED.marks;
            found = Array.from({ length: SR_FOUND_BYTES }, (_, i) => save.readUInt8(marks + i));
        }
        const event = eventAt(save, at);
        if (event?.values.some(value => value !== 0)) {
            const level = save.readInt16LE(at + SR_EVENT.level);
            marked.add(level);
            if (event.number === SR_GATE_LIT.event && event.values[0] === SR_GATE_LIT.value) lit.add(level);
        }
        at += bytes;
    }
    return found && { found, marked: [...marked], lit: [...lit] };
}
