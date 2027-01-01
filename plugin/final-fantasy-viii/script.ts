import { guard } from '@mabelguide/sdk';

/*
 * A field's scripts. The layout and what each instruction does are the FF8 Modding Wiki's. An instruction is
 * four bytes: its number is the top one with a value in the rest, or, where that one is 0, all four.
 */
const HEADER = 8;
/** The order things come in, which is not the order of their counts: doors, lines, backgrounds, others. */
export type Ff8ThingKind = 'line' | 'door' | 'background' | 'other';

export interface Ff8Instruction {
    readonly op: number;
    readonly value: number;
}
export interface Ff8Thing {
    readonly kind: Ff8ThingKind;
    /** Among its own kind. */
    readonly index: number;
    /** The number of its first script among all the field's: by it other scripts ask for one. */
    readonly first: number;
    /** Its scripts: the first is run as the field opens, the second is what it does by itself. */
    readonly scripts: ReadonlyArray<readonly Ff8Instruction[]>;
}

export const OP = {
    ask: 0x14, askAndStart: 0x15, askAndWait: 0x16, say: 0x47, sayAndWait: 0x64, sayAlong: 0x65, choose: 0x4a, chooseIn: 0x6f, takeControls: 0x4e,
    calculate: 0x01, jump: 0x02, jumpUnless: 0x03, end: 0x06, push: 0x07, pushRegister: 0x08, popRegister: 0x09, pushByte: 0x0a, popByte: 0x0b, pushWord: 0x0c, popWord: 0x0d, pushLong: 0x0e, popLong: 0x0f,
    pushSignedByte: 0x10, pushSignedWord: 0x11, pushSignedLong: 0x12, pushActor: 0x13,
    set: 0x1d, set3: 0x1e, mapJump: 0x29, mapJump3: 0x2a, discJump: 0x38, battle: 0x69, setLine: 0x39, mapJump0: 0x5c,
    backgroundOnce: 0x95, backgroundOnceMore: 0x96, backgroundLoop: 0x97, backgroundDraw: 0x99, backgroundOff: 0x9a, shade: 0xd0, shadeLoop: 0xd2, scrollMode: 0xdd, scrollRatio: 0x13e,
    worldJump: 0x10d, addItem: 0x125, openShop: 0x11e, saveEnable: 0x12f, setPlace: 0x133, drawPoint: 0x137, cardGame: 0x13a, addGil: 0x151, setDrawPoint: 0x155, setDrawPointId: 0x175,
} as const;

function instructionOf(word: number): Ff8Instruction {
    const op = word >>> 24;
    return op === 0 ? { op: word, value: 0 } : { op, value: (word << 8) >> 8 };
}

export function readFf8Script(bytes: Uint8Array): Ff8Thing[] {
    if (bytes.length < HEADER) return [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [doors, lines, backgrounds, others] = [0, 1, 2, 3].map(i => view.getUint8(i));
    const [scriptsAt, codeAt] = [view.getUint16(4, true), view.getUint16(6, true)];
    const kinds = ([['line', lines], ['door', doors], ['background', backgrounds], ['other', others]] as const).flatMap(([kind, count = 0]) => Array.from({ length: count }, (_, index) => ({ kind, index })));
    guard(HEADER + 2 * kinds.length <= scriptsAt && scriptsAt <= codeAt && codeAt <= bytes.length, () => `a field's scripts lie at ${scriptsAt} and ${codeAt} of ${bytes.length}, for ${kinds.length} things`);
    const starts = Array.from({ length: (codeAt - scriptsAt) >> 1 }, (_, i) => (view.getUint16(scriptsAt + 2 * i, true) & 0x7fff) * 4);
    const code = (from: number, to: number): Ff8Instruction[] => {
        const end = Math.min(to, (bytes.length - codeAt) & ~3);
        return Array.from({ length: Math.max(0, (end - from) >> 2) }, (_, i) => instructionOf(view.getUint32(codeAt + from + 4 * i, true)));
    };
    return kinds.map(({ kind, index }, i): Ff8Thing => {
        const entry = view.getUint16(HEADER + 2 * i, true);
        const [first, count] = [entry >> 7, (entry & 0x7f) + 1];
        guard(first + count <= starts.length, () => `${kind} ${index} has scripts ${first} to ${first + count} of ${starts.length}`);
        return { kind, index, first, scripts: Array.from({ length: count }, (_, k) => code(starts[first + k] ?? 0, starts[first + k + 1] ?? bytes.length)) };
    });
}
