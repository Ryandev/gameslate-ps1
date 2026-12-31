import { describe, expect, it } from 'vitest';
import type { SuikodenGround } from '../suikoden/ground.js';
import { houseOn, shopsOf, SUIKODEN2_HOUSE } from './houses.js';
import { COMMAND2, CONDITION2, type Suikoden2Event, type Suikoden2Figure } from './script.js';

/* Two houses on one ground of 40 by 20 halves of a tile: one to the left, one to the right. */
const [WIDTH, HEIGHT] = [40, 20];
const houseFrom = (left: number): SuikodenGround => ({ width: WIDTH, height: HEIGHT, floor: Uint8Array.from({ length: WIDTH * HEIGHT }, (_, i) => (i % WIDTH >= left && i % WIDTH < left + 10 ? 1 : 0)) });
const [LEFT, RIGHT] = [houseFrom(0), houseFrom(30)];

const KEEPER = 9;
const standing = (x: number, y: number): Suikoden2Figure[] => [{ x: 0, y: 0, isPerson: true }, { x, y, isPerson: true }];
const shop = (kind: number, isArmor = 0): Suikoden2Event => ({
    number: 0, begins: [{ kind: CONDITION2.talk, args: [40] }],
    commands: [{ at: 0, kind: COMMAND2.shop, args: [kind, KEEPER, 4, isArmor, 1, 0, 3, isArmor, 10, 0] }],
});
const put: Suikoden2Event = { number: 1, begins: [], commands: [{ at: 0, kind: COMMAND2.put, args: [KEEPER, 35, 6] }] };

describe('SUIKO2-04: a house is known by who trades in it', () => {
    it.each<[string, number, number]>([['item shop', 7, 0], ['armor shop', 7, 1], ['smithy', 9, 0], ['appraiser', 11, 0], ['rune shop', 13, 0], ['inn', 15, 0], ['trading post', 31, 0]])('is the %s, and the house beside it isn’t', (trade, kind, isArmor) => {
        const shops = shopsOf([shop(kind, isArmor)], standing(5, 6));
        expect([houseOn(LEFT, shops), houseOn(RIGHT, shops)]).toEqual([trade, SUIKODEN2_HOUSE]);
    });

    it('finds a keeper whom a script puts in their place, and is the inn where one house has two trades', () => {
        expect(houseOn(RIGHT, shopsOf([shop(9), put], standing(0, 0)))).toBe('smithy');
        expect(houseOn(LEFT, shopsOf([shop(7), shop(15)], standing(5, 6)))).toBe('inn');
    });

    it('is only a house with nobody who trades, or a program that isn’t a shop', () => {
        expect(houseOn(LEFT, shopsOf([shop(3), put], standing(5, 6)))).toBe(SUIKODEN2_HOUSE);
    });
});
