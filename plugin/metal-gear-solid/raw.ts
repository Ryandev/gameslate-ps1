import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { MGS_KEPT, MGS_ON_RADAR, MGS_PLAYER, MGS_RAM, MGS_STAGE_BYTES } from './addresses.js';
import { MGS_MARK_BYTES } from './marks.js';

/** Where he stands, in metres. */
export interface MgsStanding {
    readonly x: number;
    /** Of the floor under him; null until the game has found one. */
    readonly floor: number | null;
    readonly z: number;
    /** 0 up to 360, as the game counts it. */
    readonly facingDeg: number;
    /** Which of the place's parts he is in, from 0. */
    readonly part: number;
}

/** Someone else in the place, as the radar has them. */
export interface MgsOther extends MgsStanding {
    /** Where their record is: theirs alone while they are there. */
    readonly record: number;
    readonly radar: number;
}

/** What the game asks before it draws its radar, beside its status and settings. */
export interface MgsRadar {
    readonly cornerTaken: number;
    readonly doing: number;
    readonly partsDrawn: number;
}

export interface MgsRaw {
    readonly stage: string;
    readonly kept: readonly number[];
    /** The marks of the story, a byte each. */
    readonly marks: readonly number[];
    readonly stops: number;
    readonly status: number;
    readonly loading: number;
    readonly alert: number;
    /** Null while the game has no player. */
    readonly standing: MgsStanding | null;
    readonly others: readonly MgsOther[];
    readonly radar: MgsRadar;
}

const WORD = 4;
const at = (guest: number): bigint => BigInt(guest >>> 0);
const metres = (mm: number): number => mm / 1000;

function stageIn(bytes: Bytes): string {
    const codes = Array.from({ length: MGS_STAGE_BYTES }, (_, i) => bytes.readUInt8(i));
    const end = codes.indexOf(0);
    /* spread-ok: eight letters at most */
    return String.fromCharCode(...codes.slice(0, end < 0 ? codes.length : end));
}

/** Null for a failed read. */
function standingAt(memory: GameMemory, address: number): MgsOther | null {
    const record = memory.read(at(address), MGS_PLAYER.bytes);
    /* a part's record begins with a bit of its own: the first part's is 1, the next one's 2 */
    const bit = record && memory.read(at(record.readUInt32LE(MGS_PLAYER.part)), WORD);
    if (!record || !bit) return null;
    const floor = record.readInt16LE(MGS_PLAYER.floor);
    return {
        x: metres(record.readInt16LE(MGS_PLAYER.x)),
        floor: floor === MGS_PLAYER.noFloor ? null : metres(floor),
        z: metres(record.readInt16LE(MGS_PLAYER.z)),
        facingDeg: ((record.readInt16LE(MGS_PLAYER.facing) & (MGS_PLAYER.turn - 1)) * 360) / MGS_PLAYER.turn,
        part: 31 - Math.clz32(bit.readUInt32LE(0)),
        record: address,
        radar: record.readUInt16LE(MGS_ON_RADAR.at),
    };
}

/** Null for a failed read, or a list longer than the game has room for. */
function othersIn(memory: GameMemory): MgsOther[] | null {
    const count = memory.read(at(MGS_RAM.everyoneCount), WORD)?.readUInt32LE(0);
    if (count === undefined || count > MGS_ON_RADAR.most) return null;
    /* the first is the player */
    if (count < 2) return [];
    const list = memory.read(at(MGS_RAM.everyone), WORD * count);
    if (!list) return null;
    const others: MgsOther[] = [];
    for (let i = 1; i < count; i++) {
        const one = standingAt(memory, list.readUInt32LE(WORD * i));
        if (!one) return null;
        others.push(one);
    }
    return others;
}

function radarIn(memory: GameMemory): MgsRadar | null {
    const [cornerTaken, doing, partsDrawn] = [MGS_RAM.cornerTaken, MGS_RAM.doing, MGS_RAM.partsDrawn].map(word => memory.read(at(word), WORD)?.readUInt32LE(0));
    return cornerTaken === undefined || doing === undefined || partsDrawn === undefined ? null : { cornerTaken, doing, partsDrawn };
}

function readOnce(memory: GameMemory): MgsRaw | null {
    const word = (guest: number): number | undefined => memory.read(at(guest), WORD)?.readUInt32LE(0);
    const [stops, status, loading, alert, player] = [word(MGS_RAM.stops), word(MGS_RAM.status), word(MGS_RAM.loading), word(MGS_RAM.alert), word(MGS_RAM.player)];
    const [kept, marks, stage] = [memory.read(at(MGS_RAM.kept), 2 * MGS_KEPT.count), memory.read(at(MGS_RAM.marks), MGS_MARK_BYTES), memory.read(at(MGS_RAM.stage), MGS_STAGE_BYTES)];
    if (!kept || !marks || !stage || stops === undefined || status === undefined || loading === undefined || alert === undefined || player === undefined) return null;
    const standing = player === 0 ? null : standingAt(memory, player);
    const others = player === 0 ? [] : othersIn(memory);
    const radar = radarIn(memory);
    if ((player !== 0 && standing === null) || others === null || radar === null) return null;
    return { stage: stageIn(stage), kept: Array.from({ length: MGS_KEPT.count }, (_, i) => kept.readInt16LE(2 * i)), marks: Array.from({ length: MGS_MARK_BYTES }, (_, i) => marks.readUInt8(i)), stops, status, loading, alert, standing, others, radar };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readMgsRaw(memory: GameMemory): MgsRaw | null {
    const tick = (): number | null => memory.read(at(MGS_RAM.frames), WORD)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
