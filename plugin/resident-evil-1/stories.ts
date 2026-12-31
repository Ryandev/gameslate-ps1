import { RE1_ASKS, RE1_BANK } from './addresses.js';
import type { Re1DiscRoom } from './rooms-disc.js';
import { isRe1Arranged, RE1_STAGES } from './rooms-named.js';

/*
 * The four games on the disc: either of the two, in the ordinary game or in Arrange. Each reads files of its own, and a room that the Arrange
 * game changes has one more there.
 */

export interface Re1Story {
    readonly id: string;
    readonly label: string;
    /** Whose files it reads: 0 for Chris, 1 for Jill. */
    readonly who: number;
    readonly isArranged: boolean;
}
export const RE1_STORIES: readonly Re1Story[] = [
    { id: 'chris', label: 'Chris', who: 0, isArranged: false },
    { id: 'jill', label: 'Jill', who: 1, isArranged: false },
    { id: 'chris-arrange', label: 'Chris, Arrange', who: 0, isArranged: true },
    { id: 'jill-arrange', label: 'Jill, Arrange', who: 1, isArranged: true },
];

/** The rooms a story reads: a room with one file has it for both, and Arrange has its own for a room or takes the ordinary one. */
export function re1RoomsIn(rooms: readonly Re1DiscRoom[], { who, isArranged }: Re1Story): Re1DiscRoom[] {
    const has = (stage: number, place: number, whose?: number): boolean => rooms.some(r => r.stage === stage && r.place === place && (whose === undefined || r.who === whose));
    return rooms.filter(r => {
        const isTheirs = r.who === who || !has(r.stage, r.place, who);
        const isOfGame = isRe1Arranged(r.stage) ? isArranged : !(isArranged && has(r.stage + RE1_STAGES.inOneGame, r.place));
        return isTheirs && isOfGame;
    });
}

/** The marks that say which story it is, as a script asks for them; undefined for every other. */
export const re1IsAsked = ({ who, isArranged }: Re1Story, bank: number, mark: number): number | undefined => {
    if (bank !== RE1_BANK.system) return undefined;
    if (mark === RE1_ASKS.arrange) return Number(isArranged);
    return mark === RE1_ASKS.second ? who : undefined;
};
