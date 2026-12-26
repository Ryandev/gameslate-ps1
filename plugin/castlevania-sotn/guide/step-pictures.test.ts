import { describe, expect, it } from 'vitest';
import { SOTN_LIB_PATH } from '../addresses.js';
import { findBossPinId, SOTN_BOSSES } from '../bosses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from '../disc.fixtures.js';
import { readSotnEnemyDefs, readSotnEnemyList, sotnEnemyPictureIds } from '../enemies.js';
import { SOTN_MILESTONES } from '../items.js';
import { sotnPack } from '../pack.js';
import { SOTN_PORTRAITS } from '../portraits.js';
import { CLEAR_TIME_PICTURES, CLEAR_TIMES_WITHOUT_PICTURE, STEP_PICTURES, STEPS_WITHOUT_PICTURE } from './step-pictures.js';
import { walkthrough } from './walkthrough.js';

const steps = walkthrough.chapters.flatMap(c => c.steps);
/* the Clear times list the main ones (`bossClearTimes`) */
const clearTimes = SOTN_MILESTONES.filter(m => m.group === 'main');
/* the throne room, the four optional arenas and the last fight: their steps keep quiet about who it is */
const KEPT_BACK = [14, 8, 11, 18, 21, 28];

/** The game's record of the win that a step or a clear time is of. */
const stepEvent = (id: string) => {
    const pinId = steps.find(s => s.id === id)?.pinId;
    return SOTN_BOSSES.find(b => findBossPinId(b.eventIndex) === pinId)?.eventIndex;
};
const clearEvent = (id: string) => clearTimes.find(m => m.id === id)?.eventIndex;

describe.each([
    { what: 'step', ids: steps.map(s => s.id), pictures: STEP_PICTURES, without: STEPS_WITHOUT_PICTURE, eventOf: stepEvent },
    { what: 'clear time', ids: clearTimes.map(m => m.id), pictures: CLEAR_TIME_PICTURES, without: CLEAR_TIMES_WITHOUT_PICTURE, eventOf: clearEvent },
])('core #731: who or what each $what shows', ({ ids, pictures, without, eventOf }) => {
    it('has every one once: with its pictures, or with why it has none', () => {
        expect([...Object.keys(pictures), ...Object.keys(without)].sort()).toEqual([...ids].sort());
    });

    it('shows one or two, each item one the pack has an icon for, each icon a portrait it builds', () => {
        const icons = new Map(sotnPack.catalogue.items.map(i => [i.id, i.icon]));
        const portraits = Object.keys(SOTN_PORTRAITS).map(person => `sotn_portrait_${person}`);
        for (const [id, shown] of Object.entries(pictures)) {
            expect([1, 2], id).toContain(shown.length);
            for (const s of shown) {
                if ('item' in s) expect(icons.get(s.item), `${id}: ${s.item}`).toBeTruthy();
                if ('icon' in s) expect(portraits, id).toContain(s.icon);
            }
        }
    });

    it('shows nobody for a fight that is kept back', () => {
        const kept = ids.filter(id => KEPT_BACK.includes(eventOf(id) ?? -1));
        expect(kept.length).toBeGreaterThan(1);
        expect(kept.filter(id => id in pictures)).toEqual([]);
    });

    it.skipIf(!SOTN_ROM_PATH)('from the retail disc: each actor has a picture, and a fight’s are of who is fought there', () => {
        const read = openSotnDiscFiles(SOTN_ROM_PATH ?? '');
        const [defs, list] = [readSotnEnemyDefs(read('DRA.BIN')), readSotnEnemyList(read(SOTN_LIB_PATH))];
        const enemyOf = new Map(sotnEnemyPictureIds(defs, list).map((picture, i) => [picture, list[i]]));
        for (const [id, shown] of Object.entries(pictures)) {
            const fought = SOTN_BOSSES.find(b => b.eventIndex === eventOf(id))?.fought.map(f => f.enemyId);
            for (const s of shown) {
                if (!('actor' in s)) continue;
                expect(enemyOf.has(s.actor), `${id}: ${s.actor}`).toBe(true);
                if (fought) expect(fought, `${id}: ${s.actor}`).toContain(enemyOf.get(s.actor));
            }
        }
    }, 60_000);
});
