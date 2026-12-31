import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { Ff8Archive } from './archive.js';
import { ff8DiscsOf } from './assets.js';
import { DISCS, openDisc } from './disc.fixtures.js';
import { readFf8Field } from './field-file.js';
import { ff8ScriptedFights, ff8SeenIn } from './foe-notes.js';
import { FF8_ELEMENTS, ff8FightsOn } from './foes.js';
import { FF8_CARDS } from './names.js';
import { scanFf8Script, type Ff8Told } from './script-run.js';
import { OP, readFf8Script } from './script.js';
import { FF8_SIDE_SECTIONS, FF8_SIDES } from './side-quests.js';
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
    const told = new Map<number, Ff8Told[][]>();
    const discsWith = (field: number): number[] => discs.filter(d => d.archive.fields.has(field)).map(d => d.number);
    const toldIn = (field: number): Ff8Told[] => scriptsIn(field).flat();
    const scriptsIn = (field: number): Ff8Told[][] => {
        const known = told.get(field);
        if (known) return known;
        const archive = discs.find(d => d.archive.fields.has(field))?.archive;
        const files = archive?.fields.get(field);
        const list = archive && files ? readFf8Script(readFf8Field(archive.unpack(files.data)).script).flatMap(t => t.scripts.map(scanFf8Script)) : [];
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

    it('FF8-19: an enemy of a set fight is named no sooner than the count its own script sets after it', { timeout: SWEEP_MS }, () => {
        const rooms = ff8DiscsOf(discs.map(d => d.disc)).fieldFights();
        const seen = ff8SeenIn(rooms);
        const fought = rooms.flatMap(room => scriptsIn(room.field).flatMap(script => {
            const at = script.findIndex(t => ff8ScriptedFights([t]).length > 0);
            const counts = script.slice(at + 1).filter(t => isSetTo(t, STORY, put => put !== null)).map(t => t.stack.at(-1) ?? 0);
            return at < 0 || counts.length === 0 ? [] : ff8ScriptedFights(script).map(fight => ({ fight, room, over: Math.min(...counts) }));
        }));
        expect(fought.length).toBeGreaterThan(15);
        expect(fought.filter(({ fight, room, over }) => seen(room, fight) < over).map(({ fight, room, over }) => `fight ${fight} in ${room.field}: named at ${seen(room, fight)}, over at ${over}`)).toEqual([]);
    });

    it('FF8-15, FF8-17: what is said to hurt an enemy, to heal it or to do nothing is what its own table says', () => {
        const [HURTS, HEALS, NOTHING] = [(h: number) => h > 100, (h: number) => h < 0, (h: number) => h === 0];
        const SAID: Readonly<Record<string, readonly (readonly [element: (typeof FF8_ELEMENTS)[number], foe: string, is: (harm: number) => boolean])[]>> = {
            step_cavern: [['Ice', 'Ifrit', HURTS], ['Fire', 'Ifrit', HEALS]], step_dollet_hill: [['Ice', 'Anacondaur', HURTS]], step_dollet_run: [['Thunder', 'X-ATM092', HURTS]],
            step_prison_top: [['Thunder', 'GIM52A', HURTS]], step_base_blow: [['Thunder', 'BGH251F2', HURTS]], step_md_level: [['Fire', 'Oilboyle', HURTS]], step_fh_soldiers: [['Thunder', 'BGH251F2', HURTS]],
            step_balamb_hotel: [['Wind', 'Fujin', HEALS], ['Thunder', 'Raijin', HEALS]], step_canyon: [['Ice', 'Ruby Dragon', HURTS], ['Holy', 'Ruby Dragon', HURTS]], step_pandora_first: [['Thunder', 'Mobile Type 8', HURTS]],
            diablos: [['Wind', 'Diablos', HURTS]], brothers: [['Earth', 'Minotaur', HEALS]], cactuar: [['Water', 'Jumbo Cactuar', HURTS]],
            bahamut: [['Ice', 'Ruby Dragon', HURTS], ['Holy', 'Ruby Dragon', HURTS], ['Thunder', 'Bahamut', NOTHING], ['Wind', 'Bahamut', NOTHING]],
        };
        const [first] = discs;
        const fights = first && ff8FightsOn(first.archive);
        guardNotNull(fights, 'no disc');
        const foes = Array.from({ length: 144 }, (_, n) => fights.foe(n)).filter(f => f !== null);
        const wrong = Object.entries(SAID).flatMap(([id, rows]) => rows.filter(([element, name, is]) => {
            const them = foes.filter(f => f.name === name);
            return them.length === 0 || !them.every(f => is(f.elements[FF8_ELEMENTS.indexOf(element)] ?? NaN));
        }).map(([element, name]) => `${id}: ${element}, ${name}`));
        expect(wrong).toEqual([]);
        /* and every advice that speaks of an element is in that table, with each it names */
        const advice = [...FF8_STEPS.map(s => ({ id: s.id, words: s.fight?.tip ?? '' })), ...FF8_SIDE_SECTIONS.filter(s => s.section === 'Guardian Forces' || s.section === 'Extra fights').flatMap(s => s.sides.map(({ id, detail = '' }) => ({ id, words: detail })))];
        const spoken = advice.flatMap(({ id, words }) => FF8_ELEMENTS.filter(e => new RegExp(`\\b${e}\\b`, 'i').test(words.replaceAll('Fire Cavern', ''))).map(e => `${id}: ${e}`));
        expect(spoken.sort()).toEqual(Object.entries(SAID).flatMap(([id, rows]) => rows.map(([element]) => `${id}: ${element}`)).sort());
    });

    it('FF8-05: the pillar’s own rooms are the pillar, and the caves the dream was in are the caves', () => {
        const rooms = ff8DiscsOf(discs.map(d => d.disc)).fieldFights().filter(f => f.code.startsWith('eb')).map(({ field, place }) => ({ isEarly: discsWith(field).includes(1), name: place }));
        expect(rooms.length).toBeGreaterThan(50);
        expect(new Set(rooms.filter(r => !r.isEarly).map(r => r.name))).toEqual(new Set(['Lunatic Pandora']));
        expect(new Set(rooms.filter(r => r.isEarly).map(r => r.name))).toEqual(new Set(['Centra- Excavation Site']));
        /* a step that sends the player inside shows a room, not the view of the thing from afar */
        expect(FF8_STEPS.filter(s => s.place === 487).map(s => s.id)).toEqual([]);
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
