import fs from 'node:fs';
import path from 'node:path';
import { cellViewFor, createEvaluationContext, evaluate, isValidAssetOutput, type FloorplanDrawingOutput, type GameState, type MapLandmark } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { buildRe2Part, openRe2Discs, re2ExtractorFor, type Re2Discs } from './assets.js';
import { DISCS, fileAt, locksOn, type Lock } from './discs.fixtures.js';
import { re2Drawing } from './drawings.js';
import { RE2_PICTURES_ASSET } from './item-pictures.js';
import { re2Pack } from './pack.js';
import { isRe2Place, re2CutOf, RE2_PLACE_IDS, re2FloorId } from './places.js';
import { isMarked, readRe2Raw } from './raw.js';
import { readScreen, RUNS, snapshotsIn } from './runs.fixtures.js';
import { re2FloorReader } from './sheets.js';
import { re2State } from './source.js';

const [SCREEN_WIDTH, SCREEN_HEIGHT] = [320, 240];
/* the page the game draws on is all but black, with faint lines across it, and shows through a room's floor */
const PAGE_LIGHT = 18;
/* the lines are a dot in eight across and down, and make the room the player is in a little lighter where they cross it */
const LINE = { apart: 8, across: 0, down: 7, lighter: 24 } as const;
/* what else differs: where two rooms lie over each other the game mixes their colours */
const LEAST_ALIKE = 0.97;

const partOf = (hex: string, i: number): number => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);

/** The colour of each dot of a drawing, of the cells that are drawn. */
function dotsOf({ width, height, layers }: FloorplanDrawingOutput, isDrawn: (cell: string | undefined) => boolean): (string | undefined)[] {
    const dots = Array.from<string | undefined>({ length: width * height });
    for (const { fill, paths, cells } of layers)
        paths.forEach((d, i) => {
            if (!isDrawn(cells?.[i])) return;
            for (const [, x, y, w, h] of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g))
                for (let down = 0; down < Number(h); down++) dots.fill(fill, (Number(y) + down) * width + Number(x), (Number(y) + down) * width + Number(x) + Number(w));
        });
    return dots;
}

/** The game's arrow: a dark green, some dots of it wherever the player is said to stand. */
const ARROW_HALF = 7;
const ARROW_DOTS = 12;
const ARROW_GREENER = 24;
const isArrow = ([red, green, blue]: readonly [number, number, number]): boolean => green > red + ARROW_GREENER && green > blue + ARROW_GREENER;

/** Whether the game has its little coloured door there: twenty-odd dots of a colour that the page alone hasn't. */
const LOCK_SIDE = 6;
const LOCK_DOTS = 16;
const isAt = ({ x, y }: Lock, dotX: number, dotY: number): boolean => dotX >= x && dotY >= y && dotX < x + LOCK_SIDE && dotY < y + LOCK_SIDE;

/** Whether the Map has the pin up, as not opened yet. */
function isUp(pin: MapLandmark, state: GameState): boolean {
    const isMet = (condition: MapLandmark['hiddenWhen']): boolean => condition !== undefined && evaluate(condition, state, createEvaluationContext(re2Pack.catalogue, state)) === 'met';
    return !isMet(pin.hiddenWhen) && !isMet(pin.collectedBy);
}

