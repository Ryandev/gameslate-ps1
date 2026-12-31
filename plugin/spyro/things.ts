/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import { spyroSections, spyroView } from './level-file.js';

/*
 * What stands in a level as it starts: one record each, in the order the game numbers them, and it is that number the game
 * marks a thing as taken by.
 */
const [WORD, RECORD_BYTES] = [4, 0x58];
const RECORD = { state: 0, x: 12, y: 16, z: 20, type: 0x36, drops: 0x53 } as const;
/** Where he starts, then a few pictures, before the first section. */
const [START_WORDS, PICTURE_WORDS] = [4, 30];
/** Moving pictures and moving ground come first. */
const THINGS_SECTION = 7;

export interface SpyroThing {
    readonly index: number;
    readonly type: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The type of what it leaves behind. */
    readonly drops: number;
    /** A word of what the level's file says of it further. */
    readonly word: (index: number) => number;
}
export interface SpyroStart {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export function spyroThings(file: Uint8Array): { readonly start: SpyroStart; readonly things: SpyroThing[] } {
    const view = spyroView(file);
    const section = spyroSections(file, WORD * (START_WORDS + PICTURE_WORDS), THINGS_SECTION + 1)[THINGS_SECTION] ?? 0;
    const count = view.getUint32(section + WORD, true);
    guard(count < 256 && 2 * WORD + count * RECORD_BYTES <= view.getUint32(section, true), () => `a level of ${count} things doesn't fit its section`);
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
            word: i => view.getInt32(state + WORD * i, true),
        };
    });
    return { start: { x: view.getInt32(0, true), y: view.getInt32(WORD, true), z: view.getInt32(2 * WORD, true) }, things };
}
