/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { VS_ACTOR } from './addresses.js';

/*
 * What a live actor is in a fight: its hit points, and whether it's a boss (VS-12, VS-13). Which
 * kinds are bosses is a list, since the game keeps no such word: `Actor.subType` of each boss a
 * boss guide lists, where the player's disc agrees by placing that kind in three rooms or fewer (of
 * those the game counts: the two it doesn't, 428 and 429, hold a mix of everything). The Shadow,
 * which the guide calls a lesser boss, isn't here: the disc has one kind for all of them.
 */
export const VS_BOSS_SUBTYPES: ReadonlyMap<number, string> = new Map([
    [45, 'Lich'],
    [49, 'Death'],
    [81, 'Harpy'],
    [89, 'Air Elemental'],
    [91, 'Djinn'],
    [93, 'Fire Elemental'],
    [95, 'Ifrit'],
    [97, 'Earth Elemental'],
    [99, 'Dao'],
    [101, 'Water Elemental'],
    [103, 'Marid'],
    [105, 'Dark Elemental'],
    [107, 'Nightmare'],
    [109, 'Dullahan'],
    [111, 'Nightstalker'],
    [113, 'Last Crusader'],
    [115, 'Minotaur'],
    /* the same boss again, once Ashley has left the room and come back */
    [116, 'Minotaur Lord'],
    [117, 'Minotaur Lord'],
    [119, 'Minotaur Zombie'],
    [121, 'Ogre'],
    [123, 'Ogre Lord'],
    [125, 'Ogre Zombie'],
    [127, 'Golem'],
    [129, 'Iron Golem'],
    [131, 'Damascus Golem'],
    [133, 'Kali'],
    [135, 'Ravana'],
    [137, 'Asura'],
    [139, 'Giant Crab'],
    [141, 'Iron Crab'],
    [143, 'Damascus Crab'],
    [145, 'Wyvern'],
    [149, 'Wyvern Knight'],
    [151, 'Wyvern Queen'],
    [153, 'Dragon'],
    [155, 'Sky Dragon'],
    [157, 'Flame Dragon'],
    [159, 'Earth Dragon'],
    [161, 'Snow Dragon'],
    [163, 'Arch Dragon'],
    [165, 'Dark Dragon'],
    [167, 'Dragon Zombie'],
    [171, 'Guildenstern'],
    [173, 'Guildenstern'],
    [182, 'Rosencrantz'],
    [228, 'Tieger'],
    [230, 'Neesa'],
    [234, 'Duane'],
    [236, 'Grissom'],
    [252, 'Dark Crusader'],
]);

const NO_KIND = 0;

/** Sydney fights beside Ashley against Grissom, on the foes' side of the game's actor list. */
const ALLY_SUBTYPES: ReadonlySet<number> = new Set([197]);

export interface VsFighter {
    readonly role: number;
    readonly subType: number;
    /** `vs_ActorStats.currentHP` and `maxHP`; null where the actor has no stats */
    readonly hp: number | null;
    readonly maxHp: number | null;
}

/**
 * A foe on the Map. A scene's props and stand-ins sit on the same list, on the foes' side: some have no
 * kind at all, and the rest never fight, so while a scene plays only who is fighting counts.
 */
export const isVsEnemy = (actor: VsFighter, inScene: boolean): boolean =>
    (actor.role & VS_ACTOR.ROLE_ENEMY_MASK) !== 0 &&
    actor.subType !== NO_KIND &&
    !ALLY_SUBTYPES.has(actor.subType) &&
    (!inScene || (actor.role & VS_ACTOR.ROLE_ENGAGED) !== 0);

export const isVsFriend = (actor: VsFighter): boolean =>
    (actor.role & VS_ACTOR.ROLE_NPC) !== 0 || ALLY_SUBTYPES.has(actor.subType);

/** Engaged, and not put to sleep by its scene (`setActorAwake` adds a bit to the role). */
const isFighting = (actor: VsFighter): boolean => actor.role === VS_ACTOR.ROLE_ENGAGED;

/**
 * The hit points a fight ends on: the body parts have their own, but a foe falls when these reach
 * 0. None for an actor that isn't fighting (`actorRoleDisengagedEnemy`): the game gives a scene's
 * people and props a stand-in 100, or 0 of 0.
 */
export function vsEnemyHealth(actor: VsFighter): { left: number; full: number } | null {
    if (!isFighting(actor)) return null;
    if (actor.hp === null || actor.maxHp === null || actor.hp < 0 || actor.maxHp <= 0) return null;
    return { left: actor.hp, full: actor.maxHp };
}

/** A boss whose fight is on. */
export const isVsBossFighting = (actor: VsFighter): boolean =>
    isFighting(actor) && VS_BOSS_SUBTYPES.has(actor.subType);
