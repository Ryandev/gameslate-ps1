import type { Condition, MapLandmark } from '@mabelguide/sdk';
import { RE2_LATE_STAGE, type Re2Build } from './addresses.js';
import { re2PageOf, type Re2Page } from './pages.js';
import { re2StepPins, re2WithGoals } from './goals.js';
import type { Re2Way } from './near-marks.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { re2BeenFlag, re2DoorsCell, re2RoomCell, re2ShownFlag } from './places.js';
import { RE2_LEAST_REACH, re2IsSure, re2MayBe, type Re2Door, type Re2Found, type Re2Known, type Re2Thing } from './scripts.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { re2SetOut, type Re2FloorOf } from './set-out.js';
import { re2SpotOn, type Re2Floors, type Re2Piece } from './sheets.js';
import { re2ItemLabel, re2KindOf, re2PinCategoryOf } from './things.js';

/*
 * What there is to pick up and which doors are locked, as pins: from the scripts of the rooms on the player's disc, so none
 * of it is in this repository. Each disc's rooms are those of its own character's two stories, and a pin is on the Map only
 * in the stories its script puts it in.
 */

export interface Re2Room {
    readonly stage: number;
    readonly room: number;
    readonly found: readonly Re2Found[];
}
export interface Re2Story {
    readonly character: Re2Build['character'];
    readonly rooms: readonly Re2Room[];
}

const SCENARIOS = ['a', 'b'] as const;
type Scenario = (typeof SCENARIOS)[number];
/** The marks a script asks by that are settled by the story played. */
const STORY_BANK = 1;
const STORY_MARKS = { isClaire: 0, isScenarioB: 1 } as const;
/** Set from the title screen on in every run seen, on both discs. */
const ALWAYS = { bank: 0, mark: 25 } as const;

export const re2KnownIn = (character: Re2Story['character'], scenario: Scenario): Re2Known => (bank, mark) => {
    if (bank === ALWAYS.bank && mark === ALWAYS.mark) return 1;
    if (bank !== STORY_BANK) return undefined;
    if (mark === STORY_MARKS.isClaire) return character === 'claire' ? 1 : 0;
    return mark === STORY_MARKS.isScenarioB ? Number(scenario === 'b') : undefined;
};

/** The other side of a door with a bar on it, and the side with the bar. */
const FROM_OTHER_SIDE = 255;
const FROM_THIS_SIDE = 254;

const bitOf = (set: string, mark: number): Condition => ({ bit: { set, index: mark >> 3, mask: 1 << (mark & 7) } });
const nameOf = ({ stage, room }: Pick<Re2Room, 'stage' | 'room'>): string => `${stage + 1}${room.toString(16).padStart(2, '0')}`;

export interface Re2Pin {
    readonly page: Re2Page;
    readonly mark: MapLandmark;
    /** The room it is in, by the number of its file. */
    readonly room: string;
    /** What it is of: a mark for a thing taken, by its set, or a lock. */
    readonly of: { readonly set: string; readonly mark: number };
    readonly stories: readonly string[];
}
type Told = Pick<MapLandmark, 'id' | 'label' | 'category'> & Partial<MapLandmark> & { readonly collectedBy: Condition };

const takenSet = ({ stage }: Pick<Re2Room, 'stage'>): string => (stage >= RE2_LATE_STAGE ? RE2_FLAG_SETS.latePickups : RE2_FLAG_SETS.pickups);

function thingPin({ item, count, mark }: Re2Thing, { stage, room }: Re2Room, page: Re2Page): Told {
    return {
        id: `thing_${nameOf({ stage, room })}_${mark}_${item}`,
        label: re2ItemLabel(item),
        ...KIND_OF_PIN[re2PinCategoryOf(item)],
        cell: re2RoomCell(page.piece),
        collectedBy: bitOf(takenSet({ stage }), mark),
        ...(re2KindOf(item) === 'supplies' && count > 1 ? { context: `${count} of them.` } : {}),
    };
}

/** Nothing is ever marked as taken by this one. */
const NO_MARK = 255;
const PAGE_EDGE = 5;

function hasSpot(found: Re2Found, spot: { readonly x: number; readonly y: number }, piece: Re2Piece): boolean {
    if (found.kind !== 'thing') return true;
    const isIn = (at: number, from: number, size: number): boolean => at >= from - PAGE_EDGE && at <= from + size + PAGE_EDGE;
    return found.mark !== NO_MARK && found.reach >= RE2_LEAST_REACH && isIn(spot.x, piece.x, piece.width) && isIn(spot.y, piece.y, piece.height);
}

/** A thing on a shelf is reached for past the wall the page draws: its pin stays in the room. */
function worldOf(found: Re2Found, spot: { readonly x: number; readonly y: number }, piece: Re2Piece): MapLandmark['world'] {
    if (found.kind !== 'thing') return [spot.x, 0, spot.y];
    const inside = (at: number, from: number, size: number): number => Math.min(Math.max(at, from), from + size);
    return [inside(spot.x, piece.x, piece.width), 0, inside(spot.y, piece.y, piece.height)];
}

