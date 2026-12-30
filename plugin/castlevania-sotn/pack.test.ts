import { createEvaluationContext, evaluate, findCounterChecklist, getMissionReach, isMissionAvailable, progressCountProblems, readCounterView, type GameState } from '@mabelguide/sdk';
import { playAsNext } from '@mabelguide/sdk/testing';
import { describe, expect, it } from 'vitest';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SOTN_RICHTER_ELIMINATED_EVENTS } from './addresses.js';
import { findBossPinId, findBossTips } from './bosses.js';
import { SOTN_MILESTONES, SOTN_RELICS, SOTN_SPELLS, SOTN_SUBWEAPONS } from './items.js';
import { sotnPack } from './pack.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { sotnLocationName } from './places.js';
import { SOTN_SWITCHES } from './switches.js';

const ARROWS = /[↑↓←→↖↗↘↙]/;
const guide = (id: string) => sotnPack.catalogue.itemGuide?.find(g => g.id === id);

describe('Castlevania: Symphony of the Night pack', () => {
    describe('SOTN-98: a pin the game marks done says so in the word for what it is', () => {
        const categories = sotnPack.catalogue.pinCategories ?? [];
        const words = [
            [PIN_CATEGORIES.relics, 'Collected'],
            [PIN_CATEGORIES.maxUps, 'Collected'],
            [PIN_CATEGORIES.items, 'Collected'],
            [PIN_CATEGORIES.bosses, 'Beaten'],
            [PIN_CATEGORIES.switches, 'Activated'],
            [PIN_CATEGORIES.gates, 'Opened'],
            [PIN_CATEGORIES.hiddenWays, 'Opened'],
            /* the game marks none of these done: a room or a way to go stays one */
            [PIN_CATEGORIES.saves, undefined],
            [PIN_CATEGORIES.warps, undefined],
            [PIN_CATEGORIES.exits, undefined],
            [PIN_CATEGORIES.elevators, undefined],
            [PIN_CATEGORIES.unexplored, undefined],
        ] as const;
        it.each(words)('%s: %s', (id, word) => {
            const category = categories.find(c => c.id === id);
            expect(category).toBeDefined();
            expect(category?.doneWord).toBe(word);
        });
        it('has a row for every category, and no elevator is ever marked done', () => {
            expect(words.map(([id]) => id).sort()).toEqual(categories.map(c => c.id).sort());
            expect(SOTN_SWITCHES.filter(s => s.kind === 'elevator' && s.doneBy !== undefined)).toEqual([]);
        });
    });

    it.each([
        [42_000, '42s'],
        [511_983, '8m 31s'],
        [8_698_000, '2h 24m 58s'],
    ])('SOTN-153: Play Time of %i ms reads %s', (playtimeMs, text) => {
        const counter = sotnPack.catalogue.counters?.find(c => c.id === 'playtimeMs');
        if (!counter) throw new Error('no Play Time');
        const state: GameState = { phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'castle-entrance', position: null, inventory: [], objectives: {}, flags: {}, counters: { playtimeMs } };
        expect(readCounterView(counter, state)).toMatchObject({ kind: 'shown', view: { text } });
    });

    it('FACTS-03: a mission is titled by the boss or the event, its zone in its location', () => {
        const missions = sotnPack.catalogue.missions;
        expect(missions).toHaveLength(SOTN_MILESTONES.length);
        for (const m of missions) {
            const zone = SOTN_MILESTONES.find(ms => ms.id === m.id)?.locationId ?? '';
            expect(m.location, m.id).toBe(sotnLocationName(zone));
            expect(m.title, m.id).not.toContain(m.location ?? '');
            expect(m.title, m.id).not.toMatch(/\(|\b(in|on|at) the\b|\bin [A-Z]/);
        }
    });

    it("SOTN-41: SOTN-161: what a Richter game marks as not his, and what only happens to Alucard, is hidden in his game, and only that", () => {
        const play = (isRichter: boolean): GameState => ({
            phase: 'in_stage',
            variant: isRichter ? 'richter' : 'alucard',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: { isRichter, richterGame: isRichter },
            counters: {},
        });
        const hiddenFor = (state: GameState) =>
            sotnPack.catalogue.missions
                .filter(m => !isMissionAvailable(m, state, createEvaluationContext(sotnPack.catalogue, state)))
                .map(m => m.id)
                .sort();
        const eliminated = SOTN_MILESTONES.filter(ms => SOTN_RICHTER_ELIMINATED_EVENTS.includes(ms.eventIndex));
        expect(eliminated).toHaveLength(SOTN_RICHTER_ELIMINATED_EVENTS.length);
        const alucards = ['boss_prologue_dracula', 'event_meet_death', 'event_holy_glasses'];
        expect(hiddenFor(play(true))).toEqual([...eliminated.map(ms => ms.id), ...alucards].sort());
        expect(hiddenFor(play(false))).toEqual([]);
        /* the prologue: Richter played, Alucard's game */
        expect(hiddenFor({ ...play(true), flags: { isRichter: true, richterGame: false } })).toEqual([]);
    });

    it('SOTN-161: at a new game of Alucard’s no fight Richter doesn’t have counts as come to, so none is named for it', () => {
        const flags = Object.fromEntries(SOTN_MILESTONES.flatMap(ms => [[ms.flagId, false], [`${ms.flagId}_met`, false]]));
        const fresh: GameState = {
            phase: 'in_stage',
            variant: 'alucard',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: { ...flags, isRichter: false, richterGame: false },
            counters: {},
        };
        const his = sotnPack.catalogue.missions.filter(m => SOTN_MILESTONES.some(ms => ms.id === m.id && SOTN_RICHTER_ELIMINATED_EVENTS.includes(ms.eventIndex)));
        expect(his).toHaveLength(SOTN_RICHTER_ELIMINATED_EVENTS.length);
        expect(his.filter(m => getMissionReach(m, fresh, createEvaluationContext(sotnPack.catalogue, fresh)) === 'reached').map(m => m.id)).toEqual([]);
    });

    it('SOTN-119: Alucard’s Next comes up step by step in the walkthrough’s own order, his prologue first', () => {
        const chapters = sotnPack.catalogue.walkthrough?.chapters ?? [];
        /* a chapter's tally is done with the last step above it, so it is never Next */
        const isTally = (step: (typeof chapters)[number]['steps'][number], above: readonly (typeof step)[]) =>
            above.length > 0 && JSON.stringify(step.done) === JSON.stringify({ all: above.flatMap(s => (s.done ? [s.done] : [])) });
        const steps = chapters.flatMap(c => c.steps.filter((s, i) => !isTally(s, c.steps.slice(0, i))).map(s => s.id));
        expect(steps[0]).toBe('prologue_dracula');
        expect(steps.length).toBeGreaterThan(40);
        expect(playAsNext(sotnPack.catalogue, { variant: 'alucard' }).seen).toEqual(steps);
    });

    it('SOTN-09: the Silver Ring needs Spike Breaker and Form of Mist, in its row, details and walkthrough', () => {
        const both = ['gear_spike_breaker', 'relic_form_of_mist'];
        expect(guide('gear_silver_ring')?.needs).toEqual(both);
        expect(guide('gear_silver_ring')?.needsText).toBeUndefined();
        const step = sotnPack.catalogue.walkthrough?.chapters
            .flatMap(c => c.steps)
            .find(s => s.id === 'claim_silver_ring');
        expect(step?.needs).toEqual(both);
    });

    it('SOTN-10: the heirlooms name the zone the decomp files them under, unhedged', () => {
        expect(guide('gear_alucard_sword')?.where).toMatch(/^Cave: /);
        expect(guide('gear_alucard_mail')?.where).toMatch(/^Death Wing's Lair: /);
        for (const g of sotnPack.catalogue.itemGuide ?? [])
            expect(g.where ?? '', g.id).not.toMatch(/\bor\b|\/|\?/);
    });

    it('FACTS-02: Holy Glasses and the sub-weapons give their needs on the Needs line, not in Where', () => {
        const glasses = guide('gear_holy_glasses');
        expect(glasses?.needs).toEqual(['gear_gold_ring', 'gear_silver_ring']);
        expect(glasses?.where).not.toMatch(/Ring|equip/i);
        for (const s of SOTN_SUBWEAPONS) {
            const g = guide(s.id);
            /* sotn-decomp `ReplaceBreakableWithItemDrop`: a candle drops nothing without the Cube */
            expect(g?.needs, s.id).toEqual(['relic_cube_of_zoe']);
            expect(g?.where, s.id).not.toMatch(/Cube|once/);
        }
    });

    it('FACTS-04: a spell is named alone and its input drawn once, as glyphs', () => {
        const set = sotnPack.catalogue.collectibles?.find(c => c.id === 'alucard_spells');
        const ref = sotnPack.catalogue.reference?.find(r => r.id === 'spells_commands');
        expect(set?.entries).toHaveLength(SOTN_SPELLS.length);
        expect(ref?.entries).toHaveLength(SOTN_SPELLS.length);
        for (const e of set?.entries ?? []) expect(e.name, e.id).not.toMatch(ARROWS);
        for (const e of ref?.entries ?? []) {
            expect(e.sequence?.length, e.id).toBeGreaterThan(0);
            /* a cast note may say which arrow to hold; the motion itself is only drawn */
            expect(e.summary, e.id).not.toMatch(ARROWS);
        }
        const wolf = ref?.entries.find(e => e.id === 'ref_spell_wolf_charge');
        expect(wolf?.needs).toEqual(['relic_skill_of_wolf']);
        expect(wolf?.needsText).toBe('Wolf form');
    });

    it("HONEST-01: the README's Caveats mark each of Alucard's unseen values untested", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const unseen = [
            "The last boss's record",
            'Story flags changing',
            "Map memory against the game's map",
            'Enemy cards',
            "The Enemy List's bits",
            "The rooms list against the game's map",
            "The Librarian's shop",
            'Bosses met but not beaten',
            'Familiar EXP',
            'Max-Up and item pins',
            'Rare drops seen',
            "Characters' portraits",
            'What he carries',
            'Lever, elevator, gate and hidden-way pins',
        ];
        for (const topic of unseen) expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(unseen.length);
    });

    it('HONEST-01: each value the shared saves showed has a Feature checks row naming them', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const rows = readme
            .slice(readme.indexOf('### Feature checks'))
            .split('\n')
            .filter(line => line.includes('| shared saves |'));
        for (const feature of [
            "Alucard's stats",
            'Castle Coverage',
            'Relics found',
            "Alucard's spells",
            'Rings, Holy Glasses and heirlooms',
            'Familiar level',
            'To next level',
            'Boss records',
            'Pause and map screens',
            'Story flags and map memory at load',
        ])
            expect(
                rows.filter(row => row.startsWith(`| ${feature}`)),
                feature,
            ).toHaveLength(1);
    });

    it("SOTN-61: an enemy's health seen in a fight has a Feature checks row naming its runs", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const row = readme.split('\n').filter(line => line.startsWith('| Enemy health in a fight'));
        expect(row).toHaveLength(1);
        expect(row[0]).toContain('6684M');
    });
});

