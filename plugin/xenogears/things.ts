/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { reachable, slotStart, type FieldScript, type Step } from '../gift-flag.js';
import { decompressXgLzss } from './addresses.js';
import { xgScriptReader } from './field-script.js';

/*
 * What stands in a field as it opens: the things in its file from 0x18c (a count, then 16 bytes
 * each: flags, three angles, a place, a model), and what its scripts do to them on the way in. The
 * layout and the ops are Noah's (`field/field.cpp`: `initFieldData`, `field/opcodes.cpp`).
 */
const THINGS_COUNT = 0x18c;
const THINGS = 0x190;
const THING_BYTES = 16;
const SCRIPT_AT = 0x144;
const ACTORS_AT = 0x80;
const SLOTS_AT = 0x84;
const SLOTS = 32;

/* a thing's flags */
const NOT_A_MODEL = 0x40;
const HIDDEN = 0x20;
const FACES_CAMERA = 0x03;
const IS_GROUND = 0x8000;

/* ops that show or hide whoever runs them, or the actor they name */
const SHOW_SELF = 0x22;
const HIDE_SELF = 0x23;
const SHOW = 0x24;
const HIDE = 0x25;
const TAKE_AWAY = 0x29;
const GIVE = 0x8c;
const GIVE_MONEY = 0x8f;
const SELF = 0xfb;
/** what an actor runs as the field opens, and then over and over */
const OPENING_SLOTS = [0, 1] as const;

export interface XgThing {
    /** the number of the actor whose thing it is */
    readonly index: number;
    readonly model: number;
    /** three angles, 4096 to the turn, and a place, y down as the file has them */
    readonly turn: readonly [number, number, number];
    readonly place: readonly [number, number, number];
    /** part of the field itself, not something standing in it */
    readonly isGround: boolean;
    /** whether it's there as the field opens; `either` when a script decides it by how the story stands */
    readonly opening: Opening;
    /** a chest, or a spot that gives something: the Map has a pin for it */
    readonly gives: boolean;
}
export type Opening = 'there' | 'gone' | 'either';

interface Sight {
    readonly actor: number;
    readonly shown: boolean;
}

function sightOf(code: Uint8Array, pc: number, self: number): Sight | null {
    const op = code[pc];
    const named = code[pc + 1] ?? 0;
    const actor = named === SELF ? self : named;
    if (op === SHOW_SELF || op === HIDE_SELF) return { actor: self, shown: op === SHOW_SELF };
    if (op === SHOW || op === HIDE || op === TAKE_AWAY) return { actor, shown: op === SHOW };
    return null;
}

/** The ops a script always runs from its start: those before its first choice. */
function always(steps: readonly Step[], start: number): Set<number> {
    const byPc = new Map(steps.map(s => [s.pc, s]));
    const run = new Set<number>();
    for (let step = byPc.get(start); step && !run.has(step.pc); step = byPc.get(step.after)) {
        run.add(step.pc);
        if (step.op.kind === 'test' || step.op.kind === 'jump' || step.op.kind === 'sub' || step.op.kind === 'end' || step.op.kind === 'return') break;
    }
    return run;
}

export function readXgScript(field: Uint8Array): FieldScript {
    const view = new DataView(field.buffer, field.byteOffset, field.byteLength);
    const bytes = decompressXgLzss(field.subarray(view.getUint32(SCRIPT_AT, true)));
    const from = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const actors = from.getUint32(ACTORS_AT, true);
    return {
        reader: xgScriptReader,
        code: bytes.subarray(SLOTS_AT + actors * SLOTS * 2),
        slots: Array.from({ length: actors }, (_, a) =>
            Array.from({ length: SLOTS }, (__, s) => {
                const stored = from.getUint16(SLOTS_AT + (a * SLOTS + s) * 2, true);
                /* actor 0's first script can be the first there is */
                return a === 0 && s === 0 ? stored : slotStart(stored);
            }),
        ),
    };
}

/** What the scripts say of who is there as the field opens; null when one of them runs into bytes nobody can read. */
function openings(script: FieldScript, known: ReadonlyMap<number, boolean>): Map<number, Opening> | null {
    const sure = new Map(known);
    const maybe: Sight[] = [];
    const seen = new Set<string>();
    let isRead = true;
    const run = (actor: number, slot: number, isCalled: boolean): void => {
        const start = script.slots[actor]?.[slot] ?? null;
        const name = `${actor}:${slot}`;
        if (start === null || seen.has(name)) return;
        seen.add(name);
        const steps = reachable(script, start);
        if (!steps) {
            isRead = false;
            return;
        }
        const certain = slot === 0 && !isCalled ? always(steps, start) : new Set<number>();
        for (const { pc, op } of steps) {
            /* what it has others do counts too, whoever runs it */
            if (op.kind === 'call') run(op.actor, op.slot, true);
            const sight = sightOf(script.code, pc, actor);
            if (!sight) continue;
            if (certain.has(pc)) sure.set(sight.actor, sight.shown);
            else maybe.push(sight);
        }
    };
    script.slots.forEach((_, actor) => OPENING_SLOTS.forEach(slot => run(actor, slot, false)));
    if (!isRead) return null;
    const found = new Map([...sure].map(([actor, shown]): [number, Opening] => [actor, shown ? 'there' : 'gone']));
    for (const { actor, shown } of maybe) if (sure.get(actor) !== shown) found.set(actor, 'either');
    return found;
}

/** Whether an actor's own scripts hand over an item or money, or can't be read to tell. */
function givesSomething(script: FieldScript, actor: number): boolean {
    return (script.slots[actor] ?? []).some(
        start => start !== null && reachable(script, start)?.some(({ pc }) => script.code[pc] === GIVE || script.code[pc] === GIVE_MONEY) !== false,
    );
}

export function readXgThings(field: Uint8Array): XgThing[] {
    const view = new DataView(field.buffer, field.byteOffset, field.byteLength);
    const listed = Array.from({ length: view.getUint16(THINGS_COUNT, true) }, (_, index) => {
        const o = THINGS + index * THING_BYTES;
        return { index, o, flags: view.getUint16(o, true) };
    });
    const models = listed.filter(({ flags }) => (flags & (NOT_A_MODEL | FACES_CAMERA)) === 0);
    if (models.length === 0) return [];
    const script = readXgScript(field);
    const opening = openings(script, new Map(listed.map(({ index, flags }) => [index, (flags & HIDDEN) === 0])));
    const three = (at: number): [number, number, number] => [view.getInt16(at, true), view.getInt16(at + 2, true), view.getInt16(at + 4, true)];
    return models.map(({ index, o, flags }) => ({
        index,
        model: view.getUint16(o + 14, true),
        turn: three(o + 2),
        place: three(o + 8),
        isGround: (flags & IS_GROUND) !== 0,
        /* with a script nobody can read, nothing is sure */
        opening: opening ? (opening.get(index) ?? 'there') : 'either',
        gives: givesSomething(script, index),
    }));
}

/** The things a picture of the field shows, as it opens; null when a script decides which piece of the ground itself is there, or can't be read (XG-19). */
export function thingsToPaint(things: readonly XgThing[]): XgThing[] | null {
    if (things.some(t => t.isGround && t.opening === 'either')) return null;
    /* what may come or go is left out, and a chest's place is its pin's to tell */
    return things.filter(t => t.opening === 'there' && !t.gives);
}
