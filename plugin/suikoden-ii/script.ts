/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard, guardNotNull } from '@mabelguide/sdk';
import type { Suikoden2Area, Suikoden2Screen } from './area.js';

/*
 * What can happen on a screen, from its scripts. Each event has a list of what must hold for it to begin, and its
 * commands. Only what the Map asks of them is read: the ways out, and what is found.
 */
const [EVENT_BYTES, FIGURE_BYTES] = [12, 20];
const [NEVER_ENDS, DEEPEST] = [4000, 8];

/** How many bytes follow each condition, by its number; the list ends at 0xff, and 0x27 has a length of its own. */
const CONDITION_ARGS: readonly (number | null)[] = [
    0, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 3, 2, 0, 2, 1, 1, 1, 1, 2, 2, 1, 5, 2, 2, 2, 2, 4, 4, 2, 2, 2, 3, 5, 2, null, 2,
];
const [CONDITION_END, OF_TWO_LENGTHS] = [0xff, 0x27];
export const CONDITION2 = {
    xFromTo: 0x01, yFromTo: 0x02, isSet: 0x03, isClear: 0x04, talk: 0x05, xFrom: 0x0a, yFrom: 0x0b, xUpTo: 0x0c, yUpTo: 0x0d, isTaken: 0x1b, isLeft: 0x1c, worldX: 0x1f, worldY: 0x20,
} as const;

export const COMMAND2 = {
    show: 0x00, hide: 0x01, put: 0x02, walk: 0x04, set: 0x09, screen: 0x0c, area: 0x0d, says: 0x18, areaToo: 0x23, load: 0x1f, loaded: 0x20, choose: 0x28, answer: 0x29, together: 0x31, jump: 0x33, shop: 0x60, take: 0x61, label: 0xff,
} as const;
const LABEL_END = 0xfe;

/** The commands that always have as many bytes after them, by their number; null has a rule of its own, below. */
const COMMAND_ARGS: readonly (number | null)[] = [
    /* 00 */ 1, 1, 3, 2, 4, null, null, 1, 0, 2, 2, 3, 3, null, null, null,
    /* 10 */ null, null, 0, null, 3, 0, 1, 2, 3, 4, 2, 6, 3, 1, null, 3,
    /* 20 */ null, null, 0, null, 1, 1, 0, 0, null, null, 6, 2, 0, 0, 0, 0,
    /* 30 */ 7, null, 0, 1, null, 3, 2, 4, 7, 0, 0, 0, 2, 2, 2, null,
    /* 40 */ 0, null, 0, null, 5, 1, 2, 2, null, 1, 1, null, 5, null, 1, 1,
    /* 50 */ 1, 2, 0, 2, 2, null, 5, 1, 0, null, null, 2, 5, 3, 4, 0,
    /* 60 */ null, 2, 2, 2, 2, 2, 1, 0, 3, 3, 2, 2, 1, 2, 0, 0,
    /* 70 */ null, 0, 3, 2, 4, 2, 5, 4, 4, 1, 1, null, 2, 2, 2, 3,
    /* 80 */ null, null, 2, 2, 2, 1, null,
];

export interface Suikoden2Condition {
    readonly kind: number;
    readonly args: readonly number[];
}
export interface Suikoden2Command {
    readonly at: number;
    readonly kind: number;
    readonly args: readonly number[];
}
export interface Suikoden2Event {
    readonly number: number;
    readonly begins: readonly Suikoden2Condition[];
    readonly commands: readonly Suikoden2Command[];
}
/** Somebody or something that stands on a screen: in halves of a tile. */
export interface Suikoden2Figure {
    readonly x: number;
    readonly y: number;
    /** Somebody, and not a chest or a spot to look at. */
    readonly isPerson: boolean;
}
/** Marks in a figure's record: a thing of the screen's own, and a spot with nothing to see. */
const NOT_PEOPLE: ReadonlySet<number> = new Set([3, 4]);

class Scripts {
    private readonly u8: (at: number) => number;

    constructor(private readonly area: Suikoden2Area) {
        this.u8 = at => area.file.u8(at);
    }

    private argsAt(from: number, count: number): number[] {
        return [...this.area.file.take(from, count)];
    }

    conditions(from: number): Suikoden2Condition[] {
        const found: Suikoden2Condition[] = [];
        for (let at = from; this.u8(at) !== CONDITION_END; ) {
            const kind = this.u8(at);
            const count = kind === OF_TWO_LENGTHS ? (this.u8(at + 1) === 0 ? 4 : 3) : (CONDITION_ARGS[kind] ?? null);
            guardNotNull(count, () => `${this.area.file.name}: an unknown condition ${kind} at ${at}`);
            found.push({ kind, args: this.argsAt(at + 1, count) });
            at += 1 + count;
        }
        return found;
    }

