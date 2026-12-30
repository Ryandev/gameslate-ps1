/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { append } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { reachable, slotStart, u16At, type FieldScript, type Step } from '../gift-flag.js';
import { decodeXgText } from './addresses.js';
import { xgScriptReader } from './field-script.js';

/*
 * Who someone in a field is to the player, by the script they run when talked to: the name their
 * window opens with, whether they keep a shop, or only that they have something to say. The names
 * are the disc's, read from the game as it runs and never kept here (data-licensing.md).
 */

export type XgTalk =
    | { readonly kind: 'named'; readonly name: string }
    /** Named by the player: which of the game's custom names. */
    | { readonly kind: 'renamed'; readonly customName: number }
    | { readonly kind: 'shop' | 'someone' }
    /** Says nothing when talked to, or is a chest: nobody to point out. */
    | { readonly kind: 'nobody' };

/** The slot an actor runs when the player talks to it, or opens it. */
export const TALK_SLOT = 2;
const SLOTS = 32;
/* a script: how many actors, each one's slots, then the code those start in */
const ACTORS_AT = 0x80;
const SLOTS_AT = 0x84;
const MAX_ACTORS = 128;

/* the ops that open a window for whoever runs them, or for the actor they name (`SELF`: who runs them) */
const SAY = 0xd2;
const SAY_AS = 0xd4;
const SAY_PLAIN = 0xf5;
const SAYS: readonly number[] = [SAY, 0xd3, SAY_AS, SAY_PLAIN];
const SELF = 0xfb;
/* after 0xFE: the menu of the shop of that number, for people and for Gears */
const SHOP = 0x59;
const GEAR_SHOP = 0x5a;

