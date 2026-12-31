import { resolveNamedConditions, type GamePack } from '@mabelguide/sdk';
import plugin from './live.js';

/** A pack as the app has it once read: the conditions it names (`named-conditions.ts`) back in every place. */
export const asRead = (pack: GamePack): GamePack => ({ ...pack, catalogue: resolveNamedConditions(pack.catalogue) });

/** Every game's, for a test that asks what a condition says. */
export const PACKS_AS_READ: readonly GamePack[] = plugin.packs.map(asRead);
