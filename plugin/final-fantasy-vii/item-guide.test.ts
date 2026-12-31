import { createEvaluationContext, evaluate, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateAt, withMarks } from './guide.fixtures.js';
import { FF7_ITEM_GUIDE, ff7SourcesOf, ff7WordsOf } from './item-guide.js';
import { FF7_ITEM_PLACES, FF7_SECOND_VISIT, type Ff7ItemPlace } from './item-places.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7Pack } from './pack.js';
import { ff7FieldLocation } from './places.js';
import { FF7_STEP_PLACE } from './steps.js';
import { FF7_ITEMS } from './things.js';

const { catalogue } = ff7Pack;

function cardOf(label: string): ReferenceEntry {
    const entry = FF7_ITEM_GUIDE.find(e => e.title === label);
    if (!entry) throw new Error(`no card for ${label}`);
    return entry;
}
function markOf(pinId: string): { index: number; bit: number } {
    const [, index, bit] = /^find_f\d+_(\d+)_(\d)$/.exec(pinId) ?? [];
    if (index === undefined) throw new Error(`${pinId} has no mark`);
    return { index: Number(index), bit: Number(bit) };
}
const holds = (when: Parameters<typeof evaluate>[0] | undefined, story: number, marks: Parameters<typeof withMarks>[1][] = []): boolean => {
    const state = withMarks(stateAt(story), ...marks);
    return when === undefined || evaluate(when, state, createEvaluationContext(catalogue, state)) === 'met';
};
const rowsAt = (label: string, story: number, marks: Parameters<typeof withMarks>[1][] = []): string[] => (cardOf(label).rows ?? []).filter(row => holds(row.revealWhen, story, marks)).map(row => row.label);
const pinAt = (label: string, story: number, marks: Parameters<typeof withMarks>[1][] = []): string | undefined => cardOf(label).pins?.find(pin => holds(pin.when, story, marks))?.pinId;

/** Is there something to pick up at this place, as its cards say: none of it taken, the story at `story`, the player in `field`. */
function isOpenAt(name: string, story: number, { field = 0, bag = [] }: { readonly field?: number; readonly bag?: readonly string[] } = {}): boolean {
    const source = FF7_ITEMS.flatMap(i => ff7SourcesOf(i.id)).find(s => s.place.name === name && s.how === 'lying');
    if (!source) throw new Error(`nothing lies in ${name}`);
    const state = stateAt(story, ff7FieldLocation(field), bag);
    return evaluate(source.when, state, createEvaluationContext(catalogue, state)) === 'met';
}

/** The places a line names, the longest name first, so that "Da-chao, above Wutai" isn't Wutai too. */
function placesNamed(line: string): Ff7ItemPlace[] {
    const nameOf = (p: Ff7ItemPlace): string => (p.name === 'Midgar' ? 'under Midgar' : p.name.replace(/^The /, ''));
    let rest = line;
    return [...FF7_ITEM_PLACES].sort((a, b) => nameOf(b).length - nameOf(a).length).filter(p => {
        const isNamed = rest.includes(nameOf(p));
        rest = rest.replaceAll(nameOf(p), '');
        return isNamed;
    });
}

