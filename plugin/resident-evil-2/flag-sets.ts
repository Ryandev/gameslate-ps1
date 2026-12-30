/** The save's marks in the state, mark n at bit n % 8 of byte n / 8. */
export const RE2_FLAG_SETS = { rooms: 'rooms-seen', floors: 'floors-seen', maps: 'floor-maps', doors: 'doors-unlocked', pickups: 'picked-up', latePickups: 'picked-up-late', story: 'story-marks', scenes: 'scene-marks' } as const;
