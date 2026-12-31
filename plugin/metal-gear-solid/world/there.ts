import type { Condition } from '@mabelguide/sdk';
import { MGS_KEPT } from '../addresses.js';
import { MGS_ITEMS, MGS_USED_UP, MGS_WEAPONS, mgsItemId } from '../items.js';
import { MGS_FLAG_SETS, MGS_STORY, MGS_STORY_AT } from '../marks.js';
import type { MgsValue } from './script.js';
import type { MgsTest } from './walk.js';

/*
 * The tests a script makes before it puts a thing down, as a condition on the state: when the thing may be there. What
 * the reader can't tell (is this spot on the screen?) counts as "it may", so a pin is left out only when the game would.
 */
export type MgsMaybe = Condition | boolean;

/** The signs of a script's sums, by number. */
const SIGN = { minus: 1, not: 2, equal: 9, unlike: 10, under: 11, upTo: 12, over: 13, atLeast: 14, or: 18, and: 19, set: 20 } as const;
const ALONE: readonly number[] = [SIGN.minus, SIGN.not, 3];
type Sum = MgsValue | { readonly kind: 'pair'; readonly sign: number; readonly a: Sum; readonly b: Sum };

/** The set and the bit a routine leaves its answer in: is what was taken here back yet? */
const IS_BACK = 0x14040001;
const LEFT_COUNT = 0x12000000;
const SHARED = 0x800000;
const KIND = { short: 1, byte: 2, bit: 4 } as const;
/** Two bytes are told apart by their value one by one, up to here. */
const FEW = 16;

/** A sum as the script has it, last sign first, as a tree. A sign with one side has a 0 put before it. */
export function mgsSum(value: MgsValue): Sum {
    if (value.kind !== 'sum') return value;
    const stack: Sum[] = [];
    for (const part of value.parts) {
        if (part.kind !== 'sign') { stack.push(mgsSum(part)); continue; }
        const [b, a] = [stack.pop(), stack.pop()];
        if (!b || !a) return value;
        stack.push(part.sign === SIGN.minus && b.kind === 'number' ? { kind: 'number', value: -b.value } : { kind: 'pair', sign: part.sign, a, b });
    }
    return stack[0] ?? value;
}

const key = (one: MgsMaybe): string => JSON.stringify(one);
function joined(list: readonly MgsMaybe[], kind: 'all' | 'any'): MgsMaybe {
    const [ends, skips] = [kind === 'any', kind === 'all'];
    const parts = new Map<string, Condition>();
    for (const one of list) {
        if (one === ends) return ends;
        if (typeof one === 'boolean') continue;
        const inner = kind === 'all' && 'all' in one ? one.all : kind === 'any' && 'any' in one ? one.any : [one];
        for (const part of inner) parts.set(key(part), part);
    }
    const [first, ...more] = [...parts.values()];
    if (!first) return skips;
    if (more.length === 0) return first;
    return kind === 'all' ? { all: [first, ...more] } : { any: [first, ...more] };
}
export const mgsAll = (list: readonly MgsMaybe[]): MgsMaybe => joined(list, 'all');
export const mgsAny = (list: readonly MgsMaybe[]): MgsMaybe => joined(list, 'any');
export const mgsNot = (one: MgsMaybe): MgsMaybe => (typeof one === 'boolean' ? !one : 'not' in one ? one.not : { not: one });

const offsetOf = (code: number): number => code & 0xffff;
const bitIn = (set: string, at: number): Condition => ({ bit: { set, index: at >> 3, mask: 1 << (at & 7) } });
/** The mark a pin is ticked by: a bit of the list, or a byte that is over again after some time. */
export function mgsMark(code: number, isThree: boolean): Condition {
    if (((code >>> 24) & 0xf) === KIND.bit) return { bit: { set: MGS_FLAG_SETS.marks, index: offsetOf(code), mask: 1 << ((code >>> 16) & 0xf) } };
    return bitIn(isThree ? MGS_FLAG_SETS.goneThree : MGS_FLAG_SETS.gone, offsetOf(code));
}

