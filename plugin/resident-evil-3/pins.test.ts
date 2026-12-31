import { evaluate, createEvaluationContext, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import type { Re2When } from '../resident-evil-2/branches.js';
import { re2Pack } from '../resident-evil-2/pack.js';
import { RE3_BANK } from './addresses.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { re3PinsOf } from './pins.js';
import type { Re3Disc, Re3DiscRoom } from './rooms-disc.js';
import type { Re3Door, Re3Thing } from './scripts.js';

/* made-up rooms, with made-up things in them */
const SPOT = { x: 9000, z: 4500, reach: 1000, level: 0 };
const thing = (over: Partial<Re3Thing> = {}): Re3Thing => ({ ...SPOT, item: 21, mark: 44, when: [], ...over });
const door = (over: Partial<Re3Door> = {}): Re3Door => ({ ...SPOT, to: { stage: 0, room: 2 }, arrives: { x: 0, y: 0, z: 0 }, lock: { mark: 6, key: 115 }, when: [], isRun: true, ...over });
const when = (bank: number, mark: number, value: number, isOther = false): Re2When => ({ isOther, tests: [{ bank, mark, value }] });
const either = (bank: number, mark: number): [Re2When[], Re2When[]] => [[when(bank, mark, 1)], [when(bank, mark, 1, true)]];
const EASY = 23;

const room = (over: Partial<Re3DiscRoom>): Re3DiscRoom => ({ stage: 0, room: 1, shapes: [], doors: [], uses: [], things: [], gives: [], takesAway: [], sets: [], creatures: [], ...over });
const row = { x: 100, y: 100, worldX: 0, worldZ: 0 };
const discOf = (...rooms: Re3DiscRoom[]): Re3Disc => ({ places: { standIns: new Map([['0.9', { sheet: 0, place: 1 }]]), halves: [] }, sheets: Array.from({ length: 7 }, () => [row, row, row]), rooms });
const pinsIn = (...rooms: Partial<Re3DiscRoom>[]): MapLandmark[] => re3PinsOf(discOf(...rooms.map(room))).map(p => p.mark);
const pinsOf = (...things: Re3Thing[]): MapLandmark[] => pinsIn({ things });

const holdsIn = (flags: GameState['flags']) => (condition: MapLandmark['collectedBy'], set: string, ...marks: number[]): boolean => {
    const bytes = Array.from({ length: 32 }, (_, i) => marks.filter(m => m >> 3 === i).reduce((byte, m) => byte | (1 << (m & 7)), 0));
    const state = { flags, flagSets: { [set]: bytes } } as unknown as GameState;
    return condition !== undefined && evaluate(condition, state, createEvaluationContext(re2Pack.catalogue, state)) === 'met';
};
const holds = holdsIn({});
const holdsShown = holdsIn({ room_0_1: true });

describe("Resident Evil 3: the Map's pins", () => {
    it('RE3-19: puts a thing where it lies on the page, by name, until the game marks it taken', () => {
        const [pin] = pinsOf(thing());
        expect(pin).toMatchObject({ label: 'Hand Gun Bullets', category: 'supplies', tint: 'grey', cell: 'room-1', world: [120, 0, 90] });
        expect(pin?.context).toBeUndefined();
        expect([holds(pin?.collectedBy, RE3_FLAG_SETS.pickups), holds(pin?.collectedBy, RE3_FLAG_SETS.pickups, 44)]).toEqual([false, true]);
    });

    it('RE3-19: asks the second row of marks for what lies in the later stages', () => {
        const [pin] = pinsIn({ stage: 2, things: [thing()] });
        expect([holds(pin?.collectedBy, RE3_FLAG_SETS.pickups, 44), holds(pin?.collectedBy, RE3_FLAG_SETS.latePickups, 44)]).toEqual([false, true]);
    });

    it('RE3-19: a thing in both files of a room that changes is one pin, and what is handed over is none', () => {
        expect(pinsIn({ things: [thing()] }, { room: 9, things: [thing()] })).toHaveLength(1);
        expect(pinsOf(thing({ reach: 10 }))).toEqual([]);
    });

    it('RE3-19: several of one thing on one spot are one pin, there until the last is taken', () => {
        const pins = pinsOf(thing({ item: 33 }), thing({ item: 33, mark: 45, x: SPOT.x + 900 }), thing({ item: 33, mark: 46, x: SPOT.x + 9000 }));
        expect(pins.map(p => [p.label, p.context])).toEqual([['Green Herb', '2 of them.'], ['Green Herb', undefined]]);
        expect([[44], [45], [44, 45]].map(marks => holds(pins[0]?.collectedBy, RE3_FLAG_SETS.pickups, ...marks))).toEqual([false, false, true]);
    });

    it('RE3-20: what the game picks as the story begins isn’t named before it is known', () => {
        const [one, other] = either(RE3_BANK.chances, 3);
        expect(pinsOf(thing({ item: 5, when: one }), thing({ item: 6, when: other }))).toMatchObject([{ label: 'Weapon', category: 'weapons', context: 'The game chooses which one you find.' }]);
        expect(pinsOf(thing({ item: 5, when: one }), thing({ item: 24, when: other }))).toMatchObject([{ label: 'Supplies or weapon' }]);
        /* the same thing whichever it picks has its name */
        expect(pinsOf(thing({ when: one }), thing({ when: other }))).toMatchObject([{ label: 'Hand Gun Bullets' }]);
    });

    it('RE3-20: a spot the game may leave empty says so, and has a kind of its own', () => {
        const [one] = either(RE3_BANK.chances, 3);
        expect(pinsOf(thing({ item: 5, when: one }))).toMatchObject([{ label: 'Something may be here', category: 'chances' }]);
        expect(pinsOf(thing({ when: [when(RE3_BANK.system, EASY, 0)] }))).toMatchObject([{ label: 'Hand Gun Bullets', context: 'Not in Easy Mode.', category: 'supplies' }]);
    });

    it('RE3-20: what is there only at some time of the story says that, and its own mark of being taken doesn’t count', () => {
        expect(pinsOf(thing({ when: [when(RE3_BANK.story, 30, 1)] }))).toMatchObject([{ context: 'It isn’t here at every point of the story.' }]);
        expect(pinsOf(thing({ when: [when(RE3_BANK.pickups, 44, 0)] }))[0]?.context).toBeUndefined();
    });

    it('RE3-21: marks a locked door with its key until it is unlocked, and tells of the key once the room is been in', () => {
        const [pin] = pinsIn({ doors: [door()] });
        expect(pin).toMatchObject({ label: 'Locked door', context: 'Needs the Warehouse Key.', category: 'doors', tint: 'yellow', cell: 'doors-1', revealWhen: { flag: 'room_0_1' }, contextRevealWhen: { flag: 'room_0_1_been' } });
        expect([holds(pin?.collectedBy, RE3_FLAG_SETS.doors), holds(pin?.collectedBy, RE3_FLAG_SETS.doors, 6)]).toEqual([false, false]);
        /* undone from beyond it before the player has come to this side: no pin stands ticked where no room is drawn */
        expect([holdsShown(pin?.collectedBy, RE3_FLAG_SETS.doors), holdsShown(pin?.collectedBy, RE3_FLAG_SETS.doors, 6)]).toEqual([false, true]);
    });

    it('RE3-21: the lock the game never keeps as undone is told by the room beyond it', () => {
        const [pin] = pinsIn({ doors: [door({ lock: { mark: 11, key: 113 }, to: { stage: 0, room: 2 }, arrives: { x: 0, y: 0, z: 0 } })] }, { room: 2 });
        expect(pin?.label).toBe('Locked door');
        expect([holdsShown(pin?.collectedBy, RE3_FLAG_SETS.doors), holdsIn({ room_0_1: true, room_0_2_been: true })(pin?.collectedBy, RE3_FLAG_SETS.doors)]).toEqual([false, true]);
    });

    it('RE3-21: says so of a door with a bar on its other side, and of one no key fits; the side with the bar has no pin, nor has a scene’s door', () => {
        expect(pinsIn({ doors: [door({ lock: { mark: 1, key: 255 } }), door({ lock: { mark: 2, key: 254 } }), door({ lock: { mark: 3, key: 113 } })] }).map(p => [p.label, p.context])).toEqual([
            ['Door locked from the other side', 'It opens from the other side.'], ['Locked door', 'No key fits it. Something else opens it.'],
        ]);
        expect(pinsIn({ doors: [door({ lock: null }), door({ reach: 50 }), door({ isRun: false })] })).toEqual([]);
    });
});