    /** How many bytes follow the command at `at`. */
    private countAt(at: number): number {
        const kind = this.u8(at);
        const fixed = COMMAND_ARGS[kind];
        if (typeof fixed === 'number') return fixed;
        const arg = (i: number): number => this.u8(at + i);
        const upTo = (end: number, step: number, start: number): number => {
            let count = start;
            while (arg(1 + count) !== end) count += step;
            return count;
        };
        switch (kind) {
            case 0x05: case 0x4d: case 0x5a: return upTo(0x1e, 2, 1) + 1;
            case COMMAND2.area: case COMMAND2.areaToo: return NAMES_A_PLACE.has(arg(1)) ? 6 : 3;
            case 0x1e: case 0x80: return 2 + arg(2);
            case COMMAND2.loaded: return arg(1) === FAR_AWAY ? 6 : 4;
            case COMMAND2.choose: return 3 + 2 * arg(3);
            case 0x43: return 5 + 2 * arg(3);
            case COMMAND2.answer: return upTo(COMMAND2.label, 1, 0);
            case 0x34: case 0x41: return 1 + 5 * arg(1);
            case 0x21: case 0x3f: case 0x4b: case 0x70: case 0x86: return 1 + arg(1);
            case 0x48: return arg(1) === 1 ? 3 : 2;
            case 0x55: return 3 + arg(3);
            case 0x59: return arg(2) === 2 ? 3 : 2;
            case COMMAND2.shop: return 7 + arg(7);
            case 0x7b: return arg(1) === 2 || arg(1) === 3 ? 3 : 2;
            case 0x81: return arg(1) === 0 ? 4 : 3;
            default:
                throw new Error(`${this.area.file.name}: an unknown command ${kind} at ${at}`);
        }
    }

    /** One script to its end, and where that is. One can have others in it, which go on side by side. */
    private one(from: number, found: Suikoden2Command[], depth: number): number {
        guard(depth <= DEEPEST, () => `${this.area.file.name}: scripts in scripts at ${from}`);
        for (let at = from; ; ) {
            guard(found.length < NEVER_ENDS, () => `${this.area.file.name}: a script that doesn't end at ${from}`);
            const kind = this.u8(at);
            if (kind === COMMAND2.label) {
                const label = this.u8(at + 1);
                at += 2;
                if (label === LABEL_END) return at;
                found.push({ at: at - 2, kind, args: [label] });
            } else if (kind === COMMAND2.together) {
                const count = this.u8(at + 1);
                at += 2;
                for (let i = 0; i < count; i++) at = this.one(at, found, depth + 1);
            } else {
                const command = { at, kind, args: this.argsAt(at + 1, this.countAt(at)) };
                found.push(command);
                at += 1 + command.args.length;
            }
        }
    }

    /**
     * Every command of an event, in the order they lie. An answer goes to a label, which the game looks for past the
     * ends of the parts before it; in a few, other bytes are in between, up to `limit`.
     */
    commands(start: number, limit: number): Suikoden2Command[] {
        const found: Suikoden2Command[] = [];
        let at = this.one(start, found, 0);
        for (;;) {
            while (at < limit && this.u8(at) === COMMAND2.label && this.u8(at + 1) !== LABEL_END) at = this.one(at, found, 0);
            const known = new Set(found.filter(c => c.kind === COMMAND2.label).map(c => c.args[0]));
            const wanted = new Set(found.flatMap(({ kind, args }) => (kind === COMMAND2.answer ? args.slice(1) : kind === COMMAND2.jump ? args : [])).filter(label => !known.has(label)));
            if (wanted.size === 0) return found;
            while (at < limit - 1 && !(this.u8(at) === COMMAND2.label && wanted.has(this.u8(at + 1)))) at++;
            if (at >= limit - 1) return found;
        }
    }
}
/** With this, a place on the World Map has two bytes each way, as its numbers pass 255. */
const FAR_AWAY = 9;
/** With these, the command that changes places says which. */
const NAMES_A_PLACE: ReadonlySet<number> = new Set([5, 7, 8]);

/** The events of one screen, in the file's order. */
export function readSuikoden2Events(area: Suikoden2Area, { at }: Pick<Suikoden2Screen, 'at'>): Suikoden2Event[] {
    const { file } = area;
    const [count, from] = [file.u16(at + 10), file.findPointer(at + 20)];
    if (from === null || count === 0) return [];
    const scripts = new Scripts(area);
    const rows = Array.from({ length: count }, (_, number) => ({ number, begins: file.findPointer(from + EVENT_BYTES * number + 4), script: file.findPointer(from + EVENT_BYTES * number + 8) }));
    const starts = rows.flatMap(({ script }) => (script === null ? [] : [script])).sort((a, b) => a - b);
    return rows.flatMap(({ number, begins, script }): Suikoden2Event[] => {
        if (begins === null || script === null) return [];
        const limit = starts.find(start => start > script) ?? file.bytes.length;
        return [{ number, begins: scripts.conditions(begins), commands: scripts.commands(script, limit) }];
    });
}

/** Who and what stands on a screen, in the order the scripts count them. */
export function readSuikoden2Figures({ file }: Suikoden2Area, { at }: Pick<Suikoden2Screen, 'at'>): Suikoden2Figure[] {
    const [count, from] = [file.u16(at + 8), file.findPointer(at + 16)];
    return from === null ? [] : Array.from({ length: count }, (_, i) => ({ x: file.u16(from + FIGURE_BYTES * i + 12), y: file.u16(from + FIGURE_BYTES * i + 14), isPerson: !NOT_PEOPLE.has(file.u8(from + FIGURE_BYTES * i)) }));
}
