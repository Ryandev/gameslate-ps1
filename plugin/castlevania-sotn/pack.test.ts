import { describe, expect, it } from 'vitest';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SOTN_MILESTONES, SOTN_SPELLS, SOTN_SUBWEAPONS } from './items.js';
import { sotnPack } from './pack.js';
import { sotnLocationName } from './places.js';

const ARROWS = /[↑↓←→↖↗↘↙]/;
const guide = (id: string) => sotnPack.catalogue.itemGuide?.find(g => g.id === id);

describe('Castlevania: Symphony of the Night pack', () => {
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
            expect(e.summary, e.id).not.toMatch(ARROWS);
        }
        const wolf = ref?.entries.find(e => e.id === 'ref_spell_wolf_charge');
        expect(wolf?.needs).toEqual(['relic_skill_of_wolf']);
        expect(wolf?.needsText).toBe('Wolf form');
    });

    it("HONEST-01: the README's Caveats mark each of Alucard's unseen values untested", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        for (const topic of [
            "Alucard's relics",
            "Alucard's spells",
            'Rings, Holy Glasses and heirlooms',
            "Alucard's stats",
            'Boss records, kills and play time',
            'Pause and map screens',
        ])
            expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(6);
    });
});
