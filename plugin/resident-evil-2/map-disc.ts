import { Bytes, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import { re2FloorsOf, type Re2Floors } from './sheets.js';

/** The tables of the game's own map in the disc's program: which rooms a page has, and where on it each lies. */
export function re2FloorsOnDisc(disc: PsxDisc): Re2Floors {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    guardNotNull(build, `not a disc of Resident Evil 2 that has been read: ${disc.buildId}`);
    const program = new Bytes(disc.exe.bytes);
    const inProgram = (address: number): number => address - disc.exe.loadAddress + (disc.exe.bytes.length - disc.exe.textSize);
    const floors = re2FloorsOf(build, (address, length) => program.subarray(inProgram(address), inProgram(address) + length));
    guardNotNull(floors, 'the program has no tables of its map');
    return floors;
}
