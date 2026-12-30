import { ActorNotesFileSchema, actorLabelToSlug, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_ENEMY_LIST_ENTRIES, SOTN_LIB_PATH } from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { enemyListKey, readSotnEnemyDefs, readSotnEnemyList, sotnActorNotes, type SotnEnemyDef } from './enemies.js';
import { SOTN_BOSS_IDS } from './enemy-areas.js';
import { SOTN_RELICS } from './items.js';
import { SOTN_ENEMY_TIPS } from './enemy-tips.js';
import { SOTN_TACTICS, sotnTactic } from './tactics.js';

/* what a phone's card shows without a scroll; the longest is 94 */
const MAX_LINE = 95;

/** the second castle, who is behind the first, and what Alucard may not be able to turn into yet */
const HELD_BACK = /\b(castle|Shaft|Dracula|Death|Librarian|throne|bat form|wolf form|Mist|spell|relic)\b/i;

/** a tip that tells the player to attack with `element`: "cut it", "burn it", "with fire" */
const VERBS: Readonly<Record<string, string>> = { Cut: 'cut|slice|slash at', Fire: 'burn|set fire', Ice: 'freeze', Hit: 'punch|kick it|blunt' };
const advises = (element: string): RegExp => {
    const verbs = VERBS[element];
    return new RegExp(`\\b(?:(?:with|use) (?:\\w+ )?${element}${verbs ? `|${verbs}` : ''})\\b`, 'i');
};

const def = (id: number, name: string): SotnEnemyDef => ({ id, name, facts: { hp: id }, pieces: [] });

describe('SOTN-71, SOTN-76: how to fight each boss, and the enemies that give trouble', () => {
    it('has every boss of both castles', () => {
        for (const id of SOTN_BOSS_IDS) expect(sotnTactic(id), `enemy ${id}`).toBeDefined();
    });

    it('has each enemy once', () => {
        expect(new Set(SOTN_TACTICS.map(t => t.enemyId)).size).toBe(SOTN_TACTICS.length);
    });

    it('SOTN-147: has as many as the Enemy List has entries', () => {
        expect(SOTN_TACTICS).toHaveLength(SOTN_ENEMY_LIST_ENTRIES);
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
        /* the other Werewolf says its own; the card both share can't say which, so it says nothing */
        expect(actors[enemyListKey(2)]?.hp).toBe(other);
        expect(sotnTactic(other)).toBeDefined();
        expect(sotnTactic(other)).not.toBe(sotnTactic(werewolf));
        expect(actors[enemyListKey(2)]?.tip).toBe(sotnTactic(other));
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

    it('SOTN-147: says something different of each enemy', () => {
        const words = SOTN_TACTICS.map(t => t.tip.toLowerCase().replace(/[^a-z ]/g, ''));
        expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([]);
        expect(SOTN_ENEMY_TIPS.filter(t => t.tip.length > MAX_LINE).map(t => t.name)).toEqual([]);
    });

    it('SOTN-147: a one-line tip names no other enemy, form, relic or place', () => {
        const names = new Set([...SOTN_TACTICS.map(t => t.name), ...SOTN_RELICS.map(r => r.label)].map(n => n.toLowerCase()));
        /* words of ours that are also a name */
        for (const word of ['skull', 'blade', 'hammer', 'spellbook']) names.delete(word);
        for (const t of SOTN_ENEMY_TIPS) {
            expect(t.tip, t.name).not.toMatch(HELD_BACK);
            const said = t.tip.toLowerCase();
            for (const name of names) expect(new RegExp(`\\b${name.replace(/[^a-z0-9 ]/g, '.')}\\b`).test(said), `${t.name}: ${name}`).toBe(false);
        }
    });

    it.skipIf(!read)('SOTN-147: every enemy of the player’s own Enemy List has a tip, and none goes against its card', () => {
        guardNotNull(read, 'no disc');
        const defs = new Map(readSotnEnemyDefs(read('DRA.BIN')).map(d => [d.id, d]));
        const list = readSotnEnemyList(read(SOTN_LIB_PATH));
        expect(list.filter(id => sotnTactic(id) === undefined)).toEqual([]);
        expect(SOTN_TACTICS.length).toBe(new Set(list).size);
        for (const { enemyId, name, tip } of SOTN_ENEMY_TIPS) {
            const facts = defs.get(enemyId)?.facts;
            expect(facts, name).toBeDefined();
            const useless = [facts?.resists, facts?.immuneTo, facts?.absorbs].flatMap(words => words ?? []);
            for (const element of useless) expect(tip, `${name}, ${element}`).not.toMatch(advises(element));
        }
    });
});
