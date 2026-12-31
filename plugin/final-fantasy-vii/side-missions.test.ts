import { createEvaluationContext, evaluate, getMissionStatus, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { peopleBytes, u16 } from './field.fixtures.js';
import { stateAt } from './guide.fixtures.js';
import { FF7_ITEM_PLACES } from './item-places.js';
import { ff7Pack } from './pack.js';
import { FF7_MARKS_SET } from './places.js';
import { ff7QuestPins } from './quest-pins.js';
import { FF7_PLACE_TOLD_FROM } from './side-missions.js';

const { catalogue } = ff7Pack;
const placed = (x: number, y: number, z: number): number[] => [0xa5, 0, 0, ...u16(x, y, z, 0)];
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
const STORY_ENDS = [158, 387, 469, 523, 566, 609, 1033, 1120, 1299, 1389, 1580, 1602, 1620].flatMap(n => [n - 1, n]);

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
    { id: 'boss_gelnika_turks', marks: { 391: 1 << 4 } },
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
    { id: 'quest_flyers', marks: { 450: 1 << 7 } },
    { id: 'quest_great_gospel', marks: { 51: 1 << 1 } },
    { id: 'quest_wutai', marks: { 1160: 1 << 7 } },
    { id: 'quest_piano', marks: { 769: 1 << 2 } },
    { id: 'quest_chocobo_sage', marks: { 51: 1 << 7 } },
    { id: 'quest_curse_ring', marks: { 1201: 1 << 7 } },
    { id: 'quest_contain', marks: { 1203: 1 } },
    { id: 'quest_fire_cave', marks: { 58: 1 << 5, 1166: 1 << 3 } },
    { id: 'quest_sector5_key', marks: { 67: 1 << 5, 37: 1 << 5 } },
    { id: 'quest_kalm_traveller', marks: { 393: 0b11_1000 } },
    /* a number, not bits */
    { id: 'quest_special_battle', marks: { 664: 0xff } },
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

    it('FF7-47: Yuffie’s quest, which has no place on the Map, has Yuffie’s face at its row', () => {
        const face = catalogue.items.find(item => item.label === 'Yuffie')?.icon;
        expect(face).toBeDefined();
        const quest = catalogue.missions.find(m => m.id === 'party_yuffie');
        expect(quest?.pins).toBeUndefined();
        expect(quest?.shows).toEqual([{ icon: face }]);
    });

    it('FF7-28: holds a line of Reference back as long as its quest in Missions', () => {
        const entries = new Map(catalogue.reference.flatMap(s => s.entries).map(e => [e.id.replaceAll('-', '_'), e]));
        /* those nothing ticks, whose text tells of what is to come */
        const start = saveWith(NEW_GAME);
        for (const id of ['quest_gelnika', 'quest_huge_materia', 'boss_midgar_zolom', 'breed_first_pair']) {
            const gate = entries.get(id)?.revealWhen;
            expect(gate && evaluate(gate, start, createEvaluationContext(catalogue, start)), id).toBe('unmet');
        }
        for (const m of catalogue.missions) expect(entries.get(m.id), m.id).toMatchObject({ revealWhen: m.revealWhen, done: m.done });
    });

    it('FF7-28: names a summon, a skill or a thing from the start, and says where it is only once it can be had', () => {
        const entries = new Map(catalogue.reference.flatMap(s => s.entries).map(e => [e.id, e]));
        expect(Object.keys(FF7_PLACE_TOLD_FROM)).toHaveLength(58);
        for (const [id, from] of Object.entries(FF7_PLACE_TOLD_FROM)) {
            const entry = entries.get(id);
            const places = [entry?.where, ...(entry?.notes ?? []), ...(entry?.rows ?? []).filter(r => !r.revealWhen).map(r => r.label)];
            expect(places.filter(Boolean), id).toEqual([]);
            const [gate] = (entry?.rows ?? []).map(r => r.revealWhen);
            if (!gate) throw new Error(`${id} never says where it is`);
            const at = (story: number): string => evaluate(gate, saveWith(story), createEvaluationContext(catalogue, saveWith(story)));
            expect([at(from - 1), at(from)], id).toEqual(['unmet', 'met']);
            expect(entry?.revealWhen, `${id}: its name is kept back nowhere`).toBeUndefined();
        }
    });

    it('FF7-28: names no place of a later part of the story in a line, on any page, before the story opens it', () => {
        const NAMED: readonly (readonly [string, number])[] = [
            ...FF7_ITEM_PLACES.map(({ name, from }) => [name.replace(/^The /, ''), from] as const),
            /* its country is reached first, and the forest too, by chocobo */
            ['Junon', 387], ['Ancient Forest', 1033], ['Northern Crater', 1604], ['Huge Materia', 1108], ['Bugenhagen', 469], ['pagoda', 566],
        ];
        /* the first place of each name: some are named again for a later visit, and the story begins in Midgar */
        const opens = (name: string): number => name === 'Midgar' ? 0 : Math.min(...NAMED.filter(([n]) => n === name).map(([, from]) => from));
        const storyOf = (c: Condition | undefined): number => (c && 'counter' in c && c.gte !== undefined ? c.gte : c && 'all' in c ? storyOf(c.all[0]) : 0);
        const PAGES = ['side-quests', 'optional-bosses', 'chocobo-breeding', 'best-weapons', 'last-limits', 'summons', 'small-missables', 'enemy-skills'];
        const sections = catalogue.reference.filter(s => PAGES.includes(s.id));
        expect(sections.map(s => s.id).sort()).toEqual([...PAGES].sort());
        const lines = [
            ...sections.flatMap(s => [
                { id: s.id, from: 0, text: s.intro ?? '' },
                ...s.entries.map(e => ({ id: e.id, from: storyOf(e.revealWhen), text: [e.title, e.summary, e.where, e.needsText, JSON.stringify(e.reward ?? ''), ...(e.notes ?? [])].join(' ') })),
                ...s.entries.flatMap(e => (e.rows ?? []).map(r => ({ id: `${e.id} later`, from: storyOf(r.revealWhen), text: `${r.label} ${r.detail}` }))),
            ]),
            ...catalogue.missions.map(m => ({ id: m.id, from: storyOf(m.revealWhen), text: [m.title, m.where, m.needsText, m.detail].join(' ') })),
            ...catalogue.collectibles.flatMap(s => (s.entries ?? []).map(e => ({ id: `${s.id} ${e.id}`, from: storyOf(e.when), text: `${e.name} ${e.where}` }))),
        ];
        const early = lines.flatMap(({ id, from, text }) => NAMED.filter(([name]) => text.includes(name) && opens(name) > from).map(([name]) => `${id} (${from}): ${name}`));
        expect([...new Set(early)]).toEqual([]);
        /* and it did read the lines that are told later */
        expect(lines.filter(l => l.id.endsWith(' later')).length).toBeGreaterThan(10);
    });

    it.each([
        ['weapon_aeris', 640, 641],
        ['weapon_barret', 1603, 1604],
        ['weapon_cait_sith', 1603, 1604],
    ])('FF7-28: says %s is lost from the point of the story where it is', (id, last, lost) => {
        expect(statusOf(id, saveWith(last))).toBe('active');
        expect(statusOf(id, saveWith(lost))).toBe('failed');
    });

    it('FF7-27: takes Barret’s best weapon for lost, though a script of the last cave sets its mark', () => {
        expect(statusOf('weapon_barret', saveWith(LAST_CAVE, { 1170: 1 << 4 }))).toBe('failed');
        expect(statusOf('weapon_barret', saveWith(LAST_CAVE, { 1170: 1 << 4 }, ['item_175']))).toBe('done');
    });

    it.each([
        ['quest_great_gospel', { 51: 1 << 1 }, saveWith(640), saveWith(641)],
        /* the one in the Shinra building hangs where nobody comes back to; those who read it still can */
        ['quest_flyers', { 450: 1 << 7 }, saveWith(1604, { 450: 1 << 1 }), saveWith(1604)],
        ['quest_flyers', { 450: 1 << 7 }, saveWith(1603), saveWith(1604, { 450: 0b11_1101 })],
        /* she can only rob the party before the raid: a theft begun by then can still be ended */
        ['quest_wutai', { 1160: 1 << 7 }, saveWith(1601), saveWith(1602)],
        ['quest_wutai', { 1160: 1 << 7 }, saveWith(LAST_CAVE, { 463: 1 << 5 }), saveWith(LAST_CAVE)],
        ['boss_rapps', { 1160: 1 << 7 }, saveWith(LAST_CAVE, { 463: 1 << 5 }), saveWith(1602)],
        /* the piano answers only Tifa in the lead, and only somebody who played it in the memory */
        ['quest_piano', { 769: 0b110 }, saveWith(1101, { 769: 1 << 1 }), saveWith(1102, { 769: 1 << 1 })],
        ['quest_piano', { 769: 0b110 }, saveWith(1033, { 769: 1 << 1 }), saveWith(1033)],
        /* a lie to the shopkeeper ends it, and so does what becomes of the town */
        ['quest_curse_ring', { 1201: 1 << 7 }, saveWith(1119), saveWith(1119, { 1202: 1 << 2 })],
        ['quest_curse_ring', { 1201: 1 << 7 }, saveWith(1119), saveWith(1120)],
        ['boss_gelnika_turks', { 391: 1 << 4 }, saveWith(1601), saveWith(1602, { 1152: 1 << 2 })],
    ] as const)('FF7-44: says %s is lost only once it is', (id, won, still, gone) => {
        expect(statusOf(id, still)).toBe('active');
        expect(statusOf(id, gone)).toBe('failed');
        expect(statusOf(id, saveWith(LAST_CAVE, won))).toBe('done');
    });

    it('FF7-28: says no other is ever lost', () => {
        const lost = catalogue.missions.filter(m => statusOf(m.id, saveWith(LAST_CAVE)) === 'failed').map(m => m.id);
        expect(lost.sort()).toEqual(['boss_rapps', 'quest_curse_ring', 'quest_flyers', 'quest_great_gospel', 'quest_piano', 'quest_wutai', 'weapon_aeris', 'weapon_barret', 'weapon_cait_sith']);
    });

    it('FF7-44: says what each quest needs, but for those that need nothing', () => {
        const nothing = ['party_yuffie', 'quest_wutai', 'weapon_aeris', 'weapon_cait_sith', 'weapon_cid', 'weapon_cloud'];
        const without = catalogue.missions.filter(m => m.needsText === undefined).map(m => m.id);
        expect(without.filter(id => !nothing.includes(id))).toEqual([]);
        expect(1 - without.length / catalogue.missions.length).toBeGreaterThan(0.8);
    });

    it('FF7-44: opens four quests in five on the Map, and the others can be anywhere', () => {
        const nowhere = catalogue.missions.filter(m => m.pins === undefined).map(m => m.id);
        expect(nowhere.sort()).toEqual(['boss_emerald', 'boss_ruby', 'boss_ultimate_weapon', 'party_yuffie', 'weapon_cloud']);
    });

    it('FF7-44: a quest’s pin has its words and its tick, and waits for the same point of the story', () => {
        const people = [...Array.from({ length: 4 }, () => [[]]), [placed(4, 5, 6)], [placed(1, 2, 3)]];
        const [pin, more] = ff7QuestPins(342, peopleBytes(people), ([x, y, z]) => [x, z, y]);
        expect(more).toBeUndefined();
        const { title, detail, done, revealWhen } = mission('quest_kalm_traveller');
        expect(pin).toMatchObject({ id: 'side_quest_kalm_traveller', label: title, context: detail, world: [1, 3, 2], collectedBy: done, revealWhen, contextRevealWhen: revealWhen, hiddenWhen: { any: [{ not: revealWhen }] } });
        expect(ff7QuestPins(341, peopleBytes(people), () => [0, 0, 0])).toEqual([]);
        expect(() => ff7QuestPins(342, peopleBytes([[[]]]), () => [0, 0, 0])).toThrow(/nobody where the side quest quest-kalm-traveller is/);
        /* one that can be lost leaves the Map with it */
        const [lost] = ff7QuestPins(79, peopleBytes(people), () => [0, 0, 0]);
        const { failed, revealWhen: told } = mission('quest_great_gospel');
        expect(lost?.hiddenWhen).toEqual({ any: [{ not: { counter: 'storyProgress', gte: 566 } }, failed, { not: told }] });
    });

    it('FF7-44: a quest whose place moves opens the one it is at now, and has a pin at no other', () => {
        const people = peopleBytes(Array.from({ length: 13 }, () => [placed(1, 2, 3)]));
        for (const [story, there] of [[1033, 717], [1119, 717], [1120, 714], [LAST_CAVE, 714]] as const) {
            const state = saveWith(story);
            const holdsNow = (c: Condition | undefined): boolean => c === undefined || evaluate(c, state, createEvaluationContext(catalogue, state)) === 'met';
            const opened = mission('quest_contain').pins?.filter(p => holdsNow(p.when)).map(p => p.locationId);
            expect(opened, `at ${story}`).toEqual([`field-${there}`]);
            const drawn = [714, 717].filter(field => ff7QuestPins(field, people, () => [0, 0, 0]).some(p => p.id === 'side_quest_contain' && p.hiddenWhen && !holdsNow(p.hiddenWhen)));
            expect(drawn, `at ${story}`).toEqual([there]);
        }
    });
});
