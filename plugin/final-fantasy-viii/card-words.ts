import { FF8_COMMON_CARDS } from './names.js';
import { ff8SideAlsoFor, ff8SideFor, type Ff8Side } from './side-quests.js';

/** Eleven cards a level. The first five levels are enemies one meets, the next two are fights of the story, the rest one of a kind. */
export const FF8_CARD_LEVEL = 11;
const ENEMY_LEVELS = 5;

/** A side quest whose prize the card is, or is among. */
export const ff8CardSide = (name: string): Ff8Side | undefined => ff8SideFor(`${name} Card`) ?? ff8SideAlsoFor(`${name} Card`);
export function ff8WhereCard(name: string, i: number): string {
    const side = ff8CardSide(name);
    if (side !== undefined) return side.where;
    if (i >= FF8_COMMON_CARDS) return 'Left by the one it shows, once beaten.';
    if (Math.floor(i / FF8_CARD_LEVEL) < ENEMY_LEVELS) return 'Weaken the enemy itself and use Card on it, or win it from a player.';
    return 'Win it from a player who holds cards of its level.';
}
