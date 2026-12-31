import { evaluate, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { madeThings, type MadeThing } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import { seedSpyro1Console } from './console.fixtures.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { spyro1Pins } from './pins.js';
import { spyro1Place, type Spyro1Level } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';
import { SPYRO1_RAM } from './addresses.js';

const level = (id: string): Spyro1Level => {
    const place = spyro1Place(id);
    if (!place) throw new Error(id);
    return place;
};
const HILL = level('stone_hill');
const at = [1000, 2000, 3000] as const;
const pinsOf = (things: readonly MadeThing[], here = HILL): MapLandmark[] => spyro1Pins(here, spyroThings(madeThings([0, 0, 0], things), SPYRO_FIRST).things, []);
/** The state with these things of the hill taken. */
function takenState(...indices: number[]): GameState {
    const psx = seedSpyro1Console();
    for (let i = 0; i < 32; i++) psx.write(SPYRO1_RAM.taken + 32 * HILL.at + i, 1, indices.filter(n => n >> 3 === i).reduce((all, n) => all | (1 << (n & 7)), 0));
    const raw = readSpyro1Raw(psx.memory);
    const state = raw && spyro1State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const isTicked = (pin: MapLandmark | undefined, state: GameState) => pin?.collectedBy && evaluate(pin.collectedBy, state);

describe('Spyro the Dragon: what is in a level', () => {
    it('SPYRO1-07: a gem is a pin that the game’s own bit ticks, and nothing about it tells where it is', () => {
        const pins = pinsOf([...Array.from({ length: 9 }, () => ({ type: 18, at })), { type: 0x56, at }]);
        expect(pins).toHaveLength(1);
        expect(pins[0]).toMatchObject({ id: 'thing_9', label: 'Gem worth 10', world: [1, 3, -2], category: 'treasure' });
        expect([isTicked(pins[0], takenState(9)), isTicked(pins[0], takenState(1, 8, 10))]).toEqual(['met', 'unmet']);
    });

    it('SPYRO1-08: treasure that falls out with a chest is one pin with it, ticked once all of it is taken', () => {
        const pins = pinsOf([{ type: 194, at, drops: 0x53 }, { type: 13, at: [9, 9, 9], drops: 0x57, by: 0 }, { type: 13, at: [9, 9, 9], drops: 0x55, by: 1 }]);
        expect(pins.map(p => [p.id, p.label, p.world])).toEqual([['thing_0', 'Chest with 31 treasure', [1, 3, -2]]]);
        expect([takenState(0, 1), takenState(0, 1, 2)].map(state => isTicked(pins[0], state))).toEqual(['unmet', 'met']);
    });

    it('SPYRO1-30: the pin of an enemy’s treasure says who has it and how to beat him, and leaves the name to the dot that moves', () => {
        const [pin] = pinsOf([{ type: 121, at: [1000, 2000, 3000], drops: 0x54 }]);
        const ram = SPYRO1_FOES.get(121);
        expect(ram?.tip).toBeTruthy();
        expect(pin?.label).not.toContain(ram?.name);
        expect(pin?.context).toContain(`${ram?.name}. ${ram?.tip}`);
    });

    it('SPYRO1-08: a boss is named on his own pin, and on no other', () => {
        const shemp = [{ type: 5, at, drops: 0x55 }, { type: 5, at }, { type: 371, at, drops: 0x57 }];
        expect(pinsOf(shemp, level('doctor_shemp')).map(p => p.label)).toEqual(['Something carrying 5 treasure', 'Doctor Shemp']);
        expect(pinsOf(shemp, level('doctor_shemp'))[1]).toMatchObject({ category: 'bosses', context: expect.stringContaining('He has 25 treasure') });
        expect(pinsOf(shemp).map(p => p.label)).toEqual(['Something carrying 5 treasure', 'Something carrying 25 treasure']);
    });

    it('SPYRO1-08: a boss of two is one pin, where the first of them stands, ticked once the last hit is taken', () => {
        const under = [9000, 9000, 0] as const;
        const things = Array.from({ length: 55 }, (_, i): MadeThing => (i === 11 ? { type: 314, at, drops: 0x55 } : i === 51 ? { type: 314, at: under, drops: 0x55 } : i === 54 ? { type: 13, at: under, drops: 0x55, by: 51 } : { type: 18, at }));
        const toasty = level('toasty');
        const pins = pinsOf(things, toasty);
        expect(pins.map(p => [p.id, p.label, p.world, p.category])).toEqual([['thing_11', 'Toasty', [1, 3, -2], 'bosses']]);
        expect(pins[0]?.context).toContain('He has 15 treasure');
        const taken = (...indices: number[]): GameState => ({ ...takenState(), flagSets: { taken: Array.from({ length: 32 * 35 }, (_, i) => indices.filter(n => 32 * toasty.at + (n >> 3) === i).reduce((all, n) => all | (1 << (n & 7)), 0)) } });
        expect([taken(11), taken(11, 51, 54)].map(state => isTicked(pins[0], state))).toEqual(['unmet', 'met']);
    });

    it('SPYRO1-08: refuses things that carry one another in a ring', () => {
        expect(() => pinsOf([{ type: 13, at, drops: 0x53, by: 1 }, { type: 13, at, drops: 0x53, by: 0 }])).toThrow('ring');
    });

    it.each([
        [{ type: 174, at, drops: 0x57 }, 'Locked chest with 25 treasure', 'chests'],
        [{ type: 401, at, drops: 0x54 }, 'Rock with 2 treasure', 'chests'],
        [{ type: 48, at, drops: 0x55 }, 'Something carrying 5 treasure', 'carried'],
        [{ type: 329, at, drops: 0x55 }, 'Plant with 5 treasure', 'chests'],
        [{ type: 497, at, drops: 0x55 }, 'Bell with 5 treasure', 'chests'],
        [{ type: 121, at, drops: 0x54 }, 'Treasure worth 2', 'carried'],
        [{ type: 351, at, drops: 0x54, by: -1 }, 'Gem worth 2', 'treasure'],
        [{ type: 250, at }, 'Dragon', 'dragons'],
        [{ type: 33, at, drops: 0x22 }, 'Egg thief', 'eggs'],
        [{ type: 421, at, drops: 0x0e }, 'Extra life', 'lives'],
        [{ type: 300, at }, 'Whirlwind', 'whirlwinds'],
        [{ type: 9, at }, 'Way back to Artisans', 'portals'],
        [{ type: 340, at }, 'Ring', 'targets'],
        [{ type: 353, at }, 'Target', 'targets'],
    ] as const)('SPYRO1-09: names %o', (thing, label, category) => {
        expect(pinsOf([thing])).toMatchObject([{ label, category }]);
    });

    it('SPYRO1-09: leaves out what gives him nothing', () => {
        expect(pinsOf([{ type: 10, at, drops: 0x10 }, { type: 286, at }, { type: 0, at }])).toEqual([]);
    });

    it('SPYRO1-10: a key is ticked while it is held or used, in its own level alone', () => {
        const [key] = pinsOf([{ type: 173, at }]);
        const [elsewhere] = pinsOf([{ type: 173, at }], level('dry_canyon'));
        const none = { ...takenState(), counters: { key: 0 } };
        expect([isTicked(key, takenState()), isTicked(key, none), isTicked(elsewhere, takenState())]).toEqual(['met', 'unmet', 'unmet']);
    });

    it('SPYRO1-11: says what each balloonist wants, and nothing of the last, who wants nothing', () => {
        const [first] = pinsOf([{ type: 187, at }], level('artisans'));
        const [last] = pinsOf([{ type: 192, at }], level('gnorc_gnexus'));
        expect(first?.context).toContain('10 dragons');
        expect([last?.label, last?.context]).toEqual(['Balloonist', undefined]);
    });

    it('SPYRO1-12: the last home’s one statue is done only when both its dragons are free', () => {
        const [statue] = pinsOf([{ type: 250, at }], level('gnorc_gnexus'));
        const freed = (n: number): GameState => ({ ...takenState(0), counters: { dragons_gnorc_gnexus: n } });
        expect([isTicked(statue, freed(1)), isTicked(statue, freed(2))]).toEqual(['unmet', 'met']);
    });

    it('SPYRO1-13: a portal opens the level it leads to, whose name waits until he has been there', () => {
        expect(spyro1Pins(level('artisans'), [], [{ level: 12, x: 1000, y: 0, z: 0 }])).toMatchObject([{ id: 'portal_dark_hollow', label: 'Dark Hollow', kind: 'exit', area: 'dark_hollow', opensPlace: 'dark_hollow' }]);
        expect(() => spyro1Pins(level('artisans'), [], [{ level: 77, x: 0, y: 0, z: 0 }])).toThrow('level 77');
    });
});
