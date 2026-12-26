import { castleCellId, roomCells } from './castle-map.js';
import { SOTN_CELL_PX, type SotnCastleBlueprintCell, type SotnParsedZone } from './stage.js';

/*
 * A room of the Rooms list in words (SOTN-117): the game names none, so each is so many squares of the
 * map from a save room, a warp room or an exit of its own area. Those are safe to say from the start,
 * where a boss, a relic or the area past an exit isn't, so an exit never says where it leads. Worked
 * out on the player's PC, from the castle's own map: a square's walls and doors as that map draws them.
 */

/** Nearest by the doors; of two as near, the first of these is the easier to know on the map. */
const LANDMARK_KINDS = ['save room', 'warp room', 'exit'] as const;

interface Square {
    readonly x: number;
    readonly y: number;
}

interface NamedLandmark extends Square {
    /** "the save room", or "the top save room" where the area has more than one */
    readonly name: string;
    /** how many doors each of the area's squares is from it */
    readonly doors: ReadonlyMap<string, number>;
}

const squareKey = ({ x, y }: Square): string => `${x},${y}`;
const squareOf = (cell: { readonly tileX: number; readonly tileY: number }): Square => ({ x: cell.tileX, y: cell.tileY });

/** The squares a square opens to on the castle's map. */
const doorsOf = ({ tileX: x, tileY: y, ...cell }: SotnCastleBlueprintCell): Square[] => [
    ...(cell.openTop ? [{ x, y: y - 1 }] : []),
    ...(cell.openBottom ? [{ x, y: y + 1 }] : []),
    ...(cell.openLeft ? [{ x: x - 1, y }] : []),
    ...(cell.openRight ? [{ x: x + 1, y }] : []),
];

/** How many doors each of the area's squares is from `start`, by the ways inside the area. */
function doorsFrom(
    start: Square,
    area: ReadonlySet<string>,
    map: ReadonlyMap<string, SotnCastleBlueprintCell>,
): ReadonlyMap<string, number> {
    const steps = new Map([[squareKey(start), 0]]);
    /* a Map's loop takes in what's added to it on the way */
    for (const [at, count] of steps) {
        const cell = map.get(at);
        for (const next of cell ? doorsOf(cell) : []) {
            const key = squareKey(next);
            if (area.has(key) && !steps.has(key)) steps.set(key, count + 1);
        }
    }
    return steps;
}

/* a side is said before a corner, and "right-hand" since "the right exit" could be the correct one */
const SIDES: ReadonlyArray<readonly [string, (s: Square) => number]> = [
    ['left-hand', s => -s.x],
    ['right-hand', s => s.x],
    ['top', s => -s.y],
    ['bottom', s => s.y],
];
const CORNERS: typeof SIDES = [
    ['upper left', s => -s.x - s.y],
    ['upper right', s => s.x - s.y],
    ['lower left', s => s.y - s.x],
    ['lower right', s => s.x + s.y],
];
/** One square further left than the next isn't "the left-hand one" to somebody looking at the map. */
const CLEARLY_FURTHER = 2;

/** The word that tells a landmark from the others of its kind: the way it is furthest out by most. */
function placeWord(at: Square, others: readonly Square[]): string | undefined {
    const best = (words: typeof SIDES): string | undefined =>
        words
            .map(([word, far]) => ({ word, by: others.reduce((least, o) => Math.min(least, far(at) - far(o)), Infinity) }))
            .filter(w => w.by >= CLEARLY_FURTHER)
            .sort((a, b) => b.by - a.by)[0]?.word;
    return best(SIDES) ?? best(CORNERS);
}

const isBetween = (at: Square, others: readonly Square[]): boolean =>
    others.some(o => o.x < at.x) && others.some(o => o.x > at.x) && others.some(o => o.y < at.y) && others.some(o => o.y > at.y);

/** What each of the things alike on the map is told from the others by, by square; one no word tells is left out. */
function tellApart(alike: readonly Square[]): ReadonlyMap<string, string> {
    const words = alike.map(at => {
        const others = alike.filter(o => o !== at);
        return { at, others, word: others.length === 0 ? '' : placeWord(at, others) };
    });
    const isOnlyOneLeft = words.filter(w => w.word === undefined).length === 1;
    return new Map(
        words.flatMap(({ at, others, word }) => {
            const said = word ?? (isOnlyOneLeft && isBetween(at, others) ? 'middle' : undefined);
            return said === undefined ? [] : [[squareKey(at), said] as const];
        }),
    );
}

