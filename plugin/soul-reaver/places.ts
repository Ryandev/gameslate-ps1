/*
 * The places the Map has, and the levels each is made of, by the names the game's own files have: every level of the disc but two
 * that no gate leads to. The game
 * writes no place's name anywhere, only its people say some. So a name is one that several public guides agree on, or what one sees
 * there; and none tells of a person before the game does.
 */
export const SR_GAME_ID = 'soul-reaver';

export interface SrPlace {
    readonly id: string;
    readonly name: string;
    /** The first is where the others are laid out from. */
    readonly levels: readonly string[];
}
const several = (area: string, numbers: readonly number[]): string[] => numbers.map(n => `${area}${n}`);
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

export const SR_PLACES: readonly SrPlace[] = [
    { id: 'underworld', name: 'Underworld', levels: several('under', upTo(4)) },
    { id: 'lake', name: 'Lake of the Dead', levels: ['cliff1', ...several('clfpil', upTo(4)), ...several('clfsubb', upTo(3))] },
    { id: 'stronghold', name: 'The halls past the lake', levels: several('huba', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 16, 17, 18, 19, 20]) },
    { id: 'necropolis', name: 'Necropolis', levels: several('out', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16]) },
    { id: 'lair', name: 'The lair past the Necropolis', levels: several('skinnr', [1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 15]) },
    { id: 'fortress', name: 'The halls beside the Necropolis', levels: several('skinnr', [6, 7, 14, 16, 17, 18]) },
    { id: 'caves', name: 'The caves past the Underworld', levels: several('train', [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]) },
    { id: 'sanctuary', name: 'Sanctuary of the Clans', levels: several('pillars', [1, 2, 3, 4, 5, 6, 8, 9, 10]) },
    { id: 'cathedral', name: 'Silenced Cathedral', levels: several('cathy', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 17, 18, 19, 21, 22, 24, 25, 27, 28, 30, 31, 33, 36, 37, 38, 39, 40, 42, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 57, 58, 59, 60, 61, 62, 64, 65, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76]) },
    { id: 'shrine', name: 'The caves beside the cathedral', levels: several('soundg', [3, 4, 5, 6]) },
    { id: 'tunnels', name: 'The tunnels beside the cathedral', levels: ['pistair1', 'pistunl1', 'htotun1', 'piston1', 'htorm1', 'litetun1', 'pisaira1', 'pisairb1', 'litein1', 'litrndb1', 'litrnda1', 'intvaly1', 'gastuna1', 'suntnl1', 'filtunb1', 'gastunb1', 'suntnlb1', 'filtuna1', 'gasrm1', 'sunrm1', ...several('fill', upTo(3))] },
    { id: 'canyon', name: 'The canyon past the lake', levels: [...several('hubb', upTo(4)), ...several('mrlock', [1, 2, 14])] },
    { id: 'ruins', name: 'The ruins past the canyon', levels: [...several('nighta', [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]), ...several('nightb', [1, 2, 3, 4, 5, 6, 8, 9, 10, 11])] },
    { id: 'citadel', name: 'Human Citadel', levels: [...several('cityout', upTo(5)), ...several('city', [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 19, 20, 21]), ...several('tower', upTo(12)), ...several('mrlock', [7, 8])] },
    { id: 'forge', name: 'The halls before the abbey', levels: [...several('fire', upTo(9)), ...several('conectg', upTo(5))] },
    { id: 'abbey', name: 'Drowned Abbey', levels: several('aluka', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 31, 32, 33, 34, 36, 37, 38, 39, 40, 41, 43, 44, 45, 46, 47, 48]) },
    { id: 'tomb', name: 'The tomb past the Sanctuary', levels: [...several('tompil', upTo(5)), ...several('add', upTo(8)), 'tomb1', 'boss2', 'conect1', 'conecta1', 'conectb1', 'conectc1', 'conectd1', 'conecte1', 'pillar3', 'bonus1', 'chapel4'] },
    { id: 'ruined-city', name: 'The ruined city', levels: several('stone', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15]) },
    { id: 'far-caves', name: 'The caves past the canyon', levels: several('oracle', upTo(24)) },
    { id: 'far-halls', name: 'The halls past the caves', levels: several('chrono', upTo(19)) },
];

/** The flag for having been in a place, or in one of the rooms a step ends at (`marks.ts`). */
export const srBeenFlag = (id: string): string => `been_${id}`;

/** A room is a level on one side of the world. */
export const srRoom = (level: number, isSpectral: boolean): number => level * 2 + (isSpectral ? 1 : 0);

const [A, SHORT] = ['a'.charCodeAt(0), 16];
/** The number the game makes from a level's name: how far each letter is from the one before, every second one counted 32 times. */
export function srLevelNumber(name: string): number {
    const letters = Array.from(name.toLowerCase().replace(/\d/g, ''), c => c.charCodeAt(0) - A);
    const sum = letters.reduce((so, letter, i) => so * 4 + (letter - (letters[i - 1] ?? 0)) * (i % 2 === 1 ? 32 : 1), 0);
    return ((sum + Number(name.replace(/\D/g, ''))) << SHORT) >> SHORT;
}
const BY_LEVEL: ReadonlyMap<number, string> = new Map(SR_PLACES.flatMap(p => p.levels.map(name => [srLevelNumber(name), p.id] as const)));
export const srPlaceOfLevel = (level: number): string | undefined => BY_LEVEL.get(level);
