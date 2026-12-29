import { consolePsx } from '../fake-psx.js';
import { FF7_BATTLE, FF7_CHARACTER, FF7_ENEMY, FF7_ENTITY, FF7_FIELD_STATE, FF7_FIGHTER, FF7_GROUND, FF7_RAM, FF7_SAVE, FF7_WORLD_ACTOR } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. Values that
 * could be read from two places differ between them, so a test tells which was read. */

export const PLAYER = 2;
export const WORLD_ACTOR = 0x80109d74;
/** The save's HP of the leader, and the battle's. */
export const LEADER_HP = { save: 314, battle: 271 } as const;

/** The player's record as the game leaves it while a place loads. */
export function clearPlayer({ write }: ReturnType<typeof seedFf7Console>): void {
    const base = FF7_RAM.fieldEntities + PLAYER * FF7_ENTITY.bytes;
    for (const at of [FF7_ENTITY.x, FF7_ENTITY.y, FF7_ENTITY.height]) write(base + at, 4, 0);
}

export function seedFf7Console(mode = 1) {
    const psx = consolePsx('test');
    const { write, writeU32, writeBytes } = psx;
    const save = (offset: number, size: 1 | 2, value: number): void => write(FF7_RAM.save + offset, size, value);

    write(FF7_RAM.gameState, 2, mode);
    write(FF7_RAM.prevGameState, 2, 1);
    write(FF7_RAM.fieldMap, 2, 123);
    writeU32(FF7_RAM.frameTick, 5000);
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.playerIndex, 2, PLAYER);
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.entityCount, 2, 4);
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.asked, 1, 0);
    /* where the player is below, in whole units */
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.leftX, 2, -40);
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.leftY, 2, 250);
    write(FF7_RAM.fieldState + FF7_FIELD_STATE.scale, 2, 400);

    /* people 1 and 2 stand apart: 2 is the player */
    for (const [i, x] of [[1, 900], [PLAYER, -40]] as const) {
        const base = FF7_RAM.fieldEntities + i * FF7_ENTITY.bytes;
        write(base + FF7_ENTITY.x, 4, x * 4096);
        write(base + FF7_ENTITY.y, 4, 250.5 * 4096);
        write(base + FF7_ENTITY.height, 4, 17 * 4096);
        write(base + FF7_ENTITY.facing, 1, 64);
    }

    for (let slot = 0; slot < FF7_SAVE.characterCount; slot++) {
        const base = FF7_SAVE.characters + slot * FF7_SAVE.characterBytes;
        const word = (offset: number, value: number): void => save(base + offset, 2, value);
        save(base + FF7_CHARACTER.id, 1, slot);
        save(base + FF7_CHARACTER.level, 1, 10 + slot);
        save(base + FF7_CHARACTER.limit, 1, 100 + slot);
        /* "Ab" in the game's letters */
        writeBytes(FF7_RAM.save + base + FF7_CHARACTER.name, Uint8Array.of(0x21, 0x42, 0xff));
        save(base + FF7_CHARACTER.weapon, 1, slot);
        save(base + FF7_CHARACTER.armour, 1, slot);
        save(base + FF7_CHARACTER.accessory, 1, 0xff);
        word(FF7_CHARACTER.hp, LEADER_HP.save + slot);
        word(FF7_CHARACTER.maxHp, 400 + slot);
        word(FF7_CHARACTER.mp, 50 + slot);
        word(FF7_CHARACTER.maxMp, 60 + slot);
        writeU32(FF7_RAM.save + base + FF7_CHARACTER.exp, 7000 + slot);
        writeU32(FF7_RAM.save + base + FF7_CHARACTER.expToNext, 800 + slot);
        for (let i = 0; i < 2 * FF7_CHARACTER.materiaSlots; i++) {
            writeU32(FF7_RAM.save + base + FF7_CHARACTER.weaponMateria + 4 * i, 0xffffffff);
        }
    }
    /* the leader's first weapon slot */
    writeU32(FF7_RAM.save + FF7_SAVE.characters + FF7_CHARACTER.weaponMateria, (1234 << 8) | 0x31);
    /* characters 0 and 4, and an empty third slot; 0, 1 and 4 have joined */
    writeBytes(FF7_RAM.save + FF7_SAVE.party, Uint8Array.of(0, 4, 0xff));
    save(FF7_SAVE.joined, 2, 0b10011);

    for (let i = 0; i < FF7_SAVE.itemSlots; i++) save(FF7_SAVE.items + 2 * i, 2, 0xffff);
    save(FF7_SAVE.items, 2, (12 << 9) | 3);
    /* an accessory: past the 8 bits of the plain items */
    save(FF7_SAVE.items + 4, 2, (1 << 9) | 0x120);
    for (let i = 0; i < FF7_SAVE.materiaSlots; i++) writeU32(FF7_RAM.save + FF7_SAVE.materia + 4 * i, 0xffffffff);
    writeU32(FF7_RAM.save + FF7_SAVE.materia + 8, (55 << 8) | 0x31);
    writeU32(FF7_RAM.save + FF7_SAVE.materia + 12, 0x35);

    writeU32(FF7_RAM.save + FF7_SAVE.gil, 4321);
    writeU32(FF7_RAM.save + FF7_SAVE.seconds, 3661);
    save(FF7_SAVE.story, 2, 341);
    save(FF7_SAVE.disc, 1, 1);
    /* the World Map was last left from the snowfield; it is the overworld that is loaded now */
    save(FF7_SAVE.ground, 1, FF7_GROUND.snowfield);
    writeU32(FF7_RAM.worldGround, FF7_GROUND.overworld);
    writeU32(FF7_RAM.worldStage, 1);
    writeBytes(FF7_RAM.save + FF7_SAVE.keyItems, Uint8Array.of(0b1000_0001, 0, 0, 0, 0, 0, 0b100, 0));

    /* where the World Map was left, apart from where its program has the player */
    writeU32(FF7_RAM.save + FF7_SAVE.worldPlace, ((64 << 24) | 160_000) >>> 0);
    writeU32(FF7_RAM.save + FF7_SAVE.worldPlace + 4, ((700 << 18) | 80_000) >>> 0);

    writeU32(FF7_RAM.worldPlayerPointer, WORLD_ACTOR);
    const place = WORLD_ACTOR + FF7_WORLD_ACTOR.place;
    write(place, 4, 150_000);
    write(place + 4, 4, -300);
    write(place + 8, 4, 90_000);
    write(WORLD_ACTOR + FF7_WORLD_ACTOR.facing, 2, 1024);
    return psx;
}

