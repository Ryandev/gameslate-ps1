import type { MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DISCS, mgsInStep, mgsScriptOf, openedMgsDisc } from './discs.fixtures.js';
import { MGS_STORY_AT } from './marks.js';
import { mgsPins } from './pins.js';
import { isMgsPlaceId, MGS_STAGES, mgsPlaceOnMap, type MgsPlaceId } from './places.js';
import { MGS_STEP_PINS } from './step-spots.js';
import { MGS_STEP_OVER, MGS_STEPS, isMgsStepId } from './steps.js';
import { mgsSpotsOfPlace } from './guide.disc.fixtures.js';
import { mgsSetBy } from './world/there.js';
import { openMgsPlaces } from './world/place.js';
import { MGS_COMMAND } from './world/walk.js';

/* The walkthrough's directions and signs against the player's own discs. */
const LONG_MS = 240_000;
const STORY = 0x11000000 | MGS_STORY_AT;

/** Which side of its place the text puts a step's pin on, with north up; none where the text gives no side. */
const SIDES: Readonly<Record<string, readonly ('north' | 'south' | 'east' | 'west')[]>> = {
    step_inside: ['north', 'west'], step_c4: ['north'], step_fa_mas: ['south', 'east'], step_door: ['north'], step_nikita: ['east'],
    step_power: ['north', 'west'], step_corridor: ['south', 'east'], step_commander: ['north', 'west'], step_bookcase: ['north', 'east'], step_caves: ['north', 'east'],
    step_psg1: ['north', 'west'], step_tower_door: ['north'], step_furnace_door: ['north', 'west'], step_furnace: ['north', 'east'],
};

describe.skipIf(DISCS.length === 0)('Metal Gear Solid: Missions against the disc', () => {
    const places = () => openMgsPlaces(openedMgsDisc(DISCS[0] ?? ''));
    const pinsOf = (id: MgsPlaceId, open = places()): MapLandmark[] => mgsPins(mgsPlaceOnMap(id).from.flatMap(({ stage, also = [] }) => [stage, ...also]).map(stage => open.place(stage)), id);

    it('MGS-26: finds each step’s pin on the disc, on the side its text says', { timeout: LONG_MS }, () => {
        const open = places();
        const wrong = Object.entries(MGS_STEP_PINS).flatMap(([id, name]) => {
            const place = MGS_STEPS.find(step => step.id === id)?.at;
            if (!place || !isMgsPlaceId(place)) return [`${id}: no place`];
            const pins = pinsOf(place, open);
            const pin = pins.find(one => one.id === name);
            if (!pin) return [`${id}: no ${name}`];
            const { x, z } = mgsSpotsOfPlace(pins, pin);
            const is = { north: z < 0.5, south: z > 0.5, west: x < 0.5, east: x > 0.5 };
            return (SIDES[id] ?? []).filter(side => !is[side]).map(side => `${id}: not ${side}`);
        });
        expect(wrong).toEqual([]);
        expect(Object.keys(SIDES).filter(id => !isMgsStepId(id) || !MGS_STEP_PINS[id])).toEqual([]);
    });

    it('MGS-22: finds each number of the story that ends a step set by a script of the disc', { timeout: LONG_MS }, () => {
        const disc = openedMgsDisc(DISCS[0] ?? '');
        const set = new Set([...MGS_STAGES, 's18a', 's19b'].flatMap(stage => {
            const { main, procs } = mgsScriptOf(disc, stage);
            return [main, ...procs.values()].flat().flatMap(mgsInStep);
        }).flatMap(step => {
            const [value] = step.kind === 'command' && step.command === MGS_COMMAND.set ? step.values : [];
            const by = value && mgsSetBy(value);
            return by?.code === STORY && by.to.kind === 'number' ? [by.to.value] : [];
        }));
        const numbers = [...new Set(Object.values(MGS_STEP_OVER).map(over => over.story))];
        expect(numbers.filter(story => !set.has(story))).toEqual([]);
    });
});
