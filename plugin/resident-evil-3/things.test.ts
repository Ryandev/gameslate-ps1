import { describe, expect, it } from 'vitest';
import { RE3_AREA_MAPS, RE3_ITEMS, RE3_PAPERS } from './items.js';
import { re3ItemLabel, re3KindOf, RE3_NAMED_ANYWAY, re3PinCategoryOf, re3ThingLabel } from './things.js';

describe("Resident Evil 3: the things' names", () => {
    it('RE3-18: tells the mixtures apart, spells out what the screen cuts short, and names nothing the list has no thing for', () => {
        expect([1, 3, 6, 12, 36, 41, 97, 109, 117, 123, 124, 125].map(re3ItemLabel)).toEqual([
            'Knife', 'Hand Gun', 'Grenade Launcher', 'Mine Thrower', 'Mixed Herb (G+G)', 'Mixed Herb (G+R+B)', 'Gun Powder A', 'Gun Powder CCC', 'Emblem Key', 'Park Key (main gate)', 'Park Key (graveyard)', 'Park Key (rear gate)',
        ]);
        expect([0, 44, 45, 46, 113].filter(id => RE3_ITEMS.has(id))).toEqual([]);
    });

    it('RE3-18: gives no two things one name', () => {
        const ids = [...new Set(RE3_ITEMS.values())];
        const labels = [...ids.map(re3ThingLabel), ...RE3_PAPERS.values(), ...RE3_AREA_MAPS.values()];
        expect(labels.filter((label, i) => labels.indexOf(label) !== i)).toEqual([]);
    });

    it('RE3-18: knows a weapon, a supply, a key and a paper by its number', () => {
        expect([1, 20, 21, 42, 43, 89, 92, 94, 97, 109, 114, 129, 130, 131, 134, 170, 176].map(re3KindOf)).toEqual([
            'weapons', 'weapons', 'supplies', 'supplies', 'keys', 'supplies', 'supplies', 'keys', 'supplies', 'supplies', 'keys', 'supplies', 'supplies', 'keys', 'files', 'files', 'keys',
        ]);
        expect([32, 33, 41, 42, 21].map(re3PinCategoryOf)).toEqual(['healing', 'healing', 'healing', 'healing', 'supplies']);
    });

    it('RE3-18: names from the start only what tells nothing of the story', () => {
        expect([...RE3_NAMED_ANYWAY].filter(label => !/^(Hand Gun|Hand Gun Bullets|Knife|Reloading Tool|Game Inst\. [AB]|First Aid (Spray|Box)|(Green|Blue|Red) Herb|Mixed Herb \([GRB+]+\)|Gun Powder [ABC]+|Ink Ribbon|Infinite Bullets)$/.test(label))).toEqual([]);
    });
});
