import type { GameState } from '@mabelguide/sdk';
import { createEvaluationContext, guardNotNull, namesMatcher, unseenNames } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    CT_CHARACTERS,
    CT_ELEMENTAL_ROCKS,
    CT_ENDGAME_QUESTS,
    CT_KEY_ITEMS,
    CT_TRACKED_ITEM_BY_RAW_ID,
} from './items.js';
import { ctPack } from './pack.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS } from './places.js';

const cat = ctPack.catalogue;
const itemById = new Map(cat.items.map(i => [i.id, i]));
const guideById = new Map((cat.itemGuide ?? []).map(g => [g.id, g]));

describe('Chrono Trigger pack: the design audit (2026-12-16)', () => {
    it("PICS-01: a key item or rock has no picture, for the game has none: a letter of its font, or a hero's face, is no picture of it", () => {
        for (const k of [...CT_KEY_ITEMS, ...CT_ELEMENTAL_ROCKS]) {
            const item = itemById.get(k.id);
            guardNotNull(item, () => `no item ${k.id}`);
            expect(item.icon, k.id).toBeUndefined();
        }
        for (const id of ['key_items_relics', 'elemental_rocks']) {
            const set = (cat.collectibles ?? []).find(c => c.id === id);
            guardNotNull(set, () => `no set ${id}`);
            expect(set.icon, id).toBeUndefined();
        }
        for (const id of ['keyItemsHeld', 'rocksHeld']) {
            const counter = cat.counters.find(c => c.id === id);
            guardNotNull(counter, () => `no counter ${id}`);
            expect(counter.icon, id).toBeUndefined();
        }
    });

    it("PICS-03: a tab has a picture of something in the game, or the app's own", () => {
        const faces = CT_CHARACTERS.map(c => c.iconId);
        const icons = Object.values(ctPack.theme?.tabIcons ?? {});
        expect(icons.length).toBeGreaterThan(0);
        for (const icon of icons) expect(faces).toContain(icon);
    });

    it('PICS-01: the Masamune is one item, held under either of its two item ids', () => {
        const masamunes = cat.items.filter(i => /^Masamune$/.test(i.label));
        expect(masamunes.map(i => i.id)).toEqual(['item_masamune']);
        expect(CT_TRACKED_ITEM_BY_RAW_ID.get(0x52)).toBe('item_masamune');
        expect(CT_TRACKED_ITEM_BY_RAW_ID.get(0x3d)).toBe('item_masamune');
        expect(cat.counters.find(c => c.id === 'keyItemsHeld')?.max).toBe(CT_KEY_ITEMS.length);
    });

    it('FACTS-04: a triple tech is titled by its name; its rock and its three heroes are its Needs', () => {
        const section = (cat.reference ?? []).find(r => r.id === 'rock_triple_techs');
        const heroes = new Set(CT_CHARACTERS.map(c => c.id));
        expect(section?.entries).toHaveLength(5);
        for (const e of section?.entries ?? []) {
            expect(e.title, e.id).not.toMatch(/[—(+]/);
            const needs = e.needs ?? [];
            expect(needs.filter(n => n.startsWith('rock_')), e.id).toHaveLength(1);
            expect(needs.filter(n => heroes.has(n)), e.id).toHaveLength(3);
        }
        expect(section?.entries.find(e => e.id === 'tech_dark_eternal')?.needs).toEqual([
            'rock_black',
            'char_marle',
            'char_lucca',
            'char_magus',
        ]);
    });

    it('FACTS-04: a Time Traveler is titled by name alone, the era and element on rows', () => {
        for (const ch of CT_CHARACTERS) {
            const g = guideById.get(ch.id);
            expect(g?.title, ch.id).toBe(ch.label);
            expect(g?.rows, ch.id).toEqual([
                { label: 'Era', detail: ch.era },
                { label: 'Element', detail: ch.element },
            ]);
        }
    });

    it('FACTS-02: the Sun Stone, Gold Rock and PrismShard keep what they take off the Where line', () => {
        const g = (id: string) => guideById.get(id);
        expect(g('item_sun_stone')?.where).not.toMatch(/after|Moon Stone/);
        expect(g('item_sun_stone')?.needs).toEqual(['item_moon_stone']);
        expect(g('item_sun_stone')?.needsText).toMatch(/Moon Stone/);
        expect(g('rock_gold')?.where).not.toMatch(/Frog/);
        expect(g('rock_gold')?.needsText).toMatch(/Frog/);
        expect(g('item_prism_shard')?.where).not.toMatch(/after|Giant/);
        expect(g('item_prism_shard')?.needsText).toMatch(/Giant/);
    });

    it('an endgame side quest shows what it gives as its detail, with no count in parentheses', () => {
        const side = cat.missions.filter(m => m.group === 'side');
        expect(side).toHaveLength(CT_ENDGAME_QUESTS.length);
        for (const q of CT_ENDGAME_QUESTS) {
            const m = side.find(s => s.id === q.id);
            expect(m?.detail, q.id).toBe(q.rewardSummary);
            expect(m?.location, q.id).toBeTruthy();
            expect(q.rewardSummary, q.id).not.toMatch(/\(x\d+\)|\b\d+x\b/);
        }
    });
});

describe('CT-24: the endgame quests, once open', () => {
    it('CT-24: every open quest can be read, with nothing found and nowhere visited', () => {
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'end-of-time',
            position: null,
            inventory: [],
            objectives: {},
            flags: { endgameUnlocked: true, ...Object.fromEntries(CT_ENDGAME_QUESTS.map(q => [q.flagKey, false])) },
            counters: { chapter: 24, storyline: 213 },
        };
        const names = unseenNames({
            catalogue: cat,
            state,
            ctx: createEvaluationContext(cat, state),
            level: 'left',
            isRevealed: () => false,
            unvisitedAreas: [...CT_FIELD_LOCATIONS, ...CT_ERA_WORLDS].map(l => l.name),
        });
        const unseen = namesMatcher(names);
        /* the matcher does hold these places and finds back */
        expect(['Geno Dome', 'Sun Stone', 'Black Omen'].filter(n => !unseen(n))).toEqual([]);
        expect(cat.missions.filter(m => m.group === 'side' && unseen(m.title)).map(m => m.title)).toEqual([]);
    });
});

describe('Chrono Trigger walkthrough', () => {
    it('CT-20: the Death Peak step sends the player for the Time Egg first', () => {
        const steps = cat.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const at = steps.findIndex(s => s.id === 'step_death_peak_revive');
        expect(steps.slice(at - 3, at).map(s => s.id)).toEqual(['step_time_egg', 'step_clone', 'step_clone_collect']);
        expect(steps[at - 3]?.done).toEqual({ has: 'item_c_trigger' });
    });
});
