/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import type { SpyroFormat } from './formats.js';
import { spyroSections, spyroView } from './level-file.js';

/*
 * What stands in a level as it starts: one record each, in the order the game numbers them, and it is that number the game
 * marks a thing as taken by.
 */
const [WORD, RECORD_BYTES, MOST] = [4, 0x58, 512];
const RECORD = { state: 0, x: 12, y: 16, z: 20, type: 0x36, kept: 0x3b, worth: 0x50, drops: 0x53, moves: 0x3c, frame: 0x3e, drawnBy: 0x4b, tint: 0x4f } as const;
/** Drawn by the routine for what shines, and not by the plain one. */
const IN_THE_LIGHT = 0x80;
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
    /** How it stands as the level starts: which of its shape's moves, and how far into it. */
    readonly moves: number;
    readonly frame: number;
    /** In the first game, how its armour shines: 0 not at all, 1 with a band of light round it, more with a dome of it from above. */
    readonly shines: number;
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
            moves: view.getUint8(at + RECORD.moves),
            frame: view.getUint8(at + RECORD.frame),
            shines: view.getUint8(at + RECORD.drawnBy) & IN_THE_LIGHT ? view.getUint8(at + RECORD.tint) : 0,
            told: state,
            word: i => view.getInt32(state + WORD * i, true),
        };
    });
    return { start: { x: view.getInt32(0, true), y: view.getInt32(WORD, true), z: view.getInt32(2 * WORD, true) }, things };
}
