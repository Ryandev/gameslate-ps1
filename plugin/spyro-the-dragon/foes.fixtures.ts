import { SPYRO_FIRST } from '../spyro/formats.js';
import { madeThings } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import type { Spyro1Held } from './lists.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_PLACES } from './places.js';

/** What stands in each level, made up: only the kinds given, and nobody in the rest. */
export function heldIn(given: readonly (readonly [level: string, kinds: readonly number[]])[]): Spyro1Held[] {
    const byLevel = new Map(given);
    return SPYRO1_PLACES.map(level => [level, spyroThings(madeThings([0, 0, 0], (byLevel.get(level.id) ?? []).map(type => ({ type, at: [0, 0, 0] }))), SPYRO_FIRST).things]);
}
/** Everybody in the second level, and each boss in his own. */
export const MADE_HELD = heldIn([['stone_hill', [...SPYRO1_FOES.keys()]], ...[...SPYRO1_BOSS_KINDS].map(([id, kind]) => [id, [kind]] as const)]);
