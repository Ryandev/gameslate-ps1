import { describe, expect, it } from 'vitest';
import { BOF4_RAM, BOF4_SAVE } from './addresses.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { readEmi } from './emi.js';
import { BOF4_HELD_LISTS, BOF4_NAMES, BOF4_PEOPLE } from './names.js';
import { BOF4_THERE_BYTES } from './there.js';
import { BOF4_MASTERS, BOF4_SHAPES } from './masters.js';
import { BOF4_LAST_CHANCES } from './on-the-side.js';
import { BOF4_PLACES } from './places.js';
import type { Bof4Program } from './program.js';
import { BOF4_STEPS, type Bof4Step } from './story.js';
import { BOF4_CHESTS_SET } from './treasure.js';

/* The story and the lists held to the player's own disc. */
const [SETS, CLEARS] = [0x3d, 0x3e];

/** Where these bytes lie in a map's own part. Three can also lie there by chance: this can prove a step wrong, and is no more than a sign that it is right. */
function has(program: Bof4Program, bytes: readonly number[]): boolean {
    for (let at = program.base; program.has(at + bytes.length - 1); at++) if (bytes.every((byte, i) => program.u8(at + i) === byte)) return true;
    return false;
}

/** Marks that are set somewhere else than where the step sends the player: in a scene of no place, or in the next one. */
const SET_IN: Readonly<Record<string, string>> = {
    step_night: 'S040', step_wealthy_man: 'S046', step_crane: 'E032', step_flats: 'D001', step_throne: 'D166', step_cut: 'E069',
};
/** Set by the map's own code, which calls the game's routine for it, and not by one of its scripts. */
const BY_CODE = ['step_valley', 'step_synesta', 'step_crane', 'step_town_of_soldiers', 'step_held', 'step_herb'];
const [CALL_SETS, LOADS_BIT, ADDS] = [0x0c0645f5, 0x2405, 0x09];
/** Whether the map's code calls that routine for this mark: the two loads of what it is given lie a few orders round the call. */
function callsFor(program: Bof4Program, [part, bit]: Bof4Step['mark']): boolean {
    const [NEAR, WORD] = [15, 4];
    /* the address of the part's marks is made whole, or from where the save begins */
    const list = [BOF4_RAM.save + BOF4_SAVE.marks + part * 4, BOF4_SAVE.marks + part * 4].map(at => at & 0xffff);
    const isBit = (order: number): boolean => order === ((LOADS_BIT << 16) | bit) >>> 0;
    const isPart = (order: number): boolean => order >>> 26 === ADDS && list.includes(order & 0xffff);
    for (let at = program.base; program.has(at + WORD - 1); at += WORD) {
        if (program.u32(at) !== CALL_SETS) continue;
        const round = Array.from({ length: NEAR + 1 }, (_, i) => at + WORD - i * WORD).filter(a => program.has(a) && program.has(a + WORD - 1)).map(a => program.u32(a));
        if (round.some(isBit) && round.some(isPart)) return true;
    }
    return false;
}

const filesOf = (step: Bof4Step): readonly string[] => [...(BOF4_PLACES.find(p => p.id === step.at)?.files ?? []), ...(SET_IN[step.id] ? [SET_IN[step.id] ?? ''] : [])];