/** `sign` asked of a whole number, as "from a up to b". */
function rangeOf(sign: number, n: number): readonly [from: number, to: number] | undefined {
    switch (sign) {
        case SIGN.equal: return [n, n];
        case SIGN.under: return [-Infinity, n - 1];
        case SIGN.upTo: return [-Infinity, n];
        case SIGN.over: return [n + 1, Infinity];
        case SIGN.atLeast: return [n, Infinity];
        default: return undefined;
    }
}

type Ask = (from: number, to: number) => MgsMaybe | undefined;

const has = (index: number): Ask => (from, to) => {
    const name = index >= MGS_KEPT.items ? MGS_ITEMS[index - MGS_KEPT.items] : MGS_WEAPONS[index - MGS_KEPT.weapons];
    /* those are 0 with none left and with none ever found, and how many are left changes what is put there next */
    if (name === undefined || MGS_USED_UP.includes(name)) return undefined;
    if (to === -1) return { not: { has: mgsItemId(name) } };
    return from === 0 && to === Infinity ? { has: mgsItemId(name) } : undefined;
};
const DIFFICULTY = ['easy', 'normal', 'hard', 'extreme'];
const difficulty: Ask = (from, to) => (from === to && DIFFICULTY[from] !== undefined ? { difficulty: DIFFICULTY[from] } : undefined);
const card: Ask = (from, to) => ({ counter: 'card', ...(from > -Infinity ? { gte: from } : {}), ...(to < Infinity ? { lte: to } : {}) });
const marked = (code: number): Ask => (from, to) => {
    const eq = (index: number, value: number): Condition => ({ byte: { set: MGS_FLAG_SETS.marks, index, eq: value } });
    const at = offsetOf(code);
    const low = Math.max(0, from);
    if (((code >>> 24) & 0xf) === KIND.byte) return low === to ? eq(at, to) : undefined;
    if (to === Infinity) return low > FEW ? undefined : mgsNot(mgsAll([eq(at + 1, 0), mgsAny(Array.from({ length: low }, (_, i) => eq(at, i)))]));
    return to - low > FEW || to < 0 ? undefined : mgsAll([eq(at + 1, 0), mgsAny(Array.from({ length: to - low + 1 }, (_, i) => eq(at, low + i)))]);
};

function askOf(code: number, story: number): Ask | undefined {
    const [kind, at] = [(code >>> 24) & 0xf, offsetOf(code)];
    if ((code & 0xf00000) === SHARED) {
        const index = at / 2;
        if (index === MGS_KEPT.difficulty) return difficulty;
        if (index === MGS_KEPT.items + MGS_ITEMS.indexOf('ID card')) return card;
        return (index >= MGS_KEPT.weapons && index < MGS_KEPT.weaponsMax) || (index >= MGS_KEPT.items && index < MGS_KEPT.itemsMax) ? has(index) : undefined;
    }
    if (at === MGS_STORY_AT) return (from, to) => story >= from && story <= to;
    return kind === KIND.short || kind === KIND.byte ? marked(code) : undefined;
}

interface Asked {
    readonly story: number;
    /** What the thing itself marks as it is taken. */
    readonly own: Condition | undefined;
}

/** `(count - taken + 256) % 256 >= 3`: the count of comings and goings since it was taken. */
function takenIn(sum: Sum): number | undefined {
    if (sum.kind === 'pair') return takenIn(sum.a) ?? takenIn(sum.b);
    return sum.kind === 'kept' && ((sum.code >>> 24) & 0xf) === KIND.byte && sum.code !== LEFT_COUNT ? sum.code : undefined;
}

