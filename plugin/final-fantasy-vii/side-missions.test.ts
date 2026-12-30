import { createEvaluationContext, evaluate, getMissionStatus, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateAt } from './guide.fixtures.js';
import { ff7Pack } from './pack.js';
import { FF7_MARKS_SET } from './places.js';

const { catalogue } = ff7Pack;
const SAVE_MARKS = 1280;
/** The first day, and long after the last quest can be done. */
const [NEW_GAME, LAST_CAVE] = [1, 1999];

/** The save at `story`, with only these bytes of its marks set and only these things held. */
function saveWith(story: number, marks: Readonly<Record<number, number>> = {}, held: readonly string[] = []): GameState {
    const bytes = Array.from({ length: SAVE_MARKS }, (_, i) => marks[i] ?? 0);
    return { ...stateAt(story, undefined, held), flagSets: { [FF7_MARKS_SET]: bytes } };
}

function mission(id: string) {
    const found = catalogue.missions.find(m => m.id === id);
    if (!found) throw new Error(`no mission ${id}`);
    return found;
}
const statusOf = (id: string, state: GameState): string => getMissionStatus(mission(id), state, createEvaluationContext(catalogue, state));
const holds = (id: string, state: GameState): string => {
    const { revealWhen } = mission(id);
    return revealWhen ? evaluate(revealWhen, state, createEvaluationContext(catalogue, state)) : 'none';
};

/** Each story number at which a quest is told, and the one before it. */
const STORY_ENDS = [387, 523, 566, 609, 1033, 1120, 1299, 1389, 1580, 1602, 1620].flatMap(n => [n - 1, n]);

const GOLD_ALONE = { 347: 0b10, 575: 4 };

/** Each quest beside the one thing that ticks it. */
const TICKS: readonly { readonly id: string; readonly marks: Readonly<Record<number, number>>; readonly held?: string }[] = [
    { id: 'party_yuffie', marks: { 463: 1 } },
    { id: 'party_vincent', marks: { 848: 1 << 2 } },
    { id: 'boss_lost_number', marks: { 1058: 1 << 4 } },
    { id: 'boss_rapps', marks: { 1160: 1 << 7 } },
    { id: 'boss_pagoda', marks: { 1166: 1 << 1 } },
    { id: 'boss_ultimate_weapon', marks: { 123: 1 } },
    { id: 'boss_ruby', marks: { 123: 1 << 3 } },
    { id: 'boss_emerald', marks: { 123: 1 << 4 } },
    { id: 'breed_stables', marks: { 344: 1 } },
    { id: 'breed_green_blue', marks: { 347: 1, 559: 2 } },
    { id: 'breed_black', marks: { 347: 1 << 5, 1279: 3 } },
    { id: 'breed_gold', marks: GOLD_ALONE },
    { id: 'cave_mime', marks: { 49: 1 } },
    { id: 'cave_hp_mp', marks: { 49: 1 << 1 } },
    { id: 'cave_quadra_magic', marks: { 49: 1 << 2 } },
    { id: 'cave_knights', marks: { 49: 1 << 3 } },
    { id: 'weapon_cloud', marks: { 123: 1 } },
    { id: 'weapon_tifa', marks: { 37: 1 << 5 } },
    { id: 'weapon_barret', marks: {}, held: 'item_175' },
    { id: 'weapon_aeris', marks: { 1136: 1 << 6 } },
    { id: 'weapon_red_xiii', marks: { 447: 1 << 7 } },
    { id: 'weapon_cait_sith', marks: { 428: 1 << 2 } },
    { id: 'weapon_yuffie', marks: { 1105: 1 << 6 } },
    { id: 'weapon_vincent', marks: { 51: 1 << 4 } },
    { id: 'weapon_cid', marks: { 1108: 1 << 5 } },
];

