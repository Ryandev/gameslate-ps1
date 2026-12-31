import type { MapLandmark } from '@mabelguide/sdk';
import { re2IsSure, re2MayBe, type Re2Known } from '../resident-evil-2/branches.js';
import type { Re2Page } from '../resident-evil-2/pages.js';
import type { Re2SetPin } from '../resident-evil-2/set-out.js';
import { re3PageNumberOf } from '../resident-evil-3/pages.js';
import { re3BeenFlag, re3DoorsCell, re3RoomCell, re3ShownFlag } from '../resident-evil-3/places.js';
import { RE1_BANK, RE1_PUT_DOWN } from './addresses.js';
import { re1BitOf, RE1_FLAG_SETS } from './flag-sets.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import type { Re1DiscRoom, Re1PlacedDoor } from './rooms-disc.js';
import { re1FloorOf } from './rooms-named.js';
import { re1InDots, re1IsUsed } from './rooms-on-map.js';
import { RE1_SPOT, type Re1Thing } from './scripts.js';
import { RE1_STORIES, re1IsAsked, re1RoomsIn, type Re1Story } from './stories.js';
import { re1ItemLabel, re1KindOf, type Re1ThingKind } from './things.js';

/*
 * What there is to pick up, which doors are locked, and where to save, as pins: from the scripts of the rooms on the player's disc, so none
 * of it is in this repository. Each story has its own, and what two of them have alike is one pin. A spot is in dots from the room's own
 * nought until the room is laid on its floor (`assets.ts`).
 */

export interface Re1Pin extends Re2SetPin {
    readonly sheet: number;
    /** The marks of taking it, or a lock's; none for a typewriter. */
    readonly of: { readonly set: string; readonly mark: number } | null;
}

/** The same colours as in the other two: a door yellow, what there is to take orange, green or grey. */
const KIND_OF_PIN = {
    doors: { category: PIN_CATEGORIES.doors, tint: 'yellow' },
    keys: { category: PIN_CATEGORIES.keys, tint: 'orange' },
    weapons: { category: PIN_CATEGORIES.weapons, tint: 'orange' },
    healing: { category: PIN_CATEGORIES.healing, tint: 'green' },
    supplies: { category: PIN_CATEGORIES.supplies, tint: 'grey' },
    files: { category: PIN_CATEGORIES.files, tint: 'grey' },
    rooms: { category: PIN_CATEGORIES.rooms, tint: 'blue' },
} as const satisfies Readonly<Record<Re1ThingKind | 'doors' | 'rooms', Partial<MapLandmark>>>;

export const re1PageOf = ({ sheet, place }: Pick<Re1DiscRoom, 'sheet' | 'place'>): Re2Page => ({ floor: re3PageNumberOf({ sheet, floor: re1FloorOf(sheet, place) }), piece: place });
const nameOf = ({ sheet, place }: Pick<Re1DiscRoom, 'sheet' | 'place'>): string => `${sheet + 1}${place.toString(16).toUpperCase().padStart(2, '0')}`;
const worldOf = (x: number, z: number): MapLandmark['world'] => {
    const [across, down] = re1InDots(x, z);
    return [across, 0, down];
};

/** What a scene brings later waits out of the room till then: at nought, or as far across as down, further than any room goes. */
const WAITS_FROM = 20_000;
const isWaiting = ({ x, z }: Re1Thing['lies']): boolean => x === z && (x === 0 || x >= WAITS_FROM);

/** Where a thing is taken from; or, when a scene or a drawer brings it, where it lies. Null when the file has neither. */
function spotOf(thing: Re1Thing): MapLandmark['world'] | null {
    if (re1IsUsed(thing)) return worldOf(thing.x, thing.z);
    return isWaiting(thing.lies) ? null : worldOf(thing.lies.x, thing.lies.z);
}

const BACK = 'Once you are back in the mansion.';
const NOT_ALWAYS = 'It isn’t here at every point of the story.';
/** The mansion's stages as they are on the return. */
const isOfReturn = ({ stage }: Re1DiscRoom): boolean => stage % 7 >= 5;

interface Found {
    readonly room: Re1DiscRoom;
    readonly thing: Re1Thing;
}
function contextOf(found: readonly Found[], rooms: readonly Re1DiscRoom[], known: Re2Known): string | undefined {
    const [first] = found;
    if (!first) return undefined;
    const { sheet, place } = first.room;
    const isInBoth = rooms.some(r => r.sheet === sheet && r.place === place && !isOfReturn(r));
    if (isInBoth && found.every(f => isOfReturn(f.room))) return BACK;
    return found.some(f => re2IsSure(f.thing.when, known)) ? undefined : NOT_ALWAYS;
}

