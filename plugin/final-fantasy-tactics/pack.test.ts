import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FFT_HIDDEN_ITEMS_SET } from './hidden-items.js';
import { FFT_LEGENDARY_ARMS } from './items.js';
import { fftPack } from './pack.js';

const sideMissions = fftPack.catalogue.missions.filter(m => m.group === 'side');

describe('Final Fantasy Tactics pack: the design audit (2026-12-16)', () => {
    it('FACTS-03: a side quest is titled by its goal, its place in location and what it gives in detail', () => {
        expect(sideMissions.length).toBeGreaterThan(0);
        for (const m of sideMissions) {
            expect(m.title, m.id).not.toMatch(/[()]/);
            expect(m.title, m.id).not.toMatch(/ (in|at|for|via|atop) /);
            if (m.location) expect(m.title, m.id).not.toContain(m.location);
        }
        const byId = new Map(sideMissions.map(m => [m.id, m]));
        expect(byId.get('side_beowulf_reis_goland')?.location).toBe('Goland Colliery');
        expect(byId.get('side_beowulf_reis_goland')?.detail).toMatch(/Libra and Cancer/);
        expect(byId.get('side_deep_dungeon_serpentarius')?.detail).toMatch(/Serpentarius/);
        expect(byId.get('side_nelveska_temple')?.detail).toMatch(/Aquarius/);
    });

    it('FACTS-02: a Legendary Arm’s Where says where; Move-Find Item and Brave are on its Needs line', () => {
        const needing = FFT_LEGENDARY_ARMS.filter(a => a.needsText);
        expect(needing.length).toBe(8);
        for (const a of FFT_LEGENDARY_ARMS) {
            expect(a.where, a.id).not.toMatch(/Move-Find|Brave/);
        }
        for (const a of needing) expect(a.needsText, a.id).toMatch(/Move-Find Item/);
    });

    it('the README lists the 14 Legendary Arms the pack ships', () => {
        const readme = fs.readFileSync(new URL('./README.md', import.meta.url), 'utf8');
        const line = readme.split('\n').find(l => l.includes('**14 Legendary Weapons, Shields & Relics**'));
        const listed = [...(line ?? '').matchAll(/\(([^)]*`[^)]*)\) from `EVENT\/ITEM\.BIN`/g)]
            .flatMap(m => [...(m[1] ?? '').matchAll(/`([^`]+)`/g)].map(n => n[1]));
        expect(listed.sort()).toEqual(FFT_LEGENDARY_ARMS.map(a => a.label).sort());
    });

    it('FFT-13: declares the found bits its built pins ask for', () => {
        expect(fftPack.catalogue.flagSets).toContain(FFT_HIDDEN_ITEMS_SET);
    });

    it('the top row writes Chapter in full', () => {
        const labels = (fftPack.catalogue.counterRow ?? []).map(c => ('label' in c ? c.label : ''));
        expect(labels).toContain('Chapter');
        expect(labels).not.toContain('Ch');
    });
});
