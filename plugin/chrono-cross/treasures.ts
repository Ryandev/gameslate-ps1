import {
    INIT_SLOT,
    isHiddenAtStart,
    reachable,
    scriptBit,
    type FieldScript,
    type KnownBit,
    type ScriptBit,
    type Step,
    type WordBit,
} from '../gift-flag.js';
import { CC_CHEST_FLAGS } from './addresses.js';

/*
 * What gives the player something in a room, and when it's there, as its own script tells it
 * (CC-08, CC-16, CC-17).
 */

/** The slots a field entity runs when the player presses Cross at it, and when they walk into it. */
export const TALK_SLOT = 2;
const TOUCH_SLOT = 3;

/** A treasure chest; a thing the player picks up, or finds by examining a spot; anyone else who gives. */
export type TreasureKind = 'chest' | 'thing' | 'gift';

/** A bit of the save, and how it stands. */
export interface BitState extends ScriptBit {
    readonly isSet: boolean;
}

const OP = {
    model: 0x0f,
    /** bit 0x20 of the entity's flags: its body isn't drawn */
    unseen: 0x34,
    animate: 0x3c,
    awaitAnimation: 0xc4,
    sound: 0xc6,
    give: 0xbb,
    speech: [0xe3, 0xe4],
} as const;
export const SELF_ENTITY = 0xfb;
/** What a chest's lid does: opens, to the sound only a chest makes, then falls shut. */
const LID = { opens: 0x02, shuts: 0x03, sound: [0x00, 0x04, 0x81] } as const;

const startsWith = (op: Uint8Array | undefined, bytes: readonly number[]): boolean =>
    op !== undefined && bytes.every((b, i) => op[i] === b);

const opensItsLid = (ops: readonly Uint8Array[]): boolean =>
    ops.some((op, i) => startsWith(op, [OP.sound, ...LID.sound]) && startsWith(ops[i + 1], [OP.animate, LID.opens, 0x80]));

export const shutsItsLid = (ops: readonly Uint8Array[]): boolean =>
    ops.some((op, i) => startsWith(op, [OP.animate, LID.shuts, 0x80]) && startsWith(ops[i + 1], [OP.awaitAnimation, SELF_ENTITY]));

/** The ops a slot can reach, in the order they lie; none for a slot it hasn't, or can't be read. */
export function opsOf(script: FieldScript, actor: number, slot: number): Uint8Array[] {
    const start = script.slots[actor]?.[slot] ?? null;
    const steps = start === null ? null : reachable(script, start);
    return [...(steps ?? [])].sort((a, b) => a.pc - b.pc).map(s => script.code.subarray(s.pc, s.after));
}

/** What the player's press can run of an entity's own: its talk, and the slots of its own that calls. */
export function talkOps(script: FieldScript, actor: number): Uint8Array[] {
    const talk = opsOf(script, actor, TALK_SLOT);
    const called = talk
        .map(op => script.reader.readOp(script.code, 0, op))
        .flatMap(op => (op.kind === 'call' && (op.actor === SELF_ENTITY || op.actor === actor) ? [op.slot] : []));
    return [...talk, ...[...new Set(called)].filter(s => s !== TALK_SLOT).flatMap(slot => opsOf(script, actor, slot))];
}

const gives = (op: Uint8Array): boolean => op[0] === OP.give && op[1] === 0x00;

/** The codes of every item an entity can give, `resolve` naming one it keeps in a variable; none when one can't be told. */
export function givenCodes(script: FieldScript, actor: number, resolve: (operand: number) => number | null): number[] {
    const operands = (script.slots[actor] ?? [])
        .flatMap((_, slot) => opsOf(script, actor, slot))
        .filter(gives)
        .map(op => (op[2] ?? 0) | ((op[3] ?? 0) << 8));
    const codes = [...new Set(operands)].map(resolve);
    return codes.includes(null) ? [] : codes.flatMap(code => code ?? []);
}

