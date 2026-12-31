import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import {
    FF7_ALL_BANKS,
    FF7_BATTLE,
    FF7_CHARACTER,
    FF7_EMPTY,
    FF7_ENEMY,
    FF7_ENEMY_SKILL,
    FF7_ENTITY,
    FF7_FIELD_STATE,
    FF7_FIGHTER,
    FF7_ITEM,
    FF7_LAST_LIMIT_BIT,
    FF7_MATERIA_ID_MASK,
    FF7_MODE,
    FF7_RAM,
    FF7_SAVE,
    FF7_WORLD_ACTOR, FF7_WORLD_CHANGING,
} from './addresses.js';
import { readFf7Name } from './text.js';

/* What one sample reads out of the console, before anything is made of it. */

export interface Ff7Character {
    readonly id: number;
    /** As the player typed it; null when it has a letter we can't read. */
    readonly name: string | null;
    readonly level: number;
    readonly limit: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly exp: number;
    readonly expToNext: number;
    /** The ids of the weapon, armour and accessory worn, in the item slots' one numbering. */
    readonly worn: readonly number[];
    /** Has learned the limit break of the fourth level. */
    readonly knowsLastLimit: boolean;
    /** The enemy skills learned by the Enemy Skill materia worn, a bit for each. */
    readonly skills: number;
    /** The ids of the materia in the weapon and the armour. */
    readonly materia: readonly number[];
}

export interface Ff7Fighter {
    readonly slot: number;
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
}

/** A kind of enemy in the battle, by its place in the battle's own list. */
export interface Ff7EnemyKind {
    /** null when it has a letter we can't read. */
    readonly name: string | null;
    readonly level: number;
    /** The elements that do it twice the harm, by the game's numbers. */
    readonly weakTo: readonly number[];
}

export interface Ff7Spot {
    readonly x: number;
    readonly y: number;
    readonly height: number;
    /** In degrees as the game counts them; which way 0 points is the map's (`map.ts`). */
    readonly facingDeg: number;
}

export interface Ff7Raw {
    readonly mode: number;
    readonly prevMode: number;
    /** What the field last asked for (`FF7_ASKED`). */
    readonly asked: number;
    readonly field: number;
    readonly characters: readonly Ff7Character[];
    /** The ids in the three party slots, 0xFF for nobody. */
    readonly party: readonly number[];
    /** One bit for each character's id who can be called on. */
    readonly joined: number;
    /** How many of each item is held, by its id. */
    readonly items: ReadonlyMap<number, number>;
    /** The ids of the materia that nobody wears, one for each held. */
    readonly materia: readonly number[];
    /** The enemy skills learned by the Enemy Skill materia that nobody wears, a bit for each. */
    readonly skills: number;
    readonly gil: number;
    readonly seconds: number;
    readonly story: number;
    readonly disc: number;
    readonly keyItems: readonly number[];
    /** Which ground the World Map had when the game last left it. */
    readonly savedGround: number;
    /** The save's five banks of bytes (`FF7_ALL_BANKS`), where the fields' scripts leave their marks. */
    readonly banks: readonly number[];
    /** Which ground the World Map's program has loaded; null in any other program, and while one is taken away for another. */
    readonly ground: number | null;
    /** The player in a field, or on the World Map, and in a fight where it began; null in any other program, or before one is there. */
    readonly player: Ff7Spot | null;
    /** How big a person is in the field: 512 in most. */
    readonly fieldScale: number;
    /** The battle's fighters: the party's by slot 0 to 2, the enemies' by 4 to 9. */
    readonly fighters: readonly Ff7Fighter[];
    /** The kinds of enemy: an enemy's `who` is a place in here. */
    readonly enemyKinds: readonly Ff7EnemyKind[];
    /** One bit for each slot an enemy is in. */
    readonly enemyMask: number;
    /** One bit for each slot still in the fight; 0 until the fight begins. */
    readonly presentMask: number;
}

const at = (guest: number): bigint => BigInt(guest >>> 0);
const RAM_START = 0x80000000;
const RAM_END = 0x80200000;

