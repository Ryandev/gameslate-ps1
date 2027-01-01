import { OP, type Ff8Instruction } from './script.js';

/*
 * What the save must already say before a script can come to one of its own lines: read off the script itself. A way is
 * followed wherever it may go, both ways where it asks what only the running game knows.
 */
type Value = number | null;
const AND = 12;
const OR = 13;
const ONE_VALUE: ReadonlySet<number> = new Set([5, 15]);
const CALCULATIONS: Readonly<Record<number, (a: number, b: number) => number>> = {
    0: (a, b) => a + b, 1: (a, b) => a - b, 5: (_, b) => -b, 6: (a, b) => Number(a === b), 7: (a, b) => Number(a > b), 8: (a, b) => Number(a >= b),
    9: (a, b) => Number(a < b), 10: (a, b) => Number(a <= b), 11: (a, b) => Number(a !== b), [AND]: (a, b) => a & b, [OR]: (a, b) => a | b, 15: (_, b) => ~b,
};
/** What puts a variable down. */
export const FF8_PUSHES: ReadonlySet<number> = new Set([OP.pushByte, OP.pushWord, OP.pushLong, OP.pushSignedByte, OP.pushSignedWord, OP.pushSignedLong]);
const POPS: ReadonlySet<number> = new Set([OP.popByte, OP.popWord, OP.popLong]);
export const FF8_BITS = [1, 2, 4, 8, 16, 32, 64, 128] as const;
const ALL = 0xff;
const signed = (op: number, held: Value): Value => (op === OP.pushSignedByte && held !== null && held > ALL >> 1 ? held - ALL - 1 : held);

interface Way {
    readonly at: number;
    readonly stack: readonly Value[];
    readonly held: ReadonlyMap<number, Value>;
}
/** Whether a script can come to its line `target` when the save says this. */
export function ff8CanReach(code: readonly Ff8Instruction[], target: number, save: ReadonlyMap<number, number>): boolean {
    const ways: Way[] = [{ at: 0, stack: [], held: save }];
    const been = new Set<string>();
    for (let way = ways.pop(); way !== undefined; way = ways.pop()) {
        const { at, held } = way;
        if (at === target) return true;
        const now = code[at];
        const key = JSON.stringify([at, way.stack, [...held]]);
        if (now === undefined || now.op === OP.end || been.has(key)) continue;
        been.add(key);
        const [stack, { op, value }] = [[...way.stack], now];
        const on = (by = 1, rest: readonly Value[] = stack, said = held): void => { ways.push({ at: at + by, stack: rest, held: said }); };
        if (op === OP.push) on(1, [...stack, value]);
        else if (FF8_PUSHES.has(op)) on(1, [...stack, signed(op, held.get(value) ?? null)]);
        else if (op === OP.pushRegister || op === OP.pushActor) on(1, [...stack, null]);
        else if (op === OP.calculate) {
            const b = stack.pop() ?? null;
            const a = ONE_VALUE.has(value) ? 0 : (stack.pop() ?? null);
            on(1, [...stack, a === null || b === null ? null : (CALCULATIONS[value]?.(a, b) ?? null)]);
        } else if (POPS.has(op)) {
            const put = stack.pop() ?? null;
            on(1, [], held.has(value) ? new Map([...held, [value, put]]) : held);
        } else if (op === OP.jump) on(value);
        else if (op === OP.jumpUnless) {
            const asked = stack.pop() ?? null;
            if (asked !== 0) on(1, []);
            if (asked === null || asked === 0) on(value, []);
        } else on(1, op === OP.popRegister ? stack.slice(0, -1) : []);
    }
    return false;
}

/** What a byte of the save has to hold: any bit of the mask, or every one. */
export interface Ff8Opens {
    readonly variable: number;
    readonly mask: number;
    readonly isEvery: boolean;
}
/** The bytes of the save that keep a script from every one of these lines while they are 0; what no mask can say is left out. */
export function ff8OpensWith(ways: readonly { readonly code: readonly Ff8Instruction[]; readonly targets: readonly number[] }[], saved: number): Ff8Opens[] {
    const read = new Set(ways.flatMap(({ code }) => code.flatMap(({ op, value }) => ((op === OP.pushByte || op === OP.pushSignedByte) && value < saved ? [value] : []))));
    return [...read].flatMap((variable): Ff8Opens[] => {
        const isOpen = (value: number): boolean => ways.some(({ code, targets }) => targets.some(target => ff8CanReach(code, target, new Map([[variable, value]]))));
        if (isOpen(0) || !isOpen(ALL)) return [];
        const isSaid = (is: (value: number) => boolean): boolean => Array.from({ length: ALL + 1 }, (_, value) => value).every(value => isOpen(value) === is(value));
        const [any, every] = [FF8_BITS.filter(isOpen), FF8_BITS.filter(bit => !isOpen(ALL - bit))].map(bits => bits.reduce<number>((all, bit) => all | bit, 0));
        if (any !== undefined && isSaid(value => (value & any) !== 0)) return [{ variable, mask: any, isEvery: false }];
        return every !== undefined && isSaid(value => (value & every) === every) ? [{ variable, mask: every, isEvery: true }] : [];
    });
}
