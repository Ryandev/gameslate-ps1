import fs from 'node:fs';
import path from 'node:path';
import { guard } from '@mabelguide/sdk';
import { consolePsx } from '../fake-psx.js';
import { BOF4_MODE, BOF4_RAM } from './addresses.js';
import { readBof4Raw, type Bof4Raw } from './raw.js';

/* Saves other players have shared, for the test that needs them: a folder of them as the game writes each (BOF4_SAVES,
 * .env.local). A save is a head of the card's, then what lies in memory from BOF4_RAM.save on, word for word. */
export const SAVES = process.env.BOF4_SAVES;
const [HEAD, SUM, TITLE] = [0x180, 0x184f, { at: 4, bytes: 64 }] as const;
/** Where the save says the player is, which a loaded game takes from it. */
const RESUME = { section: 0xe75, map: 0xe76 } as const;

export interface Bof4SharedSave {
    readonly name: string;
    /** What the game itself wrote of it, for its list of saves: the hours, the minutes and the hero's level, in the party or not. */
    readonly says: { readonly minutes: number; readonly level: number };
    readonly raw: Bof4Raw;
}
const digitsOf = (text: string): string => text.normalize('NFKC');

function readSave(folder: string, name: string): Bof4SharedSave {
    const file = fs.readFileSync(path.join(folder, name));
    guard(file.subarray(0, SUM).reduce((sum, byte) => sum ^ byte, 0) === file[SUM], `${name}: a damaged save`);
    const said = /(\d+):(\d+)\s*Lv\s*(\d+)/i.exec(digitsOf(new TextDecoder('shift_jis').decode(file.subarray(TITLE.at, TITLE.at + TITLE.bytes))));
    guard(said !== null, `${name}: no hours in its head`);
    const psx = consolePsx('test');
    file.subarray(HEAD, SUM).forEach((byte, i) => psx.write(BOF4_RAM.save + i, 1, byte));
    psx.write(BOF4_RAM.mode, 2, BOF4_MODE.field);
    const map = file.readUInt16LE(HEAD + RESUME.map);
    psx.write(BOF4_RAM.map, 2, map);
    psx.write(BOF4_RAM.loaded, 2, map);
    psx.write(BOF4_RAM.section, 1, file[HEAD + RESUME.section] ?? 0);
    const raw = readBof4Raw(psx.memory);
    guard(raw !== null && raw !== 'title', `${name}: not read`);
    return { name, says: { minutes: Number(said[1]) * 60 + Number(said[2]), level: Number(said[3]) }, raw };
}
/** None where no folder is named: the test that asks is then left out, but its lines are still read. */
export const savesIn = (folder: string | undefined): Bof4SharedSave[] => (folder === undefined ? [] : fs.readdirSync(folder).filter(name => name.endsWith('.dat')).sort().map(name => readSave(folder, name)));
