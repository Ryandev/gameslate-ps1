import { describe, expect, it } from 'vitest';
import { doorsBySpot, sharedDoorLabel, type DoorOnMap } from './doors.js';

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
