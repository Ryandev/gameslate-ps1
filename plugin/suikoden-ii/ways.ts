import type { Spot, SuikodenGround } from '../suikoden/ground.js';
import { COMMAND2, CONDITION2, type Suikoden2Command, type Suikoden2Event, type Suikoden2Figure } from './script.js';

/* What of a screen's events belongs on the Map: its ways out, and what lies there to be taken. */

/** Where a way out leads, by the game's own numbers: a place is a zone and a number in it. */
export interface Suikoden2Way {
    /** Null for another screen of the same place. */
    readonly place: { readonly zone: number; readonly area: number } | null;
    /** Null for wherever that place is come into. */
    readonly screen: number | null;
    readonly x: number;
    readonly y: number;
}

/** A way out's script says little else. One in a long script is a scene's, which the story plays once. */
const [DOOR_COMMANDS, NEAR] = [10, 6];
/** Instead of a screen: wherever that place is come into. */
const ITS_OWN = 0xfa;
const FAR_STEP = 100;
/** Which of the two places that were got ready each kind of change goes to; the others stay where they are. */
const READY: Readonly<Record<number, 0 | 1>> = { 0: 1, 2: 1, 9: 1, 1: 0, 3: 0 };

/** What the numbers past the World Map's get ready is a fight or a program. */
const LAST_ZONE = 12;

const screenOf = (screen: number): number | null => (screen === ITS_OWN ? null : screen);
type Place = NonNullable<Suikoden2Way['place']>;
/** `isReadyThere`: which place another event of the screen got ready, for one that goes to it without saying which. */
export function waysOf({ commands }: Pick<Suikoden2Event, 'commands'>, isReadyThere: (which: 0 | 1, screen: number | null) => Place | null = () => null): Suikoden2Way[] {
    const ready: [Place | null, Place | null] = [null, null];
    return commands.flatMap(({ kind, args }): Suikoden2Way[] => {
        const [first = 0, a = 0, b = 0, c = 0, d = 0, e = 0] = args;
        switch (kind) {
            case COMMAND2.screen: return [{ place: null, screen: screenOf(first), x: a, y: b }];
            case COMMAND2.area: case COMMAND2.areaToo: return args.length === 6 ? [{ place: { zone: a, area: b }, screen: screenOf(c), x: d, y: e }] : [];
            case COMMAND2.load:
                if (first <= 2 && a <= LAST_ZONE) ready[first === 0 ? 0 : 1] = { zone: a, area: b };
                return [];
            case COMMAND2.loaded: {
                const which = READY[first];
                const place = which === undefined ? null : (ready[which] ?? isReadyThere(which, screenOf(a)));
                if (which !== undefined && place === null) return [];
                const isFar = args.length === 6;
                return [{ place, screen: screenOf(a), x: isFar ? b * FAR_STEP + c : b, y: isFar ? d * FAR_STEP + e : c }];
            }
            default: return [];
        }
    });
}

interface Stretch {
    readonly from: number;
    readonly to: number;
}
/** From where to where an event waits for the hero, each way; null for one it doesn't ask. */
function stretchesOf({ begins }: Pick<Suikoden2Event, 'begins'>, { width, height }: Pick<SuikodenGround, 'width' | 'height'>): { x: Stretch | null; y: Stretch | null } {
    const found: { x: Stretch | null; y: Stretch | null } = { x: null, y: null };
    for (const { kind, args: [a = 0, b = 0, c = 0, d = 0] } of begins) {
        switch (kind) {
            case CONDITION2.xFromTo: found.x = { from: a, to: b }; break;
            case CONDITION2.yFromTo: found.y = { from: a, to: b }; break;
            case CONDITION2.xFrom: found.x = { from: a, to: width }; break;
            case CONDITION2.yFrom: found.y = { from: a, to: height }; break;
            case CONDITION2.xUpTo: found.x = { from: 0, to: a }; break;
            case CONDITION2.yUpTo: found.y = { from: 0, to: a }; break;
            case CONDITION2.worldX: found.x = { from: a * FAR_STEP + b, to: c * FAR_STEP + d }; break;
            case CONDITION2.worldY: found.y = { from: a * FAR_STEP + b, to: c * FAR_STEP + d }; break;
            default:
        }
    }
    return found;
}
const middle = ({ from, to }: Stretch): number => (from + to) / 2;

export interface Suikoden2Door {
    /** Several screens can share one ground, and each counts its events from nought. */
    readonly screen: number;
    readonly event: number;
    readonly way: Suikoden2Way;
    readonly at: Spot;
}

