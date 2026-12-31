/*
 * The places the Map has, and the levels each is made of, by the names the game's own files have. The first ones only: the rest
 * of the world waits (README). The game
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
];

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