describe('design rule 12: every progress count opens what is left (SOTN-22, SOTN-23)', () => {
    const cat = sotnPack.catalogue;

    it('ITEMS-42: no count toward a whole opens nothing', () => {
        expect(progressCountProblems(cat)).toEqual([]);
    });

    it.each([
        ['roomsExplored', 'castle_rooms'],
        ['roomsHere', 'castle_rooms'],
        ['mapCoverage', 'castle_rooms'],
        ['relicsFound', 'castle_relics'],
        ['secondCastleRelics', 'second_castle_relics'],
        ['vladRelics', 'second_castle_relics'],
        ['spellsKnown', 'alucard_spells'],
        /* SOTN-25 */
        ['lifeMaxUps', 'life_max_ups'],
        ['heartMaxUps', 'heart_max_ups'],
        ['roomItems', 'room_items'],
        /* SOTN-155 */
        ['lifeMaxUpsBoth', 'life_max_ups'],
        ['heartMaxUpsBoth', 'heart_max_ups'],
        ['roomItemsBoth', 'room_items'],
        ['librarianStock', 'librarian_shop'],
    ])('%s opens %s', (counter, set) => {
        expect(findCounterChecklist(cat, counter)?.id).toBe(set);
    });

    it('lists the rooms from the file the disc builds, only what is left', () => {
        const rooms = cat.collectibles.find(s => s.id === 'castle_rooms');
        expect(rooms?.localSource).toEqual({ file: 'notes/rooms.json', key: 'rooms' });
        expect(rooms?.rows).toBe('left');
    });

    it('SOTN-25: lists the room items from the file the disc builds, only what is left, and streams the pickup bits', () => {
        const items = cat.collectibles.find(s => s.id === 'room_items');
        expect(items?.localSource).toEqual({ file: 'notes/pickups.json', key: 'items' });
        expect(items?.rows).toBe('left');
        expect(cat.flagSets).toContain('pickups');
    });

    it("draws the enemy notes as Ref's Enemies, and streams the list's bits", () => {
        expect(cat.actorNotes?.reference?.title).toBe('Enemies');
        /* SOTN-73, SOTN-74 */
        expect(cat.actorNotes?.reference?.filters?.map(f => [f.label, f.startsOnHere])).toEqual([['Area', true], ['Kind', undefined]]);
        expect(cat.flagSets).toContain('enemyList');
        /* SOTN-37: and each entry's rare drop had */
        expect(cat.flagSets).toContain('rareDrops');
    });
});

