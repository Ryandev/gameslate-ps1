/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import type { SpyroFormat } from './formats.js';
import { spyroSections, spyroView } from './level-file.js';

/*
 * What stands in a level as it starts: one record each, in the order the game numbers them, and it is that number the game
 * marks a thing as taken by.
 */
const [WORD, RECORD_BYTES, MOST] = [4, 0x58, 512];
const RECORD = { state: 0, x: 12, y: 16, z: 20, type: 0x36, kept: 0x3b, worth: 0x50, drops: 0x53 } as const;
export interface SpyroThing {
    readonly index: number;
    readonly type: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The type of what it leaves behind. */
    readonly drops: number;
    /** In the later games, whether the game remembers for good that it is taken, and what a gem is worth. */
    readonly kept: number;
    readonly worth: number;
    /** Where in the file what it says of it further begins. */
    readonly told: number;
    /** A word of what the level's file says of it further. */
    readonly word: (index: number) => number;
}
export interface SpyroStart {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export function spyroThings(file: Uint8Array, { things: { head, section: which } }: Pick<SpyroFormat, 'things'>): { readonly start: SpyroStart; readonly things: SpyroThing[] } {
    const view = spyroView(file);
    const section = spyroSections(file, head, which + 1)[which] ?? 0;
    const count = view.getUint32(section + WORD, true);
    guard(count < MOST && 2 * WORD + count * RECORD_BYTES <= view.getUint32(section, true), () => `a level of ${count} things doesn't fit its section`);
    const things = Array.from({ length: count }, (_, index): SpyroThing => {
        const at = section + 2 * WORD + index * RECORD_BYTES;
        const state = view.getUint32(at + RECORD.state, true);
        return {
            index,
            type: view.getInt16(at + RECORD.type, true),
            x: view.getInt32(at + RECORD.x, true),
            y: view.getInt32(at + RECORD.y, true),
            z: view.getInt32(at + RECORD.z, true),
            drops: view.getUint8(at + RECORD.drops),
            kept: view.getUint8(at + RECORD.kept),
            worth: view.getUint8(at + RECORD.worth),
            told: state,
            word: i => view.getInt32(state + WORD * i, true),
        };
    });
    return { start: { x: view.getInt32(0, true), y: view.getInt32(WORD, true), z: view.getInt32(2 * WORD, true) }, things };
}
