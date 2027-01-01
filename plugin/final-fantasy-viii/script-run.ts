import { guard } from '@mabelguide/sdk';
import { OP, type Ff8Instruction, type Ff8Thing } from './script.js';

/*
 * Runs one script on its own, with nothing done in the game yet: every variable it asks for is 0 unless
 * it was told otherwise. Enough to know how a field opens and what a script asks the game to do.
 */
/** A script that waits in a loop is left there. */
const MOST_STEPS = 4000;
const SHIFT = 31;

type Calculation = (a: number, b: number) => number;
const CALCULATIONS: readonly Calculation[] = [
    (a, b) => a + b, (a, b) => a - b, (a, b) => Math.imul(a, b), (a, b) => (b === 0 ? 0 : Math.trunc(a / b)), (a, b) => (b === 0 ? 0 : a % b),
    (_, b) => 0 - b, (a, b) => Number(a === b), (a, b) => Number(a > b), (a, b) => Number(a >= b), (a, b) => Number(a < b), (a, b) => Number(a <= b), (a, b) => Number(a !== b),
    (a, b) => a & b, (a, b) => a | b, (a, b) => a ^ b, (_, b) => ~b, (a, b) => a >> (b & SHIFT), (a, b) => a << (b & SHIFT),
];
/** The two that take one value. */
const TAKES_ONE: ReadonlySet<number> = new Set([5, 15]);
const PUSHES_VARIABLE: ReadonlySet<number> = new Set([OP.pushByte, OP.pushWord, OP.pushLong, OP.pushSignedByte, OP.pushSignedWord, OP.pushSignedLong]);
const POPS_VARIABLE: ReadonlySet<number> = new Set([OP.popByte, OP.popWord, OP.popLong]);

/** An instruction the script came to, with the values it had put down for it, the last one last. */
export interface Ff8Call extends Ff8Instruction {
    readonly stack: readonly number[];
}

/** What a script asks for, and what each variable holds after it. */
export function runFf8ScriptThrough(code: readonly Ff8Instruction[], variables: ReadonlyMap<number, number> = new Map()): { readonly calls: readonly Ff8Call[]; readonly held: ReadonlyMap<number, number> } {
    const calls: Ff8Call[] = [];
    const held = new Map(variables);
    const registers = new Map<number, number>();
    let stack: number[] = [];
    const pop = (): number => stack.pop() ?? 0;
    let at = 0;
    const step = ({ op, value }: Ff8Instruction): number => {
        if (op === OP.push) stack.push(value);
        else if (op === OP.calculate) {
            const calculate = CALCULATIONS[value];
            guard(calculate !== undefined, () => `a script asks for calculation ${value}`);
            const b = pop();
            stack.push(calculate(TAKES_ONE.has(value) ? 0 : pop(), b));
        } else if (op === OP.jump) return value;
        else if (op === OP.jumpUnless) return pop() === 0 ? value : 1;
        else if (PUSHES_VARIABLE.has(op)) stack.push(held.get(value) ?? 0);
        else if (POPS_VARIABLE.has(op)) held.set(value, pop());
        else if (op === OP.pushRegister) stack.push(registers.get(value) ?? 0);
        else if (op === OP.popRegister) registers.set(value, pop());
        else if (op === OP.pushActor) stack.push(value);
        else {
            calls.push({ op, value, stack });
            stack = [];
        }
        return 1;
    };
    for (let steps = 0; steps < MOST_STEPS; steps++) {
        const now = code[at];
        if (now === undefined || now.op === OP.end) break;
        at += step(now);
    }
    return { calls, held };
}
export const runFf8Script = (code: readonly Ff8Instruction[], variables?: ReadonlyMap<number, number>): readonly Ff8Call[] => runFf8ScriptThrough(code, variables).calls;

const OPENING_SCRIPTS = 2;
/** What a thing does as the field opens: its first script, then what it does by itself. */
export const ff8Opening = (thing: Ff8Thing, variables?: ReadonlyMap<number, number>): Ff8Call[] => thing.scripts.slice(0, OPENING_SCRIPTS).flatMap(code => runFf8Script(code, variables));

/** An instruction as it is written, with what was put down for it: null for what only the running game knows. */
export interface Ff8Told {
    readonly op: number;
    readonly value: number;
    readonly stack: readonly (number | null)[];
    /** The bit this sets in a variable, counted from the scripts' first one: "it is what it was, and this bit". */
    readonly marks?: number;
}

const OR = 13;
const isOneBit = (value: number): boolean => value > 0 && (value & (value - 1)) === 0;

/** Reads a script from its first line to its last, whichever way it would go when run. */
export function scanFf8Script(code: readonly Ff8Instruction[]): Ff8Told[] {
    const told: Ff8Told[] = [];
    let stack: (number | null)[] = [];
    const calculate = (value: number): void => {
        const b = stack.pop() ?? null;
        const a = TAKES_ONE.has(value) ? 0 : (stack.pop() ?? null);
        stack.push(a === null || b === null ? null : (CALCULATIONS[value]?.(a, b) ?? null));
    };
    code.forEach(({ op, value }, i) => {
        if (op === OP.push) stack.push(value);
        else if (op === OP.calculate) calculate(value);
        else if (PUSHES_VARIABLE.has(op) || op === OP.pushRegister || op === OP.pushActor) stack.push(null);
        else if (op === OP.jumpUnless) stack.pop();
        else if (op !== OP.jump) {
            const [from, bit, joined] = [code[i - 3], code[i - 2], code[i - 1]];
            const isMark = POPS_VARIABLE.has(op) && from !== undefined && PUSHES_VARIABLE.has(from.op) && from.value === value && bit?.op === OP.push && isOneBit(bit.value) && joined?.op === OP.calculate && joined.value === OR;
            told.push({ op, value, stack, ...(isMark ? { marks: 8 * value + Math.log2(bit.value) } : {}) });
            stack = [];
        }
    });
    return told;
}
