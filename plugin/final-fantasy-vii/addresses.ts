import { CONSTANTS, OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';

/*
 * Where the US release keeps what the decoder reads. `decomp-addresses.ts` is generated from
 * Xeeynamo/ff7-decomp's symbol lists and a compiled probe of its headers (facts only: that project
 * is AGPL-3.0, and none of its code or text is here). What the probe can't say is below, each with
 * its source. The decomp covers Disc 1's program; all three US discs boot that very program (README).
 */

export const FF7_GAME_ID = 'final-fantasy-vii';

export interface Ff7Build {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    readonly disc: 1 | 2 | 3;
    /** The data track of each good copy of the disc: the one read here first, then the published one where that is another file (README). */
    readonly sha1s: readonly string[];
}

/** The builds whose memory is known to be laid out as here: ids and first sha1s as `mabel drive sha1` gave them. */
export const FF7_BUILDS: readonly Ff7Build[] = [
    { id: 'SCUS-94163.580ff3b7', disc: 1, sha1s: ['b826223c713e2d25b05512e16b362d29ceecab37', '1f890164ac4daeba07def64bb5b636bfaa1d3ab9'] },
    { id: 'SCUS-94164.580ff3b7', disc: 2, sha1s: ['9b8456c661722b032e24f2596840b06ea5cbdd46'] },
    { id: 'SCUS-94165.580ff3b7', disc: 3, sha1s: ['3328a03660fb306006154212234f5d1d35e32fb4', '0d9614fcd1288bbff2c53e690c6f626d3ac28fd0'] },
];

const save = SYMBOLS.Savemap;
const bank1 = OFFSETS['SaveWork.memory_bank_1'];

export const FF7_RAM = {
    gameState: SYMBOLS.g_GameState,
    prevGameState: SYMBOLS.g_PrevGameState,
    fieldState: SYMBOLS.g_FieldState,
    fieldMap: SYMBOLS.g_FieldCurrentMap,
    fieldEntities: SYMBOLS.g_FieldEntity,
    battleState: SYMBOLS.g_BattleState,
    /** The records of the up to three kinds of enemy in the battle, as the disc's fight file has them. */
    battleKinds: SYMBOLS.g_BattleWork + OFFSETS['BattleWork.enemy'],
    save,
    /** Moves every frame in play, and stands still while the game copies the save block. */
    frameTick: save + OFFSETS['SaveWork.game_timer_fraction'],
    /**
     * The world overlay's pointer to the actor the player moves. The decomp has no name for it, only
     * a comment beside the address (`src/world/world.h`), so no symbol list can check it.
     */
    worldPlayerPointer: 0x8010ad40,
    /* two more of the overlay's words with no name in the decomp: its code (`src/world/world.c`) returns the
     * first as the number of the ground it has loaded, and keeps in the second how far a change of ground is */
    worldGround: 0x800e5634,
    worldStage: 0x800e566c,
} as const;

/** The program that is running: what `gameState` holds. */
export const FF7_MODE = {
    field: CONSTANTS.GAMESTATE_FIELD,
    battle: CONSTANTS.GAMESTATE_BATTLE,
    world: CONSTANTS.GAMESTATE_WORLD,
    battleLoader: CONSTANTS.GAMESTATE_BROM,
    menu: CONSTANTS.GAMESTATE_MENU,
    firstMinigame: CONSTANTS.GAMESTATE_HIGHWAY,
    changeDisc: CONSTANTS.GAMESTATE_CHANGE_DISK,
    menuCommand: CONSTANTS.GAMESTATE_MENU_COMMANND,
    snowboard2: CONSTANTS.GAMESTATE_SNOWBOARD2,
    loadSounds: CONSTANTS.GAMESTATE_LOAD_INSTR2,
} as const;

/** What a field has just asked the game to do. */
export const FF7_ASKED = {
    changeField: CONSTANTS.EVTCMD_FIELD_MAP_CHANGE,
    loadMovie: CONSTANTS.EVTCMD_LOAD_MOVIE,
    playMovie: CONSTANTS.EVTCMD_PLAY_MOVIE,
    endingMovie: CONSTANTS.EVTCMD_PLAY_ENDING_FMV,
    titleScreen: CONSTANTS.EVTCMD_TITLE_SCREEN,
    gameOver: CONSTANTS.EVTCMD_GAME_OVER,
} as const;

/** Offsets into the save block (`Savemap`, 0x10F4 bytes), read whole. */
export const FF7_SAVE = {
    bytes: SIZES.SaveWork,
    characters: OFFSETS['SaveWork.party'],
    characterCount: 9,
    characterBytes: SIZES.SavePartyMember,
    party: OFFSETS['SaveWork.partyID'],
    /** One bit for each character's id: who can be called on now, in the party or not. */
    joined: OFFSETS['SaveWork.phs_visibility_mask'],
    partySlots: 3,
    items: OFFSETS['SaveWork.inventory'],
    itemSlots: 320,
    materia: OFFSETS['SaveWork.materia'],
    materiaSlots: 200,
    gil: OFFSETS['SaveWork.gil'],
    seconds: OFFSETS['SaveWork.time'],
    /**
     * How far the story is, a u16: the first word of the field scripts' variables. The decomp doesn't
     * name it; the community's save map (Final Fantasy Inside wiki, "Savemap") does.
     */
    story: bank1,
    /** One bit for each of 64 key items; the decomp's item menu reads them here, and the wiki agrees. */
    keyItems: bank1 + 0x40,
    keyItemBytes: 8,
    /**
     * The disc the story wants: 1 from New Game on, 0 while no game is loaded. The decomp compares it
     * with the disc in the drive and clears it before the title screen.
     */
    disc: OFFSETS['SaveWork.memory_bank_4'],
    /** Which ground the World Map had when the game last left it, for a fight met there. */
    ground: OFFSETS['SaveWork.memory_bank_4'] + 0xfe,
    /**
     * Where the player was when the World Map was last left, for a fight too, in two u32: x in 19 bits and the
     * facing in the top 8, then y in 18 bits and the height in 14 (Final Fantasy Inside wiki, "Savemap").
     */
    worldPlace: OFFSETS['SaveWork.memory_bank_4'] + 0xb8,
} as const;

/**
 * The save's five banks of bytes, which the fields' scripts keep their marks in, end to end. A script names
 * each by either of two numbers, one for bytes and one for words (Final Fantasy Inside wiki, "Savemap").
 */
export const FF7_BANK_BYTES = 0x100;
export const FF7_BANKS: ReadonlyMap<number, number> = new Map([[1, 0], [2, 0], [3, 1], [4, 1], [11, 2], [12, 2], [13, 3], [14, 3], [7, 4], [15, 4]]);
export const FF7_ALL_BANKS = { from: bank1, bytes: 5 * FF7_BANK_BYTES } as const;

/** The grounds the World Map's program loads, by the game's number. */
export const FF7_GROUND = { overworld: 0, seabed: 2, snowfield: 3 } as const;
/** From this stage on the World Map's program is taking one ground away for another. */
export const FF7_WORLD_CHANGING = 6;

/**
 * Lasting marks of the fields' own scripts, each a bit of the save's banks, by the byte from the first bank on.
 * Read off the disc (`fields.disc.test.ts`), which also has that none is ever cleared: field 317 sets the first
 * when its guard is beaten, 384 the second when the plane has left Junon, 361 the third as the parade ends, and
 * 564 the last once the captain in the rocket has been heard.
 */
export const FF7_MARKS = {
    nibelGuardBeaten: { index: 232, bit: 5 },
    planeGone: { index: 232, bit: 2 },
    paradeOver: { index: FF7_BANK_BYTES + 0xeb, bit: 4 },
    captainHeard: { index: FF7_BANK_BYTES + 0x82, bit: 6 },
} as const;

/** Offsets into one character's record. */
export const FF7_CHARACTER = {
    id: OFFSETS['SavePartyMember.char_id'],
    level: OFFSETS['SavePartyMember.level'],
    /** 0 to 255: how full the Limit gauge is. */
    limit: OFFSETS['SavePartyMember.limit_charge'],
    name: OFFSETS['SavePartyMember.name'],
    nameBytes: 12,
    weapon: OFFSETS['SavePartyMember.weapon'],
    armour: OFFSETS['SavePartyMember.armor'],
    accessory: OFFSETS['SavePartyMember.accessory'],
    /** One bit for each limit break learned, three to a level (`FF7_LAST_LIMIT_BIT`). */
    limitsLearned: OFFSETS['SavePartyMember.limit_learn'],
    hp: OFFSETS['SavePartyMember.curHP'],
    maxHp: OFFSETS['SavePartyMember.hp_max'],
    mp: OFFSETS['SavePartyMember.curMP'],
    maxMp: OFFSETS['SavePartyMember.mp_max'],
    exp: OFFSETS['SavePartyMember.exp'],
    expToNext: OFFSETS['SavePartyMember.exp_to_next_level'],
    weaponMateria: OFFSETS['SavePartyMember.materia_weapon'],
    armourMateria: OFFSETS['SavePartyMember.materia_armor'],
    materiaSlots: 8,
} as const;

export const FF7_EMPTY = {
    partySlot: 0xff,
    item: 0xffff,
    materia: 0xffffffff,
    accessory: 0xff,
} as const;

/** An item slot is one u16: which item in the low 9 bits, how many in the high 7. */
export const FF7_ITEM = { idMask: 0x1ff, countShift: 9, weapons: 0x80, armour: 0x100, accessories: 0x120, end: 0x140 } as const;
/** A materia is one u32: which in the low byte, its AP above. */
export const FF7_MATERIA_ID_MASK = 0xff;
/** In place of AP this one holds a bit for each enemy skill it has learned, in the order of the kernel's list. */
export const FF7_ENEMY_SKILL = { materia: 44, skills: 24, shift: 8 } as const;
/** The first of the fourth level, which has only one. */
export const FF7_LAST_LIMIT_BIT = 9;

export const FF7_FIELD_STATE = {
    asked: OFFSETS['FieldState.eventCmd'],
    playerIndex: OFFSETS['FieldState.pcModelId'],
    entityCount: OFFSETS['FieldState.modelCount'],
    /** Two i16: where the player stood when the field was last left, for a fight too. */
    leftX: OFFSETS['FieldState.pcPosX'],
    leftY: OFFSETS['FieldState.pcPosY'],
    /** How big a person is in the field, 512 in most. */
    scale: OFFSETS['FieldState.currentFieldScale'],
    bytes: SIZES.FieldState,
} as const;

/** Offsets into one of a field's people or things. Its place is in 1/4096ths of a unit. */
export const FF7_ENTITY = {
    bytes: SIZES.FieldEntity,
    x: OFFSETS['FieldEntity.PosX'],
    y: OFFSETS['FieldEntity.PosY'],
    height: OFFSETS['FieldEntity.PosZ'],
    facing: OFFSETS['FieldEntity.Dir'],
    triangle: OFFSETS['FieldEntity.PosI'],
    fraction: 4096,
    /** How many facings make a turn. */
    turn: 256,
    /** What fits between the array and the next symbol the game keeps (`g_FieldMapVars`, 0x80075E24). */
    most: 30,
} as const;

export const FF7_BATTLE = {
    enemyMask: OFFSETS['BattleState.enemyUnitMask'],
    /** Everyone still in the fight, a bit a slot. One who falls or runs away leaves it; `enemyMask` keeps them. */
    presentMask: OFFSETS['BattleState.allUnitsMask'],
    fighters: OFFSETS['BattleState.combatant'],
    fighterBytes: SIZES.BattleUnit,
    fighterCount: CONSTANTS.NUM_BATTLE_ACTOR,
    /** Slots 0 to 2 are the party, 3 the battle's own, and the last six the enemies. */
    firstEnemy: CONSTANTS.NUM_BATTLE_ACTOR - CONSTANTS.NUM_ENEMY,
} as const;

export const FF7_FIGHTER = {
    /** Who: a character's id, an enemy's kind (0 to 2), or -1 for nobody. */
    who: OFFSETS['BattleUnit.actorId'],
    level: OFFSETS['BattleUnit.level'],
    mp: OFFSETS['BattleUnit.curMP'],
    maxMp: OFFSETS['BattleUnit.maxMP'],
    hp: OFFSETS['BattleUnit.curHP'],
    maxHp: OFFSETS['BattleUnit.maxHP'],
} as const;

/** Offsets into the record of one kind of enemy. */
export const FF7_ENEMY = {
    bytes: SIZES.SceneEnemy,
    kinds: CONSTANTS.NUM_ENEMY_TYPES,
    name: OFFSETS['SceneEnemy.name'],
    nameBytes: 32,
    level: OFFSETS['SceneEnemy.level'],
    /** Eight elements or states that count for it, and beside each how: 0xFF for none. */
    affinities: OFFSETS['SceneEnemy.affinityIds'],
    affinityKinds: OFFSETS['SceneEnemy.affinityTypes'],
    affinityCount: 8,
    /** Twice the harm. Seen on the disc: Guard Scorpion has it for Bolt, Aps for Fire. */
    weak: 2,
    /** Half the harm, none, and healed by it (Final Fantasy Inside wiki, "Battle scenes"). */
    half: 4,
    none: 5,
    absorbs: 6,
    hp: OFFSETS['SceneEnemy.hp'],
    /**
     * What it carries (the same page): four chances a byte each, with the top bit set for what is stolen rather than left
     * behind, then the four things, two bytes each, and the thing it becomes by Morph. 0xFFFF for none.
     */
    carriedChances: 0x88,
    carried: 0x8c,
    carriedCount: 4,
    stolen: 0x80,
    morph: 0xa0,
    nothing: 0xffff,
} as const;

/** One fight's scene on the disc, unpacked. It begins with the number of each kind's shape, a u16 each (the wiki, "Battle Scenes"). */
export const FF7_SCENE = { models: 0, enemies: OFFSETS['SceneContainer.enemy'] } as const;

export const FF7_WORLD_ACTOR = {
    bytes: SIZES.WorldActor,
    /** x, height, z: three i32. */
    place: OFFSETS['WorldActor.pos'],
    /** An i16, taken as 4096 to a turn, the console's own angles: the decomp gives no unit. */
    facing: OFFSETS['WorldActor.facing'],
    turn: 4096,
} as const;