/** The spot in the middle of where an event waits; one with no end along the screen is where there is floor in it. */
export function spotOf(event: Pick<Suikoden2Event, 'begins'>, { width, height, floor }: SuikodenGround): Spot | null {
    const { x, y } = stretchesOf(event, { width, height });
    if (x === null && y === null) return null;
    if (x !== null && y !== null) return { x: middle(x), y: middle(y) };
    const [along, count] = x === null ? [y, width] : [x, height];
    const line = Math.min((x === null ? height : width) - 1, Math.max(0, Math.floor(middle(along ?? { from: 0, to: 0 }))));
    const open = Array.from({ length: count }, (_, i) => i).filter(i => floor[x === null ? line * width + i : i * width + line] === 1);
    const half = open[Math.floor(open.length / 2)] ?? count / 2;
    return x === null ? { x: half, y: line } : { x: line, y: half };
}

/** How much of the story must have happened first. */
const askedOf = ({ begins }: Pick<Suikoden2Event, 'begins'>): number => begins.filter(({ kind }) => kind === CONDITION2.isSet).length;

/** A scene of the story and no door: it waits for a mark that isn't set and sets it, or somebody else than the hero walks in it. */
const isScene = ({ begins, commands }: Suikoden2Event): boolean =>
    commands.some(({ kind, args: [who] }) => kind === COMMAND2.walk && who !== 0)
    || begins.some(({ kind, args: [index, mask] }) => kind === CONDITION2.isClear && commands.some(c => c.kind === COMMAND2.set && c.args[0] === index && c.args[1] === mask));

/** How far from a door what gets its place ready can be, and what counts as farther than any: got ready as the screen opens; a stretch beyond that. */
const [AS_IT_OPENS, FAR] = [1000, 2000];
export interface Suikoden2DoorRule {
    /** The most commands a door's script has. */
    readonly longest: number;
    /** How far from a door the stretch that gets its place ready can be. */
    readonly byTheDoor: number;
}
const IN_A_PLACE: Suikoden2DoorRule = { longest: DOOR_COMMANDS, byTheDoor: 20 };
/** The World Map has no scenes, and a way into a town also puts the walking party in its place. */
export const ON_THE_WORLD_MAP: Suikoden2DoorRule = { longest: 13, byTheDoor: 25 };
/**
 * The place that was got ready by the time the hero is at `at`: by a stretch he comes through at the door, or as the screen
 * opens, or by the nearest one; of those, the earliest in the story, then the smallest. The World Map has one screen only.
 */
function readyAt(events: readonly Suikoden2Event[], ground: SuikodenGround, at: Spot, byTheDoor: number): (which: 0 | 1, screen: number | null) => Place | null {
    return (which, screen) => {
        const found = events.flatMap(event => {
            const [last] = event.commands.filter(({ kind, args: [first = 0, zone = 0] }) => kind === COMMAND2.load && (first === 0 ? 0 : 1) === which && zone <= LAST_ZONE).slice(-1);
            if (!last || (last.args[1] === LAST_ZONE && screen !== null && screen > 0)) return [];
            const { x, y } = stretchesOf(event, ground);
            const past = (stretch: Stretch | null, to: number): number => (stretch === null ? 0 : Math.max(0, stretch.from - to, to - stretch.to));
            const size = (stretch: Stretch | null, most: number): number => (stretch === null ? most : stretch.to - stretch.from + 1);
            const off = past(x, at.x) + past(y, at.y);
            const away = x === null && y === null ? AS_IT_OPENS : off > byTheDoor ? FAR + off : off;
            return [{ place: { zone: last.args[1] ?? 0, area: last.args[2] ?? 0 }, away, later: askedOf(event), size: size(x, ground.width) * size(y, ground.height) }];
        });
        return found.sort((a, b) => a.away - b.away || a.later - b.later || a.size - b.size)[0]?.place ?? null;
    };
}

const arrivesAt = ({ place, screen, x, y }: Suikoden2Way): string => `${place ? `${place.zone} ${place.area}` : ''} ${screen ?? ''} ${x} ${y}`;
const isNear = (a: Spot, b: Spot): boolean => Math.hypot(a.x - b.x, a.y - b.y) < NEAR;

/**
 * The ways out of a screen, each once. The same door can have an event for each part of the story: of those in one
 * spot, or that lead to one, the door is the one the story asks least for, and then the shortest.
 */
