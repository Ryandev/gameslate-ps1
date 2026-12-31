import { type Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SrArchive } from './bigfile.js';
import { DISC, openDisc, wholeDisc } from './disc.fixtures.js';
import { readSrLevel } from './level.js';
import { SR_FRONTS, SR_GLYPHS, SR_POWERS } from './marks.js';
import { SR_LEARNT } from './notes/learnt.js';
import { SR_PLACES } from './places.js';

/*
 * What the levels' own events say of what he learns. An event is a list of numbers; these are the words of it asked here, whose meaning is
 * from soul-re: `him . gives #n =` gives him a power, and `him . has #n ==` asks for one.
 */
const [HIM, OF, NUMBER, SET, SAME, GIVES, HAS] = [29, 2, 12, 3, 4, 111, 137];
/** The numbers an event of the level gives him, or asks for. */
function learntIn(level: Bytes, what: number): number[] {
    const ends = what === GIVES ? SET : SAME;
    const found = new Set<number>();
    for (let at = 0; at + 12 <= level.length; at += 2) {
        const [him, of, word, number, which = -1, end] = Array.from({ length: 6 }, (_, i) => level.readInt16LE(at + 2 * i));
        if (him === HIM && of === OF && word === what && number === NUMBER && end === ends) found.add(which);
    }
    return [...found].sort((a, b) => a - b);
}
const placeOf = (level: string): string | undefined => SR_PLACES.find(p => p.levels.includes(level))?.id;

describe('What Soul Reaver’s levels say he learns', () => {
    it.runIf(DISC)('SR-22: each fight’s own room gives the power the list has, in the place it names', () => {
        const archive = new SrArchive(openDisc());
        const gives = SR_PLACES.flatMap(p => p.levels).flatMap(level => learntIn(archive.level(level), GIVES).map(bit => ({ bit, level })));
        const named = SR_POWERS.map(({ id, bit }) => [id, gives.filter(g => g.bit === bit).map(g => placeOf(g.level))]);
        /* the forge gives the blade back first, if he has lost it: the Soul Reaver is there twice */
        expect(named).toEqual(SR_POWERS.map(({ id }) => [id, id === 'reaver' ? [SR_LEARNT.reaver.at, SR_LEARNT.fire_reaver.at] : [SR_LEARNT[id].at]]));
    }, wholeDisc);

    it.runIf(DISC)('SR-22: each glyph’s own room, with the glyph in it, asks for the number the list has', () => {
        const archive = new SrArchive(openDisc());
        const thing = { force_glyph: 'gforce', stone_glyph: 'gstone', sound_glyph: 'gsound', water_glyph: 'gwater', fire_glyph: 'gfire', sunlight_glyph: 'gsnlght' };
        const rooms = SR_PLACES.flatMap(p => p.levels).map(level => ({ level, asks: learntIn(archive.level(level), HAS), things: readSrLevel(archive.level(level)).things.map(t => t.name.toLowerCase()) }));
        for (const { id, bit } of SR_GLYPHS) {
            const room = rooms.filter(r => r.things.includes(thing[id]));
            expect([id, room.map(r => placeOf(r.level)), room.map(r => r.asks)]).toEqual([id, [SR_LEARNT[id].at], [[bit]]]);
        }
    }, wholeDisc);

    it.runIf(DISC)('SR-23: what lies before a door is all that he can walk to without passing it', () => {
        const archive = new SrArchive(openDisc());
        const waysFrom = (level: string): string[] => readSrLevel(archive.level(level)).gates.map(g => g.to.toLowerCase());
        const reached = (place: string, start: string, door: string): string[] => {
            const seen = [start];
            for (const level of seen) for (const to of level === door ? [] : waysFrom(level)) if (placeOf(to) === place && !seen.includes(to)) seen.push(to);
            return seen.sort();
        };
        expect([...SR_FRONTS.sanctuary].sort()).toEqual(reached('sanctuary', 'pillars9', 'pillars8'));
        /* the round door is in cathy3, and what is behind it is reached through cathy4 */
        expect(readSrLevel(archive.level('cathy3')).things.some(t => t.name.toLowerCase() === 'srdoor')).toBe(true);
        expect([...SR_FRONTS.cathedral].sort()).toEqual(reached('cathedral', 'cathy64', 'cathy3').filter(l => l !== 'cathy4'));
    }, wholeDisc);

    it.runIf(DISC)('SR-23: the first souls are past the Underworld, where the step that asks for them is', () => {
        const archive = new SrArchive(openDisc());
        const hasSouls = (id: string): boolean => SR_PLACES.filter(p => p.id === id).flatMap(p => p.levels).some(l => readSrLevel(archive.level(l)).things.some(t => t.name.toLowerCase() === 'soul'));
        expect([hasSouls('underworld'), hasSouls('caves')]).toEqual([false, true]);
    }, wholeDisc);
});
