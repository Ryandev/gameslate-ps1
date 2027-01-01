import { FF8_SAVE } from './addresses.js';
import { ff8CanReach, FF8_BITS, FF8_PUSHES } from './script-ways.js';
import { OP, type Ff8Instruction } from './script.js';
import { POPS } from './story-walk.fixtures.js';

/** Past this the variables are the field's own. */
const SAVED = 1024;
const OR = 13;
/** The lines that set a bit: "what it was, and this bit". */
export const ff8LinesThatSet = (code: readonly Ff8Instruction[], variable: number, bit: number): number[] =>
    code.flatMap(({ op, value }, i) => {
        const [put, how] = [code[i - 2], code[i - 1]];
        const isJoined = how?.op === OP.calculate && how.value === OR && put?.op === OP.push && (put.value & bit) !== 0;
        return POPS.includes(op) && value === variable && (isJoined || (how?.op === OP.push && (how.value & bit) !== 0)) ? [i] : [];
    });

/** What shuts the way to a line at this count of the story: "477 & 4" where that one bit has to be set, "478" where it only mustn't be nothing. Its own mark isn't set yet. */
export function ff8AskedFirst(code: readonly Ff8Instruction[], target: number, story: number, own: { readonly variable: number; readonly bit: number }): string[] {
    const read = [...new Set(code.slice(0, target).flatMap(({ op, value }) => (FF8_PUSHES.has(op) && value < SAVED && value !== FF8_SAVE.story ? [value] : [])))];
    return read.flatMap(variable => {
        const all = variable === own.variable ? 0xff - own.bit : 0xff;
        const shuts = (value: number): boolean => !ff8CanReach(code, target, new Map([[FF8_SAVE.story, story], [variable, value]]));
        const bits = FF8_BITS.filter(bit => (all & bit) !== 0 && shuts(all - bit) && !shuts(all)).map(bit => `${variable} & ${bit}`);
        return bits.length > 0 ? bits : shuts(0) ? [`${variable}`] : [];
    });
}

/** Side quests whose need no script of the quest's own says: it asks for somebody in the party, a card or a thing held, which isn't in the save's marks. Ours are from the guides' pages. */
export const FF8_NEEDS_BY_GUIDES_ALONE: readonly string[] = [
    'diablos', 'doomtrain', 'eden', 'card_siren', 'card_rinoa', 'card_gilgamesh', 'card_chicobo', 'card_kiros', 'card_irvine', 'card_chubby', 'card_doomtrain', 'card_phoenix', 'card_pupu',
    'combat_3', 'combat_5', 'occult_2', 'winhill_vase', 'omega_weapon',
];
