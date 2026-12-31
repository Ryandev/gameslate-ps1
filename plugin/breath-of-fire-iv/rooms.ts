import { guardNotNull, type MapLandmark } from '@mabelguide/sdk';
import { BOF4_AGAIN, BOF4_WORLD, bof4PlaceOf, type Bof4Place } from './places.js';
import { bof4MapName } from './map-number.js';
import type { Bof4Exit } from './ways.js';

/*
 * What a place's rooms are called. The game names only its places, so a room is what is in it (an inn, a shop), else it
 * is counted: the parts in the open, and the rooms inside. A way out and the floor it leads to use the same words.
 */
export interface Bof4RoomKind {
    readonly file: string;
    readonly section: number;
    /** Every floor's number, the section's own first: a way can lead to any. */
    readonly floors: readonly number[];
    readonly hasShop: boolean;
    readonly hasInn: boolean;
    /** The rooms its ways out lead to, by `<file>:<section>`. */
    readonly ways: readonly string[];
}
export interface Bof4RoomName {
    /** What follows the place's name; empty for the one room, or the one part in the open. */
    readonly after: string;
    /** On a way out that leads there. */
    readonly way: string;
}
export type Bof4RoomNames = ReadonlyMap<string, Bof4RoomName>;
const INSIDE = 'S';
/** Of the rooms' kind by their number, and yet in the open: the sea and its islands, clearings along the road. */
const OPEN_ALL_THE_SAME: ReadonlySet<string> = new Set(['S056', 'S057', 'S058', 'S059']);

export const bof4RoomKey = ({ file, section }: Pick<Bof4RoomKind, 'file' | 'section'>): string => `${file}:${section}`;

/** The rooms as one comes to them from the first, so that those side by side have numbers side by side. */
export function inWalkingOrder(rooms: readonly Bof4RoomKind[]): Bof4RoomKind[] {
    const known = new Map(rooms.flatMap(room => room.floors.map((section): [string, Bof4RoomKind] => [bof4RoomKey({ file: room.file, section }), room])));
    const order = new Set<Bof4RoomKind>();
    for (const first of rooms) {
        const next = [first];
        for (let room = next.shift(); room; room = next.shift()) {
            if (order.has(room)) continue;
            order.add(room);
            for (const way of room.ways) {
                const beyond = known.get(way);
                if (beyond) next.push(beyond);
            }
        }
    }
    return [...order];
}

const whatIsIn = ({ hasShop, hasInn }: Bof4RoomKind): string => (hasInn && hasShop ? 'inn and shop' : hasInn ? 'inn' : hasShop ? 'shop' : 'room');

/** What each is called, by each floor's number, counted in the order given. A room that is there again at another time has the first one's name. */
export function bof4RoomNames(rooms: readonly Bof4RoomKind[]): Bof4RoomNames {
    const isFirst = ({ file }: Bof4RoomKind): boolean => BOF4_AGAIN[file] === undefined;
    const isOpen = ({ file }: Bof4RoomKind): boolean => !file.startsWith(INSIDE) || OPEN_ALL_THE_SAME.has(file);
    const counted = rooms.filter(isFirst);
    const [open, inside] = [counted.filter(isOpen), counted.filter(room => !isOpen(room))];
    const called = (what: string): Bof4RoomName => ({ after: `, ${what}`, way: `To ${what}` });
    const nameOf = (room: Bof4RoomKind): Bof4RoomName => {
        if (counted.length === 1) return { after: '', way: 'Outside' };
        if (isOpen(room)) return open.length === 1 ? { after: '', way: 'Outside' } : called(`part ${open.indexOf(room) + 1}`);
        const what = whatIsIn(room);
        const same = inside.filter(other => whatIsIn(other) === what);
        if (same.length > 1) return called(`${what} ${same.indexOf(room) + 1}`);
        return what === 'room' ? { after: ', inside', way: 'Inside' } : called(`the ${what}`);
    };
    const firsts = new Map(counted.map(room => [bof4RoomKey(room), nameOf(room)]));
    const times = new Map<string, number>();
    return new Map(rooms.flatMap((room): [string, Bof4RoomName][] => {
        const key = bof4RoomKey({ file: BOF4_AGAIN[room.file] ?? room.file, section: room.section });
        const first = firsts.get(key);
        guardNotNull(first, () => `${room.file} is there again, but ${key} is no room`);
        const time = times.get(key) ?? 0;
        times.set(key, time + 1);
        const when = time === 0 ? '' : time === 1 ? ', another time' : `, another time (${time})`;
        const name = { ...first, after: `${first.after}${when}` };
        return room.floors.map(section => [bof4RoomKey({ file: room.file, section }), name]);
    }));
}

/** A place as one says it on the way there: at which time it is that the game shows is no part of that. */
const wayTo = ({ name }: Bof4Place): string => {
    const plain = name.replace(/ \([^)]*\)$/, '');
    return /^(?:Near|Beyond|On|At|Aboard|Inside) /.test(plain) ? plain : `To ${plain}`;
};

/** What a way out says: where it leads, wherever the disc tells. */
export function bof4WayOut(here: Bof4Place, room: string, { to, leads }: Bof4Exit, names: Bof4RoomNames): Pick<MapLandmark, 'label' | 'area'> {
    if (to === 'back') return { label: 'Back the way you came' };
    /* where the story chooses, the one in this same place, else the one it is at first */
    const lead = leads.find(({ map }) => bof4PlaceOf(bof4MapName(map)) === here) ?? leads[0];
    const file = lead === undefined ? null : bof4MapName(lead.map);
    if (to === 'world' || file === BOF4_WORLD.file) return { label: 'To the World Map' };
    const there = bof4PlaceOf(file);
    if (lead === undefined || there === undefined) return { label: 'Way out' };
    if (there !== here) return { label: wayTo(there), area: there.id };
    /* two ways name a room their map hasn't got; it has one room only */
    const target = [lead.section, 0].map(section => names.get(bof4RoomKey({ file: file ?? '', section }))).find(name => name !== undefined);
    return { label: target === undefined || target === names.get(room) ? 'Way out' : target.way, area: here.id };
}