const materiaWords = (buf: Bytes, from: number, slots: number): number[] =>
    Array.from({ length: slots }, (_, i) => buf.readUInt32LE(from + 4 * i)).filter(word => word !== FF7_EMPTY.materia);
const materiaIds = (words: readonly number[]): number[] => words.map(word => word & FF7_MATERIA_ID_MASK);
const skillsIn = (words: readonly number[]): number =>
    words.filter(word => (word & FF7_MATERIA_ID_MASK) === FF7_ENEMY_SKILL.materia).reduce((all, word) => all | (word >>> FF7_ENEMY_SKILL.shift), 0);

function characterAt(save: Bytes, slot: number): Ff7Character {
    const base = FF7_SAVE.characters + slot * FF7_SAVE.characterBytes;
    const byte = (offset: number): number => save.readUInt8(base + offset);
    const word = (offset: number): number => save.readUInt16LE(base + offset);
    const accessory = byte(FF7_CHARACTER.accessory);
    const materia = [FF7_CHARACTER.weaponMateria, FF7_CHARACTER.armourMateria].flatMap(from => materiaWords(save, base + from, FF7_CHARACTER.materiaSlots));
    return {
        id: byte(FF7_CHARACTER.id),
        name: readFf7Name(Array.from({ length: FF7_CHARACTER.nameBytes }, (_, i) => byte(FF7_CHARACTER.name + i))),
        level: byte(FF7_CHARACTER.level),
        limit: byte(FF7_CHARACTER.limit),
        hp: word(FF7_CHARACTER.hp),
        maxHp: word(FF7_CHARACTER.maxHp),
        mp: word(FF7_CHARACTER.mp),
        maxMp: word(FF7_CHARACTER.maxMp),
        exp: save.readUInt32LE(base + FF7_CHARACTER.exp),
        expToNext: save.readUInt32LE(base + FF7_CHARACTER.expToNext),
        worn: [
            FF7_ITEM.weapons + byte(FF7_CHARACTER.weapon),
            FF7_ITEM.armour + byte(FF7_CHARACTER.armour),
            ...(accessory === FF7_EMPTY.accessory ? [] : [FF7_ITEM.accessories + accessory]),
        ],
        materia: materiaIds(materia),
        skills: skillsIn(materia),
        knowsLastLimit: (word(FF7_CHARACTER.limitsLearned) & (1 << FF7_LAST_LIMIT_BIT)) !== 0,
    };
}

function itemsIn(save: Bytes): Map<number, number> {
    const held = new Map<number, number>();
    for (let slot = 0; slot < FF7_SAVE.itemSlots; slot++) {
        const word = save.readUInt16LE(FF7_SAVE.items + 2 * slot);
        const count = word >> FF7_ITEM.countShift;
        if (word === FF7_EMPTY.item || count === 0) continue;
        const id = word & FF7_ITEM.idMask;
        held.set(id, (held.get(id) ?? 0) + count);
    }
    return held;
}

const bytesOf = (buf: Bytes, from: number, count: number): number[] =>
    Array.from({ length: count }, (_, i) => buf.readUInt8(from + i));

const readSave = (save: Bytes) => {
    const materia = materiaWords(save, FF7_SAVE.materia, FF7_SAVE.materiaSlots);
    return {
        characters: Array.from({ length: FF7_SAVE.characterCount }, (_, slot) => characterAt(save, slot)),
        party: bytesOf(save, FF7_SAVE.party, FF7_SAVE.partySlots),
        joined: save.readUInt16LE(FF7_SAVE.joined),
        items: itemsIn(save),
        materia: materiaIds(materia),
        skills: skillsIn(materia),
        gil: save.readUInt32LE(FF7_SAVE.gil),
        seconds: save.readUInt32LE(FF7_SAVE.seconds),
        story: save.readUInt16LE(FF7_SAVE.story),
        disc: save.readUInt8(FF7_SAVE.disc),
        savedGround: save.readUInt8(FF7_SAVE.ground),
        banks: bytesOf(save, FF7_ALL_BANKS.from, FF7_ALL_BANKS.bytes),
        keyItems: bytesOf(save, FF7_SAVE.keyItems, FF7_SAVE.keyItemBytes),
    };
};

