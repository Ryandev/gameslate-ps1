import type { Condition, MapLandmark } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { FF9_MARKS_SET, ff9FieldLocation, ff9WayInPinId } from './places.js';
import { FF9_ORDER, type Ff9Script } from './script.js';
import { ff9Reached } from './script-run.js';
import { FF9_STEPS } from './steps.js';
import { type Ff9WorldGround } from './world-files.js';
import { FF9_WORLD } from './world-times.js';

/*
 * The ways into places from the World Map. Its scripts have a part for each square of the ground where something
 * happens, named by the square; for a way in, the part asks for a place by number, and one list goes from the
 * number to the field, by the story. The save marks a place's number once it has been entered.
 */
const SQUARE_PART = 0x8000;
/** Sums of the scripts: "the place asked for is", and the number the list of fields goes by. */
const [ASKS, ASKED_AT] = [[0xd5, 39, 0x7d], 3];
const LISTED_BY = [0xd5, 29, 0x7f];
const ORDERS_ALONE = 0;
/** Bytes 92 to 99 of the marks: a bit for each number, from 1. */
const KNOWN_FROM = 92;

export interface Ff9WayIn {
    /** The scripts' own number for the place. */
    readonly number: number;
    readonly field: number;
    readonly squares: ReadonlyArray<{ readonly column: number; readonly row: number; readonly happens: number }>;
}

const startsWith = (sum: Uint8Array | undefined, bytes: readonly number[]): sum is Uint8Array => sum !== undefined && bytes.every((b, i) => sum[i] === b);

/** What a script's ways in are at a point of the story. */
export function ff9WaysIn({ things }: Pick<Ff9Script, 'things'>, story: number): Ff9WayIn[] {
    const parts = things.flatMap(t => (t.kind === ORDERS_ALONE ? t.parts : []));
    const squares = new Map<number, Ff9WayIn['squares'][number][]>();
    for (const [i, { tag }] of parts.entries()) {
        if (tag < SQUARE_PART) continue;
        /* squares of one place have one part between them: the ones before it are empty */
        const orders = parts.slice(i).find(p => p.orders.length > 0)?.orders ?? [];
        const asked = ff9Reached(orders, { story }).find(o => startsWith(o.sum, ASKS))?.sum?.[ASKED_AT];
        if (asked === undefined) continue;
        squares.set(asked, [...(squares.get(asked) ?? []), { column: (tag >> 2) & 0x3f, row: (tag >> 8) & 0x3f, happens: tag & 3 }]);
    }
    /* every list of ways on by the place's number: the one that goes to fields is among them */
    const lists = parts.flatMap(({ orders }) => orders.flatMap((o, i) => (o.goes && startsWith(orders[i - 1]?.sum, LISTED_BY) ? [{ orders: orders.slice(i - 1), numbers: o.goes.map(w => w.value) }] : [])));
    return [...squares].flatMap(([number, its]) => {
        const numberIn = (sum: Uint8Array): number | undefined => (startsWith(sum, LISTED_BY) ? number : undefined);
        const [field] = lists
            .filter(l => l.numbers.includes(number))
            .flatMap(l => ff9Reached(l.orders, { story, numberIn }).find(o => o.order === FF9_ORDER.goToField)?.given[0] ?? []);
        return field === undefined ? [] : [{ number, field, squares: its }];
    });
}

/** The save's mark for a place of the World Map that has been entered. */
export const ff9PlaceEntered = (number: number): Condition => ({ bit: { set: FF9_MARKS_SET, index: KNOWN_FROM + ((number - 1) >> 3), mask: 1 << ((number - 1) & 7) } });

/** The middle of the ground a way in lies on; null where the ground has none. */
function spotOf(ground: Ff9WorldGround, { squares }: Ff9WayIn): Vec3 | null {
    const half = FF9_WORLD.blockUnits / 2;
    const corners = squares.flatMap(({ column, row, happens }) => {
        const [blockColumn, blockRow] = [column >> 1, row >> 1];
        const [west, north] = [(column & 1) * half, (row & 1) * half];
        return (ground.block(blockColumn, blockRow)?.triangles ?? [])
            .filter(t => t.happens === happens && t.square === (row & 1) * 2 + (column & 1))
            .flatMap(t => t.corners.map((c): Vec3 => [column * half + c.x - west, c.height, 0 - (row * half + c.z - north)]));
    });
    if (corners.length === 0) return null;
    const mean = (axis: 0 | 1 | 2): number => Math.round(corners.reduce((sum, c) => sum + c[axis], 0) / corners.length);
    return [mean(0), mean(1), mean(2)];
}

/** The other fields the story goes to by this way in: Next's mark is on it while a step is in one of them. */
function stepsBy({ number, field }: Ff9WayIn): Pick<MapLandmark, 'standsFor'> {
    const fields = FF9_STEPS.flatMap(({ way, place }) => (way === number && place !== 'world' && place !== field ? [ff9FieldLocation(place)] : []));
    return fields.length === 0 ? {} : { standsFor: fields };
}

/** A pin for each, by the name the World Map itself has for the place. */
export function ff9WorldPins(ground: Ff9WorldGround, ways: readonly Ff9WayIn[], names: readonly (string | null)[]): MapLandmark[] {
    return ways.flatMap((way): MapLandmark[] => {
        const { number, field } = way;
        const label = names[number];
        if (label == null || !/\p{L}/u.test(label)) return [];
        const world = spotOf(ground, way);
        return world ? [{ id: ff9WayInPinId(number), label, world, kind: 'exit', revealWhen: ff9PlaceEntered(number), opensPlace: ff9FieldLocation(field), ...stepsBy(way) }] : [];
    });
}
