import { evaluate, createEvaluationContext, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { re1PinsOf } from './pins.js';
import { re1Pack } from './pack.js';
import type { Re1DiscRoom, Re1PlacedDoor } from './rooms-disc.js';
import { RE1_SPOT, type Re1Thing } from './scripts.js';

/* made-up rooms: none of the game's is here */
const PLACED = { slot: 0, x: 4500, z: 9000, width: 500, depth: 500, when: [] };
const thing = (item: number, mark: number, more: Partial<Re1Thing> = {}): Re1Thing => ({ ...PLACED, item, count: 1, lies: { x: 0, z: 0 }, mark, ...more });
const door = (key: number, more: Partial<Re1PlacedDoor> = {}): Re1PlacedDoor => ({ ...PLACED, to: { sheet: 0, place: 2 }, arrives: { x: 1, y: 0, z: 1, facing: 0 }, lock: { mark: 9, key }, ...more });
const room = (more: Partial<Re1DiscRoom>): Re1DiscRoom => ({ stage: 0, sheet: 0, place: 1, who: 0, cameras: 1, shapes: [], doors: [], things: [], spots: [], sets: [], creatures: [], ...more });
const asked = (bank: number, mark: number, value: number) => [{ isOther: false, tests: [{ bank, mark, value }] }];

const state = (variant: string, flags: Record<string, boolean>, flagSets: Record<string, number[]> = {}): GameState =>
    ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'mansion', position: null, objectives: {}, flags, flagSets: { 'picked-up': Array<number>(32).fill(0), 'doors-unlocked': Array<number>(32).fill(0), ...flagSets }, counters: {}, variant });
const met = (condition: MapLandmark['hiddenWhen'], s: GameState): boolean => condition !== undefined && evaluate(condition, s, createEvaluationContext(re1Pack.catalogue, s)) === 'met';
const markOf = (pins: ReturnType<typeof re1PinsOf>, i = 0): MapLandmark => {
    const pin = pins[i];
    if (!pin) throw new Error('no pin');
    return pin.mark;
};

describe('Resident Evil: what there is to pick up', () => {
    it('RE1-06: a thing has one pin where it is taken from, by its name, until the save has it as taken', () => {
        const pins = re1PinsOf([room({ things: [thing(11, 20)] })]);
        expect(pins).toHaveLength(1);
        const mark = markOf(pins);
        expect(mark).toMatchObject({ label: 'Clip', category: 'supplies', world: [10, 0, -20], cell: 'room-1' });
        expect(mark.hiddenWhen).toBeUndefined();
        const taken = Array<number>(32).fill(0);
        taken[2] = 1 << 4;
        expect([met(mark.collectedBy, state('chris', { room_0_1: true })), met(mark.collectedBy, state('chris', { room_0_1: true }, { 'picked-up': taken }))]).toEqual([false, true]);
    });

    it('RE1-06: what a scene brings is where the thing lies, or nowhere', () => {
        const brought = { width: 0, depth: 0, x: 0.5, z: 0.5 };
        const pins = re1PinsOf([room({ things: [thing(11, 20, { ...brought, lies: { x: 450, z: 900 } }), thing(12, 21, brought)] })]);
        expect(pins.map(p => p.mark.world)).toEqual([[1, 0, -2]]);
        /* one waits out of the room until a scene puts it where it is taken from */
        const waiting = thing(11, 20, { ...brought, lies: { x: 20_000, z: 20_000 } });
        expect(re1PinsOf([room({ things: [waiting, thing(11, 20)] })]).map(p => p.mark.world)).toEqual([[10, 0, -20]]);
    });

    it('RE1-06: one there is only in one of the games is hidden in the others', () => {
        const mark = markOf(re1PinsOf([room({ things: [thing(11, 20, { when: asked(5, 46, 1) })] })]));
        expect(['chris', 'jill', 'chris-arrange', 'jill-arrange'].map(id => met(mark.hiddenWhen, state(id, {})))).toEqual([true, true, false, false]);
    });

    it('RE1-06: says when a thing may not be there yet, and when only the return has it', () => {
        expect(markOf(re1PinsOf([room({ things: [thing(11, 20, { when: asked(0, 3, 1) })] })])).context).toBe('It isn’t here at every point of the story.');
        expect(markOf(re1PinsOf([room({}), room({ stage: 5, things: [thing(11, 20)] })])).context).toBe('Once you are back in the mansion.');
        /* a room there is only on the return needs no word for it */
        expect(markOf(re1PinsOf([room({ stage: 5, things: [thing(11, 20)] })])).context).toBeUndefined();
        /* that it is still there itself is no point of the story */
        expect(markOf(re1PinsOf([room({ things: [thing(11, 20, { when: asked(7, 20, 1) })] })])).context).toBeUndefined();
    });

    it('RE1-06: what the player puts down has none', () => {
        expect(re1PinsOf([room({ things: [thing(28, 1), thing(6, 172)] })])).toEqual([]);
    });
});

describe('Resident Evil: locked doors', () => {
    it('RE1-07: a door says what opens it once the room has been in, and goes once it is undone', () => {
        const mark = markOf(re1PinsOf([room({ doors: [door(53)] })]));
        expect(mark).toMatchObject({ label: 'Locked door', category: 'doors', context: 'Needs the Shield Key.', cell: 'doors-1' });
        expect([met(mark.contextRevealWhen, state('chris', { room_0_1: true })), met(mark.contextRevealWhen, state('chris', { room_0_1_been: true }))]).toEqual([false, true]);
        const undone = [0, 1 << 1, ...Array<number>(30).fill(0)];
        expect(met(mark.collectedBy, state('chris', { room_0_1: true }, { 'doors-unlocked': undone }))).toBe(true);
    });

    it.each([
        ['from beyond it', 255, 'It opens from the other side.'],
        ['by something else', 0, 'No key fits it. Something else opens it.'],
    ])('RE1-07: one opened %s says so', (_what, key, context) => {
        expect(markOf(re1PinsOf([room({ doors: [door(key)] })])).context).toBe(context);
    });

    it('RE1-07: one that Jill’s Lockpick opens wants a key of Chris', () => {
        const pins = re1PinsOf([room({ doors: [door(51)] })]);
        expect(pins.map(p => [p.stories, p.mark.context])).toEqual([[['chris', 'chris-arrange'], 'Needs the Sword Key.'], [['jill', 'jill-arrange'], 'The Lockpick opens it.']]);
    });

    it('RE1-07: a door that is undone from here, one no lock keeps, and one never opened have no pin', () => {
        expect(re1PinsOf([room({ doors: [door(254), door(0, { lock: null }), door(0, { lock: { mark: 63, key: 0 } })] })])).toEqual([]);
    });
});

describe('Resident Evil: where to save', () => {
    it('RE1-08: a typewriter and an item box have a pin that nothing ticks', () => {
        const spot = (kind: number, x: number) => ({ ...PLACED, x, kind, data: [0, 0, 0] as const });
        const pins = re1PinsOf([room({ spots: [spot(RE1_SPOT.typewriter, 450), spot(RE1_SPOT.box, 9000), spot(RE1_SPOT.check, 18_000)] })]);
        expect(pins.map(p => [p.mark.label, p.mark.category, p.mark.world[0], p.mark.collectedBy])).toEqual([['Typewriter', 'rooms', 1, undefined], ['Item box', 'rooms', 20, undefined]]);
    });
});
