import { describe, expect, it } from 'vitest';
import { XG_GEARS, XG_HEROES, XG_KEY_ITEMS, XG_NO_SOURCE_WHERE, XG_RARE_EQUIP } from './items.js';
import { xenogearsPack } from './pack.js';

const cat = xenogearsPack.catalogue;
const itemIcon = (id: string) => cat.items.find(i => i.id === id)?.icon;
const setIcon = (id: string) => cat.collectibles?.find(s => s.id === id)?.icon;
const counterIcon = (id: string) => cat.counters.find(c => c.id === id)?.icon;

/* the menu pictures the asset code builds that are no item's own: portraits, the menu's two
 * equipment badges, the Zohar emblem and the field compass */
const portraits = new Set(XG_HEROES.map(h => itemIcon(h.id)));
const STAND_INS = ['icon_equip_badge_a', 'icon_equip_badge_b', 'icon_zohar_emblem', 'icon_compass_ring'];

/* where lines that hedged between places or said nothing checkable, dropped for want of a source */
const HEDGES = / \/ |\/|\bor\b|\b[Rr]are\b|[Ll]ate-game|trophy|keepsake/;

describe('Xenogears pictures and facts', () => {
    it("PICS-01: no Gear shows its pilot's portrait: a Gear with no picture of its own shows none", () => {
        expect(portraits.size).toBeGreaterThan(5);
        for (const g of XG_GEARS) expect(itemIcon(g.id), g.id).toBeUndefined();
    });

    it('PICS-01: no key item, accessory or Gear part shows a menu emblem in place of its own picture', () => {
        for (const spec of [...XG_KEY_ITEMS, ...XG_RARE_EQUIP]) {
            const icon = itemIcon(spec.id);
            expect(icon === undefined || !STAND_INS.includes(icon), spec.id).toBe(true);
            expect(icon, spec.id).toBeUndefined();
        }
    });

    it('PICS-01: the Gears and Key Items sets and counters share no picture', () => {
        const gears = [setIcon('gears'), counterIcon('gearsUnlocked')];
        const keys = [setIcon('key_items'), counterIcon('keyItemsHeld')];
        for (const icon of keys) if (icon !== undefined) expect(gears).not.toContain(icon);
        for (const k of XG_KEY_ITEMS) {
            const icon = itemIcon(k.id);
            if (icon !== undefined) expect(gears).not.toContain(icon);
        }
    });

    it('FACTS-05: no Where line hedges between places or says nothing checkable', () => {
        const wheres = [
            ...(cat.collectibles ?? []).flatMap(s => (s.entries ?? []).map(e => e.where)),
            ...(cat.itemGuide ?? []).map(g => g.where),
            ...cat.items.map(i => i.source),
        ].filter((w): w is string => w !== undefined);
        expect(wheres.length).toBeGreaterThan(20);
        expect(wheres.filter(w => HEDGES.test(w))).toEqual([]);
    });

    it('FACTS-05: exactly the rows no source places have no Where, in their rows and details alike', () => {
        const rows = (cat.collectibles ?? []).flatMap(set => set.entries ?? []);
        const unplaced = rows.filter(e => e.where === undefined).map(e => e.id).sort();
        expect(unplaced).toEqual(Object.keys(XG_NO_SOURCE_WHERE).sort());
        for (const id of unplaced) {
            const row = rows.find(e => e.id === id);
            expect(row && 'where' in row, id).toBe(false);
            const guide = cat.itemGuide?.find(g => g.item === id);
            expect(guide, id).toBeDefined();
            expect(guide && 'where' in guide, id).toBe(false);
        }
    });

    it("FACTS-04: a hero's details are titled by the name alone, the Gear on its own line", () => {
        const heroes = cat.itemGuide?.filter(g => XG_HEROES.some(h => h.id === g.id)) ?? [];
        expect(heroes).toHaveLength(XG_HEROES.length);
        for (const g of heroes) {
            const hero = XG_HEROES.find(h => h.id === g.id);
            expect(g.title).toBe(hero?.label);
            expect(g.rows).toEqual([{ label: 'Gear', detail: hero?.defaultGear }]);
        }
    });

    it('the top row spells its labels out: Deathblows and Gold, not "DBs" and "G"', () => {
        const labels = (cat.counterRow ?? []).map(c => ('label' in c ? c.label : undefined));
        expect(labels).toContain('Deathblows');
        expect(labels).toContain('Gold');
        expect(labels).not.toContain('DBs');
        expect(labels).not.toContain('G');
    });
});
