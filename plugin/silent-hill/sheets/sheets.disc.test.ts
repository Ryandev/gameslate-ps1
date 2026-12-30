import { guardNotNull, isValidAssetOutput } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PsxDisc } from '../../psx-iso.js';
import { openedDisc } from '../disc.fixtures.js';
import { shSheetId, shSheetMesh } from '../sheet-maps.js';
import { shSheetAffine } from '../world/placing.js';
import { shArrow } from './arrow.js';
import { findShFile, listShFiles, readShFile, type ShFile } from './disc-files.js';
import { gameRoutines } from './game-routines.fixtures.js';
import { sizeOf } from './mesh-size.fixtures.js';
import { readShSheets, SH_SHEET_NUMBERS, shMarksDrawn, type ShSheet } from './marks.js';
import { buildShSheetPart, openShSheets, SH_MARKS_ASSET, shPieces, shSheetParts } from './pictures.js';
import { readShProgram, SH_PROGRAM_BASE, SH_PROGRAM_PATH, SH_SHEET_PARTS, shProgram, unscrambleShProgram, type ShProgram } from './program.js';

/*
 * The player's own disc (US, version 1.1): everything the sheets are made of, and the arrow and the marks
 * against the game's own routines, run from that disc. No expectation here is a number of the game's.
 */
const file = process.env.SH_ROM;
const SWEEP_MS = 600_000;
const [METRE, BLOCK] = [4096, 40 * 4096];

/** What the routine does for each sheet's blocks, as far as its lists of rooms go; past them it reads whatever comes next. */
const LISTS = [
    { sheets: [5, 6, 7, 8, 9, 10, 11, 12], address: 0x800ae774, across: [-4, 3], down: [-2, 4] },
    { sheets: [16, 17, 18, 19], address: 0x800ae7e4, across: [-1, 3], down: [-2, 3] },
    { sheets: [20, 21, 22, 23], address: 0x800ae820, across: [-4, 3], down: [-4, 3] },
] as const;
const BLOCKS = Array.from({ length: 19 }, (_, i) => i - 9);