/* in a line: the end of its first row, an op with two bytes more, a custom name's op, and the mark before what is said */
const LINE_END = 0x01;
const TEXT_OP = 0x0f;
const CUSTOM_NAME = 0x05;
const SPEECH = 0x58;
const NOT_IN_NAMES: readonly number[] = [0x00, 0x02, TEXT_OP];
const NAME_BYTES = 24;
/** Words with no full stop: a whole sentence before a quote ends in one. */
const IS_NAME = /^[A-Z][A-Za-z' -]*$/;
/** The player's own character, who answers in the scripts of those he talks to. */
const HERO = 'Fei';

const xgActorCount = (bytes: Uint8Array): number => u16At(bytes, ACTORS_AT) + u16At(bytes, ACTORS_AT + 2) * 0x10000;

/** A field's script, as the game holds it unpacked; null when its actor count makes no sense. */
export function xgFieldScript(bytes: Uint8Array): FieldScript | null {
    const actors = xgActorCount(bytes);
    if (actors < 1 || actors > MAX_ACTORS) return null;
    return {
        reader: xgScriptReader,
        code: bytes.subarray(SLOTS_AT + actors * SLOTS * 2),
        slots: Array.from({ length: actors }, (_, a) =>
            Array.from({ length: SLOTS }, (__, s) => slotStart(u16At(bytes, SLOTS_AT + (a * SLOTS + s) * 2))),
        ),
    };
}

/** Which shop's menu an op opens; null for any other op. */
export function shopOpened(op: Uint8Array): 'shop' | 'gearShop' | null {
    if (op[0] !== 0xfe) return null;
    return op[1] === SHOP ? 'shop' : op[1] === GEAR_SHOP ? 'gearShop' : null;
}

/** Whether a talk script is the one every treasure chest runs: hold the player still, name the item, give that same item. */
export function isXgChestTalk(talk: readonly Uint8Array[]): boolean {
    const given = talk.find(op => op[0] === 0x8c);
    return (
        talk[0]?.[0] === 0xfe &&
        talk[0][1] === 0x54 &&
        given !== undefined &&
        talk.some(op => op[0] === 0x35 && u16At(op, 1) === 0x1c && u16At(op, 3) === (u16At(given, 1) & 0x7fff))
    );
}

/** The name a line opens with, on a line of its own before what is said; null for a line without one. */
function speakerOf(text: Uint8Array, line: number): Extract<XgTalk, { kind: 'named' | 'renamed' }> | null {
    /* the last line's number, then where each starts */
    if (line > u16At(text, 0)) return null;
    const start = u16At(text, 4 + line * 2);
    const said = text.subarray(start, start + NAME_BYTES);
    if (said[0] === TEXT_OP && said[1] === CUSTOM_NAME && said[3] === LINE_END && said[4] === SPEECH)
        return { kind: 'renamed', customName: said[2] ?? 0 };
    const end = said.indexOf(LINE_END);
    /* a line that ends, turns its page or does more before then opens with no name */
    if (end < 1 || said[end + 1] !== SPEECH || NOT_IN_NAMES.some(b => said.subarray(0, end).includes(b))) return null;
    const name = decodeXgText(said, 0, end);
    return IS_NAME.test(name) && name !== HERO ? { kind: 'named', name } : null;
}

/** The number of the line an op has its own actor say; null for any other op. */
function ownLine(op: Uint8Array): number | null {
    if (op[0] === SAY || op[0] === SAY_PLAIN) return u16At(op, 1);
    return op[0] === SAY_AS && op[1] === SELF ? u16At(op, 2) : null;
}

/** Every op an actor's talk script can run, its own other slots it calls among them. */
function talkOps(script: FieldScript, actor: number): Uint8Array[] {
    const steps: Step[] = [];
    const seen = new Set<number>();
    const todo = [TALK_SLOT];
    for (let slot = todo.pop(); slot !== undefined; slot = todo.pop()) {
        const start = script.slots[actor]?.[slot] ?? null;
        if (start === null || seen.has(slot)) continue;
        seen.add(slot);
        /* bytes nobody can read say nothing sure of who this is */
        const reached = reachable(script, start) ?? [];
        append(steps, reached);
        for (const { op } of reached) if (op.kind === 'call' && op.actor === actor) todo.push(op.slot);
    }
    return steps.map(s => script.code.subarray(s.pc, s.after));
}

/** Who an actor's talk script says they are, and how many ops that took to read. */
export function xgTalkOf(script: FieldScript, text: Uint8Array, actor: number): { readonly talk: XgTalk; readonly ops: number } {
    const ops = talkOps(script, actor);
    const read = (talk: XgTalk) => ({ talk, ops: ops.length });
    const keepsShop = ops.some(op => shopOpened(op) !== null);
    if (isXgChestTalk(ops) || !(keepsShop || ops.some(op => SAYS.includes(op[0] ?? 0)))) return read({ kind: 'nobody' });
    const names = new Map<string, XgTalk>();
    for (const op of ops) {
        const line = ownLine(op);
        const by = line === null ? null : speakerOf(text, line);
        if (by) names.set(JSON.stringify(by), by);
    }
    const [name] = names.values();
    /* two names: they speak for someone else too, and the script doesn't say which is theirs */
    return read(name && names.size === 1 ? name : { kind: keepsShop ? 'shop' : 'someone' });
}

/* `field.ovl`: where the field's unpacked lines and script lie */
export const XG_FIELD_TEXT_PTR = 0x800adbf0;
export const XG_FIELD_SCRIPT_PTR = 0x800adbf8;
const RAM_START = 0x80010000;
const RAM_END = 0x80200000;
/** More than the longest script, and the longest lines, of any field. */
const BLOCK_BYTES = 0xc000;
/**
 * How much script one call reads, so that a full room doesn't use up the poll's time: the rest waits for the
 * next. A sample that is torn is tried again, up to three times in a poll, and each try has this much.
 */
const OPS_PER_CALL = 400;

export type XgTalks = ReadonlyMap<number, XgTalk>;
/** Who each of these actors is, as far as it has been read; null when the memory can't be. */
export type XgTalkReader = (memory: GameMemory, actors: readonly number[]) => XgTalks | null;

const NONE: XgTalks = new Map();

/** Reads a field's script and lines once, and each actor's talk script as they first come up. */
export function xgTalkReader(): XgTalkReader {
    let held: { readonly key: string; readonly script: FieldScript; readonly text: Uint8Array; readonly talks: Map<number, XgTalk> } | null = null;

    return (memory, actors) => {
        if (actors.length === 0) return NONE;
        const read = (at: number, bytes: number) => memory.read(BigInt(at), Math.min(bytes, RAM_END - at))?.data ?? null;
        const pointers = memory.read(BigInt(XG_FIELD_TEXT_PTR), XG_FIELD_SCRIPT_PTR + 4 - XG_FIELD_TEXT_PTR);
        if (!pointers) return null;
        const textAt = pointers.readUInt32LE(0);
        const scriptAt = pointers.readUInt32LE(XG_FIELD_SCRIPT_PTR - XG_FIELD_TEXT_PTR);
        /* no field in memory yet */
        if ([textAt, scriptAt].some(at => at < RAM_START || at + SLOTS_AT > RAM_END)) return NONE;

        /* The slots and the lines' places tell one field from the next, which can lie at the same address */
        const head = read(scriptAt, SLOTS_AT);
        if (!head) return null;
        const count = xgActorCount(head);
        if (count < 1 || count > MAX_ACTORS) return NONE;
        const slots = read(scriptAt + SLOTS_AT, count * SLOTS * 2);
        const lines = read(textAt, 0x100);
        if (!slots || !lines) return null;
        const key = [textAt, scriptAt, count, slots.join(), lines.join()].join('|');
        if (held?.key !== key) {
            const bytes = read(scriptAt, BLOCK_BYTES);
            const text = read(textAt, BLOCK_BYTES);
            if (!bytes || !text) return null;
            const script = xgFieldScript(bytes);
            if (!script) return NONE;
            held = { key, script, text, talks: new Map() };
        }
        let ops = 0;
        for (const actor of actors) {
            if (ops >= OPS_PER_CALL) break;
            if (held.talks.has(actor)) continue;
            const one = xgTalkOf(held.script, held.text, actor);
            held.talks.set(actor, one.talk);
            ops += one.ops;
        }
        return held.talks;
    };
}