/** Gives the battle's kind number `kind` a name, a level and what counts for it: pairs of an element and how. */
export function writeKind({ writeBytes }: ReturnType<typeof seedFf7Console>, kind: number, name: string, level: number, affinities: readonly (readonly [number, number])[] = []): void {
    const base = FF7_RAM.battleKinds + kind * FF7_ENEMY.bytes;
    writeBytes(base + FF7_ENEMY.name, Uint8Array.of(...[...name].map(c => c.charCodeAt(0) - 0x20), 0xff));
    writeBytes(base + FF7_ENEMY.level, Uint8Array.of(level));
    const eight = (i: 0 | 1): Uint8Array => Uint8Array.from({ length: FF7_ENEMY.affinityCount }, (_, at) => affinities[at]?.[i] ?? 0xff);
    writeBytes(base + FF7_ENEMY.affinities, eight(0));
    writeBytes(base + FF7_ENEMY.affinityKinds, eight(1));
}

/** A battle over the console above: the party's two, and enemies in the first and third places. */
export function seedFf7Battle(prevMode = 1) {
    const psx = seedFf7Console(2);
    const { write, writeU32 } = psx;
    write(FF7_RAM.prevGameState, 2, prevMode);
    write(FF7_RAM.battleState + FF7_BATTLE.enemyMask, 2, 0b101_0000);
    write(FF7_RAM.battleState + FF7_BATTLE.presentMask, 2, 0b001_0011);
    for (let slot = 0; slot < FF7_BATTLE.fighterCount; slot++) {
        const base = FF7_RAM.battleState + FF7_BATTLE.fighters + slot * FF7_BATTLE.fighterBytes;
        const hp = { 0: LEADER_HP.battle, 1: 0, 4: 90, 5: 77, 6: 0 }[slot];
        write(base + FF7_FIGHTER.who, 1, { 0: 0, 1: 4, 4: 0, 5: 1, 6: 2 }[slot] ?? -1);
        write(base + FF7_FIGHTER.level, 1, 20 + slot);
        writeU32(base + FF7_FIGHTER.hp, hp ?? 0);
        writeU32(base + FF7_FIGHTER.maxHp, 500 + slot);
        write(base + FF7_FIGHTER.mp, 2, 30 + slot);
        write(base + FF7_FIGHTER.maxMp, 2, 40 + slot);
    }
    return psx;
}
