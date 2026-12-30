import type { GameState } from '@mabelguide/sdk';
import { createEvaluationContext, evaluate, findCounterChecklist, getReferenceEntryStatus } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { XG_CHESTS_SET, XG_CHEST_FLAGS_START, XG_RAM } from './addresses.js';
import { XG_CHAPTER_MISSIONS, XG_GEARS, XG_HEROES, XG_KEY_ITEMS, XG_NO_SOURCE_WHERE, XG_RARE_EQUIP } from './items.js';
import { XG_ONCE_HAD } from './key-marks.js';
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
    it("PICS-01: no Gear shows its pilot's portrait: each has a picture of its own", () => {
        expect(portraits.size).toBeGreaterThan(5);
        for (const g of XG_GEARS) expect(portraits.has(itemIcon(g.id)), g.id).toBe(false);
        expect(new Set(XG_GEARS.map(g => itemIcon(g.id))).size).toBe(XG_GEARS.length);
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

    it('no side quest ticks by what the bag holds', () => {
        const side = cat.missions.filter(m => m.group === 'side');
        expect(side.length).toBeGreaterThan(0);
        expect(side.filter(m => JSON.stringify(m.done).includes('"has"')).map(m => m.id)).toEqual([]);
    });

    it('says it can’t tell when the save’s bits aren’t read', () => {
        const { flagSets: _none, ...unread } = save(187);
        for (const id of ['sq_children_badges', 'sq_shevat_stepping_stones', 'sq_duneman_isle'])
            expect(quest(id, unread), id).toBe('unknown');
    });
});

