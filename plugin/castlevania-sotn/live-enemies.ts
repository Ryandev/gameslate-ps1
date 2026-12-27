/*
 * What a live entity is as an enemy: its hit points, what it started with, and whether it's the
 * part of a boss the game counts (SOTN-61, SOTN-63). Facts from sotn-decomp: `InitializeEntity`
 * (`src/st/st_common.h`) copies an entity's hit points and flags from its `g_EnemyDefs` row, and
 * `HitDetection` (`src/st/collision.h`) takes a hit from the entity its `parent` names, or from
 * itself when it has none.
 */

/** Hit points from here up are never taken: the game marks what can't be hurt 0x7FFE or 0x7FFF. */
export const UNHURTABLE_HIT_POINTS = 0x7000;
/** `hitboxState`: the player's attacks can reach it. */
const HITBOX_CAN_BE_HIT = 2;
const FLAG_NOT_AN_ENEMY = 0x01000000;

export interface SotnLiveEntity {
    readonly entityId: number;
    readonly enemyId: number;
    readonly hitPoints: number;
    readonly hitboxState: number;
    readonly flags: number;
    /** the address of the entity that takes this one's hits, or 0 */
    readonly parent: number;
    /** where its own routine is, counted from 0 */
    readonly step: number;
    /** `ext.lesserDemon.unk8C`: only a Lesser Demon's */
    readonly lesserDemonHeld: number;
}

/** The two fields of an entity's `g_EnemyDefs` row it starts from. */
export interface SotnEnemyStart {
    readonly hitPoints: number;
    readonly flags: number;
}

export interface SotnEnemyHealth {
    readonly left: number;
    /** absent when its own code gave it more than its row */
    readonly full?: number;
}

/**
 * Whether it's drawn as an enemy. The game sets `FLAG_NOT_AN_ENEMY` on a real one too, once the
 * Faerie Scroll has shown its name on the first hit, so the flag alone doesn't say (SOTN-63): one
 * whose row has no such flag is still an enemy while it can be hurt. A part its own code flags
 * (the Vandal Sword's blade) can't be hit, or can't be hurt.
 */
export function isLiveEnemy(entity: SotnLiveEntity, start: SotnEnemyStart): boolean {
    if (entity.hitPoints <= 0) return false;
    if ((entity.flags & FLAG_NOT_AN_ENEMY) === 0) return true;
    if ((start.flags & FLAG_NOT_AN_ENEMY) !== 0 || entity.parent !== 0) return false;
    return (
        entity.hitPoints < UNHURTABLE_HIT_POINTS &&
        (entity.hitPoints < start.hitPoints || (entity.hitboxState & HITBOX_CAN_BE_HIT) !== 0)
    );
}

/**
 * The hit points a main enemy's own code gives it right after its row's: the full amount is these.
 * `live-enemies.test.ts` looks for others in the decomp.
 */
export const SOTN_OWN_FULL_HIT_POINTS: Readonly<Record<string, { enemyId: number; hitPoints: number }>> = {
    /* `st/nz1/e_vandal_sword.c` */
    ENEMY_VANDAL_SWORD: { enemyId: 0x0e4, hitPoints: 0x20 },
};
const OWN_FULL = new Map(Object.values(SOTN_OWN_FULL_HIT_POINTS).map(o => [o.enemyId, o.hitPoints]));

/** What an enemy starts with: its own code's hit points where it sets them, else its row's. */
export const fullHitPoints = (enemyId: number, rowHitPoints: number): number => OWN_FULL.get(enemyId) ?? rowHitPoints;

const LESSER_DEMON = 0x017;
const CANNOT_BE_HURT = 0x7fff;

/** `st/lib/e_lesser_demon.c` makes it unhurtable while it summons, and keeps its hit points aside. */
const hitPointsLeft = (entity: SotnLiveEntity): number =>
    entity.enemyId === LESSER_DEMON && entity.hitPoints === CANNOT_BE_HURT && entity.lesserDemonHeld > 0
        ? entity.lesserDemonHeld
        : entity.hitPoints;

