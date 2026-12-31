import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DISCS, mgsInStep as inStep, mgsScriptOf, openedMgsDisc } from './discs.fixtures.js';
import { mgsBoxed } from './items.js';
import { MGS_BACK_AFTER_THREE, mgsPins } from './pins.js';
import { MGS_PLACE_IDS, MGS_STAGES, mgsPlaceOnMap } from './places.js';
import { mgsNumber, mgsThing, MGS_THING, openMgsPlaces } from './world/place.js';
import type { MgsStep, MgsValue } from './world/script.js';
import type { MgsBox } from './world/collision.js';
import { mgsNameCode } from './world/stage-files.js';
import { mgsWholeShaft } from './world/tower.js';
import { MGS_COMMAND, mgsOption } from './world/walk.js';

/* What the scripts on the player's own disc say, against what the pins and the reader take from them. */
const LONG_MS = 120_000;
/** The routines that ask whether a thing taken is back yet. */
const [BY_LEVEL, AFTER_THREE] = [0x3353, 0xa579];
const letters = (text: string): string => text.toUpperCase().replaceAll(/[^A-Z0-9]/g, '');

const numbersIn = (value: MgsValue): number[] => (value.kind === 'number' ? [value.value] : value.kind === 'sum' ? value.parts.flatMap(part => (part.kind === 'sign' ? [] : numbersIn(part))) : value.kind === 'block' ? value.steps.flatMap(numbersOf) : []);
const numbersOf = (step: MgsStep): number[] => (step.kind === 'set' ? numbersIn(step.sum) : [...step.values.flatMap(numbersIn), ...(step.kind === 'command' ? step.options.flatMap(o => o.values.flatMap(numbersIn)) : [])]);

