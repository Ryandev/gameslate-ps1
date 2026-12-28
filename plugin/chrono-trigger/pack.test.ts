import type { GameState } from '@gameslate/sdk';
import { createEvaluationContext, namesMatcher, unseenNames } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import {
    CT_CHARACTERS,
    CT_ELEMENTAL_ROCKS,
    CT_ENDGAME_QUESTS,
    CT_KEY_ITEMS,
    CT_MENU_GLYPH_ICONS,
    CT_TRACKED_ITEM_BY_RAW_ID,
} from './items.js';
import { ctPack } from './pack.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS } from './places.js';

const cat = ctPack.catalogue;
const itemById = new Map(cat.items.map(i => [i.id, i]));
const guideById = new Map((cat.itemGuide ?? []).map(g => [g.id, g]));

describe('Chrono Trigger pack: the design audit (2026-12-16)', () => {
    it("PICS-01: a key item or rock shows the glyph its own menu name carries, never a hero's face", () => {
        for (const k of [...CT_KEY_ITEMS, ...CT_ELEMENTAL_ROCKS]) {
            expect(itemById.get(k.id)?.icon, k.id).toBe(CT_MENU_GLYPH_ICONS.get(k.menuGlyph));
        }
        const portraits = new Set(CT_CHARACTERS.map(c => c.iconId));
        for (const k of CT_KEY_ITEMS) expect(portraits.has(k.iconId), k.id).toBe(false);
        expect(itemById.get('item_moon_stone')?.icon).toBe(itemById.get('item_sun_stone')?.icon);
    });

    it('PICS-01: a set and its counter show the picture of the things they count', () => {
        const set = (id: string) => (cat.collectibles ?? []).find(c => c.id === id);
        const counter = (id: string) => cat.counters.find(c => c.id === id);
        const rockIcons = new Set(CT_ELEMENTAL_ROCKS.map(r => itemById.get(r.id)?.icon));
        expect([...rockIcons]).toEqual([set('elemental_rocks')?.icon]);
        expect(counter('rocksHeld')?.icon).toBe(set('elemental_rocks')?.icon);
        expect(counter('keyItemsHeld')?.icon).toBe(set('key_items_relics')?.icon);
        expect(set('key_items_relics')?.icon).toBe(CT_MENU_GLYPH_ICONS.get(0xd8));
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
        const step = cat.walkthrough?.chapters.flatMap(c => c.steps).find(s => s.id === 'step_death_peak_revive');
        expect(step?.text).toMatch(/^Get the Time Egg from Gaspar at the End of Time\. .*Death Peak/);
    });
});
