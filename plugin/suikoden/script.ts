/*! Derived from retro-save-docs (CC0-1.0) */
import { guard, guardNotNull } from '@mabelguide/sdk';
import type { SuikodenArea } from './area.js';

/*
 * What can happen on a screen, from its scripts. Each event has a place, what must hold for it to begin, and its
 * commands. Only what the Map asks of them is read: the ways out, and what is found.
 */
const [EVENT_BYTES, SCREEN_BYTES] = [0x18, 16];
/** Marks in an event's own record: it is an object, whose list says which mark takes it away; or it is a person. */
const [OBJECT, PERSON] = [0x60, 0x101];
const [CONDITION_END, NEVER_ENDS] = [0x06, 2000];

/** How many bytes follow each condition, by its number from 1; the list ends at 6. */
const CONDITION_ARGS: readonly (number | null)[] = [null, 2, 2, 0, 1, 0, null, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1];
export const CONDITION = { xInside: 0x01, yInside: 0x02, facing: 0x04, talk: 0x05, isSet: 0x07, isClear: 0x08, xFromTo: 0x0b, yFromTo: 0x0c } as const;

const COMMAND = {
    go: 0x03, text: 0x04, set: 0x09, jump: 0x14, hide: 0x0f, choose: 0x15, areaText: 0x1c, join: 0x1f, leave: 0x20, back: 0x23,
    labelBack: 0x2d, labelOn: 0x2e, labelChoose: 0x2f, own: 0x3d, recruit: 0x45, item: 0x49, money: 0x4c, end: 0xfd,
} as const;

/** The commands that always have as many bytes after them. */
const FIXED: ReadonlyMap<number, number> = new Map([
    [0x00, 5], [0x01, 1], [0x02, 0], [0x05, 3], [0x08, 2], [0x09, 2], [0x0a, 1], [0x0b, 1], [0x0c, 0], [0x0e, 0], [0x10, 2], [0x11, 2], [0x12, 2], [0x13, 0],
    [0x14, 1], [0x16, 2], [0x17, 1], [0x18, 0], [0x19, 0], [0x1a, 1], [0x1b, 1], [0x1c, 3], [0x1d, 1], [0x1e, 0], [0x21, 2], [0x23, 1], [0x24, 0], [0x25, 0],
    [0x26, 2], [0x29, 2], [0x2a, 0], [0x2b, 0], [0x2c, 0], [0x2d, 1], [0x2e, 1], [0x30, 0], [0x31, 0], [0x33, 0], [0x35, 1], [0x36, 0], [0x37, 0], [0x38, 0],
    [0x39, 0], [0x3a, 1], [0x3c, 1], [0x3e, 1], [0x3f, 2], [0x41, 1], [0x42, 1], [0x43, 2], [0x44, 1], [0x46, 0], [0x48, 1], [0x4a, 2], [0x4e, 1], [0x51, 2],
]);
/** The place's own routines, which most places share, and how many bytes each reads; null is a list with its count. */
const OWN: ReadonlyMap<number, number | null> = new Map([
    [0x00, 2], [0x01, 1], [0x02, 1], [0x03, 1], [0x05, null], [0x06, 4], [0x07, 4], [0x08, 2], [0x0a, 2], [0x0b, 3], [0x0c, 2], [0x0d, 3], [0x0e, 2], [0x0f, 2],
    [0x10, 3], [0x11, 2], [0x12, 4], [0x13, 1], [0x16, 2], [0x18, 1], [0x19, 6], [0x1a, 1], [0x1b, 2], [0x1c, 3],
]);
const OWN_ELSEWHERE: ReadonlyMap<string, number> = new Map([['VA1 0', 3], ['VB7D 0', 3], ['VAD 1', 5], ['VAD 2', 8]]);
const GO_ARGS: ReadonlyMap<number, number> = new Map([[0xff, 1], [0xfe, 3], [0xfd, 5], [0xfc, 5], [0xfb, 4], [0xfa, 6]]);

export interface SuikodenCondition {
    readonly kind: number;
    readonly args: readonly number[];
}
interface Command {
    readonly at: number;
    readonly kind: number;
    readonly args: readonly number[];
}
/** One bit of the story's marks. */
export interface SuikodenMark {
    readonly index: number;
    readonly mask: number;
}
export interface SuikodenEvent {
    readonly number: number;
    readonly x: number;
    readonly y: number;
    readonly isPerson: boolean;
    readonly begins: readonly SuikodenCondition[];
    /** For an object that is there until a mark is set: a chest. */
    readonly goneWhen: SuikodenMark | null;
    readonly commands: readonly Command[];
}

