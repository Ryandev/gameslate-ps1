import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const here = new URL('./', import.meta.url);
const RecordSchema = z.object({ features: z.record(z.string(), z.object({ note: z.string().optional(), seen: z.string().optional() })) });
type Features = z.infer<typeof RecordSchema>['features'];

/** The marks whose record names a test that isn't in `tests`: a test's own name, whatever ids stand before it, and not a skipped one's. */
function namesNoTest(features: Features, tests: string): string[] {
    return Object.entries(features).flatMap(([id, { seen, note }]) => {
        const said = [seen, note].filter(text => text?.startsWith('A test'));
        const named = said.flatMap(text => [...(text ?? '').matchAll(/“([^”]+)”/g)].map(([, name]) => name));
        return named.filter(name => !['\'', '"', '`'].some(q => tests.split('\n').some(line => /^\s*it\(/.test(line) && (line.includes(`(${q}${name}${q},`) || line.includes(`: ${name}${q},`))))).map(name => `${id}: “${name}”`);
    });
}

const testsIn = (folder: URL): string => fs.readdirSync(folder).filter(name => name.endsWith('.test.ts')).map(name => fs.readFileSync(new URL(name, folder), 'utf8')).join('\n');
const games = fs.readdirSync(here).filter(name => fs.existsSync(new URL(`${name}/support.json`, here)));

describe('the support records', () => {
    it('HONEST-04: finds a named test that is gone, renamed or skipped', () => {
        const tests = ["    it('FF-01: draws the way out', () => {", "    it.skip('FF-02: counts the chests', () => {", '    it("tells of the king\'s road", () => {'].join('\n');
        const seen = (name: string) => ({ seen: `A test: “${name}”.` });
        const features = { there: seen('draws the way out'), quoted: seen("tells of the king's road"), skipped: seen('counts the chests'), cut: seen('draws the way'), gone: seen('names the inn'), unnamed: { seen: 'Seen in the app.' }, look: { seen: 'Seen in the app: “Inn”.' } };
        expect(namesNoTest(features, tests)).toEqual(['skipped: “counts the chests”', 'cut: “draws the way”', 'gone: “names the inn”']);
    });

    it('HONEST-04: there are records to read', () => {
        expect(games.length).toBeGreaterThan(10);
    });

    it.each(games)('HONEST-04: every test that the record of %s names is there', game => {
        const { features } = RecordSchema.parse(JSON.parse(fs.readFileSync(new URL(`${game}/support.json`, here), 'utf8')));
        expect(namesNoTest(features, `${testsIn(new URL(`${game}/`, here))}\n${testsIn(here)}`)).toEqual([]);
    });
});