/** Its hit points, or null for a part whose hits another entity takes and for what can't be hurt. */
export function enemyHealth(entity: SotnLiveEntity, start: SotnEnemyStart): SotnEnemyHealth | null {
    const left = hitPointsLeft(entity);
    const full = fullHitPoints(entity.enemyId, start.hitPoints);
    if (entity.parent !== 0 || left <= 0 || left >= UNHURTABLE_HIT_POINTS) return null;
    return { left, ...(left <= full ? { full } : {}) };
}

interface SotnBoss {
    /** `EnemyIDs` of the decomp's `include/enemies.h`, held to it by `live-enemies.test.ts` */
    readonly enemyId: number;
    /** the one entity of its stage that is the boss, where several share its row */
    readonly entityId?: number;
    /** the stages (`g_StageId`) where it's an ordinary enemy */
    readonly ordinaryIn?: readonly number[];
    /** the first `step` at which the scene before the fight has shown who it is */
    readonly shownFromStep?: number;
}

/** The Castle Entrance's pair (`st/np3`, the stage of a return there) and the Cave's. */
const SLOGRA_GAIBON_ORDINARY = [0x07, 0x25];

export const SOTN_BOSSES: Readonly<Record<string, SotnBoss>> = {
    /* `st/st0/2C564.c`: `EntityDracula`; his body and what he leaves behind share the row */
    ENEMY_DRACULA: { enemyId: 0x0a9, entityId: 0x1a },
    ENEMY_GREATER_DEMON: { enemyId: 0x0ac },
    ENEMY_SLOGRA: { enemyId: 0x0f3, ordinaryIn: SLOGRA_GAIBON_ORDINARY },
    ENEMY_GAIBON: { enemyId: 0x0fe, ordinaryIn: SLOGRA_GAIBON_ORDINARY },
    ENEMY_DOPPLEGANGER10: { enemyId: 0x0fd },
    ENEMY_HIPPOGRYPH: { enemyId: 0x12c },
    ENEMY_MINOTAURUS: { enemyId: 0x0cb },
    ENEMY_WEREWOLF_ARE: { enemyId: 0x0ce },
    ENEMY_OLROX: { enemyId: 0x032 },
    /* his second form: which of its entities takes the hits isn't decompiled, so it has no health */
    ENEMY_OLROX_2: { enemyId: 0x037 },
    ENEMY_SCYLLA_WYRM: { enemyId: 0x126 },
    ENEMY_SCYLLA: { enemyId: 0x11f },
    /* the scene's Lisa until `SUCCUBUS_CS_4` (`st/dre/e_succubus.c`) */
    ENEMY_SUCCUBUS: { enemyId: 0x156, shownFromStep: 4 },
    ENEMY_CERBEROS: { enemyId: 0x16b },
    /* the core; each piece of its shell has hit points of its own */
    ENEMY_GRANFALOON: { enemyId: 0x127 },
    ENEMY_RICHTER: { enemyId: 0x133 },
    ENEMY_LESSER_DEMON: { enemyId: 0x017, ordinaryIn: [0x2c] },
    ENEMY_KARASUMAN: { enemyId: 0x118, ordinaryIn: [0x24] },
    ENEMY_DARKWING_BAT: { enemyId: 0x111 },
    ENEMY_MEDUSA: { enemyId: 0x16e },
    ENEMY_THE_CREATURE: { enemyId: 0x172 },
    ENEMY_AKMODAN_II: { enemyId: 0x10b },
    ENEMY_DEATH: { enemyId: 0x164 },
    ENEMY_DEATH_2: { enemyId: 0x169 },
    ENEMY_DOPPLEGANGER40: { enemyId: 0x174 },
    ENEMY_BEEZELBUB: { enemyId: 0x144 },
    ENEMY_FAKE_TREVOR: { enemyId: 0x148 },
    ENEMY_FAKE_GRANT: { enemyId: 0x14e },
    ENEMY_FAKE_SYPHA: { enemyId: 0x151 },
    ENEMY_GALAMOTH: { enemyId: 0x0c6 },
    ENEMY_SHAFT: { enemyId: 0x15f },
    /* unseen behind the scene until `DRAC_COME_FROM_BACK` (`boss/rbo6/e_dracula.c`) */
    ENEMY_DRACULA_LV98: { enemyId: 0x17b, shownFromStep: 2 },
};

