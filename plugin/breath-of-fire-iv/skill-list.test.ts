import { CollectibleEntrySchema, evaluate, type CollectibleEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedBof4Console } from './console.fixtures.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { bof4StepNamed } from './story.js';
import { readBof4Raw, type Bof4Raw } from './raw.js';
import { bof4Known, bof4KnownCount, BOF4_KNOWN_COUNTER, BOF4_KNOWN_SET, BOF4_MAGIC, bof4SkillList, BOF4_SKILLS } from './skill-list.js';
import { bof4State } from './source.js';

const WORDS = new Map([[1, 'Lvl 1 Fire Magic vs one target Category: Fire'], [2, 'A gust. Category: Wind'], [3, 'More fire. Category: Fire'], [33, 'Mutes. Category: ST Change'], [84, 'Hits. Category: ST Down/Melee'], [85, '??? Category: Melee'], [86, 'Looks.']]);
function build(): CollectibleEntry[] {
    const [out] = bof4SkillList(n => ({ name: `Skill ${n}`, cost: n === 1 ? 3 : 0, words: WORDS.get(n) ?? '' }));
    const { skills } = JSON.parse(out?.kind === 'notes' ? out.json : '{}') as { skills: unknown[] };
    return skills.map(row => CollectibleEntrySchema.parse(row));
}
const rawOf = (): Bof4Raw => {
    const raw = readBof4Raw(seedBof4Console().memory);
    if (raw === null || raw === 'title') throw new Error('not read');
    return raw;
};

describe('BOF4-28: the magic and the skills', () => {
    it('are one list, each row with what it does and the AP it takes, under its kind in full', () => {
        const rows = build();
        const row = (n: number): unknown => { const found = rows.find(({ id }) => id === `skill_${n}`); return [found?.locationName, found?.reward]; };
        expect(row(1)).toEqual(['Fire', 'Lvl 1 Fire Magic vs one target. 3 AP.']);
        expect(row(33)).toEqual(['Strengthen and weaken', 'Mutes.']);
        expect(row(84)).toEqual(['Blows', 'Hits.']);
        expect(row(85)).toEqual(['Blows', undefined]);
        expect(row(86)).toEqual(['Others', 'Looks.']);
        /* one kind is together, though another spell is between */
        expect(rows.slice(0, 3).map(({ id }) => id)).toEqual(['skill_1', 'skill_3', 'skill_2']);
        expect(BOF4_MAGIC.filter(n => BOF4_SKILLS.includes(n))).toEqual([]);
    });
    it('ticks what somebody met knows, and leaves the rows of the other list untracked', () => {
        const state = bof4State(rawOf(), 1, BOF4_ALL_GROUPS);
        if (state === null) throw new Error('no state');
        const rows = build();
        const known = rows.flatMap(({ id, collectedBy }) => (collectedBy && evaluate(collectedBy, state) === 'met' ? [id] : []));
        expect(known.length).toBeGreaterThan(0);
        expect(state.counters?.[BOF4_KNOWN_COUNTER]).toBe(known.length);
        expect(rows.filter(({ collectedBy }) => collectedBy === undefined).map(({ id }) => id).sort()).toEqual(BOF4_SKILLS.map(n => `skill_${n}`).sort());
        expect(bof4State(rawOf(), 1, new Set([...BOF4_ALL_GROUPS].filter(group => group !== 'magic')))?.flagSets?.[BOF4_KNOWN_SET]).toBeUndefined();
    });
    it('counts nobody who isn’t met yet', () => {
        const raw = rawOf();
        const [first] = raw.party;
        const alone = { ...raw, party: first ? [first] : [], marks: raw.marks.map(() => 0) };
        const nina = raw.everybody.find(({ who }) => who === 1);
        expect(bof4KnownCount(bof4Known(alone))).toBe(new Set([...(first?.magic ?? []), ...(nina?.magic ?? [])]).size);
        const { mark: [part, bit] } = bof4StepNamed('mist');
        const later = { ...alone, marks: alone.marks.map((byte, i) => (i === part * 4 + (bit >> 3) ? byte | (1 << (bit & 7)) : byte)) };
        expect(bof4KnownCount(bof4Known(later))).toBeGreaterThan(bof4KnownCount(bof4Known(alone)));
    });
});
