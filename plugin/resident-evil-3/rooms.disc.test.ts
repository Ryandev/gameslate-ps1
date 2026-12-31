import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { RE3_BUILD } from './addresses.js';
import { re3PagesIn } from './assets.js';
import { RE3_AREA_MAPS, RE3_ITEMS, RE3_PAPERS } from './items.js';
import { re3FloorOf } from './pages.js';
import { RE3_AREAS } from './places.js';
import { readRe3Disc } from './rooms-disc.js';
import { re3PlaceOf, re3ProgramOf } from './program.js';
import { re3ApartOf, RE3_DOOR_APART, re3DotOf, re3NameOf, re3RoomsOnSheet } from './rooms-on-map.js';
import { RE3_NO_THING } from './scripts.js';
import { re3InDots, re3LaidAt, RE3_SHEETS, re3ShiftOf } from './sheets.js';
import { RE3_MOST_PLACES } from './source.js';

/** The player's own disc, for the tests that read it. It is not in the repository. */
const DISC = process.env.RE3_DISC;

/** Pairs of rooms the game itself lays further apart: scenes that carry the player off, lifts, ladders, and rooms on two storeys. */
const APART_IN_THE_GAME: readonly string[] = [
    '101 10D', '10A 10F', '114 118', '206 212', '300 310', '30B 30D', '30D 310', '404 409', '405 409', '40C 40E', '50D 50F', '50E 50F',
];
/** The first scene is in it: no door leads there, and its own way out is used from nowhere. */
const NO_FLOOR: readonly string[] = ['10D'];
/** A scene carries the player there, to a spot out of the room's own floor. */
const BY_A_SCENE: readonly string[] = ['10A to 10F'];
/** Two rooms of a page have no more than this of the smaller one's floor in common. */
const MOST_SHARED = 0.1;
/** But for a way in that is in both rooms' files, a hut in the park, and a room whose stairs go down under another. */
const OVER_EACH_OTHER: readonly string[] = ['213 214', '400 401', '506 507'];
/** A door may let the player in this far beside the floor, in squares. */
const BESIDE = 6;
/** A doorway's middle is this near to one of those, in dots of the sheet. */
const FROM_DOORWAY = 13;

/** The program's names of things, each begun by a mark of its own, in its own letters: a small one is its place in the alphabet and 0x3d, a large one 0x1d. */
const NAMES = { at: 0x8009bee4, bytes: 0xa00, mark: 0xf7, large: 0x1d, small: 0x3d } as const;
/** Some that the list writes in full, from its beginning to its end. */
const IN_FULL: readonly number[] = [1, 4, 5, 33, 43, 52, 60, 72, 85, 96, 114, 129, 176, 180, 189, 193];

const isFloorBy = (plan: Re2Plan, [x, y]: readonly [number, number], by: number): boolean => {
    const [atX, atY] = [Math.floor((x - plan.x) * RE2_SQUARES), Math.floor((y - plan.y) * RE2_SQUARES)];
    for (let dy = -by; dy <= by; dy++) for (let dx = -by; dx <= by; dx++) if ((plan.squares[(atY + dy) * plan.across + atX + dx] ?? 0) >= RE2_FLOOR_AT) return true;
    return false;
};