/** A read that failed; "nobody there" is a null `player`, which isn't one. */
const FAILED = 'failed';
type Failed = typeof FAILED;

function fieldPlayer(memory: GameMemory, fieldState: Bytes): Ff7Spot | null | Failed {
    const index = fieldState.readInt16LE(FF7_FIELD_STATE.playerIndex);
    const count = fieldState.readInt16LE(FF7_FIELD_STATE.entityCount);
    /* a scene with nobody to move, or a field still being set up */
    if (index < 0 || index >= Math.min(count, FF7_ENTITY.most)) return null;
    const entity = memory.read(at(FF7_RAM.fieldEntities + index * FF7_ENTITY.bytes), FF7_ENTITY.bytes);
    if (!entity) return FAILED;
    const unit = (offset: number): number => entity.readInt32LE(offset) / FF7_ENTITY.fraction;
    return {
        x: unit(FF7_ENTITY.x),
        y: unit(FF7_ENTITY.y),
        height: unit(FF7_ENTITY.height),
        facingDeg: (entity.readUInt8(FF7_ENTITY.facing) * 360) / FF7_ENTITY.turn,
    };
}

function worldPlayer(memory: GameMemory): Ff7Spot | null | Failed {
    const pointer = memory.read(at(FF7_RAM.worldPlayerPointer), 4);
    if (!pointer) return FAILED;
    const actor = pointer.readUInt32LE(0);
    /* cleared until the World Map is set up; before that the word is whatever was there last */
    if (actor < RAM_START || actor + FF7_WORLD_ACTOR.bytes > RAM_END || actor % 4 !== 0) return null;
    const held = memory.read(at(actor), FF7_WORLD_ACTOR.bytes);
    if (!held) return FAILED;
    const place = (i: number): number => held.readInt32LE(FF7_WORLD_ACTOR.place + 4 * i);
    const turned = held.readUInt16LE(FF7_WORLD_ACTOR.facing) % FF7_WORLD_ACTOR.turn;
    return { x: place(0), y: place(2), height: place(1), facingDeg: (turned * 360) / FF7_WORLD_ACTOR.turn };
}

function fighterAt(battle: Bytes, slot: number): Ff7Fighter {
    const base = FF7_BATTLE.fighters + slot * FF7_BATTLE.fighterBytes;
    return {
        slot,
        who: battle.readInt8(base + FF7_FIGHTER.who),
        level: battle.readUInt8(base + FF7_FIGHTER.level),
        hp: battle.readUInt32LE(base + FF7_FIGHTER.hp),
        maxHp: battle.readUInt32LE(base + FF7_FIGHTER.maxHp),
        mp: battle.readUInt16LE(base + FF7_FIGHTER.mp),
        maxMp: battle.readUInt16LE(base + FF7_FIGHTER.maxMp),
    };
}

function enemyKindAt(kinds: Bytes, kind: number): Ff7EnemyKind {
    const base = kind * FF7_ENEMY.bytes;
    const [affinities, how] = [FF7_ENEMY.affinities, FF7_ENEMY.affinityKinds].map(from => bytesOf(kinds, base + from, FF7_ENEMY.affinityCount));
    return {
        name: readFf7Name(bytesOf(kinds, base + FF7_ENEMY.name, FF7_ENEMY.nameBytes)),
        level: kinds.readUInt8(base + FF7_ENEMY.level),
        weakTo: (affinities ?? []).filter((_, i) => how?.[i] === FF7_ENEMY.weak),
    };
}

