import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { RE2_FLOORS } from './addresses.js';
import { openRe2Discs, re2PlansOf } from './assets.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import { re2FloorsOnDisc } from './map-disc.js';
import { re2PageNow } from './map-rules.js';
import { readRe2Raw } from './raw.js';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan, type Re2RealRoom } from './room-plan.js';
import { re2RoomsOn } from './rooms-disc.js';
import { RUNS, snapshotsIn } from './runs.fixtures.js';
import { re2SpotOn, type Re2Piece } from './sheets.js';

/** The player's middle may be this far over a line the game stops them at, in squares. */
const OVER = 3;
/** Saves put together by hand with the player where no door leads and nobody walks, or in a coach of the train that has been left behind. */
const PUT_THERE: readonly string[] = ['g2-map0/m0', 'g3-map0/m0', 'p6-map1/m0'];
/** And where a door lets them in, this far beside the floor. */
const BESIDE = 4;
/** The two sides of a door are drawn no further apart than this, in pixels of the page. */
const DOOR_APART = 6;

/** The rooms whose doors to each other the game itself has further apart on the page than that: a lift, ladders, and rooms the page moves. */
const APART_IN_THE_GAME: readonly string[] = ['302 30b', '305 307'];

/** A doorway's middle is this near to where the door is used from or lets the player in, in pixels of the page. */
const FROM_DOORWAY = 13;
const ROUND = 4;
const isOn = (spot: Spot, { x, y, width, height }: Re2Piece): boolean => spot.x >= x - ROUND && spot.y >= y - ROUND && spot.x <= x + width + ROUND && spot.y <= y + height + ROUND;

type Spot = { readonly x: number; readonly y: number };
const nearest = (some: readonly Spot[], others: readonly Spot[]): number => Math.min(...some.flatMap(a => others.map(b => Math.hypot(a.x - b.x, a.y - b.y))));
const nameOf = ({ id: { stage, room } }: Re2RealRoom): string => `${stage + 1}${room.toString(16).padStart(2, '0')}`;

