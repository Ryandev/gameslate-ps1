import { consolePsx } from '../fake-psx.js';
import { FF9_FIGHTER, FF9_MARKS, FF9_PARTY, FF9_PERSON, FF9_PROGRAM, FF9_RAM, FF9_SCRIPTS, FF9_SYSTEM } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. Values that could be read
 * from two places differ between them, so a test tells which was read. */
export const [CONTROLLED, OTHER] = [7, 3];
const [SCRIPTS, NODES, BODIES] = [0x80120000, 0x80130000, 0x80140000];
const [FIELD, WORLD] = [303, 9009];
/** Where the scripts say which place they are of. */
export const SCRIPTS_PLACE = SCRIPTS + FF9_SCRIPTS.from + FF9_SCRIPTS.place;
export const bodyOf = (i: number): number => BODIES + i * 0x100;
/** Who is in the party: records 0, 1 and 4, and an empty place. */
export const MEMBERS = [0, 1, 4, null] as const;
/** Who else has joined: they wear what they have, away from the party. */
const JOINED_TOO = 3;
/** What a fight has taken of everyone's health and magic. */
export const LOST = { hp: 111, mp: 7 } as const;
/** Puts a record in a place of the party; its flags say who has it. */
export function seat({ writeU32, write }: Pick<ReturnType<typeof consolePsx>, 'write' | 'writeU32'>, { slot, who, flags = 0 }: { readonly slot: number; readonly who: number; readonly flags?: number }): void {
    const record = FF9_RAM.party + FF9_PARTY.people + who * FF9_PARTY.personBytes;
    writeU32(FF9_RAM.party + FF9_PARTY.slots + 4 * slot, record);
    write(record + FF9_PERSON.flags, 1, flags);
}

export function seedFf9Console(program: number = FF9_PROGRAM.field) {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    writeU32(FF9_RAM.frames, 5000);
    write(FF9_RAM.system + FF9_SYSTEM.program, 1, program);
    write(FF9_RAM.system + FF9_SYSTEM.before, 1, FF9_PROGRAM.field);
    writeU32(FF9_RAM.system + FF9_SYSTEM.frames, 125 * FF9_SYSTEM.framesPerSecond + 59);

    const party = (offset: number, size: 1 | 2 | 4, value: number): void => write(FF9_RAM.party + offset, size, value);
    party(FF9_PARTY.field, 2, FIELD);
    party(FF9_PARTY.world, 2, WORLD);
    for (let who = 0; who < FF9_PARTY.personCount; who++) {
        const base = FF9_PARTY.people + who * FF9_PARTY.personBytes;
        party(base + FF9_PERSON.level, 1, 10 + who);
        party(base + FF9_PERSON.exp, 4, 70_000 + who);
        party(base + FF9_PERSON.hp, 2, 300 + who);
        party(base + FF9_PERSON.maxHp, 2, 400 + who);
        party(base + FF9_PERSON.mp, 2, 50 + who);
        party(base + FF9_PERSON.maxMp, 2, 60 + who);
        party(base + FF9_PERSON.stones, 1, 2);
        party(base + FF9_PERSON.maxStones, 1, 5);
        /* a weapon, a hat, nothing on the arms, a shirt and a jewel, each a different thing */
        for (const [place, thing] of [1 + who, 112 + who, 0xff, 148 + who, 224 + who].entries()) party(base + FF9_PERSON.worn + place, 1, thing);
    }
    for (const [slot, who] of MEMBERS.entries()) writeU32(FF9_RAM.party + FF9_PARTY.slots + 4 * slot, who === null ? 0 : FF9_RAM.party + FF9_PARTY.people + who * FF9_PARTY.personBytes);
    party(FF9_PARTY.gil, 4, 123_456);
    /* nine Potions, a Dagger, and a slot whose count has run out */
    for (const [slot, [id, count]] of [[236, 9], [1, 1], [240, 0]].entries()) {
        party(FF9_PARTY.items + 2 * slot, 1, id ?? 0);
        party(FF9_PARTY.items + 2 * slot + 1, 1, count ?? 0);
    }
    /* key items 1 (held), 2 (used, no longer held) and 5 (held and used) */
    party(FF9_PARTY.keyItems, 1, 0b00_10_01_00);
    party(FF9_PARTY.keyItems + 1, 1, 0b00_00_11_00);

    write(FF9_RAM.marks + FF9_MARKS.story, 2, 2400);
    write(FF9_RAM.marks + 908, 1, 0b100);
    write(FF9_RAM.marks + FF9_MARKS.joined, 1, MEMBERS.reduce<number>((bits, who) => (who === null ? bits : bits | (1 << who)), 1 << JOINED_TOO));

    /* in a fight each has lost some, which their record doesn't know */
    for (const [slot, who] of MEMBERS.entries()) {
        if (program !== FF9_PROGRAM.battle || who === null) continue;
        const fighter = FF9_RAM.fighters + slot * FF9_FIGHTER.bytes;
        writeU32(fighter + FF9_FIGHTER.person, FF9_RAM.party + FF9_PARTY.people + who * FF9_PARTY.personBytes + FF9_PERSON.maxHp);
        write(fighter + FF9_FIGHTER.hp, 2, 300 + who - LOST.hp);
        write(fighter + FF9_FIGHTER.mp, 2, 50 + who - LOST.mp);
    }

    write(FF9_RAM.camera, 1, 2);
    writeU32(FF9_RAM.scriptsPointer, SCRIPTS);
    write(SCRIPTS + FF9_SCRIPTS.from + FF9_SCRIPTS.controlled, 1, CONTROLLED);
    writeU32(SCRIPTS + FF9_SCRIPTS.from + FF9_SCRIPTS.first, NODES);
    write(SCRIPTS_PLACE, 2, program === FF9_PROGRAM.field ? FIELD : program === FF9_PROGRAM.world ? WORLD : 0);
    const { thing, node } = FF9_SCRIPTS;
    /* a thing with no body that shares the player's number, somebody else, then the player */
    for (const [i, [kind, id, x]] of [[1, CONTROLLED, 900], [thing.body, OTHER, 800], [thing.body, CONTROLLED, -40]].entries()) {
        writeU32(NODES + i * node.bytes + node.next, i < 2 ? NODES + (i + 1) * node.bytes : 0);
        writeU32(NODES + i * node.bytes + node.thing, bodyOf(i));
        write(bodyOf(i) + thing.kind, 1, kind ?? 0);
        write(bodyOf(i) + thing.id, 1, id ?? 0);
        write(bodyOf(i) + thing.x, 4, x ?? 0);
        write(bodyOf(i) + thing.y, 4, -170);
        write(bodyOf(i) + thing.z, 4, 250);
        write(bodyOf(i) + thing.facing, 2, 1024);
    }
    return psx;
}
export const PLAYER_BODY = bodyOf(2);
export const LAST_NODE = NODES + 2 * FF9_SCRIPTS.node.bytes;