describe.runIf(DISCS.length > 0)("Resident Evil 2: the map, from the player's discs", () => {
    const discs = new Map<string, Re2Discs & { readonly locks: readonly Lock[] }>();
    for (const at of DISCS) {
        const disc = openPsxDisc(fileAt(at));
        const opened = disc && openRe2Discs([disc]);
        if (opened) discs.set(disc.buildId, { ...opened, locks: locksOn(disc) });
    }

    it('RE2-14: both discs give every page, and the same ones but for the one area their stories draw apart', { timeout: 120_000 }, () => {
        expect(discs.size).toBe(2);
        const [first, second] = [...discs.values()].map(disc => new Map(RE2_PLACE_IDS.map(id => [id, JSON.stringify(buildRe2Part(id, disc).filter(o => o.kind === 'floorplan'))])));
        expect(RE2_PLACE_IDS.filter(id => first?.get(id) !== second?.get(id))).toEqual(['sewage-disposal']);
        for (const output of [...discs.values()].flatMap(disc => RE2_PLACE_IDS.flatMap(id => buildRe2Part(id, disc)))) expect(isValidAssetOutput(output)).toBe(true);
        const { assets, notes } = re2ExtractorFor().listAssets(DISCS.map(fileAt), 'files');
        expect(assets.map(a => a.id)).toEqual([...RE2_PLACE_IDS, RE2_PICTURES_ASSET]);
        expect(notes).toEqual([]);
    });

    it.runIf(RUNS !== undefined)("RE2-14, RE2-15, RE2-17: each page is drawn as the game's own screen has it, with a pin for each locked door on it", { timeout: 120_000 }, () => {
        const pages = snapshotsIn(RUNS).filter(s => s.seen?.page);
        const alike: Record<string, number> = {};
        const wrongDoors: string[] = [];
        let doorsSeen = 0;
        const arrows: Record<string, number> = {};
        for (const { buildId, dir, where, seen } of pages) {
            const psx = consolePsx(buildId);
            psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
            const raw = readRe2Raw(psx.memory);
            const state = raw && re2State(raw, 1, re2FloorReader(psx.memory));
            const disc = discs.get(buildId);
            if (!state || !disc) throw new Error(`no state or no disc: ${where}`);
            const outputs = buildRe2Part(state.locationId, disc);
            const id = re2FloorId(seen?.page?.floor ?? NaN);
            /* a page drawn from its rooms is held by room-plan.disc.test.ts; the game's own picture of it still says which doors it marks */
            const place = isRe2Place(state.locationId) ? state.locationId : null;
            const drawing = place && re2Drawing(disc.map, seen?.page?.floor ?? NaN, re2CutOf(place, disc.map.floors));
            const layer = outputs.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : [])).find(l => l.id === id);
            if (!drawing || !layer) throw new Error(`no ${id} in ${state.locationId}: ${where}`);
            const view = cellViewFor(layer, state, 'found');
            const dots = dotsOf(drawing, cell => view(cell) === 'shown');
            const screen = readScreen(path.join(dir, 'screen.png'));
            const [left, top] = [-(layer.affine[2] ?? NaN), -(layer.affine[5] ?? NaN)];
            let [same, all] = [0, 0];
            const floor = seen?.page?.floor;
            const holdsMap = isMarked(raw.floorMaps, disc.map.floors[floor ?? NaN]?.map ?? NaN);
            const locks = disc.locks.filter(l => l.floor === floor).map(lock => ({ lock, dots: 0 }));
            const at = seen?.page?.hasArrow ? state.position : null;
            const isByArrow = (x: number, y: number): boolean => at !== null && Math.abs(x - at.x) <= ARROW_HALF && Math.abs(y - at.z) <= ARROW_HALF;
            if (at) arrows[where] = 0;
            dots.forEach((fill, i) => {
                const [x, y] = [left + (i % drawing.width), top + Math.floor(i / drawing.width)];
                if (x < 0 || y < 0 || x >= SCREEN_WIDTH || y >= SCREEN_HEIGHT) return;
                const shown = screen.rgbAt(Math.floor((x * screen.width) / SCREEN_WIDTH), Math.floor((y * screen.height) / SCREEN_HEIGHT));
                const isOnLine = x % LINE.apart === LINE.across || y % LINE.apart === LINE.down;
                const isSame = fill !== undefined && shown.every((part, c) => {
                    const lighter = part - partOf(fill, c);
                    return lighter >= -PAGE_LIGHT && lighter <= (isOnLine ? LINE.lighter : PAGE_LIGHT);
                });
                /* a double door is two of them side by side */
                const on = locks.filter(({ lock }) => isAt(lock, x, y));
                if (fill !== undefined && !isSame) on.forEach(l => l.dots++);
                if (isByArrow(x, y)) {
                    if (isArrow(shown) && (fill === undefined || partOf(fill, 1) <= partOf(fill, 0) + ARROW_GREENER)) arrows[where] = (arrows[where] ?? 0) + 1;
                    return;
                }
                if (on.length > 0) return;
                /* off the rooms the game's page has its own words and scale: only what we draw is compared */
                if (fill === undefined) return;
                all++;
                if (isSame) same++;
            });
            alike[where] = same / all;
            for (const { lock, dots: marked } of locks) {
                const isOnScreen = marked >= LOCK_DOTS;
                const hasPin = layer.landmarks.some(pin => pin.category === 'doors' && pin.id.includes(`_${lock.lock}_${floor}_`) && isUp(pin, state) && view(pin.cell) === 'shown');
                if (isOnScreen) doorsSeen++;
                /* without the floor's map the game keeps its locked doors to itself; the Map tells of those in rooms been in */
                if (isOnScreen !== hasPin && (isOnScreen || holdsMap)) wrongDoors.push(`${where}: lock ${lock.lock} ${isOnScreen ? 'has no pin' : 'has a pin, and the game shows none'}`);
            }
        }
        expect(Object.entries(alike).filter(([, part]) => !(part >= LEAST_ALIKE))).toEqual([]);
        expect(wrongDoors).toEqual([]);
        expect(Object.keys(arrows).length).toBeGreaterThan(5);
        expect(Object.entries(arrows).filter(([, green]) => green < ARROW_DOTS)).toEqual([]);
        expect(doorsSeen).toBeGreaterThan(20);
    });
});