function compared(sign: number, a: Sum, b: Sum, { story }: Asked): MgsMaybe | undefined {
    if (a.kind === 'number' && b.kind === 'kept') {
        const turned = new Map<number, number>([[SIGN.under, SIGN.over], [SIGN.over, SIGN.under], [SIGN.upTo, SIGN.atLeast], [SIGN.atLeast, SIGN.upTo]]).get(sign) ?? sign;
        return compared(turned, b, a, { story, own: undefined });
    }
    if (b.kind !== 'number') return undefined;
    if (a.kind === 'pair') {
        const taken = sign === SIGN.atLeast ? takenIn(a) : undefined;
        return taken === undefined ? undefined : mgsNot(mgsMark(taken, true));
    }
    if (a.kind !== 'kept') return undefined;
    if (((a.code >>> 24) & 0xf) === KIND.bit) {
        return sign === SIGN.equal || sign === SIGN.unlike ? isSet(a.code, (b.value !== 0) === (sign === SIGN.equal), undefined) : undefined;
    }
    const range = rangeOf(sign === SIGN.unlike ? SIGN.equal : sign, b.value);
    const answer = range && askOf(a.code, story)?.(range[0], range[1]);
    return answer === undefined || sign !== SIGN.unlike ? answer : mgsNot(answer);
}

function isSet(code: number, wanted: boolean, own: Condition | undefined): MgsMaybe | undefined {
    if (code === IS_BACK) return own && (wanted ? mgsNot(own) : own);
    const mark = mgsMark(code, false);
    return wanted ? mark : mgsNot(mark);
}

/** Whether the sum may come out as asked: `true` where nobody can say. */
function maybe(sum: Sum, is: boolean, asked: Asked): MgsMaybe {
    if (sum.kind === 'kept' && ((sum.code >>> 24) & 0xf) === KIND.bit) return isSet(sum.code, is, asked.own) ?? true;
    if (sum.kind !== 'pair') return true;
    const { sign, a, b } = sum;
    if (sign === SIGN.not) return maybe(b, !is, asked);
    if (ALONE.includes(sign)) return true;
    if (sign === SIGN.and || sign === SIGN.or) return ((sign === SIGN.and) === is ? mgsAll : mgsAny)([maybe(a, is, asked), maybe(b, is, asked)]);
    const answer = compared(sign, a, b, asked);
    return answer === undefined ? true : is ? answer : mgsNot(answer);
}

/** Past the last number any script gives the story. */
const STORY_END = 320;

/** When a thing that a script puts down under these tests may be there. */
export function mgsThere(tests: readonly MgsTest[], own?: Condition): MgsMaybe {
    const asked = tests.map(({ test, is }) => ({ sum: mgsSum(test), is }));
    const runs: { readonly from: number; to: number; readonly when: MgsMaybe }[] = [];
    for (let story = 0; story <= STORY_END; story++) {
        const when = mgsAll(asked.map(({ sum, is }) => maybe(sum, is, { story, own })));
        const last = runs[runs.length - 1];
        if (last && key(last.when) === key(when)) last.to = story;
        else runs.push({ from: story, to: story, when });
    }
    const during = ({ from, to }: { from: number; to: number }): MgsMaybe =>
        from === 0 && to === STORY_END ? true : { counter: MGS_STORY, ...(from === 0 ? {} : { gte: from }), ...(to === STORY_END ? {} : { lte: to }) };
    return mgsAny(runs.map(run => mgsAll([during(run), run.when])));
}

/** What a step sets when it is run: `<code> <value> =`. */
export function mgsSetBy(value: MgsValue): { readonly code: number; readonly to: MgsValue | Sum } | undefined {
    const sum = mgsSum(value);
    return sum.kind === 'pair' && sum.sign === SIGN.set && sum.a.kind === 'kept' ? { code: sum.a.code, to: sum.b } : undefined;
}
/** The value that marks a thing as taken: 1 in a bit, the count of comings and goings in a byte. */
export const mgsIsMark = ({ code, to }: { readonly code: number; readonly to: MgsValue | Sum }): boolean =>
    ((code >>> 24) & 0xf) === KIND.bit ? to.kind === 'number' && to.value === 1 : to.kind === 'kept' && to.code === LEFT_COUNT;
