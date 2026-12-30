import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { RE2_BUILDS, RE2_FLOORS } from './addresses.js';
import { openRe2Discs } from './assets.js';
import { DISCS, fileAt, locksOn } from './discs.fixtures.js';
import { re2FloorDots, re2GroundOf, re2Picture } from './map-disc.js';
import { RE2_LOOKS } from './map-rules.js';
import { re2PinsOn, re2WaysOf } from './pins.js';

/* a pin is where the player stands to open the door, the game's mark on the door itself */
const NEAR = 14;
/* a pin is told from the next one by this many dots of the page */
const LEAST_APART = 4;

describe.runIf(DISCS.length > 0)("Resident Evil 2: the pins, against the disc's own tables", () => {
    /* opened by the tests: this is run, and nothing of it kept, where there are no discs */
    const open = () => {
        const discs = DISCS.flatMap(at => openPsxDisc(fileAt(at)) ?? []);
        const opened = openRe2Discs(discs);
        if (!opened) throw new Error('no discs');
        const pinsOn = re2PinsOn(opened.stories, opened.map.floors, re2FloorDots(opened.map));
        const all = Array.from({ length: RE2_FLOORS.count }, (_, floor) => pinsOn(floor).map(pin => ({ floor, pin }))).flat();
        return { discs, map: opened.map, all, ways: opened.stories.flatMap(story => re2WaysOf(story, opened.map.floors)) };
    };
    const STORIES = RE2_BUILDS.flatMap(build => (['a', 'b'] as const).map(scenario => ({ build, scenario, story: `${build.character}-${scenario}` })));

    it.each(STORIES)("RE2-17: the locked doors on the game's own map are the ones with a pin there, and no other of its doors, in $story", ({ build, scenario, story }) => {
        const { discs, all } = open();
        const disc = discs.find(d => d.buildId === build.id);
        if (!disc) throw new Error('the disc is missing');
        const rows = locksOn(disc);
        const shown = all.filter(({ pin }) => pin.category === 'doors' && JSON.stringify(pin.hiddenWhen).includes(`"${story}"`));
        const wrong = rows.filter(row => {
            const pins = shown.filter(p => p.floor === row.floor && p.pin.id.includes(`_${row.lock}_${row.floor}_`));
            return row.isHiddenIn(scenario) ? pins.length > 0 : !pins.some(({ pin }) => Math.hypot(pin.world[0] - row.x, pin.world[2] - row.y) <= NEAR);
        });
        expect(wrong).toEqual([]);
        expect(rows.some(r => r.isHiddenIn(scenario)) && rows.some(r => !r.isHiddenIn(scenario))).toBe(true);
    });

    it('RE2-16: every pin lies in its own room on the page', () => {
        const { map, all } = open();
        /* a mark that is only where Next points is held by steps.disc.test.ts */
        const things = all.filter(({ pin }) => !pin.goal || pin.goal.always);
        expect(things.length).toBeGreaterThan(0);
        const out = things.flatMap(({ floor, pin }) => {
            const piece = map.floors[floor]?.pieces[Number(pin.cell?.split('-')[1])];
            if (!piece) return [pin.id];
            const [x, , y] = pin.world;
            /* a door is on the wall */
            const edge = pin.category === 'doors' ? 5 : 0;
            return x >= piece.x - edge && x <= piece.x + piece.width + edge && y >= piece.y - edge && y <= piece.y + piece.height + edge ? [] : [`${pin.id} ${x.toFixed()},${y.toFixed()} in ${piece.x},${piece.y} ${piece.width}x${piece.height}`];
        });
        expect(out).toEqual([]);
        expect(new Set(all.map(p => p.pin.id)).size).toBe(all.length);
    });

    it('RE2-25: every pin of a thing, and every mark of Next in the middle of a room, is on the floor and not in a wall', () => {
        const { map, all, ways } = open();
        const spots = all.filter(({ pin }) => pin.category !== 'doors' && (pin.cell !== undefined || pin.id.startsWith('goal_')));
        const inWall = spots.filter(({ floor, pin: { cell, world: [x, , y] } }) =>
            !(map.floors[floor]?.pieces ?? []).some((piece, i) => {
                const [left, top] = [x - piece.x, y - piece.y];
                if ((cell !== undefined && cell !== `room-${i}` && cell !== `goals-${i}`) || left < 0 || top < 0 || left >= piece.width || top >= piece.height) return false;
                const picture = re2Picture(map, floor, i, { look: RE2_LOOKS.been, isSecond: false });
                return picture[top * piece.width + left] === re2GroundOf(picture);
            }));
        /* a step at a door, and one through it, is on the door, where the game has it */
        const doors = [...all.filter(({ pin }) => pin.category === 'doors').map(({ floor, pin }) => ({ floor, world: pin.world })), ...ways.map(({ page, world }) => ({ floor: page.floor, world }))];
        const atDoors = new Set(doors.map(({ floor, world }) => `${floor} ${world.join()}`));
        expect(inWall.filter(({ floor, pin }) => !atDoors.has(`${floor} ${pin.world.join()}`)).map(({ pin }) => pin.id)).toEqual([]);
        expect(spots.length).toBeGreaterThan(0);
    });

    it.each(STORIES)('RE2-26: no two pins of $story lie on each other', ({ story }) => {
        const { all } = open();
        const things = all.filter(({ pin }) => (!pin.goal || pin.goal.always) && pin.cell !== undefined && JSON.stringify(pin.hiddenWhen).includes(`"${story}"`));
        const close = things.flatMap((a, i) => things.slice(i + 1).filter(b => a.floor === b.floor && !(a.pin.category === 'doors' && b.pin.category === 'doors')).map(b => ({ a: a.pin.id, b: b.pin.id, far: Math.hypot(a.pin.world[0] - b.pin.world[0], a.pin.world[2] - b.pin.world[2]) })))
            .filter(({ far }) => far < LEAST_APART);
        expect(close).toEqual([]);
        expect(things.length).toBeGreaterThan(0);
    });

    it('RE2-27: every paper has a name of its own, and none is only a “File”', () => {
        const { all } = open();
        const papers = all.filter(({ pin }) => pin.category === 'files').map(({ pin }) => ({ item: pin.id.split('_')[4], label: pin.label }));
        expect(papers.filter(p => p.label === 'File')).toEqual([]);
        const labels = new Map(papers.map(p => [p.item, p.label]));
        expect(new Set(labels.values()).size).toBe(labels.size);
        expect(labels.size).toBeGreaterThan(1);
    });
});
