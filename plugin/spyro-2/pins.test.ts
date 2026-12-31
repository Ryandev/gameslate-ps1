import { evaluate, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { madeThings, type MadeTalk, type MadeThing } from '../spyro/level.fixtures.js';
import { SPYRO2_RAM } from './addresses.js';
import { spyro2Things } from './assets.js';
import { seedSpyro2Console } from './console.fixtures.js';
import { spyro2Pins, spyro2Stands } from './pins.js';
import { spyro2Place, type Spyro2Level } from './places.js';
import { readSpyro2Raw } from './raw.js';
import { spyro2State } from './source.js';

const level = (id: string): Spyro2Level => {
    const place = spyro2Place(id);
    if (!place) throw new Error(id);
    return place;
};
const COLOSSUS = level('colossus');
const at = [1000, 2000, 3000] as const;
const KEPT = 0x7d;
const made = (things: readonly MadeThing[]) => spyro2Things(madeThings([0, 0, 0], things, 'second')).things;
const pinsOf = (things: readonly MadeThing[], here = COLOSSUS): MapLandmark[] => spyro2Pins(here, made(things), []);
type Wrote = readonly [address: number, value: number];
/** The state of a level with none of its things taken but these, and with these bytes of the game's. */
function stateWith(taken: readonly number[], ...wrote: readonly Wrote[]): GameState {
    const psx = seedSpyro2Console();
    for (let i = 0; i < 32; i++) psx.write(SPYRO2_RAM.taken + 32 * COLOSSUS.at + i, 1, taken.filter(n => n >> 3 === i).reduce((all, n) => all | (1 << (n & 7)), 0));
    psx.write(SPYRO2_RAM.orbsIn + COLOSSUS.at, 1, 0);
    for (const [address, value] of wrote) psx.write(address, 1, value);
    const raw = readSpyro2Raw(psx.memory);
    const state = raw && spyro2State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const isTicked = (pin: MapLandmark | undefined, state: GameState) => pin?.collectedBy && evaluate(pin.collectedBy, state);
const says = (name: string, ...pages: readonly (readonly number[])[]): MadeTalk => ({ name, pages });
const orbs = (bits: number): Wrote => [SPYRO2_RAM.orbsIn + COLOSSUS.at, bits];

describe('Spyro 2: what is in a level', () => {
    it('SPYRO2-08: a gem is a pin that the game’s own bit ticks, and nothing about it tells where it is', () => {
        const pins = pinsOf([...Array.from({ length: 9 }, () => ({ type: 5, at })), { type: 1, at, kept: KEPT, worth: 10 }]);
        expect(pins).toMatchObject([{ id: 'thing_9', label: 'Gem worth 10', world: [1, 3, -2], category: 'gems' }]);
        expect([isTicked(pins[0], stateWith([9])), isTicked(pins[0], stateWith([1, 8, 10]))]).toEqual(['met', 'unmet']);
    });

    it('SPYRO2-08: what holds a gem is told from a gem that lies there, and what the game forgets or pays nothing for is no pin', () => {
        expect(pinsOf([{ type: 207, at, kept: KEPT, worth: 5 }])).toMatchObject([{ label: 'Something holding a gem worth 5', category: 'containers' }]);
        expect(pinsOf([{ type: 1, at, worth: 5 }, { type: 203, at, kept: KEPT, worth: 255 }, { type: 77, at }])).toEqual([]);
    });

    it('SPYRO2-09: gems that fly out of a box are one pin where the box is, ticked once all of them are taken', () => {
        const pins = pinsOf([{ type: 203, at, kept: KEPT, worth: 255 }, { type: 128, at: [9, 9, 9], kept: KEPT, worth: 25, by: 0 }, { type: 128, at: [9, 9, 9], kept: KEPT, worth: 2, by: 0 }]);
        expect(pins).toMatchObject([{ id: 'thing_0', label: 'Box of 2 gems, worth 27', world: [1, 3, -2], category: 'containers' }]);
        expect([stateWith([0, 1]), stateWith([1, 2])].map(state => isTicked(pins[0], state))).toEqual(['unmet', 'met']);
        expect(() => pinsOf([{ type: 128, at, kept: KEPT, worth: 25, by: 7 }])).toThrow('out of no box');
    });

    it('SPYRO2-10: an orb that lies there is ticked by its own bit, as is the one inside the last home’s rock', () => {
        const [orb] = pinsOf([{ type: 113, at, by: [0, 0, 0, 0, 2 << 16] }]);
        expect(orb).toMatchObject({ label: 'Orb', category: 'orbs', collectedBy: { bit: { set: 'orbs_got', index: COLOSSUS.at, mask: 4 } } });
        expect([isTicked(orb, stateWith([], orbs(4))), isTicked(orb, stateWith([], orbs(3)))]).toEqual(['met', 'unmet']);
        const home = level('winter_tundra');
        expect(pinsOf([{ type: 682, at, kept: KEPT }], home)).toMatchObject([{ label: 'Orb', collectedBy: { bit: { index: home.at, mask: 4 } }, context: expect.stringContaining('rock') }]);
    });

    it('SPYRO2-11: who gives an orb or the talisman is a pin of what he gives, ticked once it is his', () => {
        const [one, two, talisman] = pinsOf([{ type: 300, at, says: says('Brother A', [2, 113], [0x26]) }, { type: 301, at, says: says('Brother B', [3, 113, 4, 113]) }, { type: 302, at, says: says('Brother C', [], [1, 218]) }]);
        expect([one?.label, two?.label, talisman?.label]).toEqual(['Orb from Brother A', '2 orbs from Brother B', 'Talisman from Brother C']);
        expect([1, 2, 6].map(bits => [isTicked(one, stateWith([], orbs(bits))), isTicked(two, stateWith([], orbs(bits)))])).toEqual([['met', 'unmet'], ['unmet', 'unmet'], ['unmet', 'met']]);
        expect(talisman?.category).toBe('talismans');
        const his: Wrote = [SPYRO2_RAM.talismansIn + COLOSSUS.at, 1];
        expect([isTicked(talisman, stateWith([], his)), isTicked(talisman, stateWith([], [his[0], 0]))]).toEqual(['met', 'unmet']);
    });

    it('SPYRO2-11: an orb is pinned once though who gives it stands in more than one spot, and one the level doesn’t have never', () => {
        const giver = { type: 300, says: says('Hunter', [2, 113]) };
        expect(pinsOf([{ ...giver, at }, { ...giver, at: [9000, 0, 0] }]).map(p => p.id)).toEqual(['thing_0']);
        /* the level has three */
        expect(pinsOf([{ type: 300, at, says: says('Hunter', [5, 113, 4, 113]) }])).toMatchObject([{ label: 'Orb from Hunter', collectedBy: { bit: { mask: 4 } } }]);
        /* giving something else is no orb */
        expect(pinsOf([{ type: 300, at, says: says('Hunter', [2, 99]) }])).toMatchObject([{ label: 'Hunter', category: 'people' }]);
    });

    it('SPYRO2-12: Moneybags says what he wants and for what, and is done once he is paid', () => {
        const [him] = pinsOf([{ type: 119, at, says: says('Moneybags', [0x25, 0, 0, 5, 0]) }]);
        expect(him).toMatchObject({ label: 'Moneybags', category: 'moneybags', context: 'Wants 500 gems for a lesson in swimming under water.' });
        const paid: Wrote = [SPYRO2_RAM.tolls + 4 * 4 + 2, 0];
        expect([isTicked(him, stateWith([])), isTicked(him, stateWith([], paid))]).toEqual(['met', 'unmet']);
        expect(() => pinsOf([{ type: 119, at, says: says('Moneybags', [0x25, 0, 0, 9, 0]) }])).toThrow('paid for 8');
    });

    it('SPYRO2-13: a life bottle is ticked by its bit, and others who talk are named, but for who saves the game', () => {
        const pins = pinsOf([{ type: 563, at, kept: KEPT, worth: 211 }, { type: 563, at }, { type: 300, at, says: says('Brother D', [0x26]) }, { type: 300, at: [1200, 2000, 3000], says: says('Brother D', [0x26]) }, { type: 300, at: [9000, 2000, 3000], says: says('Brother D', [0x26]) }, { type: 301, at, says: says('Zoe', [0x26]) }, { type: 272, at, says: says('Brother E', [0x26]) }]);
        expect(pins.map(p => [p.id, p.label, p.category])).toEqual([['thing_0', 'Life bottle', 'bottles'], ['thing_2', 'Brother D', 'people'], ['thing_4', 'Brother D', 'people']]);
        expect([isTicked(pins[0], stateWith([0])), isTicked(pins[0], stateWith([1]))]).toEqual(['met', 'unmet']);
    });

    it('SPYRO2-14: a portal opens the level it leads to, and one that leads nowhere else is left out', () => {
        const portal = (to: number) => ({ level: to, x: 1000, y: 0, z: 0 });
        expect(spyro2Pins(level('summer_forest'), [], [portal(12), portal(10)])).toMatchObject([{ id: 'portal_idol_springs', label: 'Idol Springs', kind: 'exit', area: 'idol_springs', opensPlace: 'idol_springs' }]);
        expect(() => spyro2Pins(level('summer_forest'), [], [portal(77)])).toThrow('level 77');
    });

    it('SPYRO2-23: a boss’s portal opens his place, a way to another home waits until he has been there, and a level’s own is left to the list of portals', () => {
        const home = level('summer_forest');
        const way = (to: number) => ({ type: 1034, at, by: [to | 0x300] });
        const pins = pinsOf([way(8), way(9), way(1), way(0)], home);
        expect(pins).toMatchObject([{ id: 'portal_crushs_dungeon', kind: 'exit', opensPlace: 'crushs_dungeon', category: 'portals' }, { id: 'thing_1', label: 'Autumn Plains', opensPlace: 'autumn_plains', revealWhen: { flag: 'visited_autumn_plains' } }]);
        expect(pins).toHaveLength(2);
        expect(pins[0]?.revealWhen).toBeUndefined();
        expect(() => pinsOf([way(77)], home)).toThrow('a way leads to');
    });

    it('SPYRO2-24: the way home says what opens it, and a whirlwind whether something has to start it', () => {
        const whirl = (kind: number) => ({ type: 1024, at, by: [0, 0, kind] });
        expect(pinsOf([{ type: 426, at }, whirl(0), whirl(1), whirl(2), whirl(3)]).map(p => [p.label, p.category, p.context])).toEqual([
            ['Way home', 'portals', 'It opens once this level’s talisman is yours.'], ['Whirlwind', 'whirlwinds', 'It carries you up.'], ['Whirlwind', 'whirlwinds', 'It carries you up.'],
            ['Whirlwind', 'whirlwinds', 'It carries you up, once something in this level has started it.'], ['Whirlwind', 'whirlwinds', 'It carries you up.'],
        ]);
        expect(pinsOf([{ type: 426, at }], level('mystic_marsh'))[0]?.context).toBe('It opens once what this level is about is done.');
    });

    it('SPYRO2-15: he is known to get to what is there for him, not to where a gem flies to', () => {
        const things = made([{ type: 1, at, kept: KEPT, worth: 1 }, { type: 128, at, kept: KEPT, worth: 1, by: 0 }, { type: 563, at, kept: KEPT }, { type: 113, at }, { type: 682, at, kept: KEPT }, { type: 300, at, says: says('Brother D', [0x26]) }, { type: 301, at, says: says('Zoe', [0x26]) }, { type: 77, at }]);
        expect(spyro2Stands(things).map(({ index }) => index)).toEqual([0, 2, 3, 4, 5]);
    });
});
