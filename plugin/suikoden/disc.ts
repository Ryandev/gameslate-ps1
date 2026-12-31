/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { SUIKODEN_PROGRAM_BASE, SUIKODEN_TABLES } from './addresses.js';
import { SuikodenArea } from './area.js';
import type { Overlay } from './overlay.js';
import { readSuikodenWorld, readSuikodenWorldPoints, suikodenProgram, type SuikodenWorld, type SuikodenWorldPoint } from './world-files.js';

/* The disc's files, by the names the game has for its places. */
const FOLDERS = ['01_AREA.A', '02_AREA.B', '06_AREA.C', '07_AREA.D', '08_AREA.E', '09_AREA.F', '10_AREA.G', '11_AREA.H', '13_AREA.I', '14_AREA.S', '15_AREA.Z'] as const;
const LETTERS = 'ABCDEFGHISZ';
/** Three places of the end are with zone Z, and three parts of the world with a neighbour's. */
const ELSEWHERE: Readonly<Record<string, string>> = { VAC: 'Z', VAD: 'Z', J: 'B', K: 'D' };
const folderOf = (letter: string): string => {
    const folder = FOLDERS[LETTERS.indexOf(letter)];
    guardNotNull(folder, () => `no folder for "${letter}"`);
    return folder;
};
/** Where the file of a place, or of a part of the World Map, is on the disc. */
export const suikodenAreaPath = (name: string): string => `DATA/${folderOf(ELSEWHERE[name] ?? name.charAt(1))}/${name}.BIN`;
export const suikodenWorldPath = (letter: string): string => `DATA/${folderOf(ELSEWHERE[letter] ?? letter)}/${letter}_DATA.BIN`;

export type SuikodenFiles = Pick<PsxDisc, 'findFile' | 'readRange'>;

export class SuikodenDisc {
    private readonly areas = new Map<string, SuikodenArea>();
    private programRead: Overlay | null = null;

    constructor(private readonly files: SuikodenFiles) {}

    private read(path: string): Uint8Array {
        const file = this.files.findFile(path);
        guardNotNull(file, () => `no ${path} on this disc`);
        return this.files.readRange(file.lba, file.size);
    }

    area(name: string): SuikodenArea {
        const known = this.areas.get(name);
        if (known) return known;
        const area = new SuikodenArea(name, this.read(suikodenAreaPath(name)));
        /* one place at a time: its doors lead mostly to itself, and a place is half a megabyte */
        this.areas.clear();
        this.areas.set(name, area);
        return area;
    }

    world(letter: string): SuikodenWorld {
        return readSuikodenWorld(`${letter}_DATA`, this.read(suikodenWorldPath(letter)));
    }

    private get program(): Overlay {
        this.programRead ??= suikodenProgram(this.read('MAIN.EXE'), SUIKODEN_PROGRAM_BASE);
        return this.programRead;
    }

    get worldWater(): number {
        return this.program.u16(SUIKODEN_TABLES.worldWater - this.program.base);
    }

    worldPoints(zone: number): SuikodenWorldPoint[] {
        return readSuikodenWorldPoints(this.program, SUIKODEN_TABLES.worldPoints, zone);
    }
}