const BOSS_BY_ENEMY_ID = new Map(Object.values(SOTN_BOSSES).map(b => [b.enemyId, b]));

/** Whether it's a boss the game itself hasn't shown yet, whose name would give the scene away. */
export const isBossUnshown = ({ enemyId, step }: SotnLiveEntity): boolean =>
    step < (BOSS_BY_ENEMY_ID.get(enemyId)?.shownFromStep ?? 0);

const NOTES_KEY_PREFIX = 'enemy-id-';

/** Whether an actor-notes entry is a live enemy's own (`enemyNotesKey`). */
export const isEnemyNotesKey = (key: string): boolean => key.startsWith(NOTES_KEY_PREFIX);

/**
 * The actor-notes entry of a live enemy: its own row of the enemy table, as names repeat (SOTN-148). A
 * boss that is an ordinary enemy elsewhere has two, since its code drops nothing in the boss fight
 * (`st/lib/e_lesser_demon.c`, `st/nz1/e_karasuman.c` clear the drop flags). The file has an entry only
 * where the name's own card doesn't do; the app falls back to that one.
 */
export const enemyNotesKey = (enemyId: number, foughtAsBoss = false): string =>
    `${NOTES_KEY_PREFIX}${enemyId}${foughtAsBoss && BOSS_BY_ENEMY_ID.get(enemyId)?.ordinaryIn ? '-boss' : ''}`;

/** The bosses met as ordinary enemies too. */
export const isAlsoOrdinary = (enemyId: number): boolean => BOSS_BY_ENEMY_ID.get(enemyId)?.ordinaryIn !== undefined;

/** A dead enemy's place is taken by one of these, which keeps its enemy id. */
const EXPLOSIONS = [0x02, 0x06];

/**
 * 'boss' is the one entity of a boss the game counts the hits on; 'bossPart' any other of its
 * entities; 'piece' something of an enemy's that can't be hit (Gaibon's leg, an after-image).
 */
export type SotnEnemyRole = 'boss' | 'bossPart' | 'piece' | 'enemy';

/**
 * What each entity of one sample is, asked in slot order of every entity with an enemy id, the dead
 * and the hidden too. An enemy makes its pieces in the slots after its own, many from its own row
 * with no `parent`: so the first of an id is the enemy, and stays so while it dies, or a piece left
 * behind would pass for it with all its hit points.
 */
export function createEnemyRoles(stageId: number): (entity: SotnLiveEntity) => SotnEnemyRole {
    const firstOf = new Map<number, number>();
    return entity => {
        const { enemyId, entityId } = entity;
        const boss = BOSS_BY_ENEMY_ID.get(enemyId);
        const isBossHere = boss !== undefined && !boss.ordinaryIn?.includes(stageId);
        if (entity.parent !== 0) return isBossHere ? 'bossPart' : 'enemy';
        if (isBossHere && boss.entityId !== undefined && boss.entityId !== entityId) return 'bossPart';
        const first = firstOf.get(enemyId);
        if (first === undefined) {
            if (isBossHere || !EXPLOSIONS.includes(entityId)) firstOf.set(enemyId, entityId);
            return isBossHere ? 'boss' : 'enemy';
        }
        if (first !== entityId && (entity.hitboxState & HITBOX_CAN_BE_HIT) === 0) return 'piece';
        return isBossHere ? 'bossPart' : 'enemy';
    };
}