export function doorsOf(events: readonly Suikoden2Event[], screen: number, ground: SuikodenGround, rule = IN_A_PLACE): Suikoden2Door[] {
    const found = events.flatMap(event => {
        const at = spotOf(event, ground);
        if (at === null || event.commands.length > rule.longest || isScene(event) || event.begins.some(({ kind }) => kind === CONDITION2.talk)) return [];
        const [way] = waysOf(event, readyAt(events, ground, at, rule.byTheDoor));
        return way === undefined || (way.place === null && way.screen === screen) ? [] : [{ event: event.number, length: event.commands.length, later: askedOf(event), way, at }];
    });
    const doors: Suikoden2Door[] = [];
    for (const { event, way, at } of found.sort((a, b) => a.later - b.later || a.length - b.length || a.event - b.event)) {
        if (!doors.some(door => arrivesAt(door.way) === arrivesAt(way) || isNear(door.at, at))) doors.push({ screen, event, way, at });
    }
    return doors.sort((a, b) => a.event - b.event);
}

/** What is found: a thing by its kind and its number in it, or money. */
export type Suikoden2Gift = { readonly kind: number; readonly item: number } | { readonly potch: number };
/** One bit of the story's marks, or of the list of what was taken. */
export interface Suikoden2Mark {
    readonly isTaken: boolean;
    readonly index: number;
    readonly mask: number;
}
export interface Suikoden2Treasure {
    readonly event: number;
    readonly at: Spot;
    readonly gifts: readonly Suikoden2Gift[];
    readonly mark: Suikoden2Mark;
}
const [PROGRAM, MONEY, FIGURES_FROM, HUNDRED, KINDS] = [0x1e, 0x6b, 8, 100, 7];

function giftOf({ kind, args }: Suikoden2Command): Suikoden2Gift[] {
    if (kind === MONEY) return args[0] === 0 ? [{ potch: (args[1] ?? 0) * HUNDRED }] : [];
    /* the place's own program, told a thing: nought, its number, its kind in the high half, nought or how many */
    const [, count, zero, item = 0, of = 0] = args;
    return kind === PROGRAM && count === 4 && zero === 0 && item > 0 && (of & 0xf) === 0 && of >> 4 < KINDS ? [{ kind: of >> 4, item }] : [];
}

/** What lies on a screen until it is taken: a thing, or a spot to look at, that marks itself as taken as it gives. */
export function treasuresOf(events: readonly Suikoden2Event[], figures: readonly Suikoden2Figure[]): Suikoden2Treasure[] {
    const found = events.flatMap(({ number, begins, commands }): Suikoden2Treasure[] => {
        const slot = begins.find(c => c.kind === CONDITION2.talk)?.args[0];
        const figure = slot === undefined ? undefined : figures[slot - FIGURES_FROM];
        if (figure === undefined || figure.isPerson) return [];
        const mark = begins.flatMap(({ kind, args: [index = 0, mask = 0] }): Suikoden2Mark[] => {
            const isTaken = kind === CONDITION2.isLeft;
            if (!isTaken && kind !== CONDITION2.isClear) return [];
            return commands.some(c => c.kind === (isTaken ? COMMAND2.take : COMMAND2.set) && c.args[0] === index && c.args[1] === mask) ? [{ isTaken, index, mask }] : [];
        })[0];
        const gifts = commands.flatMap(giftOf);
        return mark === undefined || gifts.length === 0 ? [] : [{ event: number, at: { x: figure.x, y: figure.y }, gifts, mark }];
    });
    /* one that is opened from two sides has an event for each */
    return found.filter(({ mark }, i) => found.findIndex(t => t.mark.isTaken === mark.isTaken && t.mark.index === mark.index && t.mark.mask === mark.mask) === i);
}

/** Where the hero stands to go through a door: a screen's floor is what can be come to from these. */
export const spotsOf = (events: readonly Suikoden2Event[], ground: Pick<SuikodenGround, 'width' | 'height'>): Spot[] =>
    events.flatMap(event => {
        const { x, y } = stretchesOf(event, ground);
        const isDoor = event.commands.length <= DOOR_COMMANDS && waysOf(event, () => SOMEWHERE).length > 0;
        return isDoor && x !== null && y !== null ? [{ x: Math.round(middle(x)), y: Math.round(middle(y)) }] : [];
    });
const SOMEWHERE: Place = { zone: 0, area: 0 };

/** Every half of a tile in which the hero goes through a door: he never stands past it. */
export function doorwaysOf(events: readonly Suikoden2Event[], ground: Pick<SuikodenGround, 'width' | 'height'>): Spot[] {
    return events.flatMap(event => {
        const { x, y } = stretchesOf(event, ground);
        if (x === null || y === null || event.commands.length > DOOR_COMMANDS || waysOf(event, () => SOMEWHERE).length === 0) return [];
        return Array.from({ length: Math.max(0, y.to - y.from + 1) }, (_, j) => Array.from({ length: Math.max(0, x.to - x.from + 1) }, (_unused, i) => ({ x: x.from + i, y: y.from + j }))).flat();
    });
}
