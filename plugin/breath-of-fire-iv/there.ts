import { guard, type Condition } from '@mabelguide/sdk';
import { bof4MarkSet } from './marks.js';
import { BOF4_LISTS, type Bof4Program, type Bof4Spot } from './program.js';

/*
 * Who and what is in a map, as its own list has it: records of a few kinds, some inside a question the game asks when
 * one comes in ("is this the inn?", "has this happened?"). Only questions about the section and the story's marks are
 * understood here; what hangs on another stays unknown, and is taken as there.
 */
/** Whether something is there: always, never, by the story's marks, or by something not read here (null). */
export type Bof4When = boolean | Condition | null;

export interface Bof4There {
    readonly kind: number;
    /** Where the record's own bytes begin. */
    readonly at: number;
    readonly when: Bof4When;
}
/** Kinds of record: somebody who sells, who keeps an inn, a chest or a bag, a thing with a shape of its own, somebody who swaps for fish. */
export const BOF4_THERE = { seller: 5, innkeeper: 6, treasure: 9, figure: 11, fishTrader: 21 } as const;
/** People, of several kinds. */
const PEOPLE: ReadonlySet<number> = new Set([0, 1, 2, 3, 4, BOF4_THERE.seller, BOF4_THERE.innkeeper, BOF4_THERE.fishTrader]);

/** How long each kind of record is, its own number too: documented by bof4-recomp, and held to the program's own table by `story.disc.test.ts`. */
export const BOF4_THERE_BYTES = [13, 13, 13, 13, 13, 13, 13, 12, 7, 10, 20, 20, 20, 3, 2, 2, 2, 2, 2, 2, 13, 13] as const;
const [IF_FIRST, IF_LAST, SWITCH, CASE, CASE_END, OTHER, ELSE, IF_END, SWITCH_END, LIST_END] = [0xf0, 0xf5, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff];
/** What is asked: which section it is, whether one of the story's marks is set. */
const [ASKS_SECTION, ASKS_STORY] = [7, 14];
const argumentBytes = (asks: number): number => (asks === 6 || asks === ASKS_STORY ? 2 : asks === 12 ? 0 : 1);

const not = (when: Bof4When): Bof4When => (when === null ? null : typeof when === 'boolean' ? !when : 'not' in when ? when.not : { not: when });
function every(...all: readonly Bof4When[]): Bof4When {
    if (all.includes(false)) return false;
    if (all.includes(null)) return null;
    const left = all.filter(w => typeof w === 'object' && w !== null);
    const [first, ...others] = left;
    return first === undefined ? true : others.length === 0 ? first : { all: left };
}
export const bof4Either = (one: Bof4When, other: Bof4When): Bof4When => not(every(not(one), not(other)));

/** Reads one map's list for one of its sections. */
class ListReader {
    readonly found: Bof4There[] = [];
    constructor(private readonly program: Bof4Program, private readonly section: number) {}

    private asked(asks: number, at: number): Bof4When {
        if (asks === ASKS_SECTION) return this.program.u8(at) === this.section;
        if (asks !== ASKS_STORY) return null;
        return bof4MarkSet([this.program.u8(at), this.program.u8(at + 1)]);
    }

    /** A question: one or two things asked, and how they are put together. */
    private question(from: number): { when: Bof4When; at: number } {
        const how = this.program.u8(from) - IF_FIRST;
        const ask = (at: number): { when: Bof4When; at: number } => {
            const asks = this.program.u8(at);
            return { when: this.asked(asks, at + 1), at: at + 1 + argumentBytes(asks) };
        };
        const one = ask(from + 1);
        if (how === 0) return one;
        if (how === 3) return { when: not(one.when), at: one.at };
        const other = ask(one.at);
        const [first, second] = [how >= 4 ? not(one.when) : one.when, how === 2 || how === 4 ? not(other.when) : other.when];
        return { when: bof4Either(first, second), at: other.at };
    }