/** Whether a set-up draws a body for its entity: it loads a model, and doesn't hide that before it asks anything. */
function hasBody(script: FieldScript, actor: number): boolean {
    const start = script.slots[actor]?.[INIT_SLOT] ?? null;
    const steps = [...((start === null ? null : reachable(script, start)) ?? [])].sort((a, b) => a.pc - b.pc);
    const asks = steps.findIndex(s => s.op.kind === 'test' || s.op.kind === 'jump');
    const opAt = (s: Step): Uint8Array => script.code.subarray(s.pc, s.after);
    const isUnseen = steps.slice(0, asks < 0 ? undefined : asks).some(s => opAt(s)[0] === OP.unseen && opAt(s)[1] !== 0);
    return !isUnseen && steps.some(s => opAt(s)[0] === OP.model);
}

const asWordBit = ({ byteIndex, mask }: ScriptBit): WordBit => ({
    word: byteIndex & ~1,
    bits: byteIndex & 1 ? mask << 8 : mask,
});

/** What an entity whose bit is `own` is: a chest lifts its lid; a thing is examined, and has no body or goes as it's taken. */
export function treasureKind(script: FieldScript, actor: number, own: ScriptBit | null): TreasureKind {
    const talk = talkOps(script, actor);
    if (talk.some(gives) && opensItsLid(talk)) return 'chest';
    if (!talk.some(gives) || opsOf(script, actor, TOUCH_SLOT).some(gives)) return 'gift';
    if (!hasBody(script, actor)) return talk.some(op => OP.speech.some(code => code === op[0])) ? 'gift' : 'thing';
    /* it goes from the room as it's taken */
    return own && isHiddenAtStart(script, actor, [{ ...asWordBit(own), isSet: true }]) ? 'thing' : 'gift';
}

/** Past this many bits asked about, a set-up is too tangled to say when its entity is there. */
const MAX_ASKED_BITS = 4;

/** The bits of the save the state carries that a set-up asks about one at a time, and leaves alone. */
function bitsAsked(script: FieldScript, actor: number): WordBit[] {
    const start = script.slots[actor]?.[INIT_SLOT] ?? null;
    const ops = (start === null ? null : reachable(script, start))?.map(s => s.op) ?? [];
    const asked = new Map<string, WordBit>();
    for (const op of ops) {
        if (op.kind !== 'test' || op.compare !== 'anyBit') continue;
        const { byteIndex } = scriptBit({ word: op.word, bits: op.value });
        const isOneBit = op.value !== 0 && (op.value & (op.value - 1)) === 0;
        if (isOneBit && byteIndex >= CC_CHEST_FLAGS.start && byteIndex < CC_CHEST_FLAGS.end)
            asked.set(`${op.word}:${op.value}`, { word: op.word, bits: op.value });
    }
    return [...asked.values()].filter(
        bit =>
            !ops.some(
                op =>
                    op.kind === 'writesAny' ||
                    (op.kind === 'writes' && op.words.includes(bit.word)) ||
                    ((op.kind === 'set' || op.kind === 'clear') && op.word === bit.word),
            ),
    );
}

/**
 * The ways the save can stand that keep an entity out of its room while its own bit is clear, each a
 * list of bits that hold together. Empty when it's there, or when what decides isn't one of these
 * bits, as for one never there at first: no bit says when a scene brings it in.
 */
export function absentWhen(script: FieldScript, actor: number, own: ScriptBit | null): BitState[][] {
    const ownBit = own && asWordBit(own);
    const taken: KnownBit[] = ownBit ? [{ ...ownBit, isSet: false }] : [];
    const asked = bitsAsked(script, actor).filter(b => b.word !== ownBit?.word || b.bits !== ownBit.bits);
    if (asked.length > MAX_ASKED_BITS) return [];
    const ways = Array.from({ length: 1 << asked.length }, (_, n) => asked.map((bit, i): KnownBit => ({ ...bit, isSet: (n & (1 << i)) !== 0 })));
    const isAbsent = ways.map(way => isHiddenAtStart(script, actor, [...taken, ...way]));
    /* a bit that never changes the answer has no say in it */
    const matters = asked.map((_, i) => isAbsent.some((absent, n) => absent !== isAbsent[n ^ (1 << i)]));
    const said = ways.flatMap((way, n) => (isAbsent[n] ? [way.filter((_, i) => matters[i])] : []));
    const told = said.filter(way => way.length > 0);
    const distinct = new Map(told.map(way => [JSON.stringify(way), way]));
    return [...distinct.values()].map(way => way.map(({ isSet, ...bit }) => ({ ...scriptBit(bit), isSet })));
}
