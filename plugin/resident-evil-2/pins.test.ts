import { evaluate, createEvaluationContext, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { HERE, seedRe2Console } from './console.fixtures.js';
import { re2PinPlace } from './goals.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2StepPin } from './steps.js';
import { re2Pack } from './pack.js';
import { re2PinsOn, type Re2Story } from './pins.js';
import { re2BeenFlag, re2ShownFlag } from './places.js';
import { readRe2Raw } from './raw.js';
import type { Re2Page } from './pages.js';
import { re2FloorDotsIn } from './set-out.js';
import type { Re2Door, Re2Thing } from './scripts.js';
import { readRe2Floors, type Re2Floors } from './sheets.js';
import { re2State } from './source.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { RE2_SAVE } from './addresses.js';

/* a made-up floor with one wide room, and made-up things in it */
const psx = seedRe2Console();
const seeded = readRe2Floors(psx.memory);
if (!seeded) throw new Error('no floors');
const floors: Re2Floors = seeded.map(f => ({ ...f, pieces: f.pieces.map(p => ({ ...p, width: 60, height: 60, x: p.arrowX - 20, y: p.arrowY - 40 })) }));
const spot = { x: -28000 + 450 * 20, z: -28000 + 450 * 10, reach: 1000, level: 0, when: [] };
const thing = (over: Partial<Re2Thing> = {}): Re2Thing => ({ kind: 'thing', ...spot, item: 20, count: 15, mark: 44, ...over });
const door = (over: Partial<Re2Door> = {}): Re2Door => ({ kind: 'door', ...spot, to: { stage: 1, room: 9 }, lock: 8, key: 90, ...over });
const inB = [{ isOther: false, tests: [{ bank: 1, mark: 1, value: 1 }] }];
const story = (...found: Re2Story['rooms'][number]['found']): Re2Story => ({ character: 'leon', rooms: [{ stage: HERE.stage, room: HERE.room, found }] });
/* rooms with floor all over */
const floorDots = floors.map(f => f.pieces.map(on => re2FloorDotsIn(on, (x, y) => x >= on.x && y >= on.y && x < on.x + on.width && y < on.y + on.height)));
const floorOf = ({ floor, piece }: Re2Page) => floorDots[floor]?.[piece] ?? [];
/** But for Next's own marks, which are there whatever is in the rooms (`steps.disc.test.ts`). */
const pinsOn = (stories: Re2Story[], floor: number): MapLandmark[] => re2PinsOn(stories, floors, floorOf)(floor).filter(pin => !pin.goal || pin.goal.always);
const pinsOf = (...stories: Re2Story[]): MapLandmark[] => pinsOn(stories, HERE.floor);

function stateWith(seed: (console: ReturnType<typeof seedRe2Console>) => void = () => undefined): GameState {
    const console = seedRe2Console();
    seed(console);
    const raw = readRe2Raw(console.memory);
    const state = raw && re2State(raw, 1, () => floors);
    if (!state) throw new Error('no state');
    return state;
}
/* unknown isn't met, and would hide a set of marks that isn't given: the ones that change are seen both ways */
const holds = (condition: MapLandmark['collectedBy'], state: GameState): boolean => condition !== undefined && evaluate(condition, state, createEvaluationContext(re2Pack.catalogue, state)) === 'met';

describe("Resident Evil 2: the Map's pins", () => {
    it('RE2-16: puts a thing where it lies on the page, by name, until the game marks it taken', () => {
        const [pin] = pinsOf(story(thing()));
        expect(pin).toMatchObject({ label: 'Handgun Bullets', context: '15 of them.', category: 'supplies', cell: `room-${HERE.piece}` });
        /* the made-up player stands there too */
        const { position } = stateWith();
        expect(pin?.world).toEqual([position?.x, 0, position?.z]);
        expect(holds(pin?.collectedBy, stateWith())).toBe(false);
        const after = (set: { readonly at: number }) => stateWith(c => {
            c.setMark(set.at, 44);
            c.setMark(RE2_SAVE.roomsSeen.at, HERE.mark);
        });
        expect(holds(pin?.collectedBy, after(RE2_SAVE.pickups))).toBe(true);
        expect(holds(pin?.collectedBy, after(RE2_SAVE.latePickups))).toBe(false);
    });

    it('RE2-16: asks the second set of marks for what lies in the later parts', () => {
        const late: Re2Story = { character: 'leon', rooms: [{ stage: 4, room: 4, found: [thing()] }] };
        const [pin] = floors.flatMap((_, floor) => pinsOn([late], floor));
        expect(pin?.collectedBy).toMatchObject({ all: [{ bit: { set: RE2_FLAG_SETS.latePickups, index: 5, mask: 1 << 4 } }, {}] });
    });

    it('RE2-16: shows a thing only in the stories that have it', () => {
        const [both, second] = pinsOf(story(thing(), thing({ mark: 45, when: inB })));
        const hidden = (pin: MapLandmark | undefined, variant: string): boolean => holds(pin?.hiddenWhen, { ...stateWith(), variant });
        expect([hidden(both, 'leon-a'), hidden(both, 'leon-b'), hidden(both, 'claire-a')]).toEqual([false, false, true]);
        expect([hidden(second, 'leon-a'), hidden(second, 'leon-b')]).toEqual([true, false]);
    });

    it('RE2-16: keeps the pin of a thing reached for past the wall in its room', () => {
        const [pin] = pinsOf(story(thing({ x: spot.x - 450 * 48 })));
        /* RE2-25: on the floor, clear of the wall's line */
        expect(pin?.world[0]).toBe((floors[HERE.floor]?.pieces[HERE.piece]?.x ?? NaN) + 2);
    });

    it('RE2-26: tells two things on one spot apart, near it both, and leaves one of another story and a door where they are', () => {
        const [first, second] = pinsOf(story(thing(), thing({ mark: 45 })));
        const far = (a: MapLandmark | undefined, b: MapLandmark | undefined): number => Math.hypot((a?.world[0] ?? NaN) - (b?.world[0] ?? NaN), (a?.world[2] ?? NaN) - (b?.world[2] ?? NaN));
        expect(far(first, second)).toBeGreaterThanOrEqual(7);
        expect(far(first, second)).toBeLessThan(9);
        const inA = [{ isOther: false, tests: [{ bank: 1, mark: 1, value: 0 }] }];
        const [a, b] = pinsOf(story(thing({ when: inA }), thing({ mark: 45, when: inB })));
        expect(far(a, b)).toBe(0);
        const lone = pinsOf(story(door()))[0];
        const both = pinsOf(story(thing(), door()));
        expect(both.find(p => p.category === 'doors')?.world).toEqual(lone?.world);
        expect(far(both[0], both[1])).toBeGreaterThanOrEqual(7);
    });

    it('RE2-16: gives no spot to a thing that waits outside the room, in a speck, or that nothing marks as taken', () => {
        expect(pinsOf(story(thing({ x: 32000, z: 32000 }), thing({ reach: 10 }), thing({ mark: 255 })))).toEqual([]);
    });

    it('RE2-17: marks a locked door with its key until it is unlocked, and tells of the key once the room is been in', () => {
        const [pin] = pinsOf(story(door()));
        expect(pin).toMatchObject({ label: 'Locked door', context: 'Needs the Diamond Key.', category: 'doors', contextRevealWhen: { flag: re2BeenFlag(HERE.floor, HERE.piece) } });
        expect(holds(pin?.contextRevealWhen, stateWith())).toBe(false);
        expect(holds(pin?.contextRevealWhen, stateWith(c => c.setMark(RE2_SAVE.roomsSeen.at, HERE.mark)))).toBe(true);
        /* as the game marks it on a room in outline */
        expect(holds(pin?.revealWhen, stateWith())).toBe(false);
        expect(holds(pin?.revealWhen, stateWith(c => c.setMark(RE2_SAVE.floorMaps.at, HERE.floor)))).toBe(true);
        expect(holds(pin?.collectedBy, stateWith())).toBe(false);
        const open = stateWith(c => {
            c.setMark(RE2_SAVE.doorsUnlocked.at, 8);
            c.setMark(RE2_SAVE.roomsSeen.at, HERE.mark);
        });
        expect(holds(pin?.collectedBy, open)).toBe(true);
    });

    it('RE2-52: ticks a door undone from beyond only once its room is drawn', () => {
        const [pin] = pinsOf(story(door()));
        const undone = stateWith(c => c.setMark(RE2_SAVE.doorsUnlocked.at, 8));
        const shown = re2ShownFlag(HERE.floor, HERE.piece);
        expect(holds(pin?.collectedBy, { ...undone, flags: { ...undone.flags, [shown]: true } })).toBe(true);
        expect(holds(pin?.collectedBy, { ...undone, flags: { ...undone.flags, [shown]: false } })).toBe(false);
    });

    it('RE2-17: says so of a door that opens from its other side, on the side where it doesn’t', () => {
        const pins = pinsOf(story(door({ key: 255 }), door({ lock: 9, key: 254 })));
        expect(pins.map(p => p.label)).toEqual(['Door locked from the other side']);
    });

    it('RE2-41: gives Next’s own mark the step’s place without its floor', () => {
        const pinsOnFloor = re2PinsOn([], floors, floorOf);
        const marks = floors.flatMap((_, floor) => pinsOnFloor(floor)).filter(p => p.goal && !p.goal.always);
        const places = new Map(RE2_CHAPTERS.flatMap(c => c.steps).map(s => [re2StepPin(s), re2PinPlace(s.place)]));
        expect(marks.length).toBeGreaterThan(0);
        expect(marks.filter(p => p.label !== places.get(p.goal?.pinId ?? '')).map(p => p.id)).toEqual([]);
    });

    it('RE2-34: gives every pin a colour that isn’t the rooms’ blue, and a door its own', () => {
        const pins = pinsOf(story(thing({ item: 1, mark: 1 }), thing({ mark: 2 }), thing({ item: 89, mark: 3 }), thing({ item: 118, mark: 4 }), thing({ item: 35, mark: 5 }), door()));
        expect(pins.map(p => [p.category, p.tint])).toEqual([['doors', 'yellow'], ['weapons', 'orange'], ['supplies', 'grey'], ['keys', 'orange'], ['files', 'grey'], ['healing', 'green']]);
    });

    it('RE2-16, RE2-17: gives every pin a kind the pack has', () => {
        const kinds = new Set(re2Pack.catalogue.pinCategories?.map(c => c.id));
        const pins = pinsOf(story(thing({ item: 1, mark: 1 }), thing({ mark: 2 }), thing({ item: 89, mark: 3 }), thing({ item: 118, mark: 4 }), door()));
        expect(pins.map(p => p.category)).toEqual(['doors', 'weapons', 'supplies', 'keys', 'files']);
        expect(pins.filter(p => !kinds.has(p.category ?? ''))).toEqual([]);
    });
});