describe('Final Fantasy VII: the side quests in Missions', () => {
    it('FF7-27: has a tick for every one', () => {
        expect(TICKS.map(t => t.id).sort()).toEqual(catalogue.missions.map(m => m.id).sort());
    });

    it.each(TICKS)('FF7-27: ticks $id by its own thing, and by nothing else', ({ id, marks, held }) => {
        const ticked = saveWith(LAST_CAVE, marks, held === undefined ? [] : [held]);
        expect(statusOf(id, ticked)).toBe('done');
        expect(statusOf(id, saveWith(LAST_CAVE))).not.toBe('done');
        /* every other bit of the save set, and every other mission's thing held */
        const others = Object.fromEntries(Array.from({ length: SAVE_MARKS }, (_, i) => [i, 0xff & ~(marks[i] ?? 0)]));
        const stables: Record<number, number> = id.startsWith('breed_') ? { 344: 0, 347: 0 } : {};
        const elsewhere = TICKS.flatMap(t => (t.held === undefined || t.held === held ? [] : [t.held]));
        expect(statusOf(id, saveWith(LAST_CAVE, { ...others, ...stables }, elsewhere))).not.toBe('done');
    });

    it('FF7-27: takes a best weapon that is held for found, whatever its mark says', () => {
        const held = { weapon_cloud: 'item_143', weapon_tifa: 'item_159', weapon_barret: 'item_175', weapon_aeris: 'item_200', weapon_red_xiii: 'item_189', weapon_cait_sith: 'item_241', weapon_yuffie: 'item_228', weapon_vincent: 'item_254', weapon_cid: 'item_214' };
        for (const [id, thing] of Object.entries(held)) {
            expect(statusOf(id, saveWith(LAST_CAVE, {}, [thing])), id).toBe('done');
            /* the thing is the one its title names */
            expect(mission(id).title).toContain(catalogue.items.find(i => i.id === thing)?.label);
        }
    });

    it('FF7-27: takes a friend for found by the mark or by the party, for one can leave it for a while', () => {
        for (const [id, who] of [['party_yuffie', 'char_5'], ['party_vincent', 'char_7']] as const) {
            const mark = TICKS.find(t => t.id === id)?.marks;
            const held = [undefined, mark].flatMap(marks => [[], [who]].map(things => statusOf(id, saveWith(LAST_CAVE, marks, things))));
            expect(held, id).toEqual(['active', 'done', 'done', 'done']);
        }
    });

    it('FF7-28: tells of the weapon that a coloured chocobo reaches as soon as one can be had', () => {
        expect(holds('weapon_vincent', saveWith(1032))).toBe('unmet');
        expect(['weapon_vincent', 'breed_stables'].map(id => holds(id, saveWith(1033)))).toEqual(['met', 'met']);
    });

    it('FF7-27: takes a later chocobo for proof of the earlier ones, and an empty stable for none', () => {
        const gold = saveWith(LAST_CAVE, GOLD_ALONE);
        expect(['breed_green_blue', 'breed_black', 'breed_gold'].map(id => statusOf(id, gold))).toEqual(['done', 'done', 'done']);
        const blue = saveWith(LAST_CAVE, { 347: 0b10, 575: 2 });
        expect(['breed_green_blue', 'breed_black', 'breed_gold'].map(id => statusOf(id, blue))).toEqual(['done', 'active', 'active']);
        /* the record of one that was given away stays: its stable is no longer lived in */
        expect(statusOf('breed_gold', saveWith(LAST_CAVE, { 347: 0b01, 575: 4 }))).toBe('active');
    });

    it('FF7-28: names no side quest and no heading of theirs in a new game, and each once it can be done', () => {
        const start = saveWith(NEW_GAME);
        const shown = catalogue.missions.filter(m => holds(m.id, start) !== 'unmet').map(m => m.id);
        expect(shown).toEqual([]);
        const headings = catalogue.missionSections ?? [];
        expect(headings.map(s => s.section).sort()).toEqual([...new Set(catalogue.missions.map(m => m.section))].sort());
        /* the list above has every point there is */
        const told = catalogue.missions.flatMap(m => STORY_ENDS.filter(n => holds(m.id, saveWith(n)) === 'met' && holds(m.id, saveWith(n - 1)) !== 'met').slice(0, 1));
        expect(told).toHaveLength(catalogue.missions.length);
        for (const { section, revealWhen } of headings) {
            if (!revealWhen) throw new Error(`${section} is never held back`);
            const isTold = (story: number): boolean => {
                const state = saveWith(story);
                return evaluate(revealWhen, state, createEvaluationContext(catalogue, state)) === 'met';
            };
            expect(isTold(NEW_GAME), section).toBe(false);
            /* told with the first of its quests, not before and not after */
            const quests = catalogue.missions.filter(m => m.section === section);
            for (const story of STORY_ENDS) expect(isTold(story), `${section} at ${story}`).toBe(quests.some(m => holds(m.id, saveWith(story)) === 'met'));
        }
    });

    it('FF7-28: holds a line of Reference back as long as its quest in Missions', () => {
        const entries = new Map(catalogue.reference.flatMap(s => s.entries).map(e => [e.id.replaceAll('-', '_'), e]));
        /* those nothing ticks, whose text tells of what is to come */
        const start = saveWith(NEW_GAME);
        for (const id of ['quest_special_battle', 'boss_gelnika_turks', 'quest_gelnika', 'quest_sector5_key', 'quest_kalm_traveller', 'limit_tifa']) {
            const gate = entries.get(id)?.revealWhen;
            expect(gate && evaluate(gate, start, createEvaluationContext(catalogue, start)), id).toBe('unmet');
        }
        for (const m of catalogue.missions) expect(entries.get(m.id), m.id).toMatchObject({ revealWhen: m.revealWhen, done: m.done });
    });

    it.each([
        ['weapon_aeris', 640, 641],
        ['weapon_barret', 1619, 1620],
        ['weapon_cait_sith', 1619, 1620],
    ])('FF7-28: says %s is lost from the point of the story where it is', (id, last, lost) => {
        expect(statusOf(id, saveWith(last))).toBe('active');
        expect(statusOf(id, saveWith(lost))).toBe('failed');
    });

    it('FF7-27: takes Barret’s best weapon for lost, though a script of the last cave sets its mark', () => {
        expect(statusOf('weapon_barret', saveWith(LAST_CAVE, { 1170: 1 << 4 }))).toBe('failed');
        expect(statusOf('weapon_barret', saveWith(LAST_CAVE, { 1170: 1 << 4 }, ['item_175']))).toBe('done');
    });

    it('FF7-28: says no other is ever lost', () => {
        const lost = catalogue.missions.filter(m => statusOf(m.id, saveWith(LAST_CAVE)) === 'failed').map(m => m.id);
        expect(lost).toEqual(['weapon_barret', 'weapon_aeris', 'weapon_cait_sith']);
    });
});
