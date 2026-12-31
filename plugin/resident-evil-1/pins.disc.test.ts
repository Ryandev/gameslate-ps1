import { describe, expect, it } from 'vitest';
import { re2RealDots } from '../resident-evil-2/room-drawings.js';
import { RE1_PUT_DOWN } from './addresses.js';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import { PIN_CATEGORIES } from './pin-categories.js';

/** A pin is told from the next one by this many dots of the page. */
const LEAST_APART = 4;
/** What a scene or a drawer brings, whose files say no spot in the room: by their marks, they have no pin. */
const NO_SPOT: readonly number[] = [8, 9, 14, 64, 65, 66, 70, 82, 85, 86, 90, 98, 117, 252, 255];

/** In every story the same rooms have them. */
const PLACES = { typewriters: 7, boxes: 6 } as const;

describe.runIf(DISC)('Resident Evil: the pins, from the player’s disc', { timeout: 240_000 }, () => {
    it('RE1-06: every pin is on its own floor once, its thing on the floor of its room, but for what a scene brings', () => {
        const { read, pins, pages } = openRe1Disc();
        const placed = pages.flatMap(p => p.pins);
        expect(placed.length).toBeGreaterThan(250);
        expect(new Set(pins.map(p => p.mark.id)).size).toBe(pins.length);
        expect(new Set(placed.map(p => p.mark.id)).size).toBe(placed.length);
        expect(placed.length).toBe(pins.length);
        const taken = new Set(placed.flatMap(p => (p.of?.set === RE1_FLAG_SETS.pickups ? [p.of.mark] : [])));
        const marks = [...new Set(read.rooms.flatMap(r => r.things.map(t => t.mark)))].sort((a, b) => a - b);
        expect(marks.filter(mark => !taken.has(mark) && !RE1_PUT_DOWN.includes(mark))).toEqual(NO_SPOT);
        const inWall = pages.flatMap(({ page, pins: here }) => here.filter(p => p.mark.category !== PIN_CATEGORIES.doors && p.mark.category !== PIN_CATEGORIES.rooms).filter(({ page: { piece }, mark: { world: [x, , y] } }) =>
            !page.plans.some(p => p.piece === piece && re2RealDots(p.plan).some(d => d.x === x && d.y === y))));
        expect(inWall.map(p => p.mark.id)).toEqual([]);
    });

    it('RE1-06: no two pins of things lie on each other in one story', () => {
        const close = openRe1Disc().pages.flatMap(({ pins }) => pins.flatMap((a, i) => pins.slice(i + 1).filter(b => !(a.mark.category === 'doors' && b.mark.category === 'doors') && a.stories.some(s => b.stories.includes(s)))
            .filter(b => Math.hypot(a.mark.world[0] - b.mark.world[0], a.mark.world[2] - b.mark.world[2]) < LEAST_APART).map(b => `${a.mark.id} ${b.mark.id}`)));
        expect(close).toEqual([]);
    });

    it('RE1-06: every pin has a name, and none is of a thing the player puts down', () => {
        const { pins } = openRe1Disc();
        expect(pins.filter(p => p.mark.label === 'Something' || /undefined|the Something/.test(p.mark.context ?? '')).map(p => p.mark.id)).toEqual([]);
        expect(pins.filter(p => p.of?.set === 'picked-up' && RE1_PUT_DOWN.includes(p.of.mark))).toEqual([]);
    });

    it('RE1-07, RE1-08: each story has its locked doors, typewriters and item boxes', () => {
        const { pins } = openRe1Disc();
        for (const story of ['chris', 'jill', 'chris-arrange', 'jill-arrange']) {
            const theirs = pins.filter(p => p.stories.includes(story));
            const count = (is: (label: string) => boolean): number => theirs.filter(p => is(p.mark.label)).length;
            expect(count(l => l === 'Typewriter'), story).toBe(PLACES.typewriters);
            expect(count(l => l === 'Item box'), story).toBe(PLACES.boxes);
            expect(count(l => l.endsWith('door') || l.startsWith('Door')), story).toBeGreaterThan(25);
        }
    });
});
