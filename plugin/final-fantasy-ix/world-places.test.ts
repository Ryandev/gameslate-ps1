import { evaluate, guardNotNull, pinStandsOn, type GameState } from '@mabelguide/sdk';
import { join } from '../final-fantasy-vii/field.fixtures.js';
import { describe, expect, it } from 'vitest';
import { FF9_FOLDER, openFf9Archive } from './archive.js';
import { Ff9Discs } from './assets.js';
import { asksForPlace, byPlace, discOf, goToField, namesBytes, scriptBytes, squareTag, underStory, worldFiles, worldScriptBytes, type MadeUpBlock } from './files.fixtures.js';
import { FF9_MARKS_SET, FF9_WORLD_ID, ff9FieldLocation } from './places.js';
import { readFf9Script } from './script.js';
import { ff9Reached } from './script-run.js';
import { FF9_STEPS } from './steps.js';
import { readFf9NameList } from './text.js';
import { ff9PlaceEntered, ff9WaysIn } from './world-places.js';
import { ff9WorldAt } from './world-times.js';

const NOTHING = new Uint8Array(0);
const [EARLY, LATE] = [100, 9000];
const LISTS = [1, join(byPlace([[2, NOTHING]]), byPlace([[1, goToField(300)], [2, underStory(8800, goToField(1856), goToField(2450))]]))] as const;
const waysAt = (story: number, ...parts: readonly (readonly [number, Uint8Array])[]) => ff9WaysIn(readFf9Script(scriptBytes('World', [{ kind: 0, parts }])), story);

describe('FF9-10: the ways into places are what the World Map’s own scripts say', () => {
    it('goes from a square to its place’s number, and from the number to the field of that point of the story', () => {
        const town = [squareTag(4, 2, 1), asksForPlace(2)] as const;
        expect(waysAt(EARLY, town, LISTS)).toEqual([{ number: 2, field: 1856, squares: [{ column: 4, row: 2, happens: 1 }] }]);
        expect(waysAt(LATE, town, LISTS).map(w => w.field)).toEqual([2450]);
    });

    it('gives squares with no orders of their own the next part’s, and takes the place asked for by then', () => {
        const [first, second] = [[squareTag(4, 2, 1), NOTHING], [squareTag(5, 2, 1), underStory(8800, asksForPlace(1), asksForPlace(2))]] as const;
        expect(waysAt(EARLY, first, second, LISTS)).toMatchObject([{ number: 1, field: 300, squares: [{ column: 4 }, { column: 5 }] }]);
        expect(waysAt(LATE, first, second, LISTS)).toMatchObject([{ number: 2 }]);
    });

    it('leaves out a square with no place, and a place with no field', () => {
        expect(waysAt(EARLY, [squareTag(1, 1, 1), goToField(9)], [squareTag(2, 2, 1), asksForPlace(77)], LISTS)).toEqual([]);
    });

    it('goes both ways at a test it can’t work out, the nearest first', () => {
        const [thing] = readFf9Script(scriptBytes('A', [{ kind: 0, parts: [[0, byPlace([[1, goToField(5)], [2, goToField(6)]])]] }])).things;
        const fields = ff9Reached(thing?.parts[0]?.orders ?? [], { story: 0 }).flatMap(o => (o.order === 0x2b ? o.given : []));
        expect(fields).toEqual([5, 6]);
    });
});

describe('the World Map’s own list of names', () => {
    it.each([true, false])('is read line by line, whichever rows the block has (%s)', isLong => {
        expect(readFf9NameList(namesBytes(['Dummy', 'Dali', '', 'Treno'], isLong))).toEqual(['Dummy', 'Dali', null, 'Treno']);
    });
});

