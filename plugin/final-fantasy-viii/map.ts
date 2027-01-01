import { PIN_CATEGORIES } from './pin-categories.js';
import { FF8_BOSSES, type Ff8Boss } from './bosses.js';
import type { Ff8FoePage } from './foe-notes.js';
import { extent, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { paintedCameraMatrix, paintedFloor, seenThrough, type PaintedFloor, type PaintedFrame } from '../painted-room.js';
import type { Vec3 } from '../topdown.js';
import { ff8ShopPinId, ff8ShopWords } from './shops.js';
import { ff8MarkOf } from './side-quests.js';
import { ff8NextPins, ff8QuestPins } from './quest-marks.js';
import { treasurePins } from '../treasure-pins.js';
import type { Ff8Ware } from './archive.js';
import type { Ff8Field } from './field-file.js';
import type { Ff8Exit, Ff8Finds } from './finds.js';
import { FF8_BITS, type Ff8Opens } from './script-ways.js';
import { FF8_ITEMS } from './names.js';
import { FF8_MARKS_SET, ff8FieldLocation, FF8_WORLD_ID } from './places.js';

/*
 * A field on the Map, seen as the game shows it. The state's place is (x, height, y) of the game's own.
 *
 * A facing counts from 0 down the page and against the clock, 256 to a turn, as Final Fantasy VII's does: the two
 * programs turn a step into a facing alike. To be seen on a run.
 */
export const FF8_HEADING_OFFSET_DEG = 180;
export const FF8_HEADING_SIGN = -1;
const HEIGHTS_REACH = 600;
/** Two ways to one place, this near each other of the picture's width, are one: a wide gate has a line for each lane. */
const ONE_WAY = 0.15;

export interface Ff8FieldParts {
    readonly name: string;
    readonly field: Ff8Field;
    readonly frame: PaintedFrame;
    readonly finds: Ff8Finds;
}
export interface Ff8Naming {
    readonly nameOf: (field: number) => string;
    /** The spell of a draw point, by its number; null for one the disc doesn't tell of. */
    readonly spellOf: (drawPoint: number) => string | null;
    /** An enemy's page in Reference, by the disc's number for it. */
    readonly foeOf: (enemy: number) => Ff8FoePage | undefined;
    /** What each shop sells, by its number. */
    readonly sold: readonly (readonly Ff8Ware[])[];
}

/** Where a way out leads, named once the player has been there. The game writes "Town- Part": within a town the part says it. */
function wayOut(here: string, toField: number | null, nameOf: Ff8Naming['nameOf']): Pick<MapLandmark, 'label' | 'area'> {
    if (toField === null) return { label: 'To the World Map', area: FF8_WORLD_ID };
    const there = nameOf(toField);
    const [[town], [otherTown, ...part]] = [here.split('- '), there.split('- ')];
    const within = part.join('- ') || there;
    return { label: there === here ? `Another part of ${within}` : `To ${otherTown === town ? within : there}`, area: ff8FieldLocation(toField) };
}

type Spot = [number, number];

/** Puts a place on the picture: itself, or for one past its edge the nearest ground that is on it. null when none is. */
function ontoPicture({ field: { camera, ground }, frame }: Ff8FieldParts): (world: Vec3) => { world: Vec3; spot: Spot } | null {
    const seen = paintedCameraMatrix(camera, { scale: 1, left: frame.left, top: frame.top });
    const shown = (world: Vec3): { world: Vec3; spot: Spot } | null => {
        const spot = seenThrough(seen, world);
        return spot && spot[0] >= 0 && spot[1] >= 0 && spot[0] <= frame.width && spot[1] <= frame.height ? { world, spot } : null;
    };
    const middles = ground.flatMap(([a, b, c]) => shown([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]) ?? []);
    return world => {
        const away = (other: Vec3): number => Math.hypot(other[0] - world[0], other[1] - world[1], other[2] - world[2]);
        return shown(world) ?? middles.reduce<(typeof middles)[number] | null>((best, m) => (best === null || away(m.world) < away(best.world) ? m : best), null);
    };
}

/** A hatch or a lift that does nothing yet is no way out yet. */
function shutUntil(opens: readonly Ff8Opens[] = []): Pick<MapLandmark, 'hiddenWhen'> {
    const bits = opens.flatMap(({ variable, mask, isEvery }) => (isEvery ? FF8_BITS.filter(bit => (mask & bit) !== 0) : [mask]).map(bit => ff8MarkOf({ variable, bit })));
    return bits.length === 0 ? {} : { hiddenWhen: { not: { all: bits } } };
}
function exitPins(number: number, parts: Ff8FieldParts, onto: ReturnType<typeof ontoPicture>, nameOf: Ff8Naming['nameOf']): MapLandmark[] {
    const kept: { readonly exit: Ff8Exit; readonly world: Vec3; readonly spot: Spot }[] = [];
    for (const exit of parts.finds.exits) {
        const at = onto(exit.at);
        /* one that is always open isn't told by one that may be shut */
        const isThere = at && kept.some(k => k.exit.toField === exit.toField && (k.exit.opens === undefined || exit.opens !== undefined) && Math.hypot(k.spot[0] - at.spot[0], k.spot[1] - at.spot[1]) < ONE_WAY * parts.frame.width);
        if (at && !isThere) kept.push({ exit, ...at });
    }
    return kept.map(({ exit, world }) => ({ id: `exit_f${number}_${exit.key}`, ...wayOut(parts.name, exit.toField, nameOf), world, kind: 'exit', ...shutUntil(exit.opens) }));
}

/** The middle of the ground, for a fight that begins with nobody standing there: the piece nearest to it. */
function middleOfGround({ ground }: Ff8Field): Vec3 | null {
    const pieces = ground.map(([a, b, c]): Vec3 => [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
    const mean = (axis: 0 | 1 | 2): number => pieces.reduce((sum, p) => sum + p[axis], 0) / pieces.length;
    const [x, y, z] = [mean(0), mean(1), mean(2)];
    const away = (p: Vec3): number => Math.hypot(p[0] - x, p[1] - y, p[2] - z);
    return pieces.reduce<Vec3 | null>((best, p) => (best === null || away(p) < away(best) ? p : best), null);
}

/** Which card the app opens: by the pin's own words where they name everybody as Reference does, or else by the first of them. */
function cardOf({ label, foes }: Ff8Boss, foeOf: Ff8Naming['foeOf']): Pick<MapLandmark, 'kind' | 'notes'> {
    const pages = foes.flatMap(enemy => foeOf(enemy) ?? []);
    const [first] = pages;
    const isAllSaid = pages.length > 1 && pages.every(p => label.includes(p.name));
    return first === undefined || isAllSaid ? { kind: 'poi' } : { kind: 'enemy', notes: first.key };
}

function bossPins(number: number, { field, finds }: Ff8FieldParts, { nameOf, foeOf }: Ff8Naming): Placed[] {
    return FF8_BOSSES.filter(b => b.field === number).flatMap(boss => {
        const { id, label, fight, since, beaten, gone, tip, twin } = boss;
        const here = finds.fights.filter(f => f.fight === fight);
        const at = here.length === 0 ? null : (here.find(f => f.at !== null)?.at ?? middleOfGround(field));
        if (at === null) return [];
        const revealWhen: Condition = { counter: 'story', gte: since };
        /* a mark with no name would still tell that a boss waits there, so there is none until it may be told */
        const notYet: Condition = { not: beaten === undefined ? revealWhen : { any: [revealWhen, beaten] } };
        const context = twin === undefined ? (tip ?? 'A boss.') : `The other one of its colour: ${nameOf(twin)}${nameOf(twin) === nameOf(number) ? ', another part of it' : ''}. Beat that one next.`;
        return [{ at, pin: {
            id: `boss_${id}`, label, ...cardOf(boss, foeOf), category: PIN_CATEGORIES.bosses, revealWhen,
            ...(beaten === undefined ? {} : { collectedBy: beaten }),
            hiddenWhen: gone === undefined ? notYet : { any: [notYet, { counter: 'story', gte: gone }] },
            context, contextRevealWhen: revealWhen,
        } }];
    });
}

/** Marks at one spot are drawn side by side, these shares of the ground's width apart, the widest that fits: on one spot only the last could be tapped. */
const BESIDE = [0.09, 0.05, 0.03] as const;
/** These shares of the picture's width are kept free at each side, for the last one's name; or else the marks alone are on the picture. */
const NAME_ROOM = [0.15, 0.02] as const;
function sideBySide(at: Vec3, count: number, { name, field: { camera, ground }, frame }: Ff8FieldParts): Vec3[] {
    if (count === 1) return [at];
    const across = ([0, 2] as const).map(axis => { const { min, max } = extent(ground.flat().map(corner => corner[axis]), 'the ground'); return { axis, width: max - min }; });
    const seen = paintedCameraMatrix(camera, { scale: 1, left: frame.left, top: frame.top });
    const fits = (place: Vec3, room: number): boolean => {
        const spot = seenThrough(seen, place);
        return spot !== null && spot[0] >= room * frame.width && spot[0] <= (1 - room) * frame.width && spot[1] >= 0 && spot[1] <= frame.height;
    };
    /* moved as little as it takes, along the ground's width or else its depth */
    const moves = [0, ...Array.from({ length: count }, (_, i) => [-(i + 1), i + 1]).flat()];
    for (const room of NAME_ROOM) for (const share of BESIDE) for (const { axis, width } of across) for (const moved of moves) {
        const row = Array.from({ length: count }, (_, i): Vec3 => { const place: Vec3 = [...at]; place[axis] += share * width * (moved + i - (count - 1) / 2); return place; });
        if (row.every(place => fits(place, room))) return row;
    }
    throw new Error(`${name}: no room for ${count} marks side by side`);
}

type Placed = { readonly at: Vec3; readonly pin: Omit<MapLandmark, 'world'> };
/** Next has one step at a time, and a person's later line takes the place of the first: such marks are never seen together. */
const turnOf = (id: string): string => (id.startsWith('next_') ? 'next' : id.replace(/_later(?=_f\d+$)/, ''));
/** Each on the picture, and those at one spot side by side. */
function apart(placed: readonly Placed[], onto: ReturnType<typeof ontoPicture>, parts: Ff8FieldParts): MapLandmark[] {
    const spots = new Map<string, { readonly world: Vec3; readonly turns: Map<string, Placed['pin'][]> }>();
    for (const { at, pin } of placed) {
        const world = onto(at)?.world;
        if (world === undefined) continue;
        const spot = spots.get(world.join()) ?? { world, turns: new Map<string, Placed['pin'][]>() };
        spot.turns.set(turnOf(pin.id), [...(spot.turns.get(turnOf(pin.id)) ?? []), pin]);
        spots.set(world.join(), spot);
    }
    return [...spots.values()].flatMap(({ world, turns }) => {
        const places = sideBySide(world, turns.size, parts);
        return [...turns.values()].flatMap((pins, i) => pins.map(pin => ({ ...pin, world: places[i] ?? world })));
    });
}

function shopPins(number: number, { field, finds }: Ff8FieldParts, sold: Ff8Naming['sold']): Placed[] {
    return finds.counters.flatMap(({ key, at, shops }) => {
        const place = at ?? middleOfGround(field);
        return place === null ? [] : shops.map(shop => ({ at: place, pin: { id: ff8ShopPinId(number, key, shop), ...ff8ShopWords(shop, sold[shop] ?? []), kind: 'poi' as const, category: PIN_CATEGORIES.shops, tint: 'green' as const } }));
    });
}

function pinsOf(number: number, parts: Ff8FieldParts, naming: Ff8Naming): MapLandmark[] {
    const { nameOf, spellOf, sold } = naming;
    const { drawPoints, savePoints, finds } = parts.finds;
    const onto = ontoPicture(parts);
    const at = <T>(place: Vec3, pins: (world: Vec3) => T[]): T[] => {
        const found = onto(place);
        return found ? pins(found.world) : [];
    };
    return [
        ...exitPins(number, parts, onto, nameOf),
        ...drawPoints.flatMap(point => at(point.at, world => treasurePins({
            id: `draw_f${number}_${point.number}`, label: point.isHidden ? 'Hidden draw point' : 'Draw point', world, kind: 'poi', category: PIN_CATEGORIES.draw, tint: 'purple', contents: spellOf(point.number),
        }))),
        ...apart([...bossPins(number, parts, naming), ...shopPins(number, parts, sold), ...ff8QuestPins(number, parts.finds), ...ff8NextPins(number, parts.finds, middleOfGround(parts.field))], onto, parts),
        ...savePoints.flatMap((place, i) => at(place, (world): MapLandmark[] => [{ id: `save_f${number}_${i}`, label: 'Save point', world, kind: 'poi', category: PIN_CATEGORIES.save, tint: 'blue' }])),
        ...finds.flatMap(find => at(find.at, world => treasurePins({
            id: `find_f${number}_${find.key}`, label: 'Item', world, kind: 'poi', category: PIN_CATEGORIES.items, tint: 'yellow',
            collectedBy: { bit: { set: FF8_MARKS_SET, index: find.mark >> 3, mask: 1 << (find.mark & 7) } }, contents: FF8_ITEMS[find.item],
        }))),
    ];
}

/** One field's floor, framed as its picture is: the outline of where one can walk, and its pins. */
export function ff8Floor(number: number, parts: Ff8FieldParts, naming: Ff8Naming): PaintedFloor {
    const { name, field, frame } = parts;
    return paintedFloor({
        id: ff8FieldLocation(number), name, rooms: [number], headingOffsetDeg: FF8_HEADING_OFFSET_DEG, headingSign: FF8_HEADING_SIGN,
        camera: field.camera, frame, ground: field.ground, pins: pinsOf(number, parts, naming), corner: `cal_f${number}`, heightsReach: HEIGHTS_REACH,
    });
}
