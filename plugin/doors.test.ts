import type { MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { doorsBySpot, inOrderOfWaysBack, onlyPlaceBehind, sharedDoorLabel, waysOpening, type DoorOnMap } from './doors.js';

describe('one door with several rooms behind it', () => {
    it.each([
        ['one place', ['To Aria'], 'To Aria'],
        ['the same place twice', ['To Aria', 'To Aria'], 'To Aria'],
        ['nameless rooms', ['Doorway', 'Doorway'], 'Doorway'],
        ['a nameless room and a place, either first', ['Doorway', 'To Aria', 'Doorway'], 'To Aria'],
        ['two places', ['To Aria', 'Doorway', 'To the shop'], 'To Aria or the shop'],
        ['more than two', ['To Aria', 'To the shop', 'To Bram'], 'Doorway'],
    ])('XG-31, CC-31: %s', (_, labels, label) => {
        expect(sharedDoorLabel(labels)).toBe(label);
    });

    it('XG-31, CC-31: keeps every door of a spot under the first, and doors apart apart', () => {
        const door = (idx: number, label: string, x: number): DoorOnMap => ({ idx, label, world: [x, 0, 0] });
        const spots = doorsBySpot([door(0, 'Doorway', 5), door(1, 'To Aria', 9), door(2, 'To Bram', 5)]);
        expect(spots.map(s => [s.first.idx, s.label, s.doors.map(d => d.idx)])).toEqual([[0, 'To Bram', [0, 2]], [1, 'To Aria', [1]]]);
    });
});

describe('what a tap on a way out opens', () => {
    const pin = (id: string, more: Partial<MapLandmark> = {}): MapLandmark => ({ id, label: id, world: [0, 0, 0], kind: 'exit', ...more });
    const opens = (pins: readonly MapLandmark[]) => pins.map(p => [p.id, p.opensPlace, p.area]);

    it('WAYS-01: one pin of a floor opens a place by name, and the others lead there by their area', () => {
        const ways = [{ pin: pin('a'), to: 'aria' }, { pin: pin('b'), to: 'bram' }, { pin: pin('c'), to: 'aria' }, { pin: pin('d'), to: undefined }];
        expect(opens(waysOpening(ways))).toEqual([['a', 'aria', undefined], ['b', 'bram', undefined], ['c', undefined, 'aria'], ['d', undefined, undefined]]);
    });

    it("WAYS-01: Next's own way in is the one that opens it by name, wherever it stands", () => {
        const goal = { locationId: 'aria', pinId: 'way_in_aria' };
        const ways = [pin('a'), pin('b', { goal }), pin('c')].map(p => ({ pin: p, to: 'aria' }));
        expect(opens(waysOpening(ways))).toEqual([['a', undefined, 'aria'], ['b', 'aria', undefined], ['c', undefined, 'aria']]);
    });

    it('WAYS-04: each way in stands where the way back of its own room does, and a spare way back takes one of the last', () => {
        const order = (ways: readonly number[], back: readonly number[]) => inOrderOfWaysBack(ways.map(fieldMapId => ({ fieldMapId })), back).map(w => w.fieldMapId);
        expect(order([1, 2, 3], [3, 1, 2])).toEqual([3, 1, 2]);
        /* a bridge with a way back at each end, and one way in */
        expect(order([1, 2, 3, 4], [1, 1, 2, 3, 4])).toEqual([1, 4, 2, 3]);
        /* one that no room leads back from is the one to spare */
        expect(order([1, 9, 2, 3], [1, 1, 2, 3])).toEqual([1, 9, 2, 3]);
        expect(order([1, 2], [])).toEqual([1, 2]);
        expect(order([1], [1, 1, 1])).toEqual([1]);
    });

    it('WAYS-02: a door with several places behind it, or one that may stay in its own, opens none', () => {
        expect(onlyPlaceBehind([{ to: 'aria' }, { to: 'aria' }])).toBe('aria');
        expect(onlyPlaceBehind([{ to: 'aria' }, { to: 'bram' }])).toBeUndefined();
        expect(onlyPlaceBehind([{ to: undefined }, { to: 'aria' }])).toBeUndefined();
    });
});
