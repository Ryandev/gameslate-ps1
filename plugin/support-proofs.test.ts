import fs from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const here = new URL('./', import.meta.url);
const RecordSchema = z.object({ features: z.record(z.string(), z.object({ note: z.string().optional(), seen: z.string().optional() })) });
type Features = z.infer<typeof RecordSchema>['features'];

const isOff = (options: ts.Expression | undefined): boolean =>
    options !== undefined && ts.isObjectLiteralExpression(options) && options.properties.some(p => /^(skip|todo): *true$/.test(p.getText()));
/** `it` of `it.skip`, `it.each(rows)` and `it.runIf(disc)`, with the words after it. */
function calledAs(callee: ts.Expression): readonly string[] {
    if (ts.isIdentifier(callee)) return [callee.text];
    if (ts.isPropertyAccessExpression(callee)) return [...calledAs(callee.expression), callee.name.text];
    return ts.isCallExpression(callee) ? calledAs(callee.expression) : [];
}

/** The names of a file's tests, without the ids before them. One that is switched off, or in a group that is, isn't among them. */
function testNames(source: string): string[] {
    const names: string[] = [];
    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) {
            const [what = '', ...how] = calledAs(node.expression);
            const [title, options] = node.arguments;
            if (['describe', 'it', 'test'].includes(what) && title !== undefined && ts.isStringLiteralLike(title)) {
                if (how.includes('skip') || how.includes('todo') || isOff(options)) return;
                if (what !== 'describe') names.push(title.text.replace(/^[A-Z][A-Z0-9]*-\d+[^:]*: /, ''));
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile('a.test.ts', source, ts.ScriptTarget.Latest, true));
    return names;
}

/** The marks whose record names a test that isn't among `names`. */
function namesNoTest(features: Features, names: ReadonlySet<string>): string[] {
    return Object.entries(features).flatMap(([id, { seen = '', note = '' }]) => {
        const said = [seen, note].filter(text => /\btests?\b/i.test(text));
        const named = said.flatMap(text => [...text.matchAll(/“([^”]+)”|"([^"]+)"/g)].map(([, curly, straight]) => curly ?? straight ?? ''));
        return named.filter(name => !names.has(name)).map(name => `${id}: ${name}`);
    });
}

const namesIn = (folder: URL): string[] => fs.readdirSync(folder).filter(name => name.endsWith('.test.ts')).flatMap(name => testNames(fs.readFileSync(new URL(name, folder), 'utf8')));
const games = fs.readdirSync(here).filter(name => fs.existsSync(new URL(`${name}/support.json`, here)));

describe('the support records', () => {
    it.each([
        ['is there', "it('draws the way out', () => {});", true],
        ['has ids before its name', "it('FF-01, FF-02: draws the way out', () => {});", true],
        ['runs for each row', "it.each([1])('draws the way out', () => {});", true],
        ['needs a disc', "describe.skipIf(!disc)('the disc', () => { it.runIf(disc)('draws the way out', { timeout: 9 }, () => {}); });", true],
        ['is gone', "it('names the inn', () => {});", false],
        ['is skipped', "it.skip('draws the way out', () => {});", false],
        ['is still to be written', "it.todo('draws the way out');", false],
        ['is in a skipped group', "describe.skip('the Map', () => { it('draws the way out', () => {}); });", false],
        ['is skipped by its options', "it('draws the way out', { skip: true }, () => {});", false],
        ['is in a group skipped by its options', "describe('the Map', { skip: true }, () => { it('draws the way out', () => {}); });", false],
        ['is in a comment', "/*\n    it('draws the way out', () => {});\n*/", false],
        ['has a longer name that ends so', "it('never draws the way out', () => {}); it('on a phone: draws the way out', () => {});", false],
        ['has a longer name that begins so', "it('draws the way out of a town', () => {});", false],
    ])('HONEST-04: tells whether a named test %s', (_, source, isThere) => {
        expect(namesNoTest({ mark: { seen: 'A test: “draws the way out”.' } }, new Set(testNames(source)))).toEqual(isThere ? [] : ['mark: draws the way out']);
    });

    it.each([
        ['A test: “names the inn”.', true],
        ['Held by a test: “names the inn”.', true],
        ['A test on the disc: "names the inn".', true],
        ['Two tests: “draws the way out” and “names the inn”.', true],
        ['Seen in the app: the sign says “Inn”.', false],
        ['A test reads every sign.', false],
    ])('HONEST-04: reads the name in %s', (text, isNamed) => {
        const missing = isNamed ? ['mark: names the inn'] : [];
        expect(namesNoTest({ mark: { seen: text } }, new Set(['draws the way out']))).toEqual(missing);
        expect(namesNoTest({ mark: { note: text } }, new Set(['draws the way out']))).toEqual(missing);
    });

    it('HONEST-04: there are records to read, and names in them', () => {
        const said = games.map(game => fs.readFileSync(new URL(`${game}/support.json`, here), 'utf8')).join('');
        expect(games.length).toBeGreaterThan(10);
        expect(said.match(/A test[^“"]*: “/g)?.length).toBeGreaterThan(30);
    });

    const shared = namesIn(here);
    it.each(games)('HONEST-04: every test that the record of %s names is there', game => {
        const { features } = RecordSchema.parse(JSON.parse(fs.readFileSync(new URL(`${game}/support.json`, here), 'utf8')));
        expect(namesNoTest(features, new Set([...shared, ...namesIn(new URL(`${game}/`, here))]))).toEqual([]);
    });
});