describe('XG-26: Next is where the save has got to', () => {
    const steps = cat.walkthrough?.chapters.flatMap(c => c.steps) ?? [];

    it('XG-36: the way back to the Thames shows once the party is out of the Ethos H.Q., so it asks for the sail alone', () => {
        const back = steps.find(s => s.id === 'step_back_to_thames');
        expect(back?.text).toMatch(/^Sail back to the Thames/);
        expect(back?.text).not.toContain('Ethos');
    });

    /* the shared saves' scenario values, each with the place its own chapter is in */
    it.each<[number, string, string]>([
        [7, 'step_lahan_rps_citan', 'lahan-village'],
        [52, 'step_stalactite_cave', 'stalactite-cave'],
        [64, 'step_bledavik_nisan_border', 'bledavik-aveh'],
        [81, 'step_nisan_ether_doubler', 'nisan-sanctuary'],
        [96, 'step_kislev_border', 'kislev-border'],
        [122, 'step_gear_dock_plan', 'nortune-kislev'],
        [123, 'step_gear_dock_goliath', 'gear-dock-goliath'],
        [160, 'step_back_to_thames', 'thames-aquvy'],
        [188, 'step_nisan_guards', 'nisan-sanctuary'],
        [204, 'step_third_gate_way', 'thames-aquvy'],
        [111, 'step_nortune_sewers_redrum', 'nortune-sewers'],
        [114, 'step_battling_arena', 'nortune-kislev'],
        [135, 'step_goliath_factory', 'gear-dock-goliath'],
        [149, 'step_sail_ethos_hq', 'ethos-hq'],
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

    /* the chapters whose place Next doesn't name, each with why; one no longer needed fails */
    const ELSEWHERE: Readonly<Record<number, readonly [string, string]>> = {
        1: ['lahan-village', '8 is set in Alice’s room: the badge can still be won before the path up'],
        3: ['lahan-village', 'Mountain Path is the way down to the village Next names'],
        27: ['gear-dock-goliath', 'one value, set aboard ship in the scenes that end the escape'],
        65: ['snowfield-hideout', 'scenes in a mind; the rooms walked before and after are the Snowfield’s'],
    };

    /* chapters with two jobs in two places: up to what story value the other place, and why (XG-36) */
    const SPLIT: ReadonlyArray<{ from: number; before: number; place: string; why: string }> = [
        { from: 120, before: 123, place: 'nortune-kislev', why: 'the raid is planned in D-Block, whose rooms set 123' },
        { from: 160, before: 165, place: 'thames-aquvy', why: 'the H.Q. sets 160 as it ends, and the Thames 165' },
        { from: 187, before: 189, place: 'nisan-sanctuary', why: 'the town under guard sets 189' },
        { from: 204, before: 205, place: 'thames-aquvy', why: 'the Captain sets 205 as he tells the way' },
    ];

    it('names the chapter’s own place at every scenario value of the story', () => {
        const wrong: string[] = [];
        const used = new Set<number>();
        for (const ch of XG_CHAPTER_MISSIONS)
            for (let progress = ch.startProgress; progress < ch.doneAtProgress; progress++) {
                const next = steps.find(s => s.done && evaluate(s.done, save(progress)) !== 'met');
                const split = SPLIT.find(s => progress >= s.from && progress < s.before);
                const place = split?.place ?? ELSEWHERE[ch.index]?.[0] ?? ch.locationId;
                if (place !== ch.locationId && !split) used.add(ch.index);
                if (next?.locationId !== place) wrong.push(`${progress}: ${next?.id} in ${next?.locationId}, chapter ${ch.index} in ${place}`);
            }
        expect(wrong).toEqual([]);
        expect([...used]).toEqual(Object.keys(ELSEWHERE).map(Number));
    });

    it('sends you to the gates in the order the game destroys them, and only the second by the cannon', () => {
        const at = (progress: number) => steps.find(s => s.done && evaluate(s.done, save(progress)) !== 'met');
        expect([198, 200, 201, 203, 205].map(p => at(p)?.id)).toEqual(['step_first_gate', 'step_first_gate', 'step_second_gate', 'step_second_gate', 'step_third_gate']);
        expect(steps.filter(s => /cannon/.test(s.text ?? '')).map(s => s.id)).toEqual(['step_second_gate']);
    });

    it('names neither Taura’s house nor the new Gear before the story gets there', () => {
        const chapters = cat.walkthrough?.chapters ?? [];
        for (let progress = 241; progress < 249; progress++) {
            const chapter = chapters.find(c => c.steps.some(s => s.done && evaluate(s.done, save(progress)) !== 'met'));
            const next = chapter?.steps.find(s => s.done && evaluate(s.done, save(progress)) !== 'met');
            expect([chapter?.title, next?.title, next?.text].join(' '), `${progress}`).not.toMatch(/undefined|Taura|Weltall-2/);
        }
    });

    it('says who in Lahan gives the Mermaid Tear', () => {
        expect(steps.find(s => /Mermaid Tear/.test(s.text ?? ''))?.text).toMatch(/drunk man in the village gives you the Mermaid Tear/);
    });
});

describe('XG-37: a key item once had stays ticked', () => {
    const ticks = (id: string, state: GameState) => {
        const row = cat.collectibles.find(s => s.id === 'key_items')?.entries?.find(e => e.id === id);
        const card = cat.itemGuide?.find(g => g.id === id);
        if (!row?.collectedBy || !card) throw new Error(`no row or card for ${id}`);
        const inRef = getReferenceEntryStatus(card, state, createEvaluationContext(cat, state));
        return [evaluate(row.collectedBy, state), inRef];
    };
    const [TICKED, NOT_TICKED] = [['met', 'done'], ['unmet', 'not_done']];

    /* each with the save as it stands once the thing is gone from the bag */
    it.each<[string, string, GameState]>([
        ['traded in Shevat', 'key_rps_badge', save(187, [], [[719, 128], [712, 4]])],
        ['traded in Shevat', 'key_hs_badge', save(187, [], [[190, 5], [712, 4]])],
        ['cooked for dinner', 'key_bird_egg', save(12, [], [[448, 1 | 32]])],
        ['given for Book 3', 'key_bell_amulet', save(170, [], [[513, 32]])],
        ['put on the shelf', 'key_book_1', save(170, [], [[452, 4 | 1]])],
        ['made into a ring', 'key_mermaid_tear', save(320, [], [[705, 8]])],
        ['lost in the fountain, the one from Lahan', 'key_spider_web', save(178, [], [[706, 8]])],
        ['lost in the fountain after the rock came up', 'key_spider_web', save(178, [], [[716, 4]])],
        ['sold, from the last of its chests', 'key_gold_nugget', save(232, [], [[546, 128]])],
        ['the story past it', 'key_army_cardkey', save(222)],
        ['the story past it', 'key_merkava_map', save(350)],
    ])('%s: %s', (_what, id, state) => {
        expect(ticks(id, state)).toEqual(TICKED);
    });

    it('while carried each is ticked, and in a new game none is', () => {
        for (const { id } of XG_KEY_ITEMS) {
            expect(ticks(id, save(0, [id])), id).toEqual(TICKED);
            expect(ticks(id, save(0)), id).toEqual(NOT_TICKED);
        }
    });

    it('the boy found four times has not given his badge yet, and a story one step short is no proof', () => {
        expect(ticks('key_hs_badge', save(61, [], [[190, 4]]))).toEqual(NOT_TICKED);
        expect(ticks('key_hs_badge', save(61, [], [[190, 1]]))).toEqual(NOT_TICKED);
        expect(ticks('key_army_cardkey', save(221))).toEqual(NOT_TICKED);
        expect(ticks('key_merkava_map', save(349))).toEqual(NOT_TICKED);
    });

    it('having asked to buy a web in Shevat is no proof of one: that bit is set without the money too', () => {
        expect(ticks('key_spider_web', save(178, [], [[717, 32]]))).toEqual(NOT_TICKED);
    });

    it('two leave no mark, so they tick only while carried', () => {
        expect(XG_KEY_ITEMS.filter(k => XG_ONCE_HAD[k.id] === undefined).map(k => k.id)).toEqual(['key_spider', 'key_dog_food']);
    });

    it('the list counts what is ticked, and the count of what is carried still opens it', () => {
        const set = cat.collectibles.find(s => s.id === 'key_items');
        expect(set && 'counter' in set).toBe(false);
        expect(findCounterChecklist(cat, 'keyItemsHeld')?.id).toBe('key_items');
        /* what is carried goes down again, so it is out of no total */
        expect(cat.counters.find(c => c.id === 'keyItemsHeld')?.max).toBeUndefined();
    });
});