describe('Breath of Fire IV’s story, on the disc', () => {
    it.runIf(ROM)('BOF4-14: ends each step by a mark that a script sets in that place, and that none there takes back', () => {
        const disc = new Bof4Disc(openRom());
        const inFiles = (kind: number, step: Bof4Step, files: readonly string[]): boolean => files.some(file => has(disc.map(file).program, [kind, ...step.mark]));
        expect(BOF4_STEPS.filter(s => !inFiles(SETS, s, filesOf(s))).map(s => s.id)).toEqual(BY_CODE);
        expect(BOF4_STEPS.filter(s => filesOf(s).some(file => callsFor(disc.map(file).program, s.mark))).map(s => s.id)).toEqual(expect.arrayContaining(BY_CODE));
        expect(BOF4_STEPS.filter(s => inFiles(CLEARS, s, filesOf(s))).map(s => s.id)).toEqual([]);
        /* the reader does see a mark that isn’t there */
        expect(BOF4_STEPS.filter(s => inFiles(SETS, s, ['M000'])).length).toBeLessThan(10);
    }, wholeGame);

    it.runIf(ROM)('BOF4-18: calls what can be held by the names the disc gives', () => {
        const names = new Bof4Disc(openRom()).names;
        const KEY_LIST = 5;
        const wrong = BOF4_HELD_LISTS.flatMap((list, n) => BOF4_NAMES[list].flatMap((name, item) => ((names.find(list === 'key' ? KEY_LIST : n, item)?.trim() ?? '') === name ? [] : [`${list} ${item}: ${name}`])));
        expect(wrong).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-16: has what each master asks as the disc has it, where they live', () => {
        const disc = new Bof4Disc(openRom());
        /* how much is written as numbers of one, two or four bytes, one after another */
        const written = (marks: readonly number[], size: number): number[] => marks.flatMap(m => Array.from({ length: size }, (_, i) => (m >> (8 * i)) & 0xff));
        const missing = BOF4_MASTERS.filter(({ at, marks }) => !(BOF4_PLACES.find(p => p.id === at)?.files ?? []).some(file => [1, 2, 4].some(size => marks.every(m => m < 2 ** (8 * size)) && has(disc.map(file).program, written(marks, size)))));
        expect(missing.map(m => m.name)).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-23: calls each shape what the disc does, and what it does once it has grown', () => {
        const { names } = new Bof4Disc(openRom());
        const SKILLS = 4;
        for (const { skill, name, grown } of BOF4_SHAPES) expect([names.find(SKILLS, skill), ...(grown ? [names.find(SKILLS, skill + 1)] : [])]).toEqual([name, ...(grown ? [grown] : [])]);
    });

    it.runIf(ROM)('BOF4-17: has each chest told of as going away in its place, and in no other', () => {
        const disc = new Bof4Disc(openRom());
        const holding = (chest: number): string[] => [...new Set(BOF4_PLACES.flatMap(p => p.files.flatMap(file => disc.map(file).block.sections().flatMap(floors => (floors[0] && disc.map(file).treasures(floors[0].number, floors.length).some(t => t.set === BOF4_CHESTS_SET && t.mark === chest) ? [p.id] : [])))))];
        for (const { id, at, chests } of BOF4_LAST_CHANCES) for (const chest of chests) expect(holding(chest), `${id} ${chest}`).toEqual([at]);
    }, wholeGame);

    it.runIf(ROM)('BOF4-17: turns the player away from the Dam and from Soma for good, by the marks that end those steps', () => {
        const { program } = new Bof4Disc(openRom()).map('E005');
        /* the World Map's own code: is this mark set? then: is this where the player stands (row, column)? then the number of a line */
        const [IS_SET, IS_AT, MARKS, CALL] = [0x80191828, 0x801918f8, 0x8011b7d0, 0x0c000000];
        const call = (to: number): number => CALL | ((to & 0x0fffffff) >>> 2);
        const turnedAway: string[] = [];
        for (let at = program.base; program.has(at + 0x33); at += 4) {
            if (program.u32(at) !== call(IS_SET) || program.u32(at + 0x18) !== call(IS_AT) || program.u16(at + 0xe) !== 0x1040) continue;
            const mark = (program.u16(at - 4) - (MARKS & 0xffff)) / 4;
            turnedAway.push(`${mark}.${program.u16(at + 4)} at ${program.u8(at + 0x14)},${program.u8(at + 0x15)} line ${program.u16(at + 0x28)}`);
        }
        expect(turnedAway).toEqual(expect.arrayContaining(['1.9 at 83,56 line 20', '13.9 at 98,27 line 23']));
        const ends = (id: string) => BOF4_STEPS.find(s => s.id === `step_${id}`)?.mark;
        expect([ends('lift'), ends('soma')]).toEqual([[1, 9], [13, 9]]);
    });

    it.runIf(ROM)('BOF4-23: gives each shape in the place its Where names', () => {
        const disc = new Bof4Disc(openRom());
        const [GIVES, NONE] = [0x0c065794, 0x00002021];
        const given = BOF4_PLACES.flatMap(({ id, files }) => files.flatMap(file => {
            const { program } = disc.map(file);
            const shapes: string[] = [];
            /* the order after the call loads which shape */
            for (let at = program.base; program.has(at + 7); at += 4) if (program.u32(at) === GIVES) shapes.push(`${program.u32(at + 4) === NONE || program.u32(at) !== GIVES ? 0 : program.u16(at + 4)} ${id}`);
            return shapes;
        }));
        /* the other hero's third shape is given by the same routine, in the Sanctum */
        expect([...new Set(given)].filter(g => g !== '2 sanctum').sort()).toEqual(['0 tomb-first', ...BOF4_SHAPES.slice(1).map(({ at }, i) => `${i + 1} ${at}`)]);
        expect(BOF4_SHAPES[0]?.at).toBe('tomb-first');
    }, wholeGame);

    it.runIf(ROM)('BOF4-23: breaks the weak wall of En Jhou for the one its Where names, and for nobody else', () => {
        const disc = new Bof4Disc(openRom());
        /* who leads, by their number; the number it takes; and anybody else is sent past the rest */
        const [WHO_LEADS, IT_TAKES, NOBODY_ELSE] = [0x904300c0, 0x24020000, 0x1462];
        const lets = (file: string): (string | undefined)[] => {
            const { program } = disc.map(file);
            const names: (string | undefined)[] = [];
            for (let at = program.base; program.has(at + 11); at += 4) {
                if (program.u32(at) === WHO_LEADS && (program.u32(at + 4) & 0xffff0000) === IT_TAKES && program.u32(at + 8) >>> 16 === NOBODY_ELSE) names.push(BOF4_PEOPLE[program.u16(at + 4)]);
            }
            return names;
        };
        const mutant = BOF4_SHAPES.find(s => s.at === 'en-jhou');
        expect((BOF4_PLACES.find(p => p.id === mutant?.at)?.files ?? []).flatMap(lets)).toEqual(['Ershin']);
        expect(mutant?.where).toContain('Ershin');
    });

    it.runIf(ROM)('BOF4-10: knows how long each kind of record of who is there is, by the program’s own table', () => {
        const [path, table] = ['BIN/BATTLE/BTLRET.EMI', 0x801e3408];
        const rom = openRom();
        const file = rom.findFile(path);
        const part = readEmi(path, file ? rom.readRange(file.lba, file.size) : new Uint8Array()).find(({ to, bytes, isPicture }) => !isPicture && table >= to && table + BOF4_THERE_BYTES.length <= to + bytes.length);
        expect(Array.from(part?.bytes.subarray(table - part.to, table - part.to + BOF4_THERE_BYTES.length) ?? [])).toEqual([...BOF4_THERE_BYTES]);
    });
});
