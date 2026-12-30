import { append, type Condition, type MapLandmark } from '@gameslate/sdk';
import type { Re2StoryId } from './notes/shape.js';
import type { Re2Page } from './pages.js';
import { re2HereFlag, re2PlaceOfFloor, re2ShownFlag } from './places.js';
import type { Re2Floors, Re2Piece } from './sheets.js';

/*
 * Where Next's mark goes while its room isn't drawn: a mark there would stand in empty space. From the room next to it, it is on
 * the door that leads there; from anywhere else, in the nearest room of that page that is drawn. No way is looked for.
 */

/** A door from one room to another, and where it is on its page. */
export interface Re2Way {
    readonly page: Re2Page;
    readonly to: string;
    readonly world: MapLandmark['world'];
    readonly stories: readonly string[];
}

export interface Re2NearMark {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    readonly showWhen: Condition;
}

interface Goal {
    readonly page: Re2Page;
    /** The room by the number of its file. */
    readonly room: string;
    readonly stories: readonly Re2StoryId[];
}

const shown = ({ floor, piece }: Re2Page): Condition => ({ flag: re2ShownFlag(floor, piece) });
const here = ({ floor, piece }: Re2Page): Condition => ({ flag: re2HereFlag(floor, piece) });
const isSame = (a: Re2Page, b: Re2Page): boolean => a.floor === b.floor && a.piece === b.piece;
export const re2MiddleOf = ({ x, y, width, height }: Re2Piece): { readonly x: number; readonly y: number } => ({ x: x + width / 2, y: y + height / 2 });

/** The rooms of its page that a mark may wait in: enough for all but a few steps, and each is one more pin to weigh. */
const NEAREST = 8;
function nearestTo({ floor, piece }: Re2Page, floors: Re2Floors): Re2Page[] {
    const pieces = floors[floor]?.pieces ?? [];
    const goal = pieces[piece];
    if (!goal) return [];
    const from = re2MiddleOf(goal);
    return pieces
        .map((p, i) => ({ page: { floor, piece: i }, at: re2MiddleOf(p) }))
        .filter(({ page }) => page.piece !== piece)
        .sort((a, b) => Math.hypot(a.at.x - from.x, a.at.y - from.y) - Math.hypot(b.at.x - from.x, b.at.y - from.y))
        .slice(0, NEAREST)
        .map(({ page }) => page);
}

interface Door {
    readonly page: Re2Page;
    readonly world: MapLandmark['world'];
    readonly stories: Re2StoryId[];
}
/** The doors to the goal's room, one for each room and story: a room with two doors there has the mark on one of them. */
function doorsTo({ page, room, stories }: Goal, ways: readonly Re2Way[]): Door[] {
    const place = re2PlaceOfFloor(page.floor);
    const doors: Door[] = [];
    for (const way of ways) {
        if (way.to !== room || isSame(way.page, page) || re2PlaceOfFloor(way.page.floor) !== place) continue;
        const inRoom = doors.filter(d => isSame(d.page, way.page));
        const left = stories.filter(s => way.stories.includes(s) && !inRoom.some(d => d.stories.includes(s)));
        const same = inRoom.find(d => d.world.join() === way.world.join());
        if (same) append(same.stories, left);
        else if (left.length > 0) doors.push({ page: way.page, world: way.world, stories: left });
    }
    return doors;
}

/** The marks that stand in for one in a room that isn't drawn. */
export function re2NearMarks(goal: Goal, ways: readonly Re2Way[], floors: Re2Floors, middleOn: (page: Re2Page) => MapLandmark['world']): Re2NearMark[] {
    const { page, stories } = goal;
    const doors = doorsTo(goal, ways).map(door => {
        /* a door may be there in some of the step's stories only */
        const inStory: Condition[] = door.stories.length === stories.length ? [] : [{ any: door.stories.map(variant => ({ variant })) }];
        return { page: door.page, world: door.world, isBeside: { all: [here(door.page), ...inStory] } satisfies Condition };
    });
    const isGone: Condition = { not: shown(page) };
    return [
        ...doors.map(door => ({ page: door.page, world: door.world, showWhen: { all: [isGone, door.isBeside] } })),
        ...nearestTo(page, floors).map((other, i, all): Re2NearMark => {
            const nearer: Condition[] = [...all.slice(0, i).map(shown), ...doors.map(door => door.isBeside)];
            return { page: other, world: middleOn(other), showWhen: { all: [isGone, shown(other), ...nearer.map(not => ({ not }))] } };
        }),
    ];
}
