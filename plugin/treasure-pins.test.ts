import { evaluate, LandmarkSchema, type Condition, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { isTakenPin, treasurePins, type Treasure } from './treasure-pins.js';

const SET = 'opened';
const OPENED: Condition = { bit: { set: SET, index: 0, mask: 1 } };
const OTHER_AGE: Condition = { bit: { set: SET, index: 0, mask: 2 } };
const chest: Treasure = { id: 'chest_1', label: 'Treasure chest', contents: 'Bead', world: [1, 2, 3], kind: 'poi', collectedBy: OPENED };

const stateWith = (byte: number): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'place',
    position: null,
    objectives: {},
    flags: {},
    flagSets: { [SET]: [byte] },
});
const isMet = (c: Condition | undefined, byte: number) => c !== undefined && evaluate(c, stateWith(byte)) === 'met';
const drawn = (pins: readonly MapLandmark[], byte: number) => pins.filter(p => !isMet(p.hiddenWhen, byte));

describe("CT-19, XG-15, CC-15: a treasure's pins", () => {
    it('say what it is until it is taken, and then what was in it, one pin at a time', () => {
        const pins = treasurePins(chest);
        for (const pin of pins) expect(LandmarkSchema.strict().safeParse(pin).success, pin.id).toBe(true);
        expect(drawn(pins, 0).map(p => p.label)).toEqual(['Treasure chest']);
        expect(drawn(pins, 1).map(p => p.label)).toEqual(['Treasure chest: Bead']);
        expect(drawn(pins, 1).every(p => isTakenPin(p) && isMet(p.collectedBy, 1))).toBe(true);
        expect(pins.map(p => p.world)).toEqual([chest.world, chest.world]);
    });

    it('keep what it holds on the card, held back until then', () => {
        const [shut, taken] = treasurePins(chest);
        expect(shut?.context).toBe('Holds Bead.');
        expect([0, 1].map(byte => isMet(shut?.contextRevealWhen, byte))).toEqual([false, true]);
        /* the second pin's name waits too, for when the game's state isn't read */
        expect([0, 1].map(byte => isMet(taken?.revealWhen, byte))).toEqual([false, true]);
    });

    it('leave a line of its own on the card, and link what it holds, a name the level keeps back', () => {
        const [shut, taken] = treasurePins({ ...chest, context: 'Come back later.' });
        expect(shut).toMatchObject({ context: 'Come back later.', links: [{ to: taken?.id }] });
        expect(shut?.contextRevealWhen).toBeUndefined();
        expect(JSON.stringify(shut)).not.toContain('Bead');
        expect(taken?.label).toBe('Treasure chest: Bead');
        expect(isMet(taken?.revealWhen, 0)).toBe(false);
    });

    it('both stay away while the treasure itself does', () => {
        const pins = treasurePins({ ...chest, hiddenWhen: OTHER_AGE });
        expect([0, 1, 2, 3].map(byte => drawn(pins, byte).length)).toEqual([1, 1, 0, 0]);
    });

    it('are one that nothing but the player reveals when the game keeps no record of it', () => {
        const { collectedBy: _untracked, ...untracked } = chest;
        const pins = treasurePins(untracked);
        expect(pins).toMatchObject([{ label: 'Treasure chest', context: 'Holds Bead.' }]);
        const reveal = pins[0]?.contextRevealWhen;
        expect(reveal && evaluate(reveal, stateWith(0xff))).toBe('unknown');
    });

    it('are one with no word of what it holds when the disc names nothing', () => {
        for (const contents of [null, undefined, '']) {
            const { contents: _none, ...pin } = chest;
            expect(treasurePins({ ...chest, contents })).toEqual([pin]);
        }
    });
});
