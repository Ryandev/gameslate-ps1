import { guard } from '@mabelguide/sdk';
import { OP, type Ff8Instruction } from './script.js';

/* Walks every way a script can go, for what it does to the story's count: a question about the count is answered by the count, any other one goes both ways. */
export const POPS: readonly number[] = [OP.popByte, OP.popWord, OP.popLong];
const PUSHES: readonly number[] = [OP.pushByte, OP.pushWord, OP.pushLong, OP.pushSignedByte, OP.pushSignedWord, OP.pushSignedLong];
const [LAST_CALCULATION_OP, MOST_PLACES] = [0x13, 60_000];
const TWO: Readonly<Record<number, (a: number, b: number) => number>> = {
    0: (a, b) => a + b, 1: (a, b) => a - b, 6: (a, b) => Number(a === b), 7: (a, b) => Number(a > b), 8: (a, b) => Number(a >= b), 9: (a, b) => Number(a < b), 10: (a, b) => Number(a <= b), 11: (a, b) => Number(a !== b), 12: (a, b) => a & b, 13: (a, b) => a | b,
};
const TAKES_ONE: readonly number[] = [5, 15];

interface Place {
    readonly at: number;
    readonly count: number;
    readonly stack: readonly (number | null)[];
    /** It has put the count itself: before that the count is only a guess of ours. */
    readonly hasPut: boolean;
}
export interface Ff8CountBack {
    readonly from: number;
    readonly to: number;
}

function calculated(stack: readonly (number | null)[], value: number): (number | null)[] {
    if (TAKES_ONE.includes(value)) return [...stack.slice(0, -1), null];
    const [a = null, b = null] = stack.slice(-2);
    return [...stack.slice(0, -2), a === null || b === null ? null : (TWO[value]?.(a, b) ?? null)];
}

/** Each time a script, begun with the count at `begun`, puts it lower than it has put it before. */
export function ff8CountsAfter(code: readonly Ff8Instruction[], variable: number, begun: number): Ff8CountBack[] {
    const back: Ff8CountBack[] = [];
    const seen = new Set<string>();
    const todo: Place[] = [{ at: 0, count: begun, stack: [], hasPut: false }];
    for (let place = todo.pop(); place !== undefined; place = todo.pop()) {
        const { at, count, stack, hasPut } = place;
        const now = code[at];
        const key = `${at}:${count}:${hasPut}:${stack.join()}`;
        if (now === undefined || now.op === OP.end || seen.has(key)) continue;
        guard(seen.size < MOST_PLACES, 'a script with more ways through it than are followed');
        seen.add(key);
        const { op, value } = now;
        const go = (by: number, change: Partial<Place> = {}): void => { todo.push({ ...place, at: at + by, ...change }); };
        if (op === OP.push) go(1, { stack: [...stack, value] });
        else if (PUSHES.includes(op)) go(1, { stack: [...stack, value === variable ? count : null] });
        else if (op === OP.pushRegister || op === OP.pushActor) go(1, { stack: [...stack, null] });
        else if (op === OP.calculate) go(1, { stack: calculated(stack, value) });
        else if (op === OP.jump) go(value);
        else if (op === OP.jumpUnless) {
            const asked = stack.at(-1) ?? null;
            const rest = { stack: stack.slice(0, -1) };
            if (asked !== 0) go(1, rest);
            if (asked === null || asked === 0) go(value, rest);
        } else if (POPS.includes(op) && value === variable) {
            const put = stack.at(-1) ?? null;
            if (put !== null && hasPut && put < count) back.push({ from: count, to: put });
            go(1, { stack: [], ...(put === null ? {} : { count: put, hasPut: true }) });
        } else go(1, { stack: op > LAST_CALCULATION_OP || POPS.includes(op) ? [] : stack });
    }
    return back;
}