describe.runIf(DISC)("Resident Evil 3: the real rooms, from the player's disc", { timeout: 120_000 }, () => {
    const readAll = () => {
        const disc = openPsxDisc(fileAt(DISC ?? ''));
        if (disc?.buildId !== RE3_BUILD) throw new Error('another disc');
        const read = readRe3Disc(disc);
        return { program: re3ProgramOf(disc), read, placed: Array.from({ length: RE3_SHEETS }, (_, sheet) => re3RoomsOnSheet(read, sheet)).flat() };
    };

    let last: ReturnType<typeof readAll> | null = null;
    const open = () => (last ??= readAll());

    it('RE3-01, RE3-05: every room of the story is read and has a place on the map', () => {
        const { read } = open();
        expect(read.rooms.length).toBeGreaterThan(120);
        expect(read.rooms.filter(r => re3DotOf(read, r, { x: 0, z: 0 }) === null).map(re3NameOf)).toEqual([]);
    });

    it("RE3-11: the things are numbered as the program's own list has them", () => {
        const list = open().program(NAMES.at, NAMES.bytes);
        const names = [''];
        for (let i = 0; i < NAMES.bytes; i++) {
            const byte = list.readUInt8(i);
            const letter = [NAMES.small, NAMES.large].map(first => byte - first).find(n => n >= 0 && n < 26);
            if (byte === NAMES.mark) names.push('');
            else names[names.length - 1] += letter === undefined ? '-' : String.fromCharCode(97 + letter);
        }
        expect(IN_FULL.map(id => names[id]?.replace(/-+$/, ''))).toEqual(IN_FULL.map(id => RE3_ITEMS.get(id)));
    });

    it('RE3-16, RE3-18: everything that lies in a room has a name', () => {
        const { read } = open();
        const things = read.rooms.flatMap(r => r.things.map(t => ({ ...t, room: r })));
        expect(things.length).toBeGreaterThan(250);
        expect(things.filter(t => !RE3_ITEMS.has(t.item) && !RE3_PAPERS.has(t.item) && !RE3_AREA_MAPS.has(t.item)).map(t => `${re3NameOf(t.room)} ${t.item}`)).toEqual([]);
    });

    it('RE3-17: every lock wants a thing the bag can hold, or opens from one side, but for those with a number of no thing', () => {
        const locks = open().read.rooms.flatMap(r => r.doors.flatMap(d => d.lock ?? []));
        expect(new Set(locks.map(l => l.mark)).size).toBeGreaterThan(20);
        expect([...new Set(locks.filter(l => l.key < 254 && !RE3_ITEMS.has(l.key)).map(l => l.key))].sort()).toEqual([...RE3_NO_THING].sort());
    });

    it('RE3-13: no sheet has more places than the state tells of', () => {
        const { read } = open();
        const most = Math.max(...read.rooms.map(r => re3PlaceOf(read.places, r, Infinity).place));
        expect(most).toBeGreaterThan(20);
        expect(most).toBeLessThan(RE3_MOST_PLACES);
    });

    it('RE3-03: each place has a room with its floor, but the first scene’s', () => {
        const { read, placed } = open();
        const drawn = new Set(placed.map(p => `${p.place.sheet} ${p.place.place}`));
        const without = read.rooms.filter(r => {
            const { sheet, place } = re3PlaceOf(read.places, r, -Infinity);
            return !drawn.has(`${sheet} ${place}`);
        });
        expect(without.map(re3NameOf)).toEqual(NO_FLOOR);
    });

    it('RE3-03: where a door lets the player in is floor, or beside it', () => {
        const { read, placed } = open();
        const [off, seen]: [string[], string[]] = [[], []];
        for (const from of read.rooms) {
            for (const door of from.doors) {
                if (door.arrives.x === 0 && door.arrives.z === 0) continue;
                const to = placed.find(p => re3NameOf(p.room) === re3NameOf(door.to));
                const at = to && re3DotOf(read, door.to, door.arrives);
                if (!at || at.place.place !== to.place.place || at.place.sheet !== to.place.sheet) continue;
                seen.push(re3NameOf(door.to));
                if (!isFloorBy(to.plan, at.dot, BESIDE)) off.push(`${re3NameOf(from)} to ${re3NameOf(door.to)}`);
            }
        }
        expect(off).toEqual(BY_A_SCENE);
        expect(seen.length).toBeGreaterThan(200);
    });

    it('RE3-12: a spot told from its room’s own nought is moved to where the Map has it by one shift a place, halves too', () => {
        const { read } = open();
        const wrong: string[] = [];
        let spots = 0;
        for (const room of read.rooms) {
            for (const { x, z } of [...room.uses, ...room.doors]) {
                const place = re3PlaceOf(read.places, room, x);
                const [laid, shift] = [re3LaidAt(read.sheets, place), re3ShiftOf(read.sheets, place)];
                if (!laid || !shift) continue;
                spots++;
                const [inX, inY] = re3InDots(place, x, z);
                const [toX, toY] = laid.toSheet(x, z);
                if (Math.hypot(inX + shift[0] - toX, inY + shift[1] - toY) > 1e-6) wrong.push(`${re3NameOf(room)} ${x}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(spots).toBeGreaterThan(500);
    });

    it('RE3-04: a doorway is where a door is used from or lets the player in', () => {
        const { read, placed } = open();
        const away: string[] = [];
        for (const { room, place, plan } of placed) {
            const spots = [...room.doors, ...read.rooms.flatMap(r => r.doors.filter(d => re3NameOf(d.to) === re3NameOf(room)).map(d => d.arrives))].flatMap(d => re3DotOf(read, room, d) ?? []);
            for (const d of plan.doorways) {
                const middle = [plan.x + (d.x + d.width / 2) / RE2_SQUARES, plan.y + (d.y + d.height / 2) / RE2_SQUARES] as const;
                if (!spots.some(s => s.place.place === place.place && Math.hypot(s.dot[0] - middle[0], s.dot[1] - middle[1]) < FROM_DOORWAY)) away.push(re3NameOf(room));
            }
        }
        expect(away).toEqual([]);
        expect(placed.reduce((sum, p) => sum + p.plan.doorways.length, 0)).toBeGreaterThan(200);
    });

    it('RE3-05: the two sides of a door are at one spot of the map', () => {
        const { read } = open();
        const best = new Map<string, number>();
        for (const room of read.rooms) {
            for (const door of room.doors) {
                const apart = re3ApartOf(read, room, door);
                const pair = [re3NameOf(room), re3NameOf(door.to)].sort().join(' ');
                if (apart !== null && re3NameOf(room) !== re3NameOf(door.to)) best.set(pair, Math.min(best.get(pair) ?? Infinity, apart));
            }
        }
        expect([...best].filter(([, apart]) => apart > RE3_DOOR_APART).map(([pair]) => pair).sort()).toEqual([...APART_IN_THE_GAME].sort());
        expect(best.size).toBeGreaterThan(100);
    });

    it('RE3-03, RE3-06: no room runs on over its neighbours', () => {
        const { placed } = open();
        const floors = placed.map(({ place: { sheet, place }, room, plan }) => {
            const spots = new Set<string>();
            plan.squares.forEach((is, square) => {
                if (is >= RE2_FLOOR_AT) spots.add(`${plan.x * RE2_SQUARES + (square % plan.across)} ${plan.y * RE2_SQUARES + Math.floor(square / plan.across)}`);
            });
            return { page: `${sheet} ${re3FloorOf(sheet, place)}`, name: re3NameOf(room), spots };
        });
        const over = floors.flatMap((a, i) => floors.slice(i + 1).flatMap(b => {
            if (a.page !== b.page) return [];
            const both = [...a.spots].filter(s => b.spots.has(s)).length;
            return both > MOST_SHARED * Math.min(a.spots.size, b.spots.size) ? [`${a.name} ${b.name}`] : [];
        }));
        expect(over).toEqual(OVER_EACH_OTHER);
    });

    it('RE3-06: every room that is drawn is on one page of one area, and no two of a page have the same spot', () => {
        const { read, placed } = open();
        const pages = RE3_AREAS.flatMap(area => re3PagesIn(area, read));
        expect(pages.flatMap(p => p.plans.map(({ piece }) => `${p.sheet} ${piece}`)).sort()).toEqual(placed.map(p => `${p.place.sheet} ${p.place.place}`).sort());
        for (const { sheet, floor, plans } of pages) {
            expect(plans.length, `sheet ${sheet}, floor ${floor}`).toBeGreaterThan(0);
            const taken = new Set<string>();
            let twice = 0;
            for (const { plan } of plans) {
                plan.squares.forEach((is, square) => {
                    if (is < RE2_FLOOR_AT) return;
                    const spot = `${plan.x * RE2_SQUARES + (square % plan.across)} ${plan.y * RE2_SQUARES + Math.floor(square / plan.across)}`;
                    if (taken.has(spot)) twice++;
                    taken.add(spot);
                });
            }
            expect(twice, `sheet ${sheet}, floor ${floor}`).toBe(0);
        }
    });
});
