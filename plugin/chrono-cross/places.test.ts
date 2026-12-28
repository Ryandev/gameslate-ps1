import { describe, expect, it } from 'vitest';
import { withDisc } from './disc.fixtures.js';
import { CC_MAP_LOCATIONS, isWorldMapRoom, locationIdForRoom } from './places.js';

/* a place's name without the world it's in, and a World Map label without the way in it names */
const bare = (name: string) => name.replace(/ \(.* World\)$/, '').replace(/ - .*$/, '');

describe('CC-23: a room is under the name the game gives it', () => {
    const discs = [
        [1, process.env['CC_CD1_ROM'] ?? ''],
        [2, process.env['CC_CD2_ROM'] ?? ''],
    ] as const;
    it.each(discs.filter(([, file]) => file !== ''))('CC-23: what the World Map calls a place leads into that place, on Disc %i', (number, file) => {
        withDisc(file, disc => {
            const wrong: string[] = [];
            let checked = 0;
            for (let room = 250; room <= 261; room++) {
                for (const { label, destRoom } of disc.room(room)?.worldNodes ?? []) {
                    const ids = CC_MAP_LOCATIONS.filter(l => bare(l.name) === bare(label) && (l.disc ?? number) === number).map(l => l.id);
                    if (destRoom === null || isWorldMapRoom(destRoom) || ids.length === 0) continue;
                    checked += 1;
                    const id = locationIdForRoom(destRoom, number);
                    if (!id || !ids.includes(id)) wrong.push(`${label}: room ${destRoom} is ${id ?? 'nowhere'}`);
                }
            }
            expect(wrong).toEqual([]);
            expect(checked).toBeGreaterThan(30);
        });
    });

    it('CC-23: Arni’s pier is in Arni, and Opassa Beach is where the worlds meet', () => {
        expect([37, 38].map(r => locationIdForRoom(r, 1))).toEqual(['arni-village', 'arni-village']);
        expect([56, 57].map(r => locationIdForRoom(r, 1))).toEqual(['opassa-beach-home', 'opassa-beach-another']);
        expect(locationIdForRoom(410, 1)).toBe('deaths-door');
    });
});
