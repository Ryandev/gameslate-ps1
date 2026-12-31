import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { FF8_FIGHTER, FF8_LEVEL, FF8_PARTY_NOW, FF8_PROGRAM, FF8_RAM, FF8_SAVE, FF8_WALKER, FF8_WORLD_PLAYER } from './addresses.js';
import { readFf8Save, type Ff8Save } from './save.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface Ff8Spot {
    readonly x: number;
    readonly height: number;
    readonly z: number;
    readonly facingDeg: number;
}
/** One place of a fight that somebody is in. */
export interface Ff8Fighter {
    readonly slot: number;
    readonly hp: number;
    readonly maxHp: number;
    /** An enemy's number on the disc. */
    readonly kind: number;
    readonly level: number;
}
export interface Ff8Raw {
    readonly program: number;
    readonly previousProgram: number;
    readonly field: number;
    /** How the part of the game that is loaded begins. */
    readonly part: number;
    readonly save: Ff8Save;
    /** The disc in the drive, by its number. */
    readonly disc: number;
    /** The one the player moves; null in any other program than a field or the World Map, or before they are placed. */
    readonly player: Ff8Spot | null;
    /** The party's places as the game last worked them out. */
    readonly partyNow: readonly { readonly who: number; readonly maxHp: number }[];
    /** Those who stand in the fight, the beaten too; none in any other program. */
    readonly fighters: readonly Ff8Fighter[];
}

const at = (guest: number): bigint => BigInt(guest >>> 0);
const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const FAILED = 'failed';
type Failed = typeof FAILED;

function walkerIn(memory: GameMemory, index: number): Ff8Spot | null | Failed {
    const pointer = memory.read(at(FF8_RAM.people), 4);
    if (!pointer) return FAILED;
    const [first, { stride, from, bytes, most, whole }] = [pointer.readUInt32LE(0), FF8_WALKER];
    const start = first + index * stride + from;
    if (index >= most || first < RAM_START || start + bytes > RAM_END || first % 4 !== 0) return null;
    const body = memory.read(at(start), bytes);
    if (!body) return FAILED;
    const placed = (offset: number): number => body.readInt32LE(offset) / whole;
    return { x: placed(FF8_WALKER.x), height: placed(FF8_WALKER.height), z: placed(FF8_WALKER.y), facingDeg: (body.readUInt8(FF8_WALKER.facing) * 360) / FF8_WALKER.facings };
}

function worldSpotIn(memory: GameMemory): Ff8Spot | Failed {
    const spot = memory.read(at(FF8_RAM.worldPlayer), FF8_WORLD_PLAYER.bytes);
    const turn = memory.read(at(FF8_RAM.worldTurn), 2);
    if (!spot || !turn) return FAILED;
    const facingDeg = ((turn.readUInt16LE(0) % FF8_WORLD_PLAYER.facings) * 360) / FF8_WORLD_PLAYER.facings;
    /* the World Map counts its heights downwards */
    return { x: spot.readInt32LE(FF8_WORLD_PLAYER.x), height: 0 - spot.readInt32LE(FF8_WORLD_PLAYER.height), z: spot.readInt32LE(FF8_WORLD_PLAYER.y), facingDeg };
}

function playerIn(memory: GameMemory, program: number, walker: number): Ff8Spot | null | Failed {
    if (program === FF8_PROGRAM.world) return worldSpotIn(memory);
    return program === FF8_PROGRAM.field ? walkerIn(memory, walker) : null;
}

function partyNowIn(memory: GameMemory): Ff8Raw['partyNow'] | Failed {
    const { stride, slots, maxHp, who } = FF8_PARTY_NOW;
    const body = memory.read(at(FF8_RAM.partyNow), stride * slots);
    return body ? Array.from({ length: slots }, (_, i) => ({ who: body.readUInt8(i * stride + who), maxHp: body.readUInt16LE(i * stride + maxHp) })) : FAILED;
}

/**
 * Everybody in a fight, or nobody until the game has set all of it up: for its first second the places still hold what was there before,
 * and the party's are filled first. So the party's have to hold this very party, and every other a level and HP that somebody can have.
 */
function fightersIn(memory: GameMemory, program: number, { party }: Ff8Save): Ff8Fighter[] | Failed {
    if (program !== FF8_PROGRAM.battle) return [];
    const { stride, slots, flags, isThere, hp, maxHp, kind, level, firstEnemy, enemyKinds } = FF8_FIGHTER;
    const body = memory.read(at(FF8_RAM.fighters), stride * slots);
    if (!body) return FAILED;
    const there = Array.from({ length: slots }, (_, slot) => ({ slot, from: slot * stride }))
        .filter(({ from }) => (body.readUInt32LE(from + flags) & isThere) !== 0)
        .map(({ slot, from }) => ({ slot, hp: body.readInt32LE(from + hp), maxHp: body.readInt32LE(from + maxHp), kind: body.readUInt8(from + kind) - (slot < firstEnemy ? 0 : enemyKinds), level: body.readUInt8(from + level) }));
    const isSetUp = there.some(({ slot }) => slot < firstEnemy) && there.every(f =>
        f.hp >= 0 && f.hp <= f.maxHp && f.maxHp > 0 && f.level > 0 && f.level <= FF8_LEVEL.most && (f.slot >= firstEnemy || f.kind === party[f.slot]?.who));
    return isSetUp ? there : [];
}

function readOnce(memory: GameMemory): Ff8Raw | null {
    const [program, previousProgram, field] = [FF8_RAM.program, FF8_RAM.previousProgram, FF8_RAM.field].map(where => memory.read(at(where), 2));
    const bytes = memory.read(at(FF8_RAM.save), FF8_SAVE.bytes);
    const disc = memory.read(at(FF8_RAM.discInDrive), 1);
    const part = memory.read(at(FF8_RAM.part), 4);
    if (!part || !program || !previousProgram || !field || !bytes || !disc) return null;
    const save = readFf8Save(bytes);
    const player = playerIn(memory, program.readInt16LE(0), save.walker);
    const [partyNow, fighters] = [partyNowIn(memory), fightersIn(memory, program.readInt16LE(0), save)];
    if (player === FAILED || partyNow === FAILED || fighters === FAILED) return null;
    return { program: program.readInt16LE(0), previousProgram: previousProgram.readInt16LE(0), field: field.readInt16LE(0), part: part.readUInt32LE(0), save, disc: disc.readUInt8(0), player, partyNow, fighters };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readFf8Raw(memory: GameMemory): Ff8Raw | null {
    const tick = (): number | null => memory.read(at(FF8_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
