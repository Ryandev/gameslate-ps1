import { CONDITION, giftsOf, waysOf, type SuikodenEvent, type SuikodenGift, type SuikodenMark, type SuikodenWay } from './script.js';
import type { Spot, SuikodenGround } from './ground.js';

/* What of a screen's events belongs on the Map: its ways out, and what lies there to be taken. */

/** What a way out does is short. One in a long script is a scene's, which the story plays once. */
const [DOOR_COMMANDS, NEAR] = [8, 12];

interface Stretch {
    readonly x: Spot | null;
    readonly y: Spot | null;
}

/** From where to where an event waits for the hero, each as the first and last place he can be in. */
function stretchOf({ begins }: SuikodenEvent): Stretch {
    const range = (among: number, inside: number): Spot | null => {
        for (const { kind, args: [from = 0, to = 0] } of begins) {
            if (kind === among) return { x: from, y: to };
            if (kind === inside) return { x: from + 1, y: to - 1 };
        }
        return null;
    };
    return { x: range(CONDITION.xFromTo, CONDITION.xInside), y: range(CONDITION.yFromTo, CONDITION.yInside) };
}

/** The hero is two halves of a tile wide, and his place is his top left one. */
const MIDDLE = 1;
const middle = ({ x, y }: Spot): number => (x + y) / 2 + MIDDLE;

/** The spot in the middle of a stretch; one with no end along the screen is where there is floor in it. */
function spotIn({ x, y }: Stretch, { width, height, floor }: SuikodenGround): Spot | null {
    if (x === null && y === null) return null;
    if (x !== null && y !== null) return { x: middle(x), y: middle(y) };
    const [along, count] = x === null ? [y, width] : [x, height];
    const line = Math.min((x === null ? height : width) - 1, Math.max(0, Math.floor(middle(along ?? { x: 0, y: 0 }))));
    const open = Array.from({ length: count }, (_, i) => i).filter(i => floor[x === null ? line * width + i : i * width + line] === 1);
    const half = open[Math.floor(open.length / 2)] ?? count / 2;
    return x === null ? { x: half, y: line } : { x: line, y: half };
}

export interface SuikodenDoor {
    readonly event: number;
    readonly way: SuikodenWay;
    readonly at: Spot;
}

const arrivesAt = (way: SuikodenWay): string =>
    way.to === 'world' ? 'world' : way.to === 'castle' ? `castle ${way.part} ${way.screen} ${way.x} ${way.y}` : `${way.zone} ${way.area} ${way.screen} ${way.x} ${way.y}`;
const isNear = (a: Spot, b: Spot): boolean => Math.hypot(a.x - b.x, a.y - b.y) < NEAR;

/**
 * The ways out of a screen, each once. The same door can have an event for each part of the story, and a trap or a
 * scene can set the party down where a door does: of those that lead to one spot, the shortest is the door.
 */
export function doorsOf(events: readonly SuikodenEvent[], screen: number, ground: SuikodenGround): SuikodenDoor[] {
    const found = events.flatMap(event => {
        const at = spotIn(stretchOf(event), ground);
        const [way] = waysOf(event);
        if (event.isPerson || event.commands.length > DOOR_COMMANDS || at === null || way === undefined) return [];
        return way.to === 'screen' && way.area === null && way.screen === screen ? [] : [{ event: event.number, length: event.commands.length, way, at }];
    });
    const doors: SuikodenDoor[] = [];
    for (const door of found.sort((a, b) => a.length - b.length || a.event - b.event)) {
        const isKnown = doors.some(({ way, at }) => arrivesAt(way) === arrivesAt(door.way) && (way.to !== 'world' || isNear(at, door.at)));
        if (!isKnown) doors.push({ event: door.event, way: door.way, at: door.at });
    }
    return doors.sort((a, b) => a.event - b.event);
}

export interface SuikodenTreasure {
    readonly event: number;
    readonly at: Spot;
    readonly gifts: readonly SuikodenGift[];
    readonly mark: SuikodenMark;
}
/** What lies on a screen until it is taken: the mark that takes it away says so. */
export const treasuresOf = (events: readonly SuikodenEvent[]): SuikodenTreasure[] =>
    events.flatMap(event => {
        const gifts = giftsOf(event);
        return event.goneWhen === null || gifts.length === 0 ? [] : [{ event: event.number, at: { x: event.x + MIDDLE, y: event.y + MIDDLE }, gifts, mark: event.goneWhen }];
    });

/** Where somebody can be for something to happen: a screen's floor is what can be come to from these. */
export const spotsOf = (events: readonly SuikodenEvent[]): Spot[] =>
    events.flatMap((event): Spot[] => {
        const { x, y } = stretchOf(event);
        return x !== null && y !== null ? [{ x: Math.round((x.x + x.y) / 2), y: Math.round((y.x + y.y) / 2) }] : event.isPerson ? [{ x: event.x, y: event.y }] : [];
    });
