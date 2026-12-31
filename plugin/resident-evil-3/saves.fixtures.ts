import fs from 'node:fs';
import path from 'node:path';
import { RE3_CARRIED, RE3_MARKS, RE3_RAM } from './addresses.js';
import { seedRe3Console, type Console } from './console.fixtures.js';

/*
 * Memory cards with a story part done, which players have shared: `RE3_SAVES` is a folder of whole cards, each file `.gme` or `.mcr`. None is
 * in this repository. A save holds the game's marks and what is carried word for word as the running game has them, so the reader is run on
 * them; the player's health and spot aren't in it.
 */
export const SAVES = process.env.RE3_SAVES;

const CARD = { head: 128, block: 8192, blocks: 15, first: 0x51, bytes: 4, name: 10, nameBytes: 20 } as const;
/** Where a card begins in the kinds of file it is kept in. */
const CARD_AT = [0, 64, 3904] as const;
const NAME = 'BASLUS-00923';
/** The marks in a save, and the room before them as in the running game. */
const MARKS_AT = 0x278;
const ROOM_AT = MARKS_AT - (RE3_RAM.marks - RE3_RAM.room);

export interface Save {
    /** The card's file and the save's number on it. */
    readonly where: string;
    readonly card: string;
    readonly psx: Console;
    readonly stage: number;
}

function savesOn(card: string, file: Buffer): Save[] {
    const start = CARD_AT.find(at => file.toString('latin1', at, at + 2) === 'MC');
    if (start === undefined) return [];
    return Array.from({ length: CARD.blocks }, (_, i) => i + 1).flatMap(block => {
        const head = start + CARD.head * block;
        const name = file.toString('latin1', head + CARD.name, head + CARD.name + CARD.nameBytes).replace(/\0.*$/s, '');
        if (file.readUInt8(head) !== CARD.first || !name.startsWith(NAME)) return [];
        const save = file.subarray(start + CARD.block * block, start + CARD.block * (block + 1));
        const psx = seedRe3Console();
        for (let at = 0; at < RE3_MARKS.bytes + RE3_CARRIED.bytes; at += CARD.bytes) psx.writeU32(RE3_RAM.marks + at, save.readUInt32LE(MARKS_AT + at));
        const stage = save.readInt16LE(ROOM_AT);
        psx.setRoom(stage, save.readInt16LE(ROOM_AT + 2));
        return [{ where: `${card} ${name.slice(NAME.length)}`, card, psx, stage }];
    });
}

/** Every save of the US release, in the order of its number on its card; none where there is no folder, for a test left out is still read. */
export const savesIn = (dir: string | undefined): Save[] =>
    dir === undefined
        ? []
        : fs.readdirSync(dir).filter(f => /\.(gme|mcr)$/.test(f)).sort().flatMap(f => savesOn(f, fs.readFileSync(path.join(dir, f))).sort((a, b) => (a.where < b.where ? -1 : 1)));