describe('Final Fantasy VII: what a tap on a thing says', () => {
    it('FF7-35: every thing the game has says what it does and where it is from, but for three it never gives', () => {
        const things = FF7_ITEMS.filter(i => !i.id.startsWith('char_'));
        const told = new Set(FF7_ITEM_GUIDE.map(e => e.item));
        expect(things.filter(i => !told.has(i.id)).map(i => i.id)).toEqual(['key_14', 'key_25', 'key_26']);
        expect(FF7_ITEM_GUIDE.filter(e => !e.summary || !(e.where ?? e.droppedBy)).map(e => e.title)).toEqual([]);
        /* a card's words are of that thing: none is left for a number that has none */
        expect(FF7_ITEM_GUIDE.length).toBe(things.length - 3);
    });

    it('FF7-35: a later place stays off the card until the story is there', () => {
        expect(rowsAt('Megalixir', 335)).toEqual([]);
        expect(cardOf('Megalixir').where).toBe('To pick up in Kalm.');
        expect(rowsAt('Megalixir', 677)).toEqual(['The cave behind the Forgotten Capital', 'Gaea’s Cliff']);
        /* and goes from it once what lay there is taken */
        const caves = ff7SourcesOf('item_6').filter(s => s.place.name === 'The cave behind the Forgotten Capital').map(s => markOf(s.pinId));
        expect(rowsAt('Megalixir', 677, caves)).toEqual(['Gaea’s Cliff']);
        /* an enemy may have given it before its first place: then that waits as well */
        expect(cardOf('Edincoat').where).toBeUndefined();
        expect([rowsAt('Edincoat', 1007), rowsAt('Edincoat', 1008)]).toEqual([[], ['Rocket Town']]);
        /* one is in the first line for good, so nothing that lies anywhere names a place in it that comes late and that an enemy's gift comes before */
        const tooSoon = FF7_ITEM_GUIDE.filter(e => e.where?.includes('Northern Cave') && !['Save Crystal'].includes(e.title)).map(e => e.title);
        expect(tooSoon.filter(title => (ff7SourcesOf(cardOf(title).item ?? '')[0]?.from ?? 1604) < 1604)).toEqual([]);
    });

    it('FF7-35: what is stolen or had by Morph is said under Where, for the disc’s own drops take the place of the other line', () => {
        expect(FF7_ITEM_GUIDE.filter(e => /steal|Morph/.test(e.droppedBy ?? '') && !/ drops? it/.test(e.droppedBy ?? '')).map(e => e.title)).toEqual([]);
        expect(cardOf('Smoke Bomb').where).toBe('Smoggers in Midgar’s fifth reactor have it to steal.');
    });

    it('FF7-35: Show on map leads to one that is reached and not taken, and to nothing else', () => {
        const [first] = ff7SourcesOf('item_6');
        const taken = [markOf(first?.pinId ?? '')];
        expect(pinAt('Megalixir', 334)).toBeUndefined();
        expect(pinAt('Megalixir', 335)).toBe(first?.pinId);
        expect(pinAt('Megalixir', 335, taken)).toBeUndefined();
        /* what Midgar keeps shut isn't pointed at once it is left */
        for (const { place } of ff7SourcesOf('item_5')) if (place.name === 'The Shinra building') expect(place.until).toBe(335);
    });

    const KEY = { bag: ['key_29'] };
    const [IN_THE_CAVE, OUTSIDE] = [{ field: 546 }, { field: 540 }];
    it.each([
        ['The Sector 5 slums', 334, {}, true], ['The Sector 5 slums', 340, {}, false], ['The Sector 5 slums', 700, {}, false], ['The Sector 5 slums', 700, KEY, true],
        ['The park of Sector 6', 334, {}, true], ['The park of Sector 6', 700, {}, false], ['The park of Sector 6', 700, KEY, true],
        ['Wall Market', 334, {}, true], ['Wall Market', 700, {}, false], ['Wall Market', 700, KEY, true],
        ['Don Corneo’s mansion', 700, KEY, false],
        ['The Cave of the Gi', 513, OUTSIDE, true], ['The Cave of the Gi', 514, IN_THE_CAVE, true], ['The Cave of the Gi', 514, OUTSIDE, false],
        ['Gaea’s Cliff', 998, {}, true], ['Gaea’s Cliff', 999, {}, false],
        ['The Whirlwind Maze', 999, {}, true], ['The Whirlwind Maze', 1000, {}, false],
    ] as const)('FF7-35: what lies in %s at %i (%o): to be had %s', (name, story, where, isOpen) => {
        expect(isOpenAt(name, story, where)).toBe(isOpen);
    });

    it('FF7-35: what North Corel has only after the train isn’t looked for on the first visit', () => {
        expect(cardOf('Ultima').where).toBe('To pick up in North Corel, on a later visit.');
        expect([pinAt('Ultima', 427), pinAt('Ultima', 1107)]).toEqual([undefined, undefined]);
        expect(pinAt('Ultima', 1108)).toMatch(/^find_f45[14]_/);
    });

    it('FF7-35: a shop in a place that is shut is not on sale', () => {
        const buster = FF7_ITEMS.filter(i => ff7SourcesOf(i.id).some(s => s.place.name === 'Wall Market' && s.how === 'sold'));
        expect(buster.length).toBeGreaterThan(5);
        for (const { label } of buster) expect(rowsAt(label, 500), label).not.toContain('Wall Market');
    });

    /* lines whose thing the place still gives, and why */
    const STILL_THERE: Readonly<Record<string, string>> = {
        step_chocobo_race: 'no script shuts the jockeys’ room; that one is kept out of it later is a guide’s word',
    };
    it('FF7-35: what the walkthrough says is lost for good lies in a place that shuts', () => {
        const held = WALKTHROUGH.flatMap(c => c.steps).flatMap(({ id, missable = [] }) => missable.flatMap(({ what }) => {
            const at = FF7_STEP_PLACE[id];
            const isHere = ({ fields }: Ff7ItemPlace): boolean => fields.some(([first, last]) => typeof at === 'number' && first <= at && at <= last);
            const named = FF7_ITEMS.filter(i => what.includes(i.label)).flatMap(i => ff7SourcesOf(i.id)).filter(s => s.how === 'lying');
            const here = named.find(s => isHere(s.place) || (id === 'step_raid_hq' && s.place === FF7_SECOND_VISIT));
            return here ? [{ id, shuts: here.place.until !== undefined }] : [];
        }));
        expect(held.length).toBeGreaterThanOrEqual(15);
        expect(held.map(h => h.id)).toEqual(expect.arrayContaining(['step_cave_gi', 'step_gaea_lower', 'step_temple_maze', 'step_junon_reactor', 'step_raid_hq']));
        expect(held.filter(h => !h.shuts).map(h => h.id)).toEqual(Object.keys(STILL_THERE));
    });

    it('FF7-35: what a card says at once names one place, and each later one waits for the story', () => {
        const several = (line: string): boolean => placesNamed(line).length > 1;
        /* how the line read that this is here for */
        expect(several('Smoggers in Midgar’s fifth reactor have it to steal, and Edgeheads round Wutai drop it.')).toBe(true);
        expect(several('Garudas above Wutai drop it.')).toBe(false);
        expect(FF7_ITEM_GUIDE.filter(e => several(e.where ?? '') || several(e.droppedBy ?? '')).map(e => e.title)).toEqual([]);
    });

    const SNOW_BEATEN = { index: 199, bit: 2 };
    const RUDE_FOUGHT = { index: 389, bit: 2 };
    /* each later place, the first number it is told at, and the number or the mark it goes at; none where one can always go back */
    const LATER: readonly (readonly [label: string, where: string, from: number, gone?: number | typeof SNOW_BEATEN])[] = [
        ['Smoke Bomb', 'Wutai', 566], ['Spider Web', 'Gongaga', 469], ['Ice Crystal', 'The Great Glacier', 677, SNOW_BEATEN], ['Deadly Waste', 'Junon’s tunnels', 1253],
        ['M-Tentacles', 'Gaea’s Cliff', 677, 999], ['Stardust', 'Under Midgar', 1601, 1604], ['Vagyrisk Claw', 'Cosmo Canyon', 469], ['Light Curtain', 'Da-chao, above Wutai', 566],
        ['8inch Cannon', 'Under Midgar', 1601, 1604], ['Gigas Armlet', 'The way to the Whirlwind Maze', 677, 1000], ['Dragon Armlet', 'Gaea’s Cliff', 677, 999],
        ['Ziedrich', 'Rocket Town', 1308, RUDE_FOUGHT], ['Protect Ring', 'The Northern Cave', 1604], ['Master Command', 'Cosmo Canyon', 1389], ['Master Magic', 'Cosmo Canyon', 1389], ['Master Summon', 'Cosmo Canyon', 1389],
    ];
    it('FF7-35: the table below has every later place our words name', () => {
        const ours = FF7_ITEMS.flatMap(i => (ff7WordsOf(i.id)?.later ?? []).map(() => i.label));
        expect(ours.sort()).toEqual(LATER.map(([label]) => label).sort());
    });
    it.each(LATER.map(row => ({ row, label: row[0], where: row[1] })))('FF7-35: $label is said to be had in $where from its own number on, and no longer than it is there', ({ row: [label, where, from, gone] }) => {
        const LAST = 1999;
        const isTold = (story: number, marks: Parameters<typeof withMarks>[1][] = []): boolean => rowsAt(label, story, marks).includes(where);
        expect(`${cardOf(label).where} ${cardOf(label).droppedBy}`).not.toContain(where);
        expect([isTold(1), isTold(from - 1), isTold(from)]).toEqual([false, false, true]);
        if (typeof gone === 'number') expect([isTold(gone - 1), isTold(gone), isTold(LAST)]).toEqual([true, false, false]);
        else expect([isTold(LAST), isTold(from, gone ? [gone] : []), isTold(LAST, gone ? [gone] : [])]).toEqual([true, !gone, !gone]);
    });

    it('FF7-35: a shop is pointed at only while it has the thing', () => {
        const hardedge = cardOf('Hardedge').pins ?? [];
        const junon = hardedge.find(p => p.pinId.startsWith('shop_f3'));
        expect([399, 400, 1007, 1008].map(story => holds(junon?.when, story))).toEqual([false, true, true, false]);
        const later = cardOf('Wizer Staff').pins ?? [];
        expect([1007, 1008].map(story => holds(later[0]?.when, story))).toEqual([false, true]);
    });

    it('FF7-35: a thing sold in nearly every town says so, not a list of towns', () => {
        expect(cardOf('Potion').where).toBe('Most shops for items sell it.');
        expect(cardOf('Restore').where).toBe('Most shops for materia sell it.');
        expect(cardOf('Potion').rows).toBeUndefined();
    });

    it('FF7-35: a weapon says whose it is and what sets it apart', () => {
        expect(ff7WordsOf('item_140')?.does).toBe('A sword for Cloud. Materia grows three times as fast in it.');
        expect(ff7WordsOf('item_175')?.does).toContain('A gun or a tool for Barret’s arm.');
        expect(ff7WordsOf('item_175')?.does).toContain('It hits as hard from the back row.');
        expect(ff7WordsOf('char_0')).toBeUndefined();
    });

    it('FF7-35: every place in the list has something, in the story’s order', () => {
        const used = new Set(FF7_ITEMS.flatMap(({ id }) => ff7SourcesOf(id).map(s => s.place.name)));
        expect(FF7_ITEM_PLACES.map(p => p.name).filter(name => !used.has(name))).toEqual([]);
        const fields = FF7_ITEM_PLACES.flatMap(p => p.fields.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
        expect(new Set(fields).size).toBe(fields.length);
    });
});