describe.runIf(file)('the sheets of a disc', () => {
    let disc: PsxDisc;
    let files: ShFile[];
    let plain: Uint8Array;
    let program: ShProgram;
    let sheets: ShSheet[];
    let game: ReturnType<typeof gameRoutines>;
    beforeAll(() => {
        guardNotNull(file, 'SH_ROM is set');
        disc = openedDisc(file);
        files = listShFiles(disc);
        plain = unscrambleShProgram(readShFile(disc, findShFile(files, SH_PROGRAM_PATH)));
        program = readShProgram(disc);
        sheets = readShSheets(program);
        game = gameRoutines(plain);
    });

    it('SH1-32: lays every paper flat enough to be drawn without 3D graphics, its marks under a hundredth of its width over it', () => {
        const disk = openShSheets(disc);
        const picture = (id: string): { width: number; height: number; pixels: Uint8Array } => {
            const [output] = buildShSheetPart(id, disk);
            if (output?.kind !== 'image') throw new Error(`${id} is a picture`);
            return output;
        };
        const pieces = new Map(buildShSheetPart(SH_MARKS_ASSET, disk).flatMap(o => (o.kind === 'image' ? [[o.id, o] as const] : [])));
        for (const sheet of sheets) {
            const { mesh } = shSheetMesh([{ sheet, paper: picture(shSheetId(sheet.number)) }], pieces, shSheetAffine(program, sheet.number));
            const { width, height } = sizeOf(mesh);
            expect(width, `sheet ${sheet.number}`).toBeGreaterThan(1);
            expect(height / width, `sheet ${sheet.number}`).toBeLessThan(0.01);
        }
        expect(sheets.map(s => s.number).sort((x, y) => x - y)).toEqual(SH_SHEET_NUMBERS);
    }, SWEEP_MS);

    it('lists files that follow each other to the end of the archives, none twice', () => {
        const inOrder = files.slice().sort((a, b) => a.sector - b.sector);
        const folderLists = ['SILENT.', 'HILL.'].map(name => disc.findFile(name));
        const [first, last] = [folderLists[0], folderLists[1]];
        guardNotNull(first, 'SILENT.');
        guardNotNull(last, 'HILL.');
        expect(inOrder[0]?.sector).toBe(first.lba);
        for (const f of files) {
            expect(f.path).toMatch(/^[A-Z0-9]+\/[A-Z0-9_]+\.[A-Z0-9]+$/);
            expect(f.sector).toBeLessThan(last.lba + last.size / 2048);
        }
        expect(new Set(files.map(f => f.path)).size).toBe(files.length);
        /* the sound's lengths are counted in another way */
        const data = inOrder.filter(f => f.bytes > 0 && f.sector < last.lba);
        data.slice(1).forEach((next, i) => {
            const before = data[i];
            guardNotNull(before, 'a file before this one');
            expect(before.sector + Math.ceil(before.bytes / 2048), next.path).toBeLessThanOrEqual(next.sector);
        });
    });

    it('uses every picture of a sheet or of marks on the disc, and nothing else', () => {
        const named = (start: string): number[] => files.filter(f => f.path.startsWith(start)).map(f => f.number);
        const used = (numbers: readonly number[]): number[] => [...new Set(numbers)].sort((a, b) => a - b);
        expect(named('TIM/MP_').length).toBeGreaterThan(0);
        expect(used(sheets.map(s => s.pictureFile))).toEqual(named('TIM/MP_'));
        expect(used(shPieces(sheets).map(p => p.file))).toEqual(named('TIM/MR_'));
    });

    it('builds all the pictures, and no mark is empty', () => {
        const opened = openShSheets(disc);
        const outputs = shSheetParts().flatMap(({ id }) => buildShSheetPart(id, opened));
        expect(outputs.filter(o => o.id.startsWith('sheet-')).map(o => o.id)).toEqual(SH_SHEET_NUMBERS.map(n => `sheet-${n}`));
        for (const output of outputs) {
            expect(isValidAssetOutput(output)).toBe(true);
            if (output.kind !== 'image') throw new Error(`${output.id} is no picture`);
            const colours = new Set(Array.from({ length: output.pixels.length / 4 }, (_, i) => output.pixels.slice(4 * i, 4 * i + 4).join()));
            expect(colours.size, output.id).toBeGreaterThan(1);
        }
    }, SWEEP_MS);

    it('gives a piece the same cut wherever it is used', () => {
        const cuts = new Map<string, string>();
        for (const { piece } of sheets.flatMap(s => s.marks).flatMap(m => m.forms)) {
            const cut = JSON.stringify(piece);
            expect(cuts.get(piece.id) ?? cut).toBe(cut);
            cuts.set(piece.id, cut);
        }
        expect(cuts.size).toBe(shPieces(sheets).length);
    });

    it('starts every mark on the paper, under a flag no other mark has', () => {
        const flags = sheets.flatMap(s => s.marks).flatMap(m => m.forms).map(f => f.flag);
        expect(new Set(flags).size).toBe(flags.length);
        for (const sheet of sheets) {
            expect(sheet.marks.length, `sheet ${sheet.number}`).toBeGreaterThan(0);
            for (const { x, y, forms } of sheet.marks) {
                expect(forms.length).toBeGreaterThan(0);
                /* a few hang over the edge, and the game's screen cuts them off there */
                expect(x >= 0 && y >= 0 && x < 640 && y < 480, `sheet ${sheet.number} at ${x},${y}`).toBe(true);
            }
        }
    });

    it("draws, for each flag alone and all together, what the game's own routine draws", () => {
        const ours = (sheet: ShSheet, flags: ReadonlySet<number>) =>
            shMarksDrawn(sheet, flag => flags.has(flag)).map(({ x, y, width, height, piece }) => ({ x: x / 2 - 160, y: y - 240, width: width / 2, height, left: piece.left, top: piece.top }));
        let drawn = 0;
        for (const sheet of sheets) {
            const own = sheet.marks.flatMap(m => m.forms).map(f => f.flag);
            const [from, to] = [Math.min(...own) - 4, Math.max(...own) + 4];
            const around = Array.from({ length: to - from + 1 }, (_, i) => from + i);
            for (const flags of [...around.map(f => [f]), around, []]) {
                const theirs = game.marks(sheet.number, flags);
                drawn += theirs.length;
                expect(ours(sheet, new Set(flags)), `sheet ${sheet.number}, flags ${flags.join()}`).toEqual(theirs);
            }
        }
        expect(drawn).toBeGreaterThan(0);
    }, SWEEP_MS);

    it("puts the arrow where the game's own routine does, for every sheet, map and block", () => {
        const tally = { arrows: 0, none: 0, offPaper: 0, emptyRow: 0 };
        const spots = [[0.5, 0.5], [0.2, 0.7], [0.95, 0.1]] as const;
        const wrong: string[] = [];
        for (const sheet of SH_SHEET_NUMBERS) {
            const list = LISTS.find(l => l.sheets.some(s => s === sheet));
            /* past the fourth sheet the routine never asks which map it is */
            const maps = sheet <= 4 ? Array.from({ length: 43 }, (_, i) => i) : [0, 3, 42];
            for (const map of maps) for (const across of BLOCKS) for (const down of BLOCKS) {
                const inList = !list || (across >= list.across[0] && across <= list.across[1] && down >= list.down[0] && down <= list.down[1]);
                const middle = inList && list ? game.arrow(sheet, map, (across + 0.5) * BLOCK, (down + 0.5) * BLOCK, 0) : null;
                const isEmptyRow = middle !== null && middle.x === 0 && middle.y === 0;
                /* on the line between two blocks too, where a list doesn't come into it */
                for (const [i, j] of list ? spots : [...spots, [0, 0] as const, [0, 0.5] as const]) {
                    const [x, z] = [Math.round((across + i) * BLOCK), Math.round((down + j) * BLOCK)];
                    const heading = (across * 700 + down * 90 + map) & 4095;
                    const arrow = shArrow(program, { sheet, map, x: x / METRE, z: z / METRE, headingDeg: (heading * 360) / 4096 });
                    const theirs = inList && !isEmptyRow ? game.arrow(sheet, map, x, z, heading) : null;
                    const where = `sheet ${sheet} map ${map} block ${across},${down}`;
                    if (theirs === null) {
                        tally[isEmptyRow ? 'emptyRow' : 'none']++;
                        if (arrow !== null) wrong.push(`${where}: ours, not the game's`);
                        continue;
                    }
                    const [px, py] = [2 * theirs.x + 320, 2 * theirs.y + 240];
                    if (arrow === null) {
                        tally.offPaper++;
                        /* the game drops the fraction, towards the middle: up to 2 of our units */
                        if (px > 2 && px < 638 && py > 2 && py < 478) wrong.push(`${where}: the game's, not ours`);
                        continue;
                    }
                    tally.arrows++;
                    const turn = (theirs.angle * 360) / 4096 - arrow.headingDeg;
                    if (Math.abs(arrow.x - px) > 2.01 || Math.abs(arrow.y - py) > 2.01 || Math.abs(turn - 360 * Math.round(turn / 360)) > 1e-6)
                        wrong.push(`${where}: ${JSON.stringify(arrow)}, the game's ${px},${py} turned ${theirs.angle}`);
                }
            }
        }
        expect(wrong.slice(0, 20)).toEqual([]);
        for (const count of Object.values(tally)) expect(count).toBeGreaterThan(0);
    }, SWEEP_MS);

    it('points up the sheet at 0 and to the right a quarter on, as the game draws it', () => {
        const [up, right] = [0, 1024].map(heading => game.arrow(13, 0, 0, 0, heading + 1024));
        guardNotNull(up, 'an arrow in the sewers');
        guardNotNull(right, 'an arrow in the sewers');
        expect([Math.sign(up.tip.x - up.x), Math.sign(up.tip.y - 2 * up.y)]).toEqual([0, -1]);
        expect([Math.sign(right.tip.x - right.x), Math.sign(right.tip.y - 2 * right.y)]).toEqual([1, 0]);
    });

    it("knows the end of each list of rooms: the next one's start, then the marks", () => {
        const ends = LISTS.map(({ address, across, down }) => address + 2 * (across[1] - across[0] + 1) * (down[1] - down[0] + 1));
        const pieces = Math.min(...SH_SHEET_NUMBERS.map(n => program.u32(0x800aedbc + 12 * n)));
        expect(ends).toEqual([LISTS[1].address, LISTS[2].address, pieces]);
    });

    it('needs no more of the program than it says, so a running game can give it all', () => {
        const parts = SH_SHEET_PARTS.map(({ address, length }) => ({ address, bytes: plain.slice(address - SH_PROGRAM_BASE, address - SH_PROGRAM_BASE + length) }));
        const small = shProgram(parts);
        expect(readShSheets(small)).toEqual(sheets);
        for (const sheet of SH_SHEET_NUMBERS) for (let map = 0; map < 43; map++) for (const across of BLOCKS) for (const down of BLOCKS) {
            const spot = { sheet, map, x: across * 40 + 11, z: down * 40 + 23, headingDeg: 0 };
            expect(shArrow(small, spot)).toEqual(shArrow(program, spot));
        }
    }, SWEEP_MS);
});
