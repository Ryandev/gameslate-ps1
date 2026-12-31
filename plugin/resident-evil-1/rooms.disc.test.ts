import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { RE1_AREA_MAPS, RE1_ITEMS, RE1_PAPERS } from './items.js';
import { re1IsBeside } from './rooms-laid.js';
import { re1FloorOf, RE1_STAGES, type Re1Place } from './rooms-named.js';
import { re1InDots, re1IsSame, re1IsUsed, re1RoomsOn } from './rooms-on-map.js';
import { RE1_EVERY_PLACE } from './source.js';
import { re1ThingLabel } from './things.js';

/** The two lifts: no door lets the player in to where a floor is. */
const NO_FLOOR: readonly string[] = ['1 0', '2 16'];
/** Two rooms of a page have no more than this of the smaller one's floor in common. */
const MOST_SHARED = 0.1;
/** The two sides of a door are this near to each other, in dots. */
const MOST_APART = 20;
/** But for these, which the game itself has further apart than its rooms are long: it moves the player from one to the other. */
const APART_IN_THE_GAME: readonly string[] = ['0 17 to 0 6', '1 14 to 1 16', '3 13 to 3 14', '4 12 to 4 7', '4 5 to 4 6', '4 5 to 4 7'];
/** The way out at the end leads to a number no room has. */
const THE_WAY_OUT = '2 3';
/** The program's names of things: a pointer to each, then its letters, each a small number that much below its own. */
const NAMES = { at: 0x8009503c, letter: 36, longest: 24 } as const;
/** What the list has in a shorter form of its own ("R. Launcher"), or by one name for a whole and a half. */
const SHORTENED: readonly number[] = [10, 16, 49, 50, 59, 60, 65];

const nameOf = ({ sheet, place }: Re1Place): string => `${sheet} ${place}`;
const floorsIn = (plan: Re2Plan): Set<string> => {
    const floor = new Set<string>();
    plan.squares.forEach((is, i) => {
        if (is >= RE2_FLOOR_AT) floor.add(`${Math.round(plan.x * RE2_SQUARES) + (i % plan.across)} ${Math.round(plan.y * RE2_SQUARES) + Math.floor(i / plan.across)}`);
    });
    return floor;
};

describe.runIf(DISC)('Resident Evil: the real rooms, from the player’s disc', { timeout: 240_000 }, () => {
    it('RE1-01: every room of both games is read, and each has a mark in the save', () => {
        const { read: { rooms } } = openRe1Disc();
        expect(rooms.length).toBeGreaterThan(300);
        const known = new Set(RE1_EVERY_PLACE.map(nameOf));
        expect(rooms.filter(r => !known.has(nameOf(r))).map(nameOf)).toEqual([]);
        expect([...new Set(rooms.filter(r => r.doors.some(d => !known.has(nameOf(d.to)))).map(nameOf))]).toEqual([THE_WAY_OUT]);
        expect([...new Set(rooms.map(r => r.who))].sort()).toEqual([0, 1]);
        expect(Math.max(...rooms.map(r => r.stage))).toBe(2 * RE1_STAGES.inOneGame - 1);
    });

    it('RE1-03, RE1-05: each room is on one floor, with its floor drawn, but for the two lifts', () => {
        const { read: { rooms }, pages } = openRe1Disc();
        const drawn = pages.flatMap(({ page }) => page.plans.map(p => nameOf({ sheet: page.sheet, place: p.piece })));
        expect(new Set(drawn).size).toBe(drawn.length);
        expect([...new Set(rooms.map(nameOf))].filter(r => !drawn.includes(r)).sort()).toEqual(NO_FLOOR);
    });

    it('RE1-04: no room lies over another', () => {
        const over = openRe1Disc().pages.flatMap(({ page }) => {
            const floors = page.plans.map(({ piece, plan }) => ({ piece, floor: floorsIn(plan) }));
            return floors.flatMap((a, i) => floors.slice(i + 1).flatMap(b => {
                const shared = [...a.floor].filter(s => b.floor.has(s)).length / Math.min(a.floor.size, b.floor.size);
                return shared > MOST_SHARED ? [`${page.sheet}: ${a.piece} ${b.piece}`] : [];
            }));
        });
        expect(over).toEqual([]);
    });

    it('RE1-04: the two sides of a door are beside each other', () => {
        const { read } = openRe1Disc();
        const [apart, seen]: [string[], string[]] = [[], []];
        for (const [sheet, floor] of [...new Set(RE1_EVERY_PLACE.map(p => `${p.sheet} ${p.floor}`))].map(k => k.split(' ').map(Number))) {
            const placed = re1RoomsOn(read, sheet ?? 0, floor ?? 0);
            for (const room of read.rooms.filter(r => r.sheet === sheet && re1FloorOf(r.sheet, r.place) === floor)) for (const door of room.doors.filter(re1IsUsed)) {
                const [here, there] = [placed.find(p => p.place === room.place), placed.find(p => p.place === door.to.place && door.to.sheet === sheet)];
                if (!here || !there || re1IsSame(room, door.to) || (door.arrives.x === 0 && door.arrives.z === 0) || !re1IsBeside(read.boxes, room, door.to)) continue;
                const [[x, y], [toX, toY]] = [re1InDots(door.x, door.z), re1InDots(door.arrives.x, door.arrives.z)];
                const away = Math.hypot(x + here.at[0] - toX - there.at[0], y + here.at[1] - toY - there.at[1]);
                seen.push(nameOf(room));
                if (away > MOST_APART) apart.push([room, door.to].map(nameOf).sort().join(' to '));
            }
        }
        expect(seen.length).toBeGreaterThan(300);
        expect([...new Set(apart)].sort()).toEqual(APART_IN_THE_GAME);
    });

    it('RE1-09: the things are called what the program’s own list calls them', () => {
        const { disc: { exe } } = openRe1Disc();
        const program = new Bytes(exe.bytes);
        const fileAt = (guest: number): number => guest - exe.loadAddress + exe.bytes.length - exe.textSize;
        const listed = (item: number): string => {
            const from = fileAt(program.readUInt32LE(fileAt(NAMES.at) + 4 * (item - 1)));
            return Array.from({ length: NAMES.longest }, (_, i) => program.readUInt8(from + i)).map(b => String.fromCharCode(b + NAMES.letter)).join('');
        };
        /* the list has its own signs for what isn't a letter or a number, and its own short forms: the letters in order are compared */
        const lettersOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const wrong = [...RE1_ITEMS].map(([item, id]) => ({ item, label: re1ThingLabel(id), listed: listed(item) })).filter(({ label, listed: own }) => !lettersOf(own).startsWith(lettersOf(label.replace(/ \(.*/, ''))));
        expect(wrong.map(w => w.item)).toEqual(SHORTENED);
    });

    it('RE1-09: everything that lies in a room has a name', () => {
        const things = openRe1Disc().read.rooms.flatMap(r => r.things.map(t => ({ where: `${nameOf(r)} ${t.item}`, item: t.item })));
        expect(things.length).toBeGreaterThan(500);
        expect(things.filter(({ item }) => !RE1_ITEMS.has(item) && !RE1_PAPERS.has(item) && !RE1_AREA_MAPS.has(item)).map(t => t.where)).toEqual([]);
    });
});
