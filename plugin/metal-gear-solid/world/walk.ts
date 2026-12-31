import type { MgsCommand, MgsScript, MgsStep, MgsValue } from './script.js';

/*
 * A place's script followed from its start as the game would, down every branch: what it puts where, in which part of
 * the place, and under which tests.
 */
export const MGS_COMMAND = { if: 0x0d86, map: 0xc091, mapDefine: 0x7d50, thing: 0x9906, load: 0xc8bb, delay: 0x430d, trap: 0xd4cb, trapMore: 0xdbab, tell: 0x22ff, set: 0x64c0 } as const;

/** One test on the way to a step: a branch taken, or one the script passed over to get here. */
export interface MgsTest {
    readonly test: MgsValue;
    readonly is: boolean;
}
export interface MgsFound {
    readonly step: MgsCommand;
    /** The parts of the place the script was setting out, by name. */
    readonly parts: readonly number[];
    readonly tests: readonly MgsTest[];
    /** Not there from the start: a trap or a wait puts it there. */
    readonly isLater: boolean;
    /** The trap or the thing that starts it. */
    readonly by?: MgsStarter;
}
/** What the player walks into, by its name, or uses, where it stands. */
export type MgsStarter = { readonly kind: 'trap'; readonly name: number } | { readonly kind: 'thing'; readonly step: MgsCommand };

interface Walk {
    readonly by?: MgsStarter | undefined;
    readonly given: readonly MgsValue[];
    readonly tests: readonly MgsTest[];
    readonly isLater: boolean;
    readonly inside: readonly number[];
}

/** A value with what the proc was called with put in. */
export function mgsGiven(value: MgsValue, given: readonly MgsValue[]): MgsValue {
    if (value.kind === 'given') return given[value.index - 1] ?? value;
    return value.kind === 'sum' ? { kind: 'sum', parts: value.parts.map(part => (part.kind === 'sign' ? part : mgsGiven(part, given))) } : value;
}

const optionOf = (step: MgsCommand, letter: string): readonly MgsValue[] | undefined => step.options.find(o => o.letter === letter)?.values;

export function mgsWalk(script: MgsScript): MgsFound[] {
    const found: MgsFound[] = [];
    let parts: readonly number[] = [];
    const block = (value: MgsValue | undefined, walk: Walk): void => {
        if (value?.kind === 'block') steps(value.steps, walk);
        else if (value?.kind === 'proc') proc(value.value, [], walk);
    };
    const proc = (name: number, given: readonly MgsValue[], walk: Walk): void => {
        const body = script.procs.get(name);
        /* some wait and then start themselves again */
        if (body && !walk.inside.includes(name)) steps(body, { ...walk, given, inside: [...walk.inside, name] });
    };
    const branches = (step: MgsCommand, walk: Walk): void => {
        const passed: MgsTest[] = [];
        const all = [step.values, ...step.options.map(o => o.values)];
        for (const values of all) {
            const [first, then] = values;
            if (first?.kind === 'block') {
                block(first, { ...walk, tests: [...walk.tests, ...passed] });
            } else if (first) {
                const test = mgsGiven(first, walk.given);
                block(then, { ...walk, tests: [...walk.tests, ...passed, { test, is: true }] });
                passed.push({ test, is: false });
            }
        }
    };
    /** What a wait, a trap or a thing starts when its time comes. */
    const starts = (own: MgsCommand, later: Walk): void => {
        const [first] = own.values;
        const by: MgsStarter | undefined = own.command === MGS_COMMAND.thing ? { kind: 'thing', step: own } : first?.kind === 'name' ? { kind: 'trap', name: first.value } : undefined;
        switch (own.command) {
            case MGS_COMMAND.delay:
                for (const { values } of own.options) block(values[0], later);
                return;
            case MGS_COMMAND.trap:
                block(own.values[3], { ...later, by });
                return;
            case MGS_COMMAND.trapMore:
                for (const { values } of own.options) block(values[0], { ...later, by });
                return;
            case MGS_COMMAND.thing:
                for (const { values } of own.options) for (const value of values) if (value.kind === 'proc' || value.kind === 'block') block(value, { ...later, by: later.by ?? by });
                return;
            default:
        }
    };
    const command = (step: MgsCommand, walk: Walk): void => {
        if (step.command === MGS_COMMAND.if) { branches(step, walk); return; }
        const own: MgsCommand = {
            ...step,
            values: step.values.map(v => mgsGiven(v, walk.given)),
            options: step.options.map(o => ({ letter: o.letter, values: o.values.map(v => mgsGiven(v, walk.given)) })),
        };
        const chosen = own.command === MGS_COMMAND.map ? optionOf(own, 'a') : undefined;
        if (chosen) parts = chosen.flatMap(v => (v.kind === 'name' ? [v.value] : []));
        found.push({ step: own, parts, tests: walk.tests, isLater: walk.isLater, ...(walk.by ? { by: walk.by } : {}) });
        /* the part that a later step turns to is not where this script goes on putting things */
        const here = parts;
        starts(own, { ...walk, isLater: true });
        parts = here;
    };
    const steps = (list: readonly MgsStep[], walk: Walk): void => {
        for (const step of list) {
            if (step.kind === 'command') command(step, walk);
            else if (step.kind === 'call') proc(step.proc, step.values.map(v => mgsGiven(v, walk.given)), walk);
        }
    };
    steps(script.main, { given: [], tests: [], isLater: false, inside: [] });
    return found;
}

export { optionOf as mgsOption };
