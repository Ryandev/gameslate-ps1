import type { FieldScript } from '../gift-flag.js';
import { readFieldScript } from './field-script.js';
import { opsOf, SELF_ENTITY, TALK_SLOT, talkOps } from './treasures.js';

/*
 * Who in a room is somebody (CC-32). The game keeps a room's people, creatures, chests, doors, statues
 * and curtains in one list, all drawn alike; what tells them apart is what a press of Cross does.
 */

/** What an entity does when the player presses Cross at it. */
export type Answer = 'none' | 'says' | 'turnsAndSays';

/** A message in a box, and one with the speaker's portrait. */
const SAYS: readonly (number | undefined)[] = [0xe0, 0xe3, 0xe4];
/** Turns whoever runs it to face someone; no door, chest or statue on the disc has it in its talk. */
const TURNS = 0x2e;
/** Moves its own body, or makes a sound: a beast's whole answer, and someone near it may then remark on it. */
const ACTS: readonly (number | undefined)[] = [0x3c, 0xc6];

/*
 * A body that only answers is a person's with this many bones or more. On the disc everything that
 * turns to the player has 20 or more, but for one of 13; the valves, doors, berries and chests that
 * answer with a line have 3 at most, and nothing that answers has 14 to 16 (2026-12-29).
 */
const LEAST_BONES = 16;

/** An op's own bytes that say how long it is. */
const LENGTH_BYTES = 3;

/** Whether a talk runs a script that speaks, its own or another's: one of a pair often leaves both their lines to the other. */
function leadsToSpeech(script: FieldScript, entity: number): boolean {
    const seen = new Set<string>();
    const todo = [{ actor: entity, slot: TALK_SLOT }];
    for (let run = todo.pop(); run !== undefined; run = todo.pop()) {
        const { actor, slot } = run;
        if (seen.has(`${actor}:${slot}`)) continue;
        seen.add(`${actor}:${slot}`);
        for (const bytes of opsOf(script, actor, slot)) {
            if (SAYS.includes(bytes[0])) return true;
            const op = script.reader.readOp(script.code, 0, bytes);
            if (op.kind === 'call') todo.push({ actor: op.actor === SELF_ENTITY ? actor : op.actor, slot: op.slot });
        }
    }
    return false;
}

function answerOf(script: FieldScript, entity: number): Answer {
    const own = talkOps(script, entity);
    if (own.some(op => SAYS.includes(op[0]))) return own.some(op => op[0] === TURNS) ? 'turnsAndSays' : 'says';
    return !own.some(op => ACTS.includes(op[0])) && leadsToSpeech(script, entity) ? 'says' : 'none';
}

export interface RoomAnswers {
    readonly answers: readonly Answer[];
    /** How much of the script they were worked out from: with these bytes the same, so are they. */
    readonly bytesRead: number;
}

/** How each entity of a room answers, by the room's unpacked script; `null` when the script can't be read. */
export function readRoomAnswers(script: Uint8Array): RoomAnswers | null {
    const read = readFieldScript(script);
    if (!read) return null;
    let bytesRead = read.code.byteOffset - script.byteOffset;
    const codeAt = bytesRead;
    const reader = {
        ...read.reader,
        lengthAt: (code: Uint8Array, pc: number): number | null => {
            const length = read.reader.lengthAt(code, pc);
            bytesRead = Math.max(bytesRead, codeAt + pc + Math.max(length ?? 0, LENGTH_BYTES));
            return length;
        },
    };
    const answers = read.slots.map((_, entity) => answerOf({ ...read, reader }, entity));
    return { answers, bytesRead: Math.min(bytesRead, script.length) };
}

export const answersOf = (script: Uint8Array): readonly Answer[] | null => readRoomAnswers(script)?.answers ?? null;

export const isSomebody = ({ answer, bones }: { readonly answer: Answer; readonly bones: number }): boolean =>
    answer === 'turnsAndSays' || (answer === 'says' && bones >= LEAST_BONES);
