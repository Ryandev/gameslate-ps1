import { findCounterChecklist } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { readSotnLayoutEntities } from './layout.js';
import { MAX_UP_PLACES } from './max-up-places.js';
import { sotnPack } from './pack.js';
import { findSotnPickups, pickupId, SOTN_PICKUP_STAGES, sotnMaxUpEntries } from './pickups.js';

const LISTS = { life: sotnMaxUpEntries('life'), heart: sotnMaxUpEntries('heart') };
const entries = [...LISTS.life, ...LISTS.heart];

describe('SOTN-107: a Max-Up’s row says which room it’s in', () => {
    it.each(['life', 'heart'] as const)('no two rows of the %s list read alike within an area', kind => {
        const rows = LISTS[kind].map(e => `${e.locationId}: ${e.name}`);
        expect(rows.filter((r, i) => rows.indexOf(r) !== i)).toEqual([]);
    });

    it('every row opens to a sentence and to its pin, and no place is written for a Max-Up the game hasn’t', () => {
        expect(entries.filter(e => !e.where?.endsWith('.') || e.pinId !== e.id).map(e => e.id)).toEqual([]);
        expect(Object.keys(MAX_UP_PLACES).sort()).toEqual(entries.map(e => e.id).sort());
    });

    it('the Life card opens Life Max-Ups alone, the Heart card Heart alone', () => {
        const opened = (counter: string) => findCounterChecklist(sotnPack.catalogue, counter)?.entries?.map(e => e.id);
        expect(opened('lifeMaxUps')).toEqual(LISTS.life.map(e => e.id));
        expect(opened('heartMaxUps')).toEqual(LISTS.heart.map(e => e.id));
    });

    /* a row waits for its area alone, so it can't name whom the area still holds */
    it('names no boss', () => {
        const said = JSON.stringify(MAX_UP_PLACES);
        const names = (sotnPack.catalogue.missions ?? []).filter(m => m.id.startsWith('boss_')).flatMap(m => m.title.replace(/^Defeat (the )?/, '').split(/ and | & /));
        expect(names.length).toBeGreaterThan(15);
        expect(names.filter(n => said.includes(n))).toEqual([]);
    });

    it('gives away no secret way in: not the rings, nor what they open', () => {
        const said = JSON.stringify(MAX_UP_PLACES);
        expect(said).toContain('Under the Clock Room’s floor');
        expect(said).not.toMatch(/\b(rings?|lift|both on)\b/i);
    });

    describe.skipIf(!SOTN_ROM_PATH)('as the player’s disc places them', () => {
        const LYING_PICKUP = 0x0c;
        const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : undefined;
        const spots = new Map(
            (read ? findSotnPickups(read, id => `item ${id}`) : []).flatMap(p => {
                const stage = SOTN_PICKUP_STAGES.find(s => s.stageDir === p.stageDir);
                const [first] = p.places;
                if (!read || !stage || !first) return [];
                const isLying = readSotnLayoutEntities(read(`ST/${p.stageDir}/${p.stageDir}.BIN`), p.stageDir).some(
                    e => e.entityId === LYING_PICKUP && e.castleX === first.castleX && e.castleY === first.castleY,
                );
                return [[pickupId(stage, p.index), { ...first, isLying }] as const];
            }),
        );
        const at = (id: string) => {
            const spot = spots.get(id);
            if (!spot) throw new Error(`the disc places no ${id}`);
            return spot;
        };

        it('pairs called left and right, or upper and lower, lie so', () => {
            const rows = entries.map(e => ({ id: e.id, zone: e.locationId, name: e.name }));
            const turned = (from: string, to: string) =>
                rows.flatMap(r => {
                    const other = r.name.includes(from) && rows.find(o => o.zone === r.zone && o.name === r.name.replace(from, to));
                    return other ? [[r, other] as const] : [];
                });
            const sideways = [...turned('left', 'right'), ...turned('first', 'last')];
            const upright = turned('upper', 'lower');
            expect(sideways.length).toBeGreaterThanOrEqual(8);
            expect(upright).toHaveLength(2);
            expect(sideways.filter(([l, r]) => at(l.id).castleX >= at(r.id).castleX)).toEqual([]);
            expect(upright.filter(([u, l]) => at(u.id).castleY >= at(l.id).castleY)).toEqual([]);
        });

        /* the drops the game puts in a breakable: every one said, none said of one lying in the open */
        it('says what to break where the item is inside something', () => {
            const says = (id: string) => /\bIn a (pot|globe)\b|smash the tank|jugs and busts|glass container/.test(MAX_UP_PLACES[id]?.where ?? '');
            const inside = entries.filter(e => says(e.id)).map(e => e.id).sort();
            expect(inside).toEqual(entries.filter(e => !at(e.id).isLying).map(e => e.id).sort());
        });
    });
});
