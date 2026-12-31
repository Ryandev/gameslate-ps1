import { describe, expect, it } from 'vitest';
import { FFIV_ROM } from './addresses.js';
import { openMaps, ROM } from './disc.fixtures.js';
import { ffivLetters } from './letters.js';
import { FFIV_MAPS, readFfivField } from './field.js';
import { FFIV_PEOPLE, FFIV_THINGS } from './names.js';
import { FFIV_PLACES } from './places.js';

/* Every name held to this release's own words. */
const ITEM_BYTES = 9;
const PEOPLE = { at: 0x7a710, bytes: 6, count: 14 } as const;
const PLACE_NAMES = 121;

describe('FF4-05: things and people have the game’s own names', () => {
    it.runIf(ROM)('names every thing as the game writes it, and leaves only numbers out that no thing has', () => {
        const { cartridge } = openMaps();
        const written = Array.from({ length: 256 }, (_, i) => ffivLetters(cartridge.part(FFIV_ROM.items + ITEM_BYTES * i, ITEM_BYTES)).trim());
        expect(FFIV_THINGS.map(t => [t.item, t.written.replace(/[^A-Za-z0-9.]/g, ' ')])).toEqual(FFIV_THINGS.map(t => [t.item, written[t.item]?.replace(/[^A-Za-z0-9.]/g, ' ')]));
        const named = new Set(FFIV_THINGS.map(t => t.item));
        /* nothing, four that were never made, and what sorts the bag and throws things away */
        expect(written.flatMap((name, i) => (named.has(i) ? [] : [`${i} ${name}`]))).toEqual(['0 ', '70 Dummy', '96 Iron', '252 Dummy', '253 Dummy', '254 -Sort-', '255 TrashCan']);
        expect(new Set(FFIV_THINGS.map(t => t.label)).size).toBe(FFIV_THINGS.length);
    });

    it.runIf(ROM)('names everybody as the game does', () => {
        const { cartridge } = openMaps();
        const own = Array.from({ length: PEOPLE.count }, (_, i) => ffivLetters(cartridge.part(PEOPLE.at + PEOPLE.bytes * i, PEOPLE.bytes)).trim());
        expect([...new Set(FFIV_PEOPLE.slice(1))].sort()).toEqual(own.sort());
    });
});

describe('FF4-07: a place has the name the game shows on coming in', () => {
    it.runIf(ROM)('has every name the game shows on one of its floors, but for these', () => {
        const { cartridge } = openMaps();
        const names: string[] = [];
        for (let at: number = FFIV_ROM.names; names.length < PLACE_NAMES; at++) {
            const from = at;
            while (cartridge.byte(at) !== 0) at++;
            names.push(ffivLetters(cartridge.part(from, at - from)).trim());
        }
        const shown = new Map(Array.from({ length: FFIV_MAPS }, (_, map) => [map, readFfivField(cartridge, map).name]).flatMap(([map, name]) => (map === null || map === undefined || name === null || name === undefined ? [] : [[map, names[name] ?? ''] as const])));
        const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');
        const others = FFIV_PLACES.flatMap(place => place.floors.flatMap(({ map, name }) => {
            const own = shown.get(map);
            return own === undefined || plain(`${place.name} ${name}`).includes(plain(own)) || plain(own).includes(plain(place.name)) ? [] : [`${map.toString(16)} ${place.name}, ${name}: ${own}`];
        }));
        /* the ship's own name waits for the story; and the cave's is shorter where it is cut */
        expect(others).toEqual(['c3 Castle Baron, Airship dock: Enterprise', '77 Antlion Cave, B1F: Antlion B1F']);
    });
});
