import fs from 'node:fs';
import path from 'node:path';
import { RE1_PLAYER, RE1_RAM, RE1_SAVED } from './addresses.js';
import { seedRe1Console, type Re1Console } from './console.fixtures.js';

/*
 * Memory cards which players have shared: `RE1_SAVES` is a folder of whole cards, each file `.gme` or `.mcr`. None is in this repository. None
 * was found of this disc's own release: they are of the first ones, whose saves are written the same way. A save holds the game's marks and what is
 * carried word for word as the running game has them, so the reader is run on them.
 */
export const SAVES = process.env.RE1_SAVES;

const CARD = { head: 128, block: 8192, blocks: 15, first: 0x51, name: 10, nameBytes: 20 } as const;
/** Where a card begins in the kinds of file it is kept in. */
const CARD_AT = [0, 64, 3904] as const;
/** The releases of the first game, by the names their saves have. */
const NAMES = /^B[AEI](SLUS-00170|SLUS-00551|SLPS-00222|SLES-00200|SLES-00227|SLES-00228)/;
/** What is saved begins past the file's own heading. */
const SAVED_AT = 0x200;
/** Whose save it is, from its start: the game puts it back in the player's own slot. */
const SAVED_WHO = 0x2b;

export interface Save {
    readonly where: string;
    readonly psx: Re1Console;
}

function savesOn(card: string, file: Buffer): Save[] {
    const start = CARD_AT.find(at => file.toString('latin1', at, at + 2) === 'MC');
    if (start === undefined) return [];
    return Array.from({ length: CARD.blocks }, (_, i) => i + 1).flatMap(block => {
        const head = start + CARD.head * block;
        const name = file.toString('latin1', head + CARD.name, head + CARD.name + CARD.nameBytes).replace(/\0.*$/s, '');
        if (file.readUInt8(head) !== CARD.first || !NAMES.test(name)) return [];
        const save = file.subarray(start + CARD.block * block + SAVED_AT);
        const psx = seedRe1Console();
        for (let at = 0; at < RE1_SAVED.bytes; at += 4) psx.writeU32(RE1_RAM.saved + at, save.readUInt32LE(at));
        psx.player(RE1_PLAYER.who, 1, save.readUInt8(SAVED_WHO));
        return [{ where: `${card} ${name}`, psx }];
    });
}
export const savesIn = (dir: string | undefined): Save[] =>
    dir === undefined ? [] : fs.readdirSync(dir).filter(f => /\.(gme|mcr)$/.test(f)).sort().flatMap(f => savesOn(f, fs.readFileSync(path.join(dir, f))));
