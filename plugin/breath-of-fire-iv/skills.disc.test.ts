import { CollectibleEntrySchema, type CollectibleEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { BOF4_MAGIC, BOF4_SKILLS, BOF4_SKILLS_ASSET } from './skill-list.js';

let read: CollectibleEntry[] | undefined;
function rows(): CollectibleEntry[] {
    if (read) return read;
    const [built] = buildBof4Part(BOF4_SKILLS_ASSET, new Bof4Disc(openRom()));
    const { skills } = JSON.parse(built?.kind === 'notes' ? built.json : '{}') as { skills: unknown[] };
    return (read = skills.map(row => CollectibleEntrySchema.parse(row)));
}

describe.runIf(ROM)('BOF4-28: the magic and the skills, on the disc', () => {
    it('each have a name and, but for one or two the game itself keeps quiet about, words that can be read', () => {
        const all = rows();
        expect(all).toHaveLength(BOF4_MAGIC.length + BOF4_SKILLS.length);
        const said = all.map(({ name, reward }) => [name, typeof reward === 'string' ? reward : ''] as const);
        expect(said.filter(([name]) => !/^[A-Z][\w' ]+$/.test(name))).toEqual([]);
        expect(said.filter(([, words]) => /undefined|target\(s\)| {2}|Category|Enemy only|\]|[^ -~]/.test(words))).toEqual([]);
        expect(said.filter(([, words]) => !/[a-z]{3}/.test(words)).map(([name]) => name)).toEqual(['Distracted']);
    }, wholeGame);
    it('take the AP the game’s own menu gives', () => {
        /* eight rows of the menu in a run of 2026-12-31, by name: no number of the game's is written here, only their order */
        const cost = (name: string): number => {
            const reward = rows().find(row => row.name === name)?.reward;
            return Number(/(\d+) AP/.exec(typeof reward === 'string' ? reward : '')?.[1]);
        };
        const seen = ['Sever', 'Barrier', 'Heal', 'Cyclone', 'Rejuvenate', 'Raise Dead'].map(cost);
        expect([...seen].sort((a, b) => a - b)).toEqual(seen);
        expect([cost('Purify'), cost('Remedy')]).toEqual([cost('Sever'), cost('Cyclone')]);
    }, wholeGame);
});

describe.runIf(SAVES)('BOF4-28: what those in the saves know', () => {
    it('is only what the list of magic has, and never a skill of the other list', () => {
        const known = new Set(savesIn(SAVES).flatMap(({ raw }) => raw.everybody.flatMap(({ magic }) => magic)));
        expect(known.size).toBeGreaterThan(40);
        expect([...known].filter(n => !BOF4_MAGIC.includes(n))).toEqual([]);
    });
});
