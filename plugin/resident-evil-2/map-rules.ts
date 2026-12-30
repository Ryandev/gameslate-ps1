import { RE2_STATUS } from './addresses.js';
import { re2PageOf, type Re2Page } from './pages.js';
import { isMarked, type Re2Raw } from './raw.js';
import type { Re2Floors, Re2Piece } from './sheets.js';

/*
 * How the game draws each room on its map, told in our words from its own routine: nothing at all, in outline on a
 * floor whose map is held, in blue once been in, in red while the player is there. The disc has a row of
 * colours for each look, and a room the story changes has another set of rows, which show other parts of its picture.
 */

/** The rows of colours, by number. */
export const RE2_LOOKS = { outline: 8, been: 11, here: 12, changedOutline: 13, changedBeen: 16, changedHere: 17, otherHalf: 19, otherHalfHere: 20 } as const;
export type Re2Look = (typeof RE2_LOOKS)[keyof typeof RE2_LOOKS];

/** One picture of a room in one look. The room in two halves has two pictures; `isSecond` is the lower one on the page. */
export interface Re2Drawn {
    readonly look: Re2Look;
    readonly isSecond: boolean;
}

/** The room in two halves that are been in apart, by the changes that say so: where the player is, and which were been in. */
export const RE2_HALVES = { floor: 2, piece: 14, inFirst: 8, inSecond: 9, beenSecond: 0xb, beenFirst: 0xc } as const;
/** The room drawn only to a part of its width in scenario B. */
export const RE2_NARROWED = { floor: 17, piece: 4 } as const;

export interface Re2Explored {
    readonly isScenarioB: boolean;
    /** Claire, or Sherry in her story. */
    readonly isClaires: boolean;
    readonly hasSeen: (mark: number) => boolean;
    readonly holdsMap: (map: number) => boolean;
    readonly hasChanged: (change: number) => boolean;
}

/** What of a state the game's map is drawn by. */
export type Re2MapRaw = Pick<Re2Raw, 'status' | 'stage' | 'room' | 'level' | 'cameFrom' | 'entry' | 'story' | 'isClaires' | 'roomsSeen' | 'floorMaps' | 'changes'>;

const isScenarioB = (status: number): boolean => (status & RE2_STATUS.scenarioB) !== 0;

export const re2PageNow = ({ status, story, stage, room, level, cameFrom, entry }: Re2MapRaw): Re2Page =>
    re2PageOf({ stage, room, level, cameFrom, entry, isScenarioB: isScenarioB(status), hasHappened: mark => isMarked(story, mark) });

export const re2ExploredOf = ({ status, isClaires, roomsSeen, floorMaps, changes }: Re2MapRaw): Re2Explored => ({
    isScenarioB: isScenarioB(status),
    isClaires,
    hasSeen: mark => isMarked(roomsSeen, mark),
    holdsMap: map => isMarked(floorMaps, map),
    hasChanged: change => isMarked(changes, change),
});

const drawn = (look: Re2Look, isSecond = false): Re2Drawn => ({ look, isSecond });

function halvesDrawn(isHere: boolean, { hasChanged }: Re2Explored): Re2Drawn {
    const { inFirst, inSecond, beenFirst, beenSecond } = RE2_HALVES;
    const { changedBeen, otherHalf, otherHalfHere, been, here, outline } = RE2_LOOKS;
    const [first, second] = [hasChanged(beenFirst), hasChanged(beenSecond)];
    if (isHere) {
        /* one picture stands for the room, and the second half's mark is asked last */
        if (hasChanged(inSecond)) return second ? drawn(changedBeen, true) : drawn(otherHalfHere);
        if (hasChanged(inFirst)) return first ? drawn(changedBeen) : drawn(otherHalfHere, true);
        return drawn(here);
    }
    if (second) return drawn(first ? been : otherHalf, true);
    return drawn(first ? otherHalf : outline);
}

/** The outline a room would have were its floor's map held; null for one the game keeps off the page in this scenario. */
function outlineOf(piece: Re2Piece, { isScenarioB, isClaires, hasChanged }: Re2Explored): Re2Drawn | null {
    const hides = piece.hides[isClaires ? 1 : 0];
    if ((hides & (isScenarioB ? 2 : 1)) !== 0) return null;
    return drawn(piece.change !== 0 && hasChanged(piece.change) ? RE2_LOOKS.changedOutline : RE2_LOOKS.outline);
}

function beenLook(isChanged: boolean, isHere: boolean): Re2Look {
    if (isHere) return isChanged ? RE2_LOOKS.changedHere : RE2_LOOKS.here;
    return isChanged ? RE2_LOOKS.changedBeen : RE2_LOOKS.been;
}

export const re2IsHalves = (floor: number, piece: number): boolean => floor === RE2_HALVES.floor && piece === RE2_HALVES.piece;

export interface Re2RoomDrawn {
    /** Whether the game draws it now. */
    readonly isShown: boolean;
    /** How it is drawn, or would be were the floor's map held; null for one kept off the page. */
    readonly drawn: Re2Drawn | null;
}

/** Each floor's rooms as the game draws them with the player on `page`. */
export function re2RoomsDrawn(floors: Re2Floors, page: Re2Page, explored: Re2Explored): Re2RoomDrawn[][] {
    return floors.map(({ map, pieces }, floor) => pieces.map((piece, i): Re2RoomDrawn => {
        const isHere = page.floor === floor && page.piece === i;
        const hasSeen = explored.hasSeen(piece.mark);
        if (re2IsHalves(floor, i)) return { isShown: isHere || hasSeen || explored.holdsMap(map), drawn: halvesDrawn(isHere, explored) };
        if (hasSeen) return { isShown: true, drawn: drawn(beenLook(piece.change !== 0 && explored.hasChanged(piece.change), isHere)) };
        const outline = outlineOf(piece, explored);
        return { isShown: explored.holdsMap(map) && outline !== null, drawn: outline };
    }));
}
