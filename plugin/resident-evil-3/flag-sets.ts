import type { Condition } from '@mabelguide/sdk';
import { RE3_LATE_STAGE } from './addresses.js';

/** The game's marks in the state, mark n at bit n % 8 of byte n / 8. */
export const RE3_FLAG_SETS = { doors: 'doors-unlocked', pickups: 'picked-up', latePickups: 'picked-up-late', story: 'story-marks' } as const;

export const re3BitOf = (set: string, mark: number): Condition => ({ bit: { set, index: mark >> 3, mask: 1 << (mark & 7) } });
/** Which row has what is taken in a stage's rooms. */
export const re3TakenSet = (stage: number): string => (stage >= RE3_LATE_STAGE ? RE3_FLAG_SETS.latePickups : RE3_FLAG_SETS.pickups);
