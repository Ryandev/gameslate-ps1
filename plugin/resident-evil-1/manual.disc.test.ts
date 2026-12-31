import { isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { numberOf } from './guide.fixtures.js';
import { re1ItemPictures, re1ReadPictures } from './item-pictures.js';
import { RE1_ITEMS } from './items.js';
import { RE1_CREATURES, RE1_FIGHTS } from './notes/manual-creatures.js';
import { RE1_PAPER_NOTES } from './notes/manual-papers.js';
import { RE1_PUZZLES } from './notes/manual-puzzles.js';
import { RE1_KEY_NOTES, RE1_SUPPLY_NOTES, RE1_WEAPON_NOTES } from './notes/manual-things.js';
import { ALL } from './notes/shape.js';
import { re1RoomsIn, RE1_STORIES } from './stories.js';
import { RE1_NEVER_IN_A_SQUARE } from './things.js';

/* What the Manual says, against the player's own disc. */

const NOTES = [...RE1_WEAPON_NOTES, ...RE1_SUPPLY_NOTES, ...RE1_KEY_NOTES];
const nameOf = ({ sheet, place }: { readonly sheet: number; readonly place: number }): string => `${sheet + 1}${place.toString(16).padStart(2, '0')}`;

describe.runIf(DISC !== undefined)('Resident Evil: the Manual against the disc', { timeout: 120_000 }, () => {
    it('RE1-20: every thing has a picture of its own, cut out of the game’s square', () => {
        const pictures = re1ItemPictures(re1ReadPictures(openRe1Disc().disc));
        expect(pictures.map(p => (p.kind === 'image' ? p.id : '')).sort()).toEqual([...new Set(RE1_ITEMS.values())].filter(id => !RE1_NEVER_IN_A_SQUARE.includes(id)).sort());
        expect(pictures.filter(p => !isValidAssetOutput(p))).toEqual([]);
        const shown = pictures.map(p => (p.kind === 'image' && p.pixels ? p.pixels.filter((v, i) => i % 4 === 3 && v > 0).length / (p.width * p.height) : 0));
        /* the least is a pencil of a thing, and none fills its square */
        expect([Math.min(...shown) > 0.05, Math.max(...shown) < 0.95]).toEqual([true, true]);
    });

    it('RE1-20: the pictures are the things’ own: bottles are of one outline, and so are the mixes and the crests, and no other', () => {
        const pictures = re1ItemPictures(re1ReadPictures(openRe1Disc().disc));
        const outlines = new Map(pictures.flatMap(p => (p.kind === 'image' && p.pixels ? [[p.id, [...p.pixels.filter((_, i) => i % 4 === 3)]] as const] : [])));
        /* of a picture's 1,200 */
        const A_FEW_DOTS = 30;
        const alike = [/^(empty-bottle|water|umb-|yellow-6|np-003|v-jolt)/, /^mixed-herb/, /^(wind|moon|star|sun)-crest$/];
        for (const kind of alike) {
            const first = [...outlines].find(([id]) => kind.test(id))?.[1] ?? [];
            const isLike = (outline: readonly number[]): boolean => outline.filter((v, i) => v !== first[i]).length < A_FEW_DOTS;
            expect([...outlines].filter(([, outline]) => isLike(outline)).map(([id]) => id)).toEqual([...outlines.keys()].filter(id => kind.test(id)));
        }
    });

    it('RE1-22: a key opens the doors its text says, and no other, in the games that have it', () => {
        const { rooms } = openRe1Disc().read;
        for (const { item, opens = [], stories = ALL } of RE1_KEY_NOTES) {
            const theirs = RE1_STORIES.filter(s => stories.some(id => id === s.id)).flatMap(s => re1RoomsIn(rooms, s));
            const doors = theirs.flatMap(room => room.doors.filter(d => d.lock?.key === numberOf(item)).flatMap(d => [nameOf(room), nameOf(d.to)]));
            expect([...new Set(doors)].filter(room => opens.includes(room)).sort(), item).toEqual([...opens].sort());
            const beyond = theirs.flatMap(room => room.doors.filter(d => d.lock?.key === numberOf(item) && !opens.includes(nameOf(d.to)) && !opens.includes(nameOf(room))));
            expect(beyond, item).toEqual([]);
        }
    });

    it('RE1-22: each mark that says a thing was taken is of that thing, or of what it is joined from', () => {
        const { rooms } = openRe1Disc().read;
        for (const { item, also = [], taken = [], stories = ALL } of NOTES) for (const sign of taken) {
            if (sign.kind !== 'pickups') continue;
            const theirs = RE1_STORIES.filter(s => (sign.stories ?? stories).some(id => id === s.id));
            for (const story of theirs) {
                const items = re1RoomsIn(rooms, story).flatMap(r => r.things.filter(t => t.mark === sign.mark).map(t => RE1_ITEMS.get(t.item) ?? ''));
                expect(items.length, `${item} ${sign.mark} ${story.id}`).toBeGreaterThan(0);
                expect(items.some(id => [item, ...also].includes(id)), `${item} ${sign.mark} ${story.id}: ${items.join()}`).toBe(true);
            }
        }
    });

    /** From here on the game's numbers are people, and what stands about in the last computer's room. */
    const NOT_CREATURES = 0x14;
    it('RE1-27: each creature and each fight is in the rooms it is told by, and none that the disc places is left out', () => {
        const { rooms } = openRe1Disc().read;
        const placed = new Map<string, Set<number>>();
        for (const room of rooms) placed.set(nameOf(room), new Set([...(placed.get(nameOf(room)) ?? []), ...room.creatures.map(c => c.kind)]));
        const isIn = (room: string, kinds: readonly number[]): boolean => kinds.some(kind => placed.get(room)?.has(kind));
        expect(RE1_CREATURES.flatMap(c => c.metIn.filter(room => !isIn(room, c.kinds)).map(room => `${c.id} ${room}`))).toEqual([]);
        expect(RE1_FIGHTS.filter(f => !isIn(f.room, f.kinds)).map(f => f.id)).toEqual([]);
        const told = new Set([...RE1_CREATURES, ...RE1_FIGHTS].flatMap(c => c.kinds));
        expect([...new Set([...placed.values()].flatMap(kinds => [...kinds]))].filter(kind => kind < NOT_CREATURES && !told.has(kind))).toEqual([]);
        /* the ones of the way back stand in rooms that were empty of them before: none of those tells of them */
        const back = new Set(rooms.filter(r => r.stage === 5 || r.stage === 6).map(nameOf));
        expect(RE1_CREATURES.filter(c => c.id === 'clawed').flatMap(c => c.metIn).filter(room => back.has(room))).toEqual([]);
    });

    it('RE1-28: every puzzle’s room is on the disc, and RE1-29: every paper lies in its room, in each of the games', () => {
        for (const story of RE1_STORIES) {
            const theirs = re1RoomsIn(openRe1Disc().read.rooms, story);
            expect(RE1_PUZZLES.flatMap(p => p.rooms).filter(room => !theirs.some(r => nameOf(r) === room))).toEqual([]);
            expect(RE1_PAPER_NOTES.filter(p => !theirs.some(r => nameOf(r) === p.room && r.things.some(t => t.item === p.number && t.mark === p.taken))).map(p => p.number), story.id).toEqual([]);
        }
    });
});