describe.runIf(DISCS.length > 0)("Resident Evil 2: the real rooms, from the player's discs", () => {
    const FLOORS = Array.from({ length: RE2_FLOORS.count }, (_, floor) => floor);
    const open = () => {
        const discs = openRe2Discs(DISCS.flatMap(at => openPsxDisc(fileAt(at)) ?? []));
        if (!discs) throw new Error('no discs');
        const { floors, stories } = discs;
        const pages = FLOORS.map(floor => ({ floor, rooms: re2RoomsOn(floor, stories), plans: new Map(re2PlansOf(discs, floor).map(p => [p.piece, p.plan])) }));
        return { floors, pages };
    };
    const squaresBy = (plan: Re2Plan, spot: Spot, by: number): number[] => {
        const [x, y] = [Math.floor((spot.x - plan.x) * RE2_SQUARES), Math.floor((spot.y - plan.y) * RE2_SQUARES)];
        return [-by, 0, by].flatMap(dy => [-by, 0, by].map(dx => plan.squares[(y + dy) * plan.across + x + dx] ?? 0));
    };

    it('RE2-48: every room of every page has its floor', () => {
        const { floors, pages } = open();
        expect(pages.flatMap(({ floor, plans }) => (floors[floor]?.pieces ?? []).flatMap((_, piece) => (plans.has(piece) ? [] : [`${floor}.${piece}`])))).toEqual([]);
    });

    it('RE2-48: where a door lets the player in is floor, or beside it', () => {
        const { floors, pages } = open();
        let doors = 0;
        const off = pages.flatMap(({ floor, rooms, plans }) =>
            rooms.flatMap(room => {
                const plan = plans.get(room.page.piece);
                /* the coaches of the train share a piece, and one of them is drawn */
                if (!plan || rooms.some(r => r !== room && r.page.piece === room.page.piece)) return [];
                return room.arrivals.flatMap(arrival => {
                    const spot = re2SpotOn(floors, room.page, arrival);
                    const piece = floors[floor]?.pieces[room.page.piece];
                    /* some doors open a scene from a spot in no room, and one room has its other part on another page */
                    if (!spot || !piece || !isOn(spot, piece)) return [];
                    doors++;
                    return squaresBy(plan, spot, BESIDE).some(s => s >= RE2_FLOOR_AT) ? [] : [`${floor}: ${nameOf(room)}`];
                });
            }));
        expect(off).toEqual([]);
        expect(doors).toBeGreaterThan(400);
    });

    it('RE2-49: a door between two rooms of a page is in the wall of both, at one place', () => {
        const { floors, pages } = open();
        const [wrong, apartInTheGame]: [string[], Set<string>] = [[], new Set()];
        let doors = 0;
        for (const { floor, rooms, plans } of pages) {
            const middles = (piece: number): Spot[] => {
                const plan = plans.get(piece);
                return plan ? plan.doorways.map(d => ({ x: plan.x + (d.x + d.width / 2) / RE2_SQUARES, y: plan.y + (d.y + d.height / 2) / RE2_SQUARES })) : [];
            };
            const spotsTo = (room: Re2RealRoom, to: Re2RealRoom): Spot[] =>
                room.found.flatMap(f => (f.kind === 'exit' && to.id.stage === f.to.stage && to.id.room === f.to.room ? (re2SpotOn(floors, room.page, f) ?? []) : []));
            for (const room of rooms) {
                for (const next of rooms) {
                    const [there, back] = [spotsTo(room, next), spotsTo(next, room)];
                    if (there.length === 0 || back.length === 0 || room.page.piece >= next.page.piece) continue;
                    doors++;
                    const [drawn, game] = [nearest(middles(room.page.piece), middles(next.page.piece)), nearest(there, back)];
                    if (drawn <= DOOR_APART) continue;
                    if (drawn <= game + 1) apartInTheGame.add(`${nameOf(room)} ${nameOf(next)}`);
                    else wrong.push(`${floor}: ${nameOf(room)} and ${nameOf(next)}, ${drawn.toFixed(1)} apart, ${game.toFixed(1)} in the game`);
                }
            }
        }
        expect(wrong).toEqual([]);
        expect([...apartInTheGame].sort()).toEqual(APART_IN_THE_GAME);
        expect(doors).toBeGreaterThan(80);
    });

    it('RE2-48: no doorway is of a way from a room to itself, and one a scene opens has its doorway where the player comes in', () => {
        const { floors, pages } = open();
        const page = (floor: number) => {
            const found = pages[floor];
            if (!found) throw new Error(`no floor ${floor}`);
            return found;
        };
        const waysIn = ({ floor, piece }: { floor: number; piece: number }, room: Re2RealRoom, isItself: boolean): Spot[] =>
            room.found.flatMap(f => (f.kind === 'exit' && (f.to.stage === room.id.stage && f.to.room === room.id.room) === isItself ? (re2SpotOn(floors, { floor, piece }, f) ?? []) : []));
        const [ofItself, drawn]: [string[], string[]] = [[], []];
        for (const { floor, rooms, plans } of pages) {
            for (const room of rooms) {
                const plan = plans.get(room.page.piece);
                const [itself, others] = [waysIn(room.page, room, true), waysIn(room.page, room, false)];
                if (!plan || itself.length === 0) continue;
                ofItself.push(`${floor}: ${nameOf(room)}`);
                /* each doorway has a way to another room to be of, or a place where one lets the player in */
                const all = [...others, ...room.arrivals.filter(a => a.from.stage !== room.id.stage || a.from.room !== room.id.room).flatMap(a => re2SpotOn(floors, room.page, a) ?? [])];
                for (const d of plan.doorways) if (nearest([{ x: plan.x + (d.x + d.width / 2) / RE2_SQUARES, y: plan.y + (d.y + d.height / 2) / RE2_SQUARES }], all) > FROM_DOORWAY) drawn.push(`${floor}: ${nameOf(room)}`);
            }
        }
        expect(ofItself.length).toBeGreaterThan(8);
        expect(drawn).toEqual([]);
        /* 508 to 503 and 603 to 605 are opened from no spot at all */
        for (const [floor, name, from] of [[9, '508', '503'], [14, '603', '605']] as const) {
            const room = page(floor).rooms.find(r => nameOf(r) === name);
            const plan = room && page(floor).plans.get(room.page.piece);
            const comesIn = room?.arrivals.filter(a => nameOf({ ...room, id: a.from }) === from).flatMap(a => re2SpotOn(floors, room.page, a) ?? []) ?? [];
            const middles = plan?.doorways.map(d => ({ x: plan.x + (d.x + d.width / 2) / RE2_SQUARES, y: plan.y + (d.y + d.height / 2) / RE2_SQUARES })) ?? [];
            expect(nearest(middles, comesIn), name).toBeLessThan(FROM_DOORWAY);
        }
    });

    it.runIf(RUNS !== undefined)('RE2-48: wherever the player stood in a run is floor there', { timeout: 120_000 }, () => {
        const { pages } = open();
        const tables = new Map(DISCS.flatMap(at => openPsxDisc(fileAt(at)) ?? []).map(disc => [disc.buildId, re2FloorsOnDisc(disc)]));
        const off: string[] = [];
        let stood = 0;
        for (const { buildId, dir, where } of snapshotsIn(RUNS)) {
            if (PUT_THERE.some(at => where.endsWith(at))) continue;
            const psx = consolePsx(buildId);
            psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
            const raw = readRe2Raw(psx.memory);
            const floors = tables.get(buildId);
            if (!raw || !floors) continue;
            const page = re2PageNow(raw);
            const plan = pages[page.floor]?.plans.get(page.piece);
            const spot = re2SpotOn(floors, page, raw);
            if (!plan || !spot) continue;
            stood++;
            const near = squaresBy(plan, spot, OVER);
            if (!near.some(s => s >= RE2_FLOOR_AT)) off.push(`${where}: ${page.floor}.${page.piece}, storey ${raw.level}, ${near.join()}`);
        }
        expect(off).toEqual([]);
        expect(stood).toBeGreaterThan(10);
    });
});