/** Where a way out leads: another screen of the same place, another place, the headquarters or the World Map. */
export type SuikodenWay =
    | { readonly to: 'screen'; readonly area: number | null; readonly zone: number | null; readonly screen: number; readonly x: number; readonly y: number }
    | { readonly to: 'castle'; readonly part: number; readonly screen: number; readonly x: number; readonly y: number }
    | { readonly to: 'world' };

class Scripts {
    private readonly u8: (at: number) => number;

    constructor(private readonly area: SuikodenArea) {
        this.u8 = at => area.file.u8(at);
    }

    private argsAt(from: number, count: number): number[] {
        return [...this.area.file.take(from, count)];
    }

    conditions(from: number): SuikodenCondition[] {
        const found: SuikodenCondition[] = [];
        for (let at = from; this.u8(at) !== CONDITION_END; ) {
            const kind = this.u8(at);
            const count = CONDITION_ARGS[kind] ?? null;
            guardNotNull(count, () => `${this.area.file.name}: an unknown condition ${kind} at ${at}`);
            found.push({ kind, args: this.argsAt(at + 1, count) });
            at += 1 + count;
        }
        return found;
    }

    /** The mark that takes an object away: the first its list asks to be clear. */
    goneWhen(from: number): SuikodenMark | null {
        for (let at = from; this.u8(at) !== CONDITION_END; at += 3) if (this.u8(at) !== CONDITION.isSet) return { index: this.u8(at + 1), mask: this.u8(at + 2) };
        return null;
    }

    /** Every command a script can come to, in the order they lie. */
    commands(start: number): Command[] {
        const found = new Map<number, Command>();
        const todo = [start];
        for (let from = todo.pop(); from !== undefined; from = todo.pop()) {
            for (let at = from; !found.has(at); ) {
                guard(found.size < NEVER_ENDS, () => `${this.area.file.name}: a script that doesn't end at ${start}`);
                const command = { at, kind: this.u8(at), args: this.argsAt(at + 1, this.countAt(at)) };
                found.set(at, command);
                const { targets, goesOn } = this.next(command);
                for (const target of targets) todo.push(target);
                if (!goesOn) break;
                at += 1 + command.args.length;
            }
        }
        return [...found.values()].sort((a, b) => a.at - b.at);
    }

    private labelAfter(at: number, label: number): number {
        let found = at;
        while (this.u8(found) !== label) found++;
        return found;
    }

    private next({ at, kind, args }: Command): { targets: number[]; goesOn: boolean } {
        const [from, after, first] = [at + 1, at + 1 + args.length, args[0] ?? 0];
        const only = (target: number): { targets: number[]; goesOn: boolean } => ({ targets: [target], goesOn: false });
        switch (kind) {
            case COMMAND.end:
            case COMMAND.go:
                return { targets: [], goesOn: false };
            case COMMAND.jump:
                return only(from + first);
            case COMMAND.back:
                return only(from - first);
            case COMMAND.choose:
                return { targets: args.slice(1).map(offset => after - 1 + offset), goesOn: true };
            case COMMAND.labelBack: {
                let found = at;
                while (this.u8(found) !== first) found--;
                return only(found + 1);
            }
            case COMMAND.labelOn:
                return only(this.labelAfter(after, first) + 1);
            case COMMAND.labelChoose:
                return { targets: args.slice(1).map(label => this.labelAfter(after + 1, label)), goesOn: true };
            default:
                return { targets: [], goesOn: true };
        }
    }

