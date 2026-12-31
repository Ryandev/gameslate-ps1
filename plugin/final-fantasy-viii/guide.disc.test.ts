import { describe, expect, it } from 'vitest';
import { Ff8Archive } from './archive.js';
import { ff8DiscsOf } from './assets.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { readFf8Field } from './field-file.js';
import { FF8_CARDS } from './names.js';
import { scanFf8Script, type Ff8Told } from './script-run.js';
import { OP, readFf8Script } from './script.js';
import { FF8_SIDES } from './side-quests.js';
import { FF8_STEPS, FF8_STORY_END, FF8_TOWNS_SHUT } from './steps.js';
import { FF8_WORLD_REDRAWN_AT } from './places.js';
import { readFf8Text } from './text.js';
import { FF8_WAYS, readFf8WayFields } from './world-ways.js';

/* The guide against what the scripts of a player's own four discs do. */
const SWEEP_MS = 900_000;
const STORY = 256;
const POPS: readonly number[] = [OP.popByte, OP.popWord, OP.popLong];
const isSetTo = ({ op, value, stack }: Ff8Told, variable: number, is: (put: number | null) => boolean): boolean => POPS.includes(op) && value === variable && is(stack.at(-1) ?? null);

describe.skipIf(DISCS.length < 4)('Final Fantasy VIII’s guide, on the four discs', () => {
    const discs = DISCS.map(({ number, path }) => ({ number, disc: openDisc(path) })).map(({ number, disc }) => ({ number, disc, archive: new Ff8Archive(disc) }));
    const told = new Map<number, Ff8Told[]>();
    const discsWith = (field: number): number[] => discs.filter(d => d.archive.fields.has(field)).map(d => d.number);
    const toldIn = (field: number): Ff8Told[] => {
        const known = told.get(field);
        if (known) return known;
        const archive = discs.find(d => d.archive.fields.has(field))?.archive;
        const files = archive?.fields.get(field);
        const list = archive && files ? readFf8Script(readFf8Field(archive.unpack(files.data)).script).flatMap(t => t.scripts.flatMap(scanFf8Script)) : [];
        told.set(field, list);
        return list;
    };

    it('FF8-15: a step is over at a count some script sets', { timeout: SWEEP_MS }, () => {
        const counts = new Set([...ff8DiscsOf(discs.map(d => d.disc)).fields.keys()].flatMap(field => toldIn(field).flatMap(t => (isSetTo(t, STORY, () => true) ? [t.stack.at(-1)] : []))));
        expect(counts.size).toBeGreaterThan(FF8_STEPS.length);
        expect(FF8_STEPS.filter(s => s.until !== FF8_STORY_END && !counts.has(s.until)).map(s => s.id)).toEqual([]);
    });

    it('FF8-09: the World Map is drawn anew where a script changes its ground beside that count of the story', { timeout: SWEEP_MS }, () => {
        /* the field that does it, and the variable for which ground it is */
        const [CHANGED_IN, GROUND] = [[776, 258, 549], 266];
        FF8_WORLD_REDRAWN_AT.forEach((count, i) => {
            const script = toldIn(CHANGED_IN[i] ?? -1);
            expect(script.some(t => isSetTo(t, GROUND, put => put === i + 1)), `${count}`).toBe(true);
            expect(script.some(t => isSetTo(t, STORY, put => put === count)), `${count}`).toBe(true);
        });
    });

    it('FF8-17: a side quest ticks by a mark that a script of the field named for it sets', { timeout: SWEEP_MS }, () => {
        const marks = FF8_SIDES.flatMap(({ id, marks: own = [] }) => own.map(m => ({ id, ...m })));
        expect(marks.length).toBeGreaterThan(40);
        const unset = marks.filter(({ variable, bit, field }) => !toldIn(field).some(t => t.marks === 8 * variable + Math.log2(bit) || isSetTo(t, variable, put => put !== null && (put & bit) !== 0)));
        expect(unset.map(m => `${m.id}: ${m.variable} bit ${m.bit} in ${m.field}`)).toEqual([]);
    });

    it('FF8-16, FF8-17: a way in is shut for good when its place is on no fourth disc, and what is behind it is missed', { timeout: SWEEP_MS }, () => {
        const fields = readFf8WayFields(discs[0]?.archive.worldEntrances() ?? new Uint8Array(0));
        const isLast = (way: number): boolean => discsWith(FF8_WAYS.find(w => w.way === way)?.field ?? fields[way] ?? -1).includes(4);
        expect(FF8_WAYS.filter(w => (w.gone === FF8_TOWNS_SHUT) === isLast(w.way)).filter(w => !(w.gone !== undefined && w.gone < FF8_TOWNS_SHUT)).map(w => w.way)).toEqual([]);
        const wrong = FF8_SIDES.filter(({ marks = [], lostFrom }) => marks.length > 0 && marks.every(m => !discsWith(m.field).includes(4)) !== (lostFrom !== undefined));
        expect(wrong.map(s => `${s.id}: ${s.lostFrom}, ${JSON.stringify(s.marks?.map(m => [m.field, discsWith(m.field)]))}`)).toEqual([]);
    });

    it('FF8-18: calls the cards what the boot program does, in its order', () => {
        const [first] = discs;
        const boot = first?.disc.listDir('').find(f => f.name.startsWith('SLUS_'));
        const program = boot && first ? first.disc.readRange(boot.lba, boot.size) : new Uint8Array(0);
        let at = 0x4f51a;
        const names = FF8_CARDS.map(() => {
            const name = readFf8Text(program, at);
            at = program.indexOf(0, at) + 1;
            return name;
        });
        expect(names).toEqual(FF8_CARDS);
    });
});