describe.skipIf(DISCS.length === 0)('Metal Gear Solid: the scripts on the disc', () => {
    /* opened by the first test that asks: this block is read even where there is no disc */
    const disc = () => openedMgsDisc(DISCS[0] ?? '');
    const scriptOf = (id: string) => mgsScriptOf(disc(), id);

    it('MGS-17: ask everywhere the same whether a thing is back, but for one file with its own rule', () => {
        const [byLevel, three] = [new Set<string>(), new Set<string>()];
        const ownRule: string[] = [];
        for (const id of MGS_STAGES) {
            const { procs, main } = scriptOf(id);
            const asked = [...procs.values(), main].flat().flatMap(inStep).flatMap(step => (step.kind === 'call' ? [step.proc] : []));
            if (asked.includes(BY_LEVEL)) byLevel.add(JSON.stringify(procs.get(BY_LEVEL)));
            if (!asked.includes(AFTER_THREE)) continue;
            three.add(JSON.stringify(procs.get(AFTER_THREE)));
            expect(asked.includes(BY_LEVEL), id).toBe(false);
            ownRule.push(id);
        }
        expect([byLevel.size, three.size]).toEqual([1, 1]);
        expect(ownRule).toEqual(MGS_BACK_AFTER_THREE);
        const level = scriptOf(MGS_STAGES.find(id => scriptOf(id).procs.has(BY_LEVEL)) ?? '').procs.get(BY_LEVEL) ?? [];
        /* so many comings and goings for each difficulty, in its order, and never */
        expect(level.flatMap(numbersOf).filter(n => [3, 5, 7, 9999].includes(n)).slice(0, 5)).toEqual(expect.arrayContaining([3, 5, 7, 9999]));
        const [own = ''] = MGS_BACK_AFTER_THREE;
        expect((scriptOf(own).procs.get(AFTER_THREE) ?? []).flatMap(numbersOf)).toContain(3);
    }, LONG_MS);

    it('MGS-16: call each thing by the name the pins have for it', () => {
        const open = openMgsPlaces(disc());
        for (const id of MGS_STAGES) {
            for (const found of open.place(id).things.filter(one => mgsThing(one) === MGS_THING.item)) {
                const [box, own] = ['b', 'i'].map(letter => mgsNumber(mgsOption(found.step, letter)?.[0]));
                const [said] = mgsOption(found.step, 'm') ?? [];
                const name = mgsBoxed(box ?? -1, own ?? -1)?.name;
                guardNotNull(name, `${id} has a thing of kind ${box}, number ${own}`);
                if (said?.kind !== 'text') continue;
                const [ours, theirs] = [letters(name.replace(' ammo', '').replace('Time bomb', 'Bomb')), letters(said.value)];
                expect(theirs, id).toContain(ours.slice(0, 8));
                if (/ [A-C]$/.test(name)) expect(theirs.slice(-1), id).toBe(ours.slice(-1));
            }
        }
    }, LONG_MS);

    it('MGS-35: have no text or spot of theirs written in this repository', () => {
        const folder = new URL('.', import.meta.url);
        const files = fs.readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(file => /\.(ts|md|json)$/.test(file));
        const ours = [...files.map(file => fs.readFileSync(new URL(file, folder), 'utf8')), fs.readFileSync(new URL('../registry/games/metal-gear-solid/manifest.json', import.meta.url), 'utf8')].join('\n');
        const textsIn = (value: MgsValue): string[] => (value.kind === 'text' ? [value.value] : value.kind === 'sum' ? value.parts.flatMap(part => (part.kind === 'sign' ? [] : textsIn(part))) : value.kind === 'block' ? value.steps.flatMap(textsOf) : []);
        const textsOf = (step: MgsStep): string[] => (step.kind === 'set' ? textsIn(step.sum) : [...step.values.flatMap(textsIn), ...(step.kind === 'command' ? step.options.flatMap(o => o.values.flatMap(textsIn)) : [])]);
        const texts = new Set(MGS_STAGES.flatMap(id => {
            const { procs, main } = scriptOf(id);
            return [...procs.values(), main].flat().flatMap(textsOf);
        }).filter(text => text.trim().length >= 10));
        expect(texts.size).toBeGreaterThan(20);
        expect([...texts].filter(text => ours.includes(text))).toEqual([]);
        const open = openMgsPlaces(disc());
        const spots = MGS_PLACE_IDS.flatMap(id => mgsPins(mgsPlaceOnMap(id).from.flatMap(({ stage, also }) => [stage, ...(also ?? [])]).map(open.place), id)).map(pin => pin.world).filter(spot => spot.some(metres => metres !== 0));
        const written = new Set([...ours.matchAll(/-?\d+(?:\.\d+)?(?:, ?-?\d+(?:\.\d+)?){2}/g)].map(([triple]) => triple.replaceAll(' ', '')));
        expect(spots.flatMap(spot => [spot.join(), spot.map(metres => Math.round(metres * 1000)).join()]).filter(spot => written.has(spot))).toEqual([]);
    }, LONG_MS);

    it('MGS-17: leave a mark for most of what is there to take, and the pins know it', () => {
        const open = openMgsPlaces(disc());
        const pins = MGS_PLACE_IDS.flatMap(id => mgsPins(mgsPlaceOnMap(id).from.flatMap(({ stage, also }) => [stage, ...(also ?? [])]).map(open.place), id));
        const supplies = pins.filter(pin => pin.category === 'healing' || pin.category === 'ammo');
        expect(supplies.length).toBeGreaterThan(0);
        expect(supplies.filter(pin => pin.collectedBy).length / supplies.length).toBeGreaterThan(0.8);
        expect(new Set(pins.map(pin => pin.id)).size).toBe(pins.length);
    }, LONG_MS);

    it('MGS-05: have boxes of one name side by side, so that a way is one pin, but for the lift he is taken from', () => {
        const open = openMgsPlaces(disc());
        const apart = MGS_STAGES.flatMap(id => {
            const place = mgsWholeShaft(open.place(id));
            const names = new Set(place.things.flatMap(({ step, by }) => (step.command === MGS_COMMAND.load && by?.kind === 'trap' ? [by.name] : [])));
            const boxes = place.parts.flatMap(part => part.collision.boxes);
            const touch = (a: MgsBox, b: MgsBox): boolean => [0, 1, 2].every(i => (a.low[i] ?? 0) <= (b.high[i] ?? 0) && (b.low[i] ?? 0) <= (a.high[i] ?? 0));
            return [...names].flatMap(name => {
                const own = boxes.filter(box => mgsNameCode(box.name) === name);
                return own.every(a => own.every(b => touch(a, b))) ? [] : [`${id} ${own[0]?.name ?? ''}`];
            });
        });
        /* a scene of the second tower, which leads to no place on the Map */
        expect(apart).toEqual(['s11c demo_0']);
    }, LONG_MS);
});
