import { describe, expect, it } from 'vitest';
import { BOF4_RAM, BOF4_SAVE } from './addresses.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_HELD_LISTS, BOF4_NAMES } from './names.js';
import { BOF4_MASTERS, BOF4_SHAPES } from './masters.js';
import { BOF4_LUDIA_CHEST } from './on-the-side.js';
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

    it.runIf(ROM)('BOF4-17: the chest told of as going away is the one in Ludia by night, and only there', () => {
        const disc = new Bof4Disc(openRom());
        const holds = BOF4_PLACES.flatMap(p => p.files.filter(file => disc.map(file).block.sections().some(floors => floors[0] && disc.map(file).treasures(floors[0].number, floors.length).some(t => t.set === BOF4_CHESTS_SET && t.mark === BOF4_LUDIA_CHEST))).map(() => p.id));
        expect(holds).toEqual(['ludia-night']);
    }, wholeGame);
});
