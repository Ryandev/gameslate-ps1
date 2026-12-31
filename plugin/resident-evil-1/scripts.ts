import { append, type Bytes } from '@mabelguide/sdk';
import { re2BranchesOf, type Re2BranchSteps, type Re2Test, type Re2When } from '../resident-evil-2/branches.js';
import { re1Blocks, re1EventRows, re1Events, re1StepBytes, RE1_STEP_BYTES } from './steps-read.js';

/*
 * What a room's own scripts put in it, from the room's file on the disc: its doors, what lies about, what else can be used, who stands in it
 * and the marks they set. A place is a corner and two sides, in the room's own units.
 */
const STEP = { when: 0x01, otherwise: 0x02, test: 0x04, set: 0x05, door: 0x0c, spot: 0x0d, thing: 0x18, creature: 0x1b } as const;
/** What is asked beside a mark: a number, a camera, a thing held, where the player is, a button. */
const OTHER_TESTS: readonly number[] = [0x06, 0x07, 0x10, 0x11, 0x1a, 0x1d, 0x22, 0x2c, 0x36, 0x38, 0x3c, 0x3f, 0x50];
/** A test's last byte is nought when the mark has to be set. */
const testAt = (row: Bytes, at: number): Re2Test => ({ bank: row.readUInt8(at + 1), mark: row.readUInt8(at + 2), value: row.readUInt8(at + 3) === 0 ? 1 : 0 });
const BRANCHES: Re2BranchSteps = {
    when: STEP.when, otherwise: STEP.otherwise, test: STEP.test, otherTests: OTHER_TESTS, bytes: RE1_STEP_BYTES,
    lengthAt: (row, at) => row.readUInt8(at + 1),
    testAt,
};

/** After a step's own number: the slot it goes in, then the place. */
const AT = { x: 2, z: 4, width: 6, depth: 8 } as const;
const DOOR = { lock: 14, to: 15, arriveX: 16, arriveY: 18, arriveZ: 20, facing: 22, key: 24, roomBits: 0x1f, stageShift: 5 } as const;
/** Of a door's lock byte: that it is locked at all, and by which mark it was undone. */
const LOCK = { locked: 0x80, markBits: 0x3f } as const;
/** `x` and `z` are where the thing itself lies: what a scene or a drawer brings has no area of its own. */
const THING = { item: 10, count: 11, x: 14, z: 18, mark: 22 } as const;
const SPOT = { kind: 10, data: 12 } as const;
const CREATURE = { kind: 1, mark: 3 } as const;

/** What a spot of a room is for, by the program's own numbers. */
export const RE1_SPOT = { message: 2, check: 3, thing: 4, stairsAcross: 5, stairsDeep: 6, box: 8, event: 9, ladder: 12, paper: 13, drawer: 14, map: 15, typewriter: 16, slope: 17 } as const;

interface Placed {
    readonly slot: number;
    /** The middle of the area it is used from. */
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
}
export interface Re1Lock {
    /** Among the locks undone; set once it is. */
    readonly mark: number;
    /** A thing's number, or one of the program's own for a lock undone from one side. */
    readonly key: number;
}
export interface Re1Door extends Placed {
    readonly to: { readonly stage: number; readonly room: number };
    readonly arrives: { readonly x: number; readonly y: number; readonly z: number; readonly facing: number };
    readonly lock: Re1Lock | null;
    readonly when: readonly Re2When[];
}
export interface Re1Thing extends Placed {
    readonly item: number;
    readonly count: number;
    readonly lies: { readonly x: number; readonly z: number };
    /** Among the things still there: cleared once it is taken. */
    readonly mark: number;
    readonly when: readonly Re2When[];
}
export interface Re1Spot extends Placed {
    readonly kind: number;
    readonly data: readonly [number, number, number];
    readonly when: readonly Re2When[];
}
export interface Re1Set {
    readonly bank: number;
    readonly mark: number;
    /** What it does with the mark. */
    readonly value: 'set' | 'clear' | 'turn';
    readonly when: readonly Re2When[];
}
export interface Re1Creature {
    readonly kind: number;
    readonly mark: number;
    readonly when: readonly Re2When[];
}
export interface Re1Script {
    readonly doors: Re1Door[];
    readonly things: Re1Thing[];
    readonly spots: Re1Spot[];
    readonly sets: Re1Set[];
    readonly creatures: Re1Creature[];
}

function placeIn(step: Bytes): Placed {
    const [width, depth] = [step.readUInt16LE(AT.width), step.readUInt16LE(AT.depth)];
    return { slot: step.readUInt8(1), x: step.readUInt16LE(AT.x) + width / 2, z: step.readUInt16LE(AT.z) + depth / 2, width, depth };
}
function doorIn(step: Bytes): Omit<Re1Door, 'when'> {
    const [lock, to] = [step.readUInt8(DOOR.lock), step.readUInt8(DOOR.to)];
    return {
        ...placeIn(step),
        to: { stage: to >> DOOR.stageShift, room: to & DOOR.roomBits },
        arrives: { x: step.readUInt16LE(DOOR.arriveX), y: step.readInt16LE(DOOR.arriveY), z: step.readUInt16LE(DOOR.arriveZ), facing: step.readUInt16LE(DOOR.facing) },
        lock: (lock & LOCK.locked) === 0 ? null : { mark: lock & LOCK.markBits, key: step.readUInt8(DOOR.key) },
    };
}
const SETS = ['set', 'clear', 'turn'] as const;

function readRow(row: Bytes, script: Re1Script): void {
    const branches = re2BranchesOf(row, BRANCHES);
    for (let at = 0; at < row.length; at += re1StepBytes(row, at)) {
        if (branches.enter(at)) continue;
        const [step, when] = [row.subarray(at, at + re1StepBytes(row, at)), branches.now()];
        switch (step.readUInt8(0)) {
            case STEP.door: script.doors.push({ ...doorIn(step), when }); break;
            case STEP.thing: script.things.push({ ...placeIn(step), item: step.readUInt8(THING.item), count: step.readUInt8(THING.count), lies: { x: step.readUInt16LE(THING.x), z: step.readUInt16LE(THING.z) }, mark: step.readUInt8(THING.mark), when }); break;
            case STEP.spot: script.spots.push({ ...placeIn(step), kind: step.readUInt8(SPOT.kind), data: [step.readUInt16LE(SPOT.data), step.readUInt16LE(SPOT.data + 2), step.readUInt16LE(SPOT.data + 4)], when }); break;
            case STEP.set: script.sets.push({ bank: step.readUInt8(1), mark: step.readUInt8(2), value: SETS[step.readUInt8(3)] ?? 'turn', when }); break;
            case STEP.creature: script.creatures.push({ kind: step.readUInt8(CREATURE.kind), mark: step.readUInt8(CREATURE.mark), when }); break;
            default: break;
        }
    }
}

/** What a room's scripts put in it: the one run as the player comes in, the one run all the while, and its events. */
export function re1ScriptsIn(onEntry: Bytes, meanwhile: Bytes, events: Bytes): Re1Script {
    const script: Re1Script = { doors: [], things: [], spots: [], sets: [], creatures: [] };
    const rows = [...re1Blocks(onEntry), ...re1Blocks(meanwhile)];
    for (const event of re1Events(events)) append(rows, re1EventRows(event));
    for (const row of rows) readRow(row, script);
    return script;
}
