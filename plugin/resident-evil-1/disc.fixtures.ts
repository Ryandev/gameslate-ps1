import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE1_BUILD } from './addresses.js';
import { readRe1Disc, re1PagesIn } from './assets.js';
import { re1PinsOf } from './pins.js';
import { RE1_AREAS } from './rooms-named.js';

/** The player's own disc, for the tests that read it. It is not in the repository. */
export const DISC = process.env.RE1_DISC;

function readAll(): { readonly disc: PsxDisc; readonly read: ReturnType<typeof readRe1Disc>; readonly pins: ReturnType<typeof re1PinsOf>; readonly pages: ReturnType<typeof re1PagesIn> } {
    const disc = openPsxDisc(fileAt(DISC ?? ''));
    if (disc?.buildId !== RE1_BUILD) throw new Error('another disc');
    const read = readRe1Disc(disc);
    const pins = re1PinsOf(read.rooms);
    return { disc, read, pins, pages: RE1_AREAS.flatMap(area => re1PagesIn(area, read, pins)) };
}
let last: ReturnType<typeof readAll> | undefined;
/** Read once: all of it takes some seconds. */
export const openRe1Disc = (): ReturnType<typeof readAll> => (last ??= readAll());