describe('the player’s pass of 2026-12-25', () => {
    const cat = sotnPack.catalogue;
    const inPlay = (over: Partial<GameState> = {}): GameState => ({
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'castle-entrance',
        position: null,
        inventory: SOTN_RELICS.map(r => r.id),
        objectives: {},
        flags: { richterGame: false },
        counters: { level: 1 },
        ...over,
    });

    it('SOTN-108: an optional boss not beaten says how to get there and how to win, in the guide’s words', () => {
        const optional = SOTN_MILESTONES.filter(ms => ms.group === 'side' && ms.id.startsWith('boss_'));
        expect(optional.map(ms => ms.id)).toEqual(expect.arrayContaining(['boss_karasuman', 'boss_galamoth']));
        for (const ms of optional) {
            const steps = cat.missions.find(m => m.id === ms.id)?.steps ?? [];
            const [way, win] = steps.filter(s => s.id !== 'needs');
            /* what the way takes is a row of its own, never lost in the way */
            for (const s of [way, win]) expect(s?.label, ms.id).not.toMatch(/Alucard|Leap Stone|Soul of Bat|Mist|Gravity Boots/);
            expect([way?.done, win?.done], ms.id).toEqual([{ flag: `${ms.flagId}_met` }, { flag: ms.flagId }]);
            expect(way?.label, ms.id).toMatch(/\b(left|right|up|down)\b.*\.$/);
            /* read at a glance: two lines of a phone each */
            for (const s of steps) expect(s.label.length, `${ms.id} ${s.id}`).toBeLessThanOrEqual(115);
            /* the route in full and the tactics are where the section's note says: the guide's step and the pin's card */
            const pinId = findBossPinId(ms.eventIndex);
            const guideStep = cat.walkthrough?.chapters.flatMap(c => c.steps).find(st => st.pinId === pinId);
            expect(guideStep?.text.length, ms.id).toBeGreaterThan(way?.label.length ?? Infinity);
            expect(findBossTips(ms.eventIndex)?.length, ms.id).toBeGreaterThan(win?.label.length ?? Infinity);
        }
        /* Richter's game reads the same words: a relic on the way is said to be Alucard's need */
        expect(cat.missions.flatMap(m => (m.steps ?? []).filter(s => s.id === 'needs').map(s => [m.id, s.label]))).toEqual([['boss_karasuman', 'Alucard needs the Leap Stone']]);
        expect(cat.missions.filter(m => m.steps && !optional.some(ms => ms.id === m.id)).map(m => m.id)).toEqual([]);
    });

    /* what the core masks a row by: a mission whose `availableWhen` holds counts as reached, and is named at once */
    it.each([false, true])('SOTN-108: at a new game (Richter’s: %s) no optional boss counts as reached', richterGame => {
        const fresh = inPlay({
            inventory: [],
            flags: { richterGame, invertedCastleUnlocked: false, ...Object.fromEntries(SOTN_MILESTONES.flatMap(ms => [[ms.flagId, false], [`${ms.flagId}_met`, false]])) },
        });
        const side = cat.missions.filter(m => m.group === 'side');
        expect(side.length).toBe(5);
        expect(side.map(m => getMissionReach(m, fresh, createEvaluationContext(cat, fresh)))).toEqual(side.map(() => 'ahead'));
    });

    it('SOTN-155: a count that takes in both castles says so, and is on Items beside the one it takes over from', () => {
        const cards = cat.inventoryLayouts.flatMap(l => ('counters' in l ? [l.counters] : [])).find(c => c.includes('roomItems')) ?? [];
        for (const id of ['lifeMaxUps', 'heartMaxUps', 'roomItems']) {
            const label = (key: string) => cat.counters.find(c => c.id === key)?.label;
            expect(label(`${id}Both`)).toBe(`${label(id)}, both castles`);
            expect(cards.indexOf(`${id}Both`), id).toBe(cards.indexOf(id) + 1);
            expect(cards, id).toContain(id);
        }
    });

    it('SOTN-156: a boss kept back for later is under a heading that says so, and it tells of no second castle', () => {
        const later = 'Optional Bosses, Later in the Game';
        const side = cat.missions.filter(m => m.group === 'side');
        expect(side.length).toBe(5);
        expect(side.map(m => [m.id, m.section])).toEqual(side.map(m => [m.id, m.id === 'boss_karasuman' ? 'Optional Castle Bosses' : later]));
    });

    it('SOTN-108: a need held ticks its row, and names no boss whose place isn’t reached', () => {
        const mission = cat.missions.find(m => m.id === 'boss_karasuman');
        const need = mission?.steps?.find(s => s.id === 'needs');
        if (!mission || !need) throw new Error('Karasuman has no need');
        const at = (seen: boolean, inventory: string[]) =>
            inPlay({ inventory, flags: { richterGame: false, 'seen_clock-tower': seen, ta_10: false, ta_10_met: false } });
        expect(evaluate(need.done, at(true, []))).toBe('unmet');
        expect(evaluate(need.done, at(true, ['relic_leap_stone']))).toBe('met');
        /* the Leap Stone held before the tower is reached: a step done would count the boss as reached, and name him */
        const early = at(false, ['relic_leap_stone']);
        expect(getMissionReach(mission, early, createEvaluationContext(cat, early))).toBe('ahead');
    });

    it('SOTN-115: the Lesser Demon is the story’s, for the Soul of Bat is past him, and no optional boss is a story step', () => {
        const pins = new Map(SOTN_MILESTONES.map(ms => [findBossPinId(ms.eventIndex), ms.group]));
        for (const c of cat.walkthrough?.chapters ?? [])
            for (const st of c.steps.filter(s => s.pinId?.startsWith('pin_boss_')))
                expect(pins.get(st.pinId), st.id).toBe(c.optional ? 'side' : 'main');
        const story = cat.walkthrough?.chapters.filter(c => !c.optional).flatMap(c => c.steps) ?? [];
        const demon = story.findIndex(s => s.id === 'lesser_demon');
        expect(story[demon + 1]?.id).toBe('get_soul_of_bat');
        expect(story[demon]?.text).toContain('the Soul of Bat is past him');
    });

    it('SOTN-116: the relics box is named for the list it opens, so 21 never reads as every relic', () => {
        const box = cat.counterRow?.find(c => c.kind === 'count' && c.counter === 'relicsFound');
        expect(box?.label?.toLowerCase()).toBe(cat.collectibles.find(c => c.id === 'castle_relics')?.title.toLowerCase());
    });

    it('SOTN-109: each spell’s own row has its motion, drawn with the row closed too, and what it does as its summary', () => {
        const rows = cat.reference?.find(s => s.id === 'spells_commands')?.entries ?? [];
        expect(rows).toHaveLength(SOTN_SPELLS.length);
        expect(rows.filter(r => !r.sequence?.length).map(r => r.id)).toEqual([]);
        expect(rows.find(r => r.id === 'ref_spell_hellfire')?.sequence).toEqual(['up', 'down', '↘', 'right', 'a']);
        /* a key the core has no picture for is written out: never "down-right" */
        expect(rows.flatMap(r => r.sequence ?? []).filter(k => !/^(up|down|left|right|a|[↖↗↘↙])$/.test(k))).toEqual([]);
        /* the summary is what makes the row fold, tick and ask */
        expect(rows.map(r => r.summary)).toEqual(SOTN_SPELLS.map(sp => sp.effect));
        expect(rows.map(r => r.notes)).toEqual(SOTN_SPELLS.map(sp => (sp.castNote ? [sp.castNote] : undefined)));
    });

    it('SOTN-110: a relic’s row has the relic’s own picture, and says its place once', () => {
        for (const id of ['castle_relics', 'second_castle_relics'])
            for (const e of cat.collectibles?.find(s => s.id === id)?.entries ?? [])
                expect(e.icon, e.id).toBe(SOTN_RELICS.find(r => r.label === e.name)?.iconId);
        const placed = new Set((cat.itemGuide ?? []).filter(g => g.where).map(g => g.id));
        expect(placed.size).toBeGreaterThan(20);
        expect(cat.items.filter(i => placed.has(i.id) && i.source !== undefined).map(i => i.id)).toEqual([]);
    });

    it('SOTN-111: the sub-weapons not held are drawn by name in play, never as things still to find', () => {
        const subWeapons = cat.items.filter(i => i.category === 'Sub-Weapon');
        expect(subWeapons).toHaveLength(SOTN_SUBWEAPONS.length);
        for (const i of subWeapons) expect(i.revealWhen && evaluate(i.revealWhen, inPlay()), i.id).toBe('met');
    });

    it('SOTN-112: Richter’s game, which marks every relic found as it starts, has no relic rows to tick', () => {
        const rows = ['castle_relics', 'second_castle_relics'].flatMap(id => cat.collectibles?.find(s => s.id === id)?.entries ?? []);
        const listed = (richterGame: boolean) => rows.filter(e => !e.when || evaluate(e.when, inPlay({ flags: { richterGame } })) === 'met');
        expect(listed(true)).toEqual([]);
        expect(listed(false)).toHaveLength(rows.length);
    });
});