/** One pin for each thing a story has at a mark: two things that share one are the same find, whichever the story has made of it. */
function thingPins(rooms: readonly Re1DiscRoom[], story: Re1Story): Re1Pin[] {
    const lots = new Map<string, Found[]>();
    for (const room of rooms)
        for (const thing of room.things) {
            /* the pin is there while the thing is */
            const known: Re2Known = (bank, mark) => (bank === RE1_BANK.things && mark === thing.mark ? 1 : re1IsAsked(story, bank, mark));
            if (RE1_PUT_DOWN.includes(thing.mark) || !re2MayBe(thing.when, known) || spotOf(thing) === null) continue;
            const key = `${nameOf(room)}_${thing.mark}_${re1ItemLabel(thing.item)}`;
            const lot = lots.get(key);
            if (lot) lot.push({ room, thing });
            else lots.set(key, [{ room, thing }]);
        }
    return [...lots.values()].flatMap((found): Re1Pin[] => {
        const [first] = found;
        const world = first && spotOf(first.thing);
        if (!first || !world) return [];
        const { room, thing } = first;
        const known: Re2Known = (bank, mark) => (bank === RE1_BANK.things && mark === thing.mark ? 1 : re1IsAsked(story, bank, mark));
        const context = contextOf(found, rooms, known);
        return [{
            page: re1PageOf(room),
            sheet: room.sheet,
            stories: [story.id],
            of: { set: RE1_FLAG_SETS.pickups, mark: thing.mark },
            mark: {
                id: `thing_${nameOf(room)}_${thing.mark}_${thing.item}`,
                label: re1ItemLabel(thing.item),
                world,
                ...KIND_OF_PIN[re1KindOf(thing.item)],
                cell: re3RoomCell(room.place),
                collectedBy: { all: [re1BitOf(RE1_FLAG_SETS.pickups, thing.mark), { flag: re3ShownFlag(room.sheet, room.place) }] },
                ...(context === undefined ? {} : { context }),
            },
        }];
    });
}

/** Where a key would be named: undone from this side with none, or only from beyond the door. */
export const RE1_LOCK = { fromHere: 254, fromBeyond: 255, sword: 51 } as const;
/** The mark of a door no key opens and no save has as undone. */
const NEVER = 63;
const wayIn = (key: number, { who }: Re1Story): string => {
    if (key === RE1_LOCK.fromBeyond) return 'It opens from the other side.';
    if (key === 0) return 'No key fits it. Something else opens it.';
    /* Jill's own lockpick does for the simplest of the mansion's keys */
    return key === RE1_LOCK.sword && who === 1 ? 'The Lockpick opens it.' : `Needs the ${re1ItemLabel(key)}.`;
};

function doorPin(room: Re1DiscRoom, door: Re1PlacedDoor, story: Re1Story): Re1Pin[] {
    const { lock } = door;
    if (lock === null || lock.key === RE1_LOCK.fromHere || lock.mark === NEVER || !re1IsUsed(door) || !re2MayBe(door.when, (bank, mark) => re1IsAsked(story, bank, mark))) return [];
    const shown = { flag: re3ShownFlag(room.sheet, room.place) };
    return [{
        page: re1PageOf(room),
        sheet: room.sheet,
        stories: [story.id],
        of: { set: RE1_FLAG_SETS.doors, mark: lock.mark },
        mark: {
            id: `door_${nameOf(room)}_${lock.mark}`,
            label: lock.key === RE1_LOCK.fromBeyond ? 'Door locked from the other side' : 'Locked door',
            world: worldOf(door.x, door.z),
            ...KIND_OF_PIN.doors,
            cell: re3DoorsCell(room.place),
            collectedBy: { all: [re1BitOf(RE1_FLAG_SETS.doors, lock.mark), shown] },
            context: wayIn(lock.key, story),
            revealWhen: shown,
            contextRevealWhen: { flag: re3BeenFlag(room.sheet, room.place) },
        },
    }];
}

const PLACES_TO_SAVE = [[RE1_SPOT.typewriter, 'Typewriter'], [RE1_SPOT.box, 'Item box']] as const;
function placePins(room: Re1DiscRoom, story: Re1Story): Re1Pin[] {
    return PLACES_TO_SAVE.flatMap(([kind, label]) => room.spots.filter(s => s.kind === kind && re1IsUsed(s)).slice(0, 1).map(({ x, z }): Re1Pin => ({
        page: re1PageOf(room),
        sheet: room.sheet,
        stories: [story.id],
        of: null,
        mark: { id: `place_${nameOf(room)}_${kind}`, label, world: worldOf(x, z), ...KIND_OF_PIN.rooms, cell: re3RoomCell(room.place) },
    })));
}

/** Two stories' pins are one when they say the same and are this close, in dots. */
const ONE_SPOT = 4;
const isOne = (a: Re1Pin, b: Re1Pin): boolean =>
    a.page.floor === b.page.floor && a.page.piece === b.page.piece && a.mark.label === b.mark.label && a.mark.context === b.mark.context && a.of?.set === b.of?.set && a.of?.mark === b.of?.mark &&
    Math.hypot(a.mark.world[0] - b.mark.world[0], a.mark.world[2] - b.mark.world[2]) < ONE_SPOT;

/** Every pin of the disc, each with the stories it is in; one that isn't in all of them is hidden in the rest. */
export function re1PinsOf(rooms: readonly Re1DiscRoom[]): Re1Pin[] {
    const pins: Re1Pin[] = [];
    for (const story of RE1_STORIES) {
        const theirs = re1RoomsIn(rooms, story);
        const all = [...theirs.flatMap(room => room.doors.flatMap(door => doorPin(room, door, story))), ...thingPins(theirs, story), ...theirs.flatMap(room => placePins(room, story))];
        for (const pin of all) {
            const at = pins.findIndex(other => isOne(other, pin));
            const known = pins[at];
            if (known) pins[at] = { ...known, stories: [...new Set([...known.stories, story.id])] };
            else pins.push(pin);
        }
    }
    const ids = new Map<string, number>();
    return pins.map(pin => {
        const nth = (ids.get(pin.mark.id) ?? 0) + 1;
        ids.set(pin.mark.id, nth);
        const id = nth === 1 ? pin.mark.id : `${pin.mark.id}_${nth}`;
        const hidden = pin.stories.length === RE1_STORIES.length ? {} : { hiddenWhen: { not: { any: pin.stories.map(variant => ({ variant })) } } };
        return { ...pin, mark: { ...pin.mark, id, ...hidden } };
    });
}