function readBattle(memory: GameMemory): Pick<Ff7Raw, 'fighters' | 'enemyKinds' | 'enemyMask' | 'presentMask'> | null {
    const battle = memory.read(at(FF7_RAM.battleState), FF7_BATTLE.fighters + FF7_BATTLE.fighterCount * FF7_BATTLE.fighterBytes);
    const kinds = memory.read(at(FF7_RAM.battleKinds), FF7_ENEMY.kinds * FF7_ENEMY.bytes);
    if (!battle || !kinds) return null;
    return {
        enemyMask: battle.readUInt16LE(FF7_BATTLE.enemyMask),
        presentMask: battle.readUInt16LE(FF7_BATTLE.presentMask),
        enemyKinds: Array.from({ length: FF7_ENEMY.kinds }, (_, kind) => enemyKindAt(kinds, kind)),
        fighters: Array.from({ length: FF7_BATTLE.fighterCount }, (_, slot) => fighterAt(battle, slot)),
    };
}

/** The field's people stay where they were through a fight; the game's own note of where the player left says that they are still these. */
function fieldLeftAt(memory: GameMemory, fieldState: Bytes): Ff7Spot | null | Failed {
    const player = fieldPlayer(memory, fieldState);
    if (player === null || player === FAILED) return player;
    const [x, y] = [fieldState.readInt16LE(FF7_FIELD_STATE.leftX), fieldState.readInt16LE(FF7_FIELD_STATE.leftY)];
    return Math.trunc(player.x) === x && Math.trunc(player.y) === y ? player : null;
}

function worldLeftAt(save: Bytes): Ff7Spot {
    const [first, second] = [save.readUInt32LE(FF7_SAVE.worldPlace), save.readUInt32LE(FF7_SAVE.worldPlace + 4)];
    return { x: first & 0x7ffff, y: second & 0x3ffff, height: second >>> 18, facingDeg: ((first >>> 24) * 360) / 256 };
}

interface Programs {
    readonly mode: number;
    readonly prevMode: number;
    readonly fieldState: Bytes;
    readonly save: Bytes;
}

function readPlayer(memory: GameMemory, { mode, prevMode, fieldState, save }: Programs): Ff7Spot | null | Failed {
    if (mode === FF7_MODE.field) return fieldPlayer(memory, fieldState);
    if (mode === FF7_MODE.world) return worldPlayer(memory);
    if (mode !== FF7_MODE.battle) return null;
    return prevMode === FF7_MODE.world ? worldLeftAt(save) : fieldLeftAt(memory, fieldState);
}

function worldGround(memory: GameMemory): number | null | Failed {
    const ground = memory.read(at(FF7_RAM.worldGround), 4);
    const stage = memory.read(at(FF7_RAM.worldStage), 4);
    if (!ground || !stage) return FAILED;
    return stage.readInt32LE(0) >= FF7_WORLD_CHANGING ? null : ground.readInt32LE(0);
}

function readOnce(memory: GameMemory): Ff7Raw | null {
    const mode = memory.read(at(FF7_RAM.gameState), 2);
    const prevMode = memory.read(at(FF7_RAM.prevGameState), 2);
    const field = memory.read(at(FF7_RAM.fieldMap), 2);
    const fieldState = memory.read(at(FF7_RAM.fieldState), FF7_FIELD_STATE.bytes);
    const save = memory.read(at(FF7_RAM.save), FF7_SAVE.bytes);
    if (!mode || !prevMode || !field || !fieldState || !save) return null;

    const running = mode.readInt16LE(0);
    const player = readPlayer(memory, { mode: running, prevMode: prevMode.readInt16LE(0), fieldState, save });
    /* the overlay that is loaded says what lies here: read it as a battle in a battle only */
    const battle = running === FF7_MODE.battle ? readBattle(memory) : { fighters: [], enemyKinds: [], enemyMask: 0, presentMask: 0 };
    const ground = running === FF7_MODE.world ? worldGround(memory) : null;
    if (player === FAILED || ground === FAILED || battle === null) return null;
    return {
        mode: running,
        prevMode: prevMode.readInt16LE(0),
        asked: fieldState.readUInt8(FF7_FIELD_STATE.asked),
        field: field.readInt16LE(0),
        ...readSave(save),
        player,
        fieldScale: fieldState.readInt16LE(FF7_FIELD_STATE.scale),
        ground,
        ...battle,
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readFf7Raw(memory: GameMemory): Ff7Raw | null {
    const tick = (): number | null => memory.read(at(FF7_RAM.frameTick), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
