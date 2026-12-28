import type { GameState } from '@gameslate/sdk';
import { evaluate } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { XG_CHESTS_SET, XG_CHEST_FLAGS_START, XG_RAM } from './addresses.js';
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

/* what a loaded save says of itself: its scenario value, its bag, and its field variables' bits */
function save(progress: number, held: string[] = [], bits: ReadonlyArray<readonly [number, number]> = []): GameState {
    const flags = Array.from({ length: XG_RAM.fieldVarsBytes - XG_CHEST_FLAGS_START }, () => 0);
    for (const [byte, mask] of bits) flags[byte - XG_CHEST_FLAGS_START] = (flags[byte - XG_CHEST_FLAGS_START] ?? 0) | mask;
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'shevat',
        position: null,
        inventory: held,
        objectives: {},
        flags: {},
        counters: { storyProgress: progress },
        flagSets: { [XG_CHESTS_SET]: flags },
    };
}

describe('XG-25: a side quest ticks by what the save keeps of it, and stays ticked', () => {
    const BADGES = ['key_rps_badge', 'key_hs_badge', 'key_tag_badge'];
    const quest = (id: string, state: GameState) => {
        const found = cat.missions.find(m => m.id === id);
        if (!found) throw new Error(`no quest ${id}`);
        return evaluate(found.done, state);
    };

    /* the bits as the shared saves have them, before and after */
    it.each<[string, string, GameState, string]>([
        ['three badges held, not yet traded', 'sq_children_badges', save(169, BADGES), 'unmet'],
        ['the badges traded away', 'sq_children_badges', save(187, [], [[712, 4]]), 'met'],
        ['the three rocks in the bag', 'sq_shevat_stepping_stones', save(178, ['key_dawn_rock', 'key_dusk_rock', 'key_dark_rock'], [[716, 7]]), 'unmet'],
        ['the hidden room emptied, the rocks gone', 'sq_shevat_stepping_stones', save(178, [], [[716, 7], [717, 4]]), 'met'],
        ['the Dark Rock fished out in Shevat', 'sq_duneman_isle', save(178, ['key_dark_rock'], [[716, 4]]), 'unmet'],
        ['a doll won in Nortune', 'sq_duneman_isle', save(249, ['acc_bart_jr_doll']), 'unmet'],
        ['the sword alone', 'sq_duneman_isle', save(340, [], [[384, 4]]), 'unmet'],
        ['the sword and both chests', 'sq_duneman_isle', save(340, [], [[384, 4], [385, 3]]), 'met'],
    ])('%s', (_what, id, state, done) => {
        expect(quest(id, state)).toBe(done);
    });

    it('says it can’t tell when the save’s bits aren’t read', () => {
        const { flagSets: _none, ...unread } = save(187);
        for (const id of ['sq_children_badges', 'sq_shevat_stepping_stones', 'sq_duneman_isle'])
            expect(quest(id, unread), id).toBe('unknown');
    });
});

describe('XG-26: Next is where the save has got to', () => {
    const steps = cat.walkthrough?.chapters.flatMap(c => c.steps) ?? [];

    /* the shared saves' scenario values, each with the place its own chapter is in */
    it.each<[number, string, string]>([
        [7, 'step_lahan_rps_citan', 'lahan-village'],
        [52, 'step_blackmoon_dazil_bart', 'stalactite-cave'],
        [64, 'step_bledavik_nisan_border', 'bledavik-aveh'],
        [81, 'step_nisan_ether_doubler', 'nisan-sanctuary'],
        [96, 'step_kislev_border', 'kislev-border'],
        [111, 'step_nortune_sewers_redrum', 'nortune-sewers'],
        [114, 'step_battling_arena', 'nortune-kislev'],
        [135, 'step_gear_dock_goliath', 'gear-dock-goliath'],
        [149, 'step_thames_reaper_ship', 'thames-aquvy'],
        [155, 'step_orphanage_reaper_ship', 'ethos-orphanage'],
        [158, 'step_ethos_hq', 'ethos-hq'],
        [166, 'step_zeboim_babel_tower', 'zeboim-dig-site'],
        [169, 'step_babel_tower', 'babel-tower'],
        [179, 'step_shevat_defense_stones', 'shevat'],
        [189, 'step_three_solaris_gates', 'ft-jasper'],
        [202, 'step_second_gate', 'babel-tower'],
        [205, 'step_third_gate', 'sargasso-gate-caves'],
        [210, 'step_solaris_krelian_lab', 'solaris-etrenank'],
        [234, 'step_soylent_laboratory', 'soylent-krelian-lab'],
        [249, 'step_weltall2_anima_dungeons', 'tauras-house-mahanon'],
        [263, 'step_anima_dungeon_1', 'anima-dungeon-1'],
        [281, 'step_anima_dungeon_2', 'anima-dungeon-2'],
        [288, 'step_mahanon_golgoda', 'tauras-house-mahanon'],
        [350, 'step_sidequests_and_deus', 'deus'],
    ])('at scenario value %i', (progress, id, place) => {
        const next = steps.find(s => s.done && evaluate(s.done, save(progress)) !== 'met');
        expect([next?.id, next?.locationId]).toEqual([id, place]);
    });
});
