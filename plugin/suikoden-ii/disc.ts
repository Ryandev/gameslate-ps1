/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { Suikoden2Area } from './area.js';
import { suikoden2Names, SUIKODEN2_THINGS, suikoden2ThingsPath, type Suikoden2ThingNames } from './names.js';

const LETTERS = 'ABCDEFGHIJK';
const FOLDER_STEP = 10;
/** Where a place's file is on the disc, or a part of the World Map's: each zone has a folder of its own. */
export function suikoden2Path(file: string): string {
    const letter = file.charAt(1);
    const zone = LETTERS.indexOf(letter);
    guardNotNull(zone < 0 ? null : zone, () => `no folder for ${file}`);
    return `CDROM/${String((zone + 1) * FOLDER_STEP).padStart(3, '0')}_AR${letter}/${file}.BIN`;
}

export type Suikoden2Files = Pick<PsxDisc, 'findFile' | 'readRange'>;

export class Suikoden2Disc {
    private last: { readonly name: string; readonly area: Suikoden2Area } | null = null;
    private things: Suikoden2ThingNames | null = null;

    constructor(private readonly files: Suikoden2Files) {}

    private read(path: string): Uint8Array {
        const file = this.files.findFile(path);
        guardNotNull(file, () => `no ${path} on this disc`);
        return this.files.readRange(file.lba, file.size);
    }

    /** A place, or a part of the World Map. One at a time is kept: a place is half a megabyte. */
    area(name: string): Suikoden2Area {
        if (this.last?.name === name) return this.last.area;
        const area = new Suikoden2Area(name, this.read(suikoden2Path(name)));
        this.last = { name, area };
        return area;
    }

    get names(): Suikoden2ThingNames {
        this.things ??= SUIKODEN2_THINGS.map(({ file, bytes }) => suikoden2Names(this.read(suikoden2ThingsPath(file)), bytes));
        return this.things;
    }
}