    /** The records from `at` to what ends them, which is where it stops. */
    read(from: number, when: Bof4When): number {
        for (let at = from; ;) {
            const code = this.program.u8(at);
            const bytes = BOF4_THERE_BYTES[code];
            if (bytes !== undefined) {
                if (when !== false) this.found.push({ kind: code, at, when });
                at += bytes;
            } else if (code >= IF_FIRST && code <= IF_LAST) at = this.branch(at, when);
            else if (code === SWITCH) at = this.cases(at, when);
            else {
                guard(code >= CASE && code <= LIST_END, () => `${this.program.name}: ${code} at ${at.toString(16)} is no record`);
                return at;
            }
        }
    }

    private branch(from: number, outer: Bof4When): number {
        const { when, at } = this.question(from);
        let end = this.read(at, every(outer, when));
        /* the game goes on from the first "else" only: any after it is never come to */
        for (let isFirst = true; this.program.u8(end) !== IF_END;) {
            const code = this.program.u8(end);
            guard(code === ELSE || code === CASE_END, () => `${this.program.name}: ${code} at ${end.toString(16)} ends no question`);
            if (code === CASE_END) end += 1;
            else {
                end = this.read(end + 1, isFirst ? every(outer, not(when)) : false);
                isFirst = false;
            }
        }
        return end + 1;
    }

    private cases(from: number, outer: Bof4When): number {
        const asks = this.program.u8(from + 1);
        let [at, others]: [number, Bof4When] = [from + 2, true];
        for (;;) {
            const code = this.program.u8(at);
            if (code === SWITCH_END) return at + 1;
            if (code === CASE_END) at += 1;
            else if (code === OTHER) at = this.read(at + 1, every(outer, others));
            else {
                guard(code === CASE, () => `${this.program.name}: ${code} at ${at.toString(16)} is no case`);
                let is: Bof4When = false;
                for (; this.program.u8(at) === CASE; at += 1 + argumentBytes(asks)) is = bof4Either(is, this.asked(asks, at + 1));
                others = every(others, not(is));
                at = this.read(at, every(outer, is));
            }
        }
    }
}

/** All that can be in a section. */
export function bof4ThereIn(program: Bof4Program, header: number, section: number): Bof4There[] {
    const list = program.u32(header + BOF4_LISTS.there);
    if (!program.has(list)) return [];
    const reader = new ListReader(program, section);
    reader.read(list, true);
    return reader.found;
}

/** Where somebody stands. */
export const bof4StandsAt = (program: Bof4Program, { kind, at }: Bof4There): Bof4Spot[] => (PEOPLE.has(kind) ? [{ x: program.u8(at + 3), z: program.u8(at + 4) }] : []);

export interface Bof4Figure {
    /** Which of the map's own shapes. */
    readonly shape: number;
    /** In the game's units, as the map's ground is. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Leaning over to the side, in parts of a whole turn. */
    readonly lean: number;
}
/** A thing that stands there whatever has happened; null for one that comes and goes, or that is turned in another way. */
export function bof4FigureOf(program: Bof4Program, { kind, at, when }: Bof4There): Bof4Figure | null {
    if (kind !== BOF4_THERE.figure || when !== true || program.u8(at + 2) !== 2 || program.u16(at + 15) !== 0) return null;
    /* one put down in the map's corner is moved by a scene */
    if (program.u16(at + 3) === 0 && program.u16(at + 7) === 0) return null;
    return { shape: program.u8(at + 1), x: program.u16(at + 3) / 2, y: program.s16(at + 5) / 2, z: program.u16(at + 7) / 2, lean: program.u8(at + 17) / 256 };
}

/** What a pin waits for to go: nothing where that isn't known, for then it counts as there. */
export function bof4GoneWhen(when: Bof4When): Condition | undefined {
    const gone = not(when);
    return gone === null || typeof gone === 'boolean' ? undefined : gone;
}
