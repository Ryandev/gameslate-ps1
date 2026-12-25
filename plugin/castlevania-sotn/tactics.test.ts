import { ActorNotesFileSchema, actorLabelToSlug } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_ENEMY_LIST_ENTRIES, SOTN_LIB_PATH } from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { enemyListKey, readSotnEnemyDefs, readSotnEnemyList, sotnActorNotes, type SotnEnemyDef } from './enemies.js';
import { SOTN_BOSS_IDS } from './enemy-areas.js';
import { SOTN_TACTICS, sotnTactic } from './tactics.js';

const def = (id: number, name: string): SotnEnemyDef => ({ id, name, facts: { hp: id } });

describe('SOTN-71, SOTN-76: how to fight each boss, and the enemies that give trouble', () => {
    it('has every boss of both castles', () => {
        for (const id of SOTN_BOSS_IDS) expect(sotnTactic(id), `enemy ${id}`).toBeDefined();
    });

    it('has each enemy once', () => {
        expect(new Set(SOTN_TACTICS.map(t => t.enemyId)).size).toBe(SOTN_TACTICS.length);
    });

    it.each(SOTN_TACTICS.map(t => [t.name, t.tip] as const))('%s: fits its card, with no number or element', (_name, tip) => {
        expect(ActorNotesFileSchema.safeParse({ actors: { a: { tip } } }).success).toBe(true);
        expect(tip).not.toMatch(/\d|\bHP\b|\bweak to\b|\bresist|\bimmune/i);
    });

    it('names nothing still ahead', () => {
        for (const t of SOTN_TACTICS)
            expect(t.tip, t.name).not.toMatch(/Shaft|possess|orb\b|Glasses|Vlad|Inverted|Reverse|second castle|ending|Maria/i);
    });

    it('offers what the player may not have yet only to those who have it', () => {
        for (const t of SOTN_TACTICS)
            for (const sentence of t.tip.split(/(?<=[.:]) /).filter(s => /\bMist\b|Mirror Cuirass/.test(s)))
                expect(sentence, t.name).toMatch(/\bif you have (it|Mist|the Mirror Cuirass)/i);
    });

    it('puts a boss’s tip on its own list entry, and on its name’s card only when the list has that name once', () => {
        const [slogra, werewolf] = [243, 206];
        const other = 389; /* the second castle's Werewolf */
        const defs = [def(slogra, 'Slogra'), def(werewolf, 'Werewolf'), def(other, 'Werewolf'), def(64, 'Bat')];
        const list = [slogra, werewolf, other, ...Array.from({ length: SOTN_ENEMY_LIST_ENTRIES - 3 }, () => 64)];
        const { actors } = sotnActorNotes(defs, list, list.map(() => ({ area: ['cave'] })));
        expect(actors[enemyListKey(0)]?.tip).toBe(sotnTactic(slogra));
        expect(actors[enemyListKey(1)]?.tip).toBe(sotnTactic(werewolf));
        expect(actors[actorLabelToSlug('Slogra')]?.tip).toBe(sotnTactic(slogra));
        expect(sotnTactic(slogra)).toBeDefined();
        expect(sotnTactic(werewolf)).toBeDefined();
        /* the other Werewolf, and the card both share, say nothing */
        expect(actors[enemyListKey(2)]?.hp).toBe(other);
        expect(actors[enemyListKey(2)]?.tip).toBeUndefined();
        expect(actors[actorLabelToSlug('Werewolf')]?.tip).toBeUndefined();
    });

    const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : null;
    it.skipIf(!read)('names each by the player’s disc, and each is in its Enemy List', () => {
        if (!read) throw new Error('no disc');
        const names = new Map(readSotnEnemyDefs(read('DRA.BIN')).map(d => [d.id, d.name]));
        const list = readSotnEnemyList(read(SOTN_LIB_PATH));
        for (const t of SOTN_TACTICS) {
            expect(names.get(t.enemyId)).toBe(t.name);
            expect(list, t.name).toContain(t.enemyId);
        }
    });
});
