/*
 * Which page of the game's own map the player is on, and which piece of it they are in. Most rooms have one piece;
 * a stairway, a lift or a platform has several, and the game picks by where in the building the player stands, how they
 * came in and what has happened. The rule is the program's own, told in our words; `pages.test.ts` runs the program's
 * against it for every room when a run is at hand (`RE2_RUNS`).
 */

export interface Re2Where {
    /** 0 to 6 */
    readonly stage: number;
    readonly room: number;
    /** How high up the player stands, a storey for four. */
    readonly level: number;
    readonly isScenarioB: boolean;
    /** The room they came from, as the files number it, and the camera it opened on. */
    readonly cameFrom: number;
    readonly entry: number;
    /** Whether something of the story has happened. */
    readonly hasHappened: (mark: number) => boolean;
}

export interface Re2Page {
    readonly floor: number;
    /** The piece's place in the floor's own row of them; past its end for a room the game has drawn none for. */
    readonly piece: number;
}

/** The room whose door puts the lift's room on another page. */
export const RE2_LIFT_BELOW = 0x602;
/** What has happened, by the game's numbers for it: each moves a platform, or the train. */
export const RE2_STORY = { platformUp: 0x62, platformDown: 0x63, atLaboratory: 0xbe, trainLeft: 0x89 } as const;

/** A room by its number, up to but not including `below`. */
type Row = readonly [below: number, floor: number];
const PAST_ALL = Infinity;
const floorIn = (rows: readonly Row[], room: number): number => rows.find(([below]) => room < below)?.[1] ?? 0;

type FloorOf = (at: Re2Where) => number;

const streetsAndUpstairs: FloorOf = ({ room, level }) => {
    if (room === 0x11 || room === 0x17 || (room === 0x12 && level === 3)) return 4;
    if (room === 0x16) return level === 4 ? 3 : 2;
    return floorIn([[4, 0], [8, 1], [0x16, 3], [PAST_ALL, 0]], room);
};

const station: FloorOf = ({ room }) => (room === 0x1b ? 3 : floorIn([[0x11, 2], [PAST_ALL, 5]], room));

const underStation: FloorOf = ({ room }) => (room === 8 ? 5 : floorIn([[2, 5], [PAST_ALL, 6]], room));

const UPPER_SEWER: readonly number[] = [2, 9, 0xb];
const UPPER_SEWER_FROM_ABOVE: readonly number[] = [0, 1, 3];
const sewer: FloorOf = ({ room, level }) => (UPPER_SEWER.includes(room) || (level >= 4 && UPPER_SEWER_FROM_ABOVE.includes(room)) ? 7 : 8);

const factory: FloorOf = ({ room, isScenarioB, hasHappened }) => {
    if (room === 3 && isScenarioB) return hasHappened(RE2_STORY.platformUp) ? 10 : 11;
    if (room === 5 && hasHappened(RE2_STORY.atLaboratory)) return isScenarioB ? 13 : 16;
    if (room === 5 && hasHappened(RE2_STORY.platformDown)) return 12;
    if (room === 8) return 9;
    if (room === 9) return 12;
    return floorIn([[3, 9], [6, 10], [PAST_ALL, 11]], room);
};

const laboratory: FloorOf = ({ room, level, cameFrom, entry }) => {
    if (room === 1) return cameFrom === RE2_LIFT_BELOW ? 13 : 16;
    if (room === 3 && level < 3) return 14;
    if (room === 0xe && entry === 1) return 17;
    return floorIn([[5, 13], [6, 15], [0x12, 16], [PAST_ALL, 17]], room);
};

const train: FloorOf = ({ hasHappened }) => (hasHappened(RE2_STORY.trainLeft) ? 19 : 18);

const FLOOR_OF: readonly FloorOf[] = [streetsAndUpstairs, station, underStation, sewer, factory, laboratory, train];

/** Rooms numbered one after another, those from `from` on being `less` further down the floor's row of pieces. */
type Shift = readonly [from: number, less: number];
interface Pieces {
    readonly shifts: readonly Shift[];
    /** The rooms out of their place. */
    readonly but?: Readonly<Record<number, number>>;
}
const PIECES: readonly Pieces[] = [
    { shifts: [[0, 0], [0x18, 0x14]] },
    { shifts: [[0, 4]] },
    { shifts: [[0, 0]], but: { 0x16: 17 } },
    { shifts: [[0, 8], [0x12, 9]], but: { 0x1b: 14 } },
    { shifts: [[0, 0x10]], but: { 0x17: 0 } },
    { shifts: [[0, 0], [0x11, 0xe], [0x19, 0x10]], but: { 8: 2 } },
    { shifts: [[0, 2], [9, 3]] },
    { shifts: [[0, 0]], but: { 9: 4, 0xb: 5 } },
    { shifts: [[0, 0], [2, 1], [6, 2], [9, 3], [0xb, 4], [0x11, 0]] },
    { shifts: [[0, 0]], but: { 8: 3 } },
    { shifts: [[0, 3]] },
    { shifts: [[0, 5]], but: { 3: 0 } },
    { shifts: [[0, 4]], but: { 9: 0 } },
    { shifts: [[0, 0]] },
    { shifts: [[0, 3]] },
    { shifts: [[0, 5]] },
    { shifts: [[0, 6]], but: { 1: 11, 5: 12, 0x11: 2 } },
    { shifts: [[0, 0x12]], but: { 0xe: 6 } },
    { shifts: [[0, 0]] },
    { shifts: [[0, 3]], but: { 0: 1, 1: 1, 2: 1 } },
];

function pieceOf(floor: number, room: number): number {
    const pieces = PIECES[floor];
    const less = pieces?.shifts.filter(([from]) => room >= from).at(-1)?.[1] ?? 0;
    return pieces?.but?.[room] ?? room - less;
}

export function re2PageOf(at: Re2Where): Re2Page {
    const floor = FLOOR_OF[at.stage]?.(at) ?? 0;
    return { floor, piece: pieceOf(floor, at.room) };
}