    /** How many bytes follow the command at `at`. */
    private countAt(at: number): number {
        const kind = this.u8(at);
        const fixed = FIXED.get(kind);
        if (fixed !== undefined) return fixed;
        if (kind >= 0xf0) return 0;
        const [first, second] = [this.u8(at + 1), this.u8(at + 2)];
        switch (kind) {
            case COMMAND.go: return GO_ARGS.get(first) ?? 3;
            case COMMAND.text: return second === 0xff ? 3 : 2;
            case 0x06: return 1 + 3 * first;
            case 0x07: return 2 + (second === 4 ? 3 : second < 4 ? 1 : 0);
            case 0x0d: case 0x3b: return 1 + first;
            case COMMAND.choose: return Math.max(first, 1);
            case COMMAND.labelChoose: return Math.max(first & 0x3f, 1);
            case COMMAND.hide: case COMMAND.join: case COMMAND.recruit: case 0x47: return first === 0xff ? 2 : 1;
            case COMMAND.leave: return first === 0xfc || first === 0xfe ? 2 : 1;
            case 0x22: return first === 2 ? 2 : 1;
            case 0x32: {
                let end = at + 2;
                while (this.u8(end) !== 5) end += 2;
                return end - at;
            }
            case 0x34: return first === 0xff ? 1 : 1 + 4 * first;
            case 0x40: return first === 0xfe ? 4 : first === 0xfd ? 2 : 1;
            case COMMAND.own: {
                const own = OWN_ELSEWHERE.get(`${this.area.file.name} ${first}`) ?? OWN.get(first);
                return 1 + (own === null ? 3 + 3 * this.u8(at + 4) : (own ?? 0));
            }
            case COMMAND.item: return first === 0xfd ? 2 : 1;
            case 0x4b: return first < 3 ? 3 : 2;
            case COMMAND.money: return first === 0 && second === 0 ? 3 : first < 3 ? 2 : first === 3 ? 4 : 1;
            case 0x4d: return first === 3 ? 3 : 2;
            case 0x4f: return first === 1 ? 1 : 3;
            case 0x50: return first < 3 ? 2 : 1;
            default:
                throw new Error(`${this.area.file.name}: an unknown command ${kind} at ${at}`);
        }
    }
}

/** The events of one screen, in the file's order. */
export function readSuikodenEvents(area: SuikodenArea, screen: number): SuikodenEvent[] {
    const { file } = area;
    const entry = area.screenTable + SCREEN_BYTES * screen;
    const [from, count] = [file.findPointer(entry), file.u8(entry + 4)];
    if (from === null) return [];
    const scripts = new Scripts(area);
    return Array.from({ length: count }, (_, number) => number).flatMap((number): SuikodenEvent[] => {
        const at = from + EVENT_BYTES * number;
        const [begins, script] = [file.findPointer(at + 0x10), file.findPointer(at + 0x14)];
        /* a screen of Gregminster points at the bytes of another */
        if (begins === null || script === null) return [];
        const [flags, shown] = [file.u16(at + 4), file.findPointer(at + 0xc)];
        return [{
            number,
            x: file.u16(at),
            y: file.u16(at + 2),
            isPerson: (flags & PERSON) !== 0 && shown !== null,
            begins: scripts.conditions(begins),
            goneWhen: (flags & OBJECT) !== 0 && shown !== null ? scripts.goneWhen(shown) : null,
            commands: scripts.commands(script),
        }];
    });
}

/**
 * The things that a screen's own opening script takes off it whenever anybody is there: what a scene puts there later.
 * `always` are the marks that are set by then.
 */
export function thingsAway(events: readonly SuikodenEvent[], always: ReadonlySet<string>): ReadonlySet<number> {
    const opening = events.filter(({ begins }) => begins.length > 0 && begins.every(({ kind, args }) => kind === CONDITION.isSet && always.has(args.join(' '))));
    return new Set(opening.flatMap(({ commands }) => commands.filter(c => c.kind === COMMAND.hide).map(c => c.args.at(-1) ?? 0)));
}

/** What an event gives: an item by the game's number, or money. */
export type SuikodenGift = { readonly item: number } | { readonly potch: number };

export function giftsOf({ commands }: Pick<SuikodenEvent, 'commands'>): SuikodenGift[] {
    return commands.flatMap(({ kind, args: [first = 0, second = 0, third = 0, fourth = 0] }): SuikodenGift[] => {
        if (kind === COMMAND.item) return first < 0xfc ? [{ item: first }] : first === 0xfd ? [{ item: second }] : [];
        return kind === COMMAND.money && first === 3 ? [{ potch: second + 100 * third + 10000 * fourth }] : [];
    });
}

export function waysOf({ commands }: Pick<SuikodenEvent, 'commands'>): SuikodenWay[] {
    return commands.flatMap(({ kind, args }): SuikodenWay[] => {
        if (kind !== COMMAND.go) return [];
        const [first = 0, a = 0, b = 0, c = 0, d = 0, e = 0] = args;
        switch (first) {
            case 0xff: case 0xfe: case 0xfb: return [{ to: 'world' }];
            case 0xfa: return [{ to: 'screen', zone: a, area: b, screen: c, x: d, y: e }];
            case 0xfc: return [{ to: 'screen', zone: null, area: a, screen: b, x: c, y: d }];
            case 0xfd: return [{ to: 'castle', part: a, screen: b, x: c, y: d }];
            default: return first < 0xfa ? [{ to: 'screen', zone: null, area: null, screen: first, x: a, y: b }] : [];
        }
    });
}