/** The rooms are the game's blue, and so are the app's own rings: a door has its door's yellow, what there is to take the others. */
const KIND_OF_PIN = {
    doors: { category: PIN_CATEGORIES.doors, tint: 'yellow' },
    keys: { category: PIN_CATEGORIES.keys, tint: 'orange' },
    weapons: { category: PIN_CATEGORIES.weapons, tint: 'orange' },
    healing: { category: PIN_CATEGORIES.healing, tint: 'green' },
    supplies: { category: PIN_CATEGORIES.supplies, tint: 'grey' },
    files: { category: PIN_CATEGORIES.files, tint: 'grey' },
} as const;

/** The game marks a locked door on any room it draws, and says which key it wants when it is tried: so the pin does once the room is been in. */
function doorPin({ lock, key }: Re2Door, room: Re2Room, page: Re2Page): Told | null {
    if (key === FROM_THIS_SIDE) return null;
    const been: Condition = { flag: re2BeenFlag(page.floor, page.piece) };
    const isBarred = key === FROM_OTHER_SIDE;
    return {
        id: `door_${nameOf(room)}_${lock}`,
        label: isBarred ? 'Door locked from the other side' : 'Locked door',
        ...KIND_OF_PIN.doors,
        collectedBy: bitOf(RE2_FLAG_SETS.doors, lock),
        context: isBarred ? 'It opens from the other side.' : `Needs the ${re2ItemLabel(key)}.`,
        revealWhen: { flag: re2ShownFlag(page.floor, page.piece) },
        contextRevealWhen: been,
        cell: re2DoorsCell(page.piece),
    };
}

/** The pins one character's disc gives, by the page each is on. */
export function re2PinsOf({ character, rooms }: Re2Story, floors: Re2Floors): Re2Pin[] {
    const pins = new Map<string, { readonly pin: Pick<Re2Pin, 'page' | 'mark' | 'of' | 'room'>; readonly in: Set<Scenario> }>();
    for (const room of rooms)
        for (const scenario of SCENARIOS)
            for (const found of room.found.filter(f => re2MayBe(f.when, re2KnownIn(character, scenario)))) {
                const page = re2PageOf({ ...room, level: found.level, isScenarioB: scenario === 'b', cameFrom: 0, entry: 0, hasHappened: () => false });
                const spot = re2SpotOn(floors, page, found);
                const piece = floors[page.floor]?.pieces[page.piece];
                if (!spot || !piece || !hasSpot(found, spot, piece)) continue;
                if (found.kind === 'exit') continue;
                const told = found.kind === 'thing' ? thingPin(found, room, page) : doorPin(found, room, page);
                if (!told) continue;
                /* the same thing may wait in another place in the other scenario */
                const id = `${character}_${told.id}_${page.floor}_${Math.round(spot.x)}_${Math.round(spot.y)}`;
                const known = pins.get(id);
                if (known) known.in.add(scenario);
                else {
                    /* what is had from elsewhere, or undone from beyond, has no tick before the room is drawn: it would stand in the empty */
                    const collectedBy: Condition = { all: [told.collectedBy, { flag: re2ShownFlag(page.floor, page.piece) }] };
                    const of = found.kind === 'door' ? { set: RE2_FLAG_SETS.doors, mark: found.lock } : { set: takenSet(room), mark: found.mark };
                    pins.set(id, { pin: { page, of, room: nameOf(room), mark: { ...told, collectedBy, id, world: worldOf(found, spot, piece) } }, in: new Set([scenario]) });
                }
            }
    return [...pins.values()].map(({ pin, in: scenarios }) => {
        const stories = [...scenarios].map(s => `${character}-${s}`);
        return { ...pin, stories, mark: { ...pin.mark, hiddenWhen: { not: { any: stories.map(variant => ({ variant })) } } } };
    });
}

/** The doors of one character's disc that lead to another room from the start of the story, and open from this side, in the stories that have them. */
export function re2WaysOf({ character, rooms }: Re2Story, floors: Re2Floors): Re2Way[] {
    return rooms.flatMap(room =>
        room.found.flatMap((found): Re2Way[] => {
            /* one kept in a speck of an area is used by a scene, not by the player */
            if (found.kind !== 'exit' || found.reach < RE2_LEAST_REACH || found.key === FROM_OTHER_SIDE) return [];
            return SCENARIOS.filter(scenario => re2IsSure(found.when, re2KnownIn(character, scenario))).flatMap(scenario => {
                const page = re2PageOf({ ...room, level: found.level, isScenarioB: scenario === 'b', cameFrom: 0, entry: 0, hasHappened: () => false });
                const spot = re2SpotOn(floors, page, found);
                return spot ? [{ page, to: nameOf(found.to), world: [spot.x, 0, spot.y], stories: [`${character}-${scenario}`] }] : [];
            });
        }),
    );
}

/** Every pin of the discs that are given, for the floor it is on; `floorOf` has the dots of each room's floor. */
export function re2PinsOn(stories: readonly Re2Story[], floors: Re2Floors, floorOf: Re2FloorOf): (floor: number) => MapLandmark[] {
    const pins = re2SetOut(stories.flatMap(story => re2PinsOf(story, floors)), floorOf);
    const all = [...re2WithGoals(pins), ...re2StepPins(pins, stories.flatMap(story => re2WaysOf(story, floors)), floors, floorOf)];
    return floor => all.filter(p => p.page.floor === floor).map(p => p.mark);
}
