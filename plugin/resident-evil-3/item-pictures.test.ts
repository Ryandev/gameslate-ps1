import { describe, expect, it } from 'vitest';
import { re3PictureNumbers } from './item-pictures.js';
import { RE3_ITEMS } from './items.js';

describe('Resident Evil 3: the pictures of what is carried', () => {
    it('RE3-37: each thing has one, by its first number, and one that has been looked at the picture it had', () => {
        const numbers = re3PictureNumbers();
        expect([...numbers.keys()].sort()).toEqual([...new Set(RE3_ITEMS.values())].sort());
        expect(['handgun', 'grenade-launcher', 'mine-thrower', 'stars-card', 'empty-lighter', 'backdoor-key', 'winder-key'].map(id => numbers.get(id))).toEqual([3, 6, 12, 47, 66, 115, 120]);
        expect([...numbers.values()].filter(n => n > 133)).toEqual([]);
    });
});
