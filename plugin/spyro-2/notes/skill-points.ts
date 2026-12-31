/*! Derived from Uroogla/S2AP (MIT) */
/*
 * The game's list of skill points, by the place of each in it: its name is the one on the player's own screen (`disc.test.ts` holds
 * each to the disc). The fifth place is the fourth's name again, and nothing in the game marks it.
 */
export interface Spyro2SkillPoint {
    readonly at: number;
    readonly level: string;
    readonly name: string;
    readonly words: string;
}
export const SPYRO2_SKILL_POINTS: readonly Spyro2SkillPoint[] = [
    { at: 13, level: 'idol_springs', name: 'Land on Idol', words: 'Come down on top of the big idol that the dancers stand round, before they are free.' },
    { at: 2, level: 'colossus', name: 'Perfect in Hockey', words: 'Beat the other player without letting in a goal.' },
    { at: 1, level: 'hurricos', name: 'All Windmills', words: 'Flame every small windmill. The big ones you charge don’t count.' },
    { at: 14, level: 'aquaria_towers', name: 'All Seaweed', words: 'Burn all the seaweed, with the fire powerup.' },
    { at: 9, level: 'ocean_speedway', name: 'Under 1:10', words: 'Clear all four kinds in one flight in less than 1:10.' },
    { at: 5, level: 'crushs_dungeon', name: 'Perfect', words: 'Beat him without being hit.' },
    { at: 0, level: 'skelos_badlands', name: 'All Cacti', words: 'Flame every cactus.' },
    { at: 16, level: 'skelos_badlands', name: 'Catbat Quartet', words: 'Near the end, four catbats fly close together. Beat all four.' },
    { at: 10, level: 'metro_speedway', name: 'Under 1:15', words: 'Clear all four kinds in one flight in less than 1:15.' },
    { at: 8, level: 'scorch', name: 'All Trees', words: 'Knock the coconuts out of every palm tree.' },
    { at: 3, level: 'fracture_hills', name: '3 Laps of Supercharge', words: 'Run the supercharge track three times round without a stop.' },
    { at: 11, level: 'icy_speedway', name: 'Under 1:15', words: 'Clear all four kinds in one flight in less than 1:15.' },
    { at: 6, level: 'gulps_overlook', name: 'Perfect', words: 'Beat him without being hit.' },
    { at: 15, level: 'gulps_overlook', name: 'Hit Ripto', words: 'Hit the one who looks on from his seat: a rocket reaches him.' },
    { at: 12, level: 'canyon_speedway', name: 'Under 1:10', words: 'Clear all four kinds in one flight in less than 1:10.' },
    { at: 7, level: 'riptos_arena', name: 'Perfect', words: 'Beat him without being hit.' },
];
