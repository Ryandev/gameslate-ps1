import { guard, type Bytes } from '@mabelguide/sdk';

/*
 * The tests that stand around a step of a script, in the three games that share this way of writing them: a branch says how long it is and
 * begins with its tests, and its other branch, where it has one, begins with its last step.
 */

/** One test of a mark, by the game's numbers for the bank and the mark. */
export interface Re2Test {
    readonly bank: number;
    readonly mark: number;
    readonly value: number;
}
/** A step is run when all of these are so, or, for the other branch, when not all are. Null is a test not known here. */
export interface Re2When {
    readonly isOther: boolean;
    readonly tests: readonly (Re2Test | null)[];
}
interface Branch extends Re2When {
    readonly to: number;
}

/** A game's numbers for the steps that branch, and the length of each step. */
export interface Re2BranchSteps {
    readonly when: number;
    readonly otherwise: number;
    readonly test: number;
    /** Steps that ask something other than a mark: whatever they ask, the answer isn't known here. */
    readonly otherTests: readonly number[];
    /** A step that has one of the tests after it be enough. Resident Evil 2 has none. */
    readonly either?: number;
    readonly bytes: readonly number[];
    /** How far a branch goes on from its step, and what a test asks, for a game that has them written another way. */
    readonly lengthAt?: (this: void, script: Bytes, at: number) => number;
    readonly testAt?: (this: void, script: Bytes, at: number) => Re2Test;
}

const lengthIn = (script: Bytes, at: number): number => script.readUInt16LE(at + 2);
export const re2TestAt = (script: Bytes, at: number): Re2Test => ({ bank: script.readUInt8(at + 1), mark: script.readUInt8(at + 2), value: script.readUInt8(at + 3) });

/** The tests a branch begins with. */
function testsAt(script: Bytes, from: number, to: number, { test, otherTests, either, bytes, testAt = re2TestAt }: Re2BranchSteps): (Re2Test | null)[] {
    const tests: (Re2Test | null)[] = [];
    let at = from;
    while (at < to) {
        const kind = script.readUInt8(at);
        /* which of them have to be so isn't told apart: the whole of it is one test that isn't known */
        if (kind === either) return [null];
        if (kind === test) tests.push(testAt(script, at));
        else if (otherTests.includes(kind)) tests.push(null);
        else break;
        at += bytes[kind] ?? NaN;
    }
    return tests;
}

export interface Re2Branches {
    /** Takes the step at `at`, and says whether it is one that branches. */
    enter(this: void, at: number): boolean;
    /** What stands around the step just taken. */
    now(this: void): Re2When[];
}
export function re2BranchesOf(script: Bytes, steps: Re2BranchSteps): Re2Branches {
    const lengthAt = steps.lengthAt ?? lengthIn;
    let open: Branch[] = [];
    return {
        enter: at => {
            const kind = script.readUInt8(at);
            open = open.filter(b => at < b.to);
            if (kind !== steps.when && kind !== steps.otherwise) return false;
            const after = at + (steps.bytes[kind] ?? NaN);
            if (kind === steps.when) {
                const to = after + lengthAt(script, at);
                open.push({ to, isOther: false, tests: testsAt(script, after, to, steps) });
                return true;
            }
            /* it is the last step of the branch it is the other of */
            const first = open.filter(b => b.to === after).at(-1);
            guard(first !== undefined, () => `an other branch of nothing at ${at}`);
            open = [...open.filter(b => b !== first), { to: at + lengthAt(script, at), isOther: true, tests: first.tests }];
            return true;
        },
        now: () => open.map(({ isOther, tests }) => ({ isOther, tests })),
    };
}

/** Marks whose value is known: undefined for one that isn't. */
export type Re2Known = (bank: number, mark: number) => number | undefined;

/** What each test comes to; undefined for one that isn't known. */
const answersTo = (tests: Re2When['tests'], known: Re2Known): (boolean | undefined)[] =>
    tests.map(t => {
        const value = t && known(t.bank, t.mark);
        return t === null || value === undefined || value === null ? undefined : value === t.value;
    });

/** Whether a step is run whatever the marks that aren't known are. */
export const re2IsSure = (when: readonly Re2When[], known: Re2Known): boolean =>
    when.every(({ isOther, tests }) => (isOther ? answersTo(tests, known).includes(false) : answersTo(tests, known).every(a => a === true)));

/** Whether a step may be run at all, whatever the marks that aren't known are. */
export function re2MayBe(when: readonly Re2When[], known: Re2Known): boolean {
    return when.every(({ isOther, tests }) => {
        const answers = answersTo(tests, known);
        return isOther ? tests.length === 0 || answers.some(a => a !== true) : !answers.includes(false);
    });
}
