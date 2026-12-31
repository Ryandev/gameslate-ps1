import { re3BitOf } from '../resident-evil-3/flag-sets.js';

/** The game's marks in the state, mark n at bit n % 8 of byte n / 8. */
export const RE1_FLAG_SETS = { doors: 'doors-unlocked', pickups: 'picked-up', story: 'story-marks' } as const;
export const re1BitOf = re3BitOf;
