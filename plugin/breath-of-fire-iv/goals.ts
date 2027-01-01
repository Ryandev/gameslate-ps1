import { BOF4_LISTS, type Bof4Program, type Bof4Spot } from './program.js';
import { BOF4_GOALS, BOF4_STEPS, type Bof4Step } from './story.js';
import { bof4StandsAt, type Bof4There } from './there.js';

/* Where Next is on a floor: whoever has the script that sets the step's own mark, as the map's lists have them. */
export interface Bof4Goal {
    readonly step: Bof4Step;
    readonly at: Bof4Spot;
}
/** Somebody with a script of their own, whose number is the last byte of their record. */
const [WITH_A_SCRIPT, SCRIPT_AT, SETS] = [1, 12, 0x3d];

/** Where a map's scripts begin, one after another, and where the last one ends. */
function scriptsOf(program: Bof4Program, table: number): number[] {
    const starts: number[] = [];
    for (let at = table; program.has(at + 3) && program.has(program.u32(at)); at += 4) starts.push(program.u32(at));
    return starts;
}
function sets(program: Bof4Program, from: number, to: number, [part, bit]: Bof4Step['mark']): boolean {
    for (let at = from; at < to && program.has(at + 2); at++) if (program.u8(at) === SETS && program.u8(at + 1) === part && program.u8(at + 2) === bit) return true;
    return false;
}

/** Those in a section by whom a step of this place ends, each spot once. */
export function bof4GoalsOf(program: Bof4Program, header: number, there: readonly Bof4There[], place: string): Bof4Goal[] {
    const table = program.u32(header + BOF4_LISTS.scripts);
    const starts = scriptsOf(program, table);
    const goals = new Map<string, Bof4Goal>();
    for (const one of there) {
        const start = one.kind === WITH_A_SCRIPT ? starts[program.u8(one.at + SCRIPT_AT)] : undefined;
        const [at] = bof4StandsAt(program, one);
        if (start === undefined || at === undefined) continue;
        const end = starts.reduce((first, s) => (s > start && s < first ? s : first), table);
        for (const step of BOF4_STEPS) if (step.at === place && BOF4_GOALS.has(step.id) && sets(program, start, end, step.mark)) goals.set(`${step.id} ${at.x} ${at.z}`, { step, at });
    }
    return [...goals.values()];
}