/**
 * The nearest by the doors is the one to say, till it is this many squares further on the map than another:
 * a long way round reads "14 squares left of the exit" for a room the map shows beside a save room.
 */
const MUCH_NEARER = 4;

const squares = (n: number): string => `${n} square${n === 1 ? '' : 's'}`;

/** Where a square is from a landmark, as the map draws them. */
function wordsFrom(at: Square, from: NamedLandmark): string {
    const [right, down] = [at.x - from.x, at.y - from.y];
    const [across, along] = [Math.abs(right), Math.abs(down)];
    const side = right < 0 ? 'left' : 'right';
    if (across === 0 && along === 0) return `T${from.name.slice(1)}`;
    if (along === 0) return `${across === 1 ? 'Just' : squares(across)} ${side} of ${from.name}`;
    if (across === 0) return `${along === 1 ? 'Just' : squares(along)} ${down < 0 ? 'above' : 'below'} ${from.name}`;
    return `${squares(across)} ${side}, ${along} ${down < 0 ? 'up' : 'down'} from ${from.name}`;
}

/**
 * The words of each of an area's rooms, by `castleCellId`; none for any in an area with no landmark to
 * tell them from. No two of an area's are the same: no two landmarks share a name.
 */
export function sotnRoomWords(
    zone: SotnParsedZone,
    /** the area's own squares, as the Rooms list has them */
    rooms: readonly SotnCastleBlueprintCell[],
    blueprint: readonly SotnCastleBlueprintCell[],
): ReadonlyMap<string, string> {
    const { inverted } = zone.spec;
    const map = new Map(blueprint.map(c => [squareKey(squareOf(c)), c]));
    /* a passage may count for the area past it, and is still the way to the exit */
    const area = new Set(roomCells(zone.rooms.filter(r => !r.isSealed), inverted).map(c => squareKey(squareOf(c))));
    const kindAt = (at: Square): 'save room' | 'warp room' | undefined => {
        const kind = map.get(squareKey(at))?.kind;
        return kind === 4 ? 'save room' : kind === 5 ? 'warp room' : undefined;
    };
    /* where the map pins "To ...", a warp room or not */
    const waysOut = [
        ...new Map(
            zone.exits.map(e => {
                const at = { x: Math.floor(e.castleX / SOTN_CELL_PX), y: Math.floor(e.castleY / SOTN_CELL_PX) };
                return [squareKey(at), at] as const;
            }),
        ).values(),
    ];
    const known = [...rooms.map(squareOf), ...waysOut.filter(at => !area.has(squareKey(at)))].flatMap(at => {
        const kind = kindAt(at);
        return kind ? [{ ...at, kind }] : [];
    });
    const landmarks = LANDMARK_KINDS.flatMap(kind => {
        const alike = kind === 'exit' ? waysOut : known.filter(k => k.kind === kind);
        const words = tellApart(alike);
        return alike
            .filter(at => kind !== 'exit' || kindAt(at) === undefined)
            .flatMap((at): NamedLandmark[] => {
                const [word, doors] = [words.get(squareKey(at)), doorsFrom(at, area, map)];
                /* a way out the castle's map gives no door to is a scene's, not a place to look for */
                const isWay = area.has(squareKey(at)) || doors.size > 1;
                return word === undefined || !isWay ? [] : [{ ...at, doors, name: `the ${word && `${word} `}${kind}` }];
            });
    });
    return new Map(
        rooms.flatMap(cell => {
            const at = squareOf(cell);
            const near = landmarks.map(l => ({
                name: wordsFrom(at, l),
                /* none where the map draws no way there: it draws a breakable wall as a wall */
                doors: l.doors.get(squareKey(at)) ?? Infinity,
                apart: Math.abs(at.x - l.x) + Math.abs(at.y - l.y),
            }));
            const [byDoors] = [...near].sort((a, b) => (a.doors === b.doors ? a.apart - b.apart : a.doors - b.doors));
            const [byMap] = [...near].sort((a, b) => a.apart - b.apart);
            const nearest = byDoors && byMap && byDoors.apart - byMap.apart >= MUCH_NEARER ? byMap : byDoors;
            return nearest ? [[castleCellId({ ...cell, inverted }), nearest.name] as const] : [];
        }),
    );
}