describe('the World Map with its places', () => {
    const [SEA, TOWN]: readonly MadeUpBlock[] = [{ isWater: true, kind: 57 }, { happens: 1 }];
    /* block 2, 1: its north-west square is column 4, row 2 */
    const blockAt = (column: number, row: number): MadeUpBlock | null => (column === 2 && row === 1 ? (TOWN ?? null) : (SEA ?? null));
    const script = (...parts: readonly (readonly [number, Uint8Array])[]) => worldScriptBytes([...parts, LISTS], ['Dummy', 'Cave', 'Town']);
    const [town, scene] = [[squareTag(4, 2, 1), asksForPlace(2)], [squareTag(4, 2, 1), asksForPlace(1)]] as const;
    const discs = new Ff9Discs([
        openFf9Archive(discOf({ ...worldFiles(blockAt, false, (column, row) => (column === 13 && row === 12 ? {} : blockAt(column, row))), [FF9_FOLDER.worlds]: [[9000, script(town)], [9003, script(town)], [9007, script(scene)]] })),
        openFf9Archive(discOf({ ...worldFiles(blockAt, true), [FF9_FOLDER.worlds]: [[9000, script(town)], [9003, script(town)]] })),
    ]);
    const exitsOf = (id: string) => {
        const place = discs.world(id, false).find(o => o.kind === 'location');
        guardNotNull(place, 'no place was built');
        return place.location.map?.layers[0]?.landmarks.filter(l => l.kind === 'exit') ?? [];
    };

    it('FF9-10: pins a place where one enters it, by the name the World Map has for it, and opens its field', () => {
        const [pin, ...others] = exitsOf(FF9_WORLD_ID);
        expect(others).toEqual([]);
        expect(pin).toMatchObject({ id: 'place_2', label: 'Town', opensPlace: 'field-1856' });
        const [x = 0, , z = 0] = pin?.world ?? [];
        expect([x, z].map(n => Math.floor(Math.abs(n) / 8192))).toEqual([4, 2]);
        expect(exitsOf(`${FF9_WORLD_ID}-last`)[0]?.opensPlace).toBe('field-2450');
    });

    it('FF9-25: has Next’s mark while a step is in the place, and no more of its name than before', () => {
        const [pin] = exitsOf(`${FF9_WORLD_ID}-later`);
        guardNotNull(pin, 'the town has no pin');
        const steps = FF9_STEPS.filter(s => s.way === 2);
        expect(steps.length).toBeGreaterThan(0);
        for (const { place } of steps) expect(pinStandsOn(pin, ff9FieldLocation(Number(place)))).toBe(true);
        expect(pinStandsOn(pin, ff9FieldLocation(FF9_STEPS.find(s => s.way === 6 && s.place !== 'world')?.place as number))).toBe(false);
        expect(pin.revealWhen).toEqual(ff9PlaceEntered(2));
    });

    it('FF9-10: names it once the save says it has been entered', () => {
        const state = (marks: readonly number[]): GameState => ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: FF9_WORLD_ID, position: null, objectives: {}, flags: {}, counters: {}, flagSets: { [FF9_MARKS_SET]: [...marks] } });
        const marks = Array.from({ length: 128 }, () => 0);
        expect(exitsOf(FF9_WORLD_ID)[0]?.revealWhen).toEqual(ff9PlaceEntered(2));
        expect(evaluate(ff9PlaceEntered(10), state(marks))).toBe('unmet');
        expect(evaluate(ff9PlaceEntered(10), state(marks.map((_, i) => (i === 93 ? 0b10 : 0))))).toBe('met');
        expect(evaluate(ff9PlaceEntered(10), state(marks.map((_, i) => (i === 92 ? 0b10 : 0))))).toBe('unmet');
    });

    it('FF9-11: is drawn as it is by that point of the story', () => {
        expect([0, 4990, 4991, 11_089, 11_090, 12_000, 12_001].map(story => ff9WorldAt(story)?.id.slice(FF9_WORLD_ID.length))).toEqual(['', '', '-later', '-later', '-last', '-last', undefined]);
        expect(discs.worlds.map(w => w.id)).toEqual([FF9_WORLD_ID, `${FF9_WORLD_ID}-later`, `${FF9_WORLD_ID}-last`]);
        const [early, later] = [FF9_WORLD_ID, `${FF9_WORLD_ID}-later`].map(id => JSON.stringify(discs.world(id, false)[0]).replaceAll(id, ''));
        expect(early).not.toBe(later);
    });
});
