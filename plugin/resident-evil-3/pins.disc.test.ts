import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { re2RealDots } from '../resident-evil-2/room-drawings.js';
import { re3PagesIn, re3PinsIn } from './assets.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { re3PinsOf } from './pins.js';
import { RE3_AREAS } from './places.js';
import { readRe3Disc } from './rooms-disc.js';

const DISC = process.env.RE3_DISC;
/** A pin is told from the next one by this many dots of the page. */
const LEAST_APART = 4;

describe.runIf(DISC)("Resident Evil 3: the pins, from the player's disc", { timeout: 120_000 }, () => {
    const readAll = () => {
        const disc = openPsxDisc(fileAt(DISC ?? ''));
        if (!disc) throw new Error('no disc');
        const pins = re3PinsOf(readRe3Disc(disc));
        const areas = RE3_AREAS.map(area => {
            const pages = re3PagesIn(area, readRe3Disc(disc));
            return { area, pages, pins: re3PinsIn(pages, pins) };
        });
        return { pins, areas };
    };
    let last: ReturnType<typeof readAll> | undefined;
    const open = () => (last ??= readAll());

    it('RE3-19: every pin is on an area’s page, once, and its thing on the floor of its own room', () => {
        const { pins, areas } = open();
        const placed = areas.flatMap(a => a.pins);
        expect(placed.length).toBeGreaterThan(0);
        expect(placed.map(p => p.mark.id).sort()).toEqual([...new Set(pins.map(p => p.mark.id))].sort());
        const inWall = areas.flatMap(({ pages, pins: here }) => here.filter(p => p.mark.category !== PIN_CATEGORIES.doors).filter(({ page: { piece }, mark: { world: [x, , y] } }) =>
            !pages.some(({ plans }) => plans.some(p => p.piece === piece && re2RealDots(p.plan).some(d => d.x === x && d.y === y)))));
        expect(inWall.map(p => p.mark.id)).toEqual([]);
    });

    it('RE3-19: no two pins of things lie on each other', () => {
        const { areas } = open();
        const close = areas.flatMap(({ pins }) => pins.flatMap((a, i) => pins.slice(i + 1).filter(b => a.page.floor === b.page.floor && !(a.mark.category === 'doors' && b.mark.category === 'doors'))
            .filter(b => Math.hypot(a.mark.world[0] - b.mark.world[0], a.mark.world[2] - b.mark.world[2]) < LEAST_APART).map(b => `${a.mark.id} ${b.mark.id}`)));
        expect(close).toEqual([]);
    });

    it('RE3-20: every pin says what it is: a name, or that the game chooses', () => {
        const { pins } = open();
        expect(pins.filter(p => p.mark.label === 'File' || /undefined/.test(JSON.stringify([p.mark.label, p.mark.context]))).map(p => p.mark.id)).toEqual([]);
        expect(pins.some(p => p.mark.category === PIN_CATEGORIES.chances)).toBe(true);
    });
});
