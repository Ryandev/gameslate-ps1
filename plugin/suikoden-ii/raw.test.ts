import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { SUIKODEN2_FIELD, SUIKODEN2_JOINED, SUIKODEN2_MODE, SUIKODEN2_RAM, SUIKODEN2_SAVE, SUIKODEN2_VIEW } from './addresses.js';
import { BEHIND, FIELD, FIGHT, FOUGHT_WITH, HERO, LEFT, MEMBER, PEOPLE, seedSuikoden2Console, VIEW } from './console.fixtures.js';
import { readSuikoden2Raw } from './raw.js';

type Console = ReturnType<typeof seedSuikoden2Console>;
const read = (psx: Console) => {
    const raw = readSuikoden2Raw(psx.memory);
    if (raw === null || raw === 'title') throw new Error(`the console read as ${raw}`);
    return raw;
};
const without = (change: (psx: Console) => void) => {
    const psx = seedSuikoden2Console();
    change(psx);
    return readSuikoden2Raw(psx.memory);
};

describe('SUIKO2-07: one sample of the running game is whole, or there is none', () => {
    it('reads the place, the hero in it and which way he looks, the party, the money and the time', () => {
        expect(read(seedSuikoden2Console())).toMatchObject({
            mode: 1, zone: 4, area: 1, screen: 1, hero: { x: 40, y: 22, facingDeg: 90 }, potch: 123_456, seconds: 2 * 3600 + 3 * 60 + 4, isFighting: false, behind: [BEHIND],
            party: [{ who: HERO, level: 11, hp: 301, maxHp: 401, weapon: 4 }, null, { who: MEMBER, level: 32, hp: 322, maxHp: 422, weapon: 25 }, null, null, null],
        });
    });

    it('reads what the scripts ask: who joined by their own number, the towns, the marks and what is carried', () => {
        const raw = read(seedSuikoden2Console());
        expect(raw).toMatchObject({ castle: 2, escapes: 7, bag: [{ kind: 1, item: 75, count: 2 }] });
        expect([raw.joined[0], raw.joined[HERO], raw.joined[LEFT]]).toEqual([0, SUIKODEN2_JOINED.here, SUIKODEN2_JOINED.left]);
        expect([raw.liking[39], raw.kinds[MEMBER], raw.towns[0x10], raw.marks[94], raw.taken[10]]).toEqual([-2, 4, 0x80, 5, 9]);
    });

    it('has the health of a fight while it goes on, and the place as it was', () => {
        const raw = read(seedSuikoden2Console(SUIKODEN2_MODE.fight));
        expect(raw).toMatchObject({ isFighting: true, hero: { x: 40, y: 22 } });
        expect(raw.party.map(m => m?.hp)).toEqual([FOUGHT_WITH.hero, undefined, FOUGHT_WITH.member, undefined, undefined, undefined]);
    });

    it('is the title while that runs, and has no spot for the hero while a place isn’t walked, nor before anybody stands there', () => {
        expect(readSuikoden2Raw(seedSuikoden2Console(SUIKODEN2_MODE.title).memory)).toBe('title');
        expect(read(seedSuikoden2Console(4))).toMatchObject({ mode: 4, hero: null });
        expect(without(psx => psx.writeU32(VIEW + SUIKODEN2_VIEW.people, 0))).toMatchObject({ hero: null });
        expect(without(psx => psx.writeU32(FIELD + SUIKODEN2_FIELD.view, 0))).toMatchObject({ hero: null });
    });

    it('is nothing before the program has set itself up, or with a party that can’t be one', () => {
        expect(without(psx => psx.writeU32(SUIKODEN2_RAM.root, 0))).toBeNull();
        expect(without(psx => psx.writeU32(SUIKODEN2_RAM.field, 0))).toBeNull();
        /* somebody without a level, somebody there is no record for, and nobody at all */
        expect(without(psx => psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party + 1, 1, 5))).toBeNull();
        expect(without(psx => psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party + 1, 1, 200))).toBeNull();
        expect(without(psx => psx.writeBytes(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.party, new Uint8Array(6)))).toBeNull();
    });

    it.each([['a place', SUIKODEN2_MODE.field, [VIEW, PEOPLE]], ['a fight', SUIKODEN2_MODE.fight, [VIEW, PEOPLE, FIGHT + 0x354, SUIKODEN2_RAM.fight]]] as const)('is nothing when any read of it fails, in %s', (_, mode, more) => {
        const { reads, survivors } = readsThatDontAbort(seedSuikoden2Console(mode).memory, readSuikoden2Raw);
        expect(reads).toEqual(expect.arrayContaining([SUIKODEN2_RAM.mode, SUIKODEN2_SAVE.from, FIELD, ...more]));
        expect(survivors).toEqual([]);
    });
});
