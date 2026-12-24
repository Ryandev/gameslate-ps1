/* Hand-written field scripts, for the ops Xenogears and Chrono Cross share and each game's own. */

/** A script's bytes; one that jumps within itself is written knowing where it starts. */
export type Script = readonly number[] | ((at: number) => readonly number[]);

export const u16 = (n: number): number[] => [n & 0xff, n >> 8];
export const END = [0x00];

export const scriptAt = (script: Script, at: number): readonly number[] =>
    typeof script === 'function' ? script(at) : script;

/** `0x02`: runs `when` if a word has any of `mask`, else `otherwise`; `when` ends its script. */
export const ifAnyBit =
    (word: number, mask: number, when: Script, otherwise: Script): Script =>
    at => {
        const [test, first] = [[0x02, ...u16(word), ...u16(mask), 0x49], scriptAt(when, at + 8)];
        const elseAt = at + 8 + first.length;
        return [...test, ...u16(elseAt), ...first, ...scriptAt(otherwise, elseAt)];
    };
