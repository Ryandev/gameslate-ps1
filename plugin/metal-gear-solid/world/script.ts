import { guard } from '@mabelguide/sdk';

/*
 * A place's script: what it puts where, where its doors and lifts lead, and what each trap on the floor starts. Only read
 * here, never run: a value the game would work out is kept as the parts it is worked out from.
 */
export type MgsValue =
    | { readonly kind: 'number'; readonly value: number }
    | { readonly kind: 'name'; readonly value: number }
    | { readonly kind: 'proc'; readonly value: number }
    | { readonly kind: 'text'; readonly value: string }
    /** one of the game's kept numbers or marks: `code` says which, and how wide it is */
    | { readonly kind: 'kept'; readonly code: number }
    /** the number given to the proc it is in */
    | { readonly kind: 'given'; readonly index: number }
    | { readonly kind: 'sum'; readonly parts: readonly (MgsValue | { readonly kind: 'sign'; readonly sign: number })[] }
    | { readonly kind: 'block'; readonly steps: readonly MgsStep[] };

export interface MgsCommand {
    readonly kind: 'command';
    readonly command: number;
    readonly values: readonly MgsValue[];
    readonly options: readonly { readonly letter: string; readonly values: readonly MgsValue[] }[];
}
export type MgsStep =
    | MgsCommand
    | { readonly kind: 'call'; readonly proc: number; readonly values: readonly MgsValue[] }
    | { readonly kind: 'set'; readonly sum: MgsValue };

export interface MgsScript {
    readonly procs: ReadonlyMap<number, readonly MgsStep[]>;
    readonly main: readonly MgsStep[];
}

const END = 0x00;
const SHORT = 0x01;
const BYTE = 0x02;
const LETTER = 0x03;
const FLAG = 0x04;
const NAME = 0x06;
const TEXT = 0x07;
const PROC = 0x08;
const LONG = 0x09;
const SYMBOL = 0x0a;
const KEPT = 0x10;
const GIVEN = 0x20;
const SUM = 0x30;
const SIGN = 0x31;
const BLOCK = 0x40;
const OPTION = 0x50;
const COMMAND = 0x60;
const CALL = 0x70;

class Reader {
    private readonly view: DataView;
    constructor(readonly bytes: Uint8Array, public at: number, readonly end: number) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    get next(): number { return this.at < this.end ? this.view.getUint8(this.at) : END; }
    byte(): number { return this.view.getUint8(this.at++); }
    short(): number { this.at += 2; return this.view.getInt16(this.at - 2); }
    word(): number { this.at += 2; return this.view.getUint16(this.at - 2); }
    long(): number { this.at += 4; return this.view.getInt32(this.at - 4); }
}

function sumOf(reader: Reader): MgsValue {
    const parts: (MgsValue | { kind: 'sign'; sign: number })[] = [];
    while (reader.at < reader.end) {
        if (reader.next !== SIGN) { parts.push(valueOf(reader)); continue; }
        reader.at++;
        const sign = reader.byte();
        if (sign === 0) break;
        parts.push({ kind: 'sign', sign });
    }
    return { kind: 'sum', parts };
}

const inside = (reader: Reader, end: number): Reader => {
    guard(end <= reader.end && end >= reader.at, () => `a part of the script ends at ${end}, past ${reader.end}`);
    const inner = new Reader(reader.bytes, reader.at, end);
    reader.at = end;
    return inner;
};

function valueOf(reader: Reader): MgsValue {
    if ((reader.next & 0xf0) === KEPT) return { kind: 'kept', code: reader.long() >>> 0 };
    const kind = reader.byte();
    switch (kind) {
        case SHORT: return { kind: 'number', value: reader.short() };
        case LONG: return { kind: 'number', value: reader.long() };
        case BYTE:
        case LETTER:
        case FLAG: return { kind: 'number', value: reader.byte() };
        case SYMBOL: return { kind: 'name', value: reader.long() >>> 0 };
        case NAME: return { kind: 'name', value: reader.word() };
        case PROC: return { kind: 'proc', value: reader.word() };
        case GIVEN: return { kind: 'given', index: reader.byte() };
        case TEXT: {
            const text = inside(reader, reader.at + 1 + (reader.bytes[reader.at] ?? 0));
            text.at++;
            /* spread-ok: a name in the script, a few letters long */
            return { kind: 'text', value: String.fromCharCode(...text.bytes.subarray(text.at, text.end)).replace(/\0.*$/s, '') };
        }
        case SUM: return sumIn(reader);
        case BLOCK: return { kind: 'block', steps: blockOf(inside(reader, reader.at + (((reader.bytes[reader.at] ?? 0) << 8) | (reader.bytes[reader.at + 1] ?? 0)))) };
        default: throw new Error(`the script has a value of kind ${kind} at ${reader.at - 1}`);
    }
}

function valuesOf(reader: Reader): MgsValue[] {
    const values: MgsValue[] = [];
    while (reader.next !== END && reader.next !== OPTION) values.push(valueOf(reader));
    return values;
}

function commandOf(reader: Reader): MgsCommand {
    const command = reader.word();
    reader.at++;
    const values = valuesOf(reader);
    const options: { letter: string; values: MgsValue[] }[] = [];
    while (reader.next === OPTION) {
        reader.at++;
        const letter = String.fromCharCode(reader.byte());
        /* its length is a single byte, too short for a long block, and the game goes on past it too */
        reader.at++;
        options.push({ letter, values: valuesOf(reader) });
    }
    return { kind: 'command', command, values, options };
}

/** A block starts with its length, which is read already. */
function blockOf(reader: Reader): MgsStep[] {
    reader.at += 2;
    const steps: MgsStep[] = [];
    while (reader.next !== END) {
        const kind = reader.byte();
        const start = reader.at;
        if (kind === COMMAND) {
            const length = reader.word();
            reader.at = start;
            const inner = inside(reader, start + length);
            inner.at += 2;
            steps.push(commandOf(inner));
        } else if (kind === CALL) {
            const inner = inside(reader, start + (reader.bytes[start] ?? 0));
            inner.at++;
            steps.push({ kind: 'call', proc: inner.word(), values: valuesOf(inner) });
        } else {
            guard(kind === SUM, () => `the script has a step of kind ${kind} at ${start - 1}`);
            steps.push({ kind: 'set', sum: sumIn(reader) });
        }
    }
    return steps;
}
function sumIn(reader: Reader): MgsValue {
    const inner = inside(reader, reader.at + (reader.bytes[reader.at] ?? 0));
    inner.at++;
    return sumOf(inner);
}

const ROW_BYTES = 4;

export function mgsScript(bytes: Uint8Array): MgsScript {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tableBytes = view.getUint32(0);
    const list: [proc: number, at: number][] = [];
    let at = 4;
    for (; view.getUint32(at) !== 0; at += ROW_BYTES) list.push([view.getUint16(at), view.getUint16(at + 2)]);
    const bodies = at + ROW_BYTES;
    const blockAt = (from: number): readonly MgsStep[] => {
        guard(bytes[from] === BLOCK, () => `no block of the script at ${from}`);
        const reader = new Reader(bytes, from + 1, from + 1 + view.getUint16(from + 1));
        return blockOf(reader);
    };
    return { procs: new Map(list.map(([proc, from]) => [proc, blockAt(bodies + from)])), main: blockAt(4 + tableBytes + 4) };
}
