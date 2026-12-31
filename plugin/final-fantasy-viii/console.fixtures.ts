import { consolePsx } from '../fake-psx.js';
import { FF8_FIGHTER, FF8_PARTY_NOW, FF8_PROGRAM, FF8_RAM, FF8_SAVE, FF8_WALKER } from './addresses.js';
import { ff8WeaponsOf } from './names.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. Values that could be read
 * from two places differ between them, so a test tells which was read. */
export const PEOPLE = 0x80140000;
const WALKER = 3;
export const walkerAt = (index: number): number => PEOPLE + index * FF8_WALKER.stride + FF8_WALKER.from;
/** Quistis, Squall and an empty place, as the menu has them. */
export const MEMBERS = [3, 0, 0xff] as const;
const JOINED = [0, 3, 0xff] as const;
export const DISC = 2;

/** Writes a made-up journey through `write`, whose places count from the save's first byte. */
export function seedSave(write: (offset: number, size: 1 | 2 | 4, value: number) => void): void {
    const { guardians, people, items, party, marks, cards } = FF8_SAVE;
    for (let who = 0; who < people.count; who++) {
        const base = people.at + who * people.stride;
        write(base + people.hp, 2, 300 + who);
        write(base + people.exp, 4, 7000 + 1000 * who + 999);
        write(base + people.actsAs, 1, who);
        write(base + people.weapon, 1, ff8WeaponsOf(who).at(-1) ?? 0);
        /* spells 1 and 21, and a slot whose count has run out */
        for (const [slot, [spell, count]] of ([[1, 10 + who], [21, 30], [5, 0]] as const).entries()) {
            write(base + people.spells + 2 * slot, 1, spell);
            write(base + people.spells + 2 * slot + 1, 1, count);
        }
        write(base + people.guardians, 2, who === 0 ? 0b101 : 0);
    }
    for (const [id, isHere] of [[0, 1], [1, 0], [2, 1]] as const) {
        write(guardians.at + id * guardians.stride + guardians.isHere, 1, isHere);
        write(guardians.at + id * guardians.stride + guardians.hp, 2, 500 + id);
    }
    write(FF8_SAVE.gil, 4, 123_456);
    write(FF8_SAVE.dreamGil, 4, 777);
    write(FF8_SAVE.seconds, 4, 125);
    /* nine Potions, a Tent, and a slot whose count has run out */
    for (const [slot, [id, count]] of ([[1, 9], [33, 1], [7, 0]] as const).entries()) {
        write(items.at + 2 * slot, 1, id);
        write(items.at + 2 * slot + 1, 1, count);
    }
    MEMBERS.forEach((record, slot) => { write(party.at + slot, 1, record); });
    /* the same people in the order they joined */
    JOINED.forEach((who, slot) => { write(party.joined + slot, 1, who); });
    write(marks.at + FF8_SAVE.discNeeded, 1, DISC);
    write(marks.at + FF8_SAVE.seed, 2, 1099);
    write(marks.at + FF8_SAVE.story, 2, 350);
    write(marks.at + FF8_SAVE.walkers, 1, WALKER);
    write(marks.at + 450, 1, 0b10);
    write(cards.at, 1, 0x80 | 3);
    write(cards.at + cards.common - 1, 1, 0x80 | 1);
    /* the second rare one is held, the third is somebody else's */
    write(cards.at + cards.common + 1, 1, cards.isHeld);
    write(cards.at + cards.common + 2, 1, 200);
}

interface MadeUpFighter {
    readonly slot: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly kind: number;
    readonly level?: number;
    readonly isThere?: boolean;
}
/** The party's two, a Bite Bug, a beaten Geezard, and a third enemy's place that holds what an earlier fight left. */
const FIGHTERS: readonly MadeUpFighter[] = [
    { slot: 0, hp: 211, maxHp: 911, kind: 3 }, { slot: 1, hp: 212, maxHp: 912, kind: 0 },
    { slot: 3, hp: 40, maxHp: 77, kind: 28, level: 9 }, { slot: 4, hp: 0, maxHp: 88, kind: 4, level: 10 }, { slot: 5, hp: 66, maxHp: 99, kind: 1, level: 11, isThere: false },
];
export function putFighter({ write }: ReturnType<typeof consolePsx>, { slot, hp, maxHp, kind, level = 8, isThere = true }: MadeUpFighter): void {
    const base = FF8_RAM.fighters + slot * FF8_FIGHTER.stride;
    write(base + FF8_FIGHTER.hp, 4, hp);
    write(base + FF8_FIGHTER.maxHp, 4, maxHp);
    write(base + FF8_FIGHTER.flags, 4, isThere ? FF8_FIGHTER.isThere : 0);
    write(base + FF8_FIGHTER.kind, 1, slot < FF8_FIGHTER.firstEnemy ? kind : kind + FF8_FIGHTER.enemyKinds);
    write(base + FF8_FIGHTER.level, 1, level);
}

export function seedFf8Console(program: number = FF8_PROGRAM.field, previous: number = FF8_PROGRAM.field) {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    writeU32(FF8_RAM.frames, 5000);
    write(FF8_RAM.program, 2, program);
    write(FF8_RAM.previousProgram, 2, previous);
    write(FF8_RAM.field, 2, 232);
    write(FF8_RAM.discInDrive, 1, DISC);
    /* a field's part begins with a table */
    writeU32(FF8_RAM.part, 0);
    seedSave((offset, size, value) => { write(FF8_RAM.save + offset, size, value); });
    writeU32(FF8_RAM.people, PEOPLE);
    /* each of them somewhere else */
    for (let i = 0; i < 5; i++) {
        write(walkerAt(i) + FF8_WALKER.x, 4, (100 * i - 340) * FF8_WALKER.whole);
        write(walkerAt(i) + FF8_WALKER.y, 4, (250 + i) * FF8_WALKER.whole);
        write(walkerAt(i) + FF8_WALKER.height, 4, -(17 + i) * FF8_WALKER.whole);
        write(walkerAt(i) + FF8_WALKER.facing, 1, 61 + i);
    }
    /* the empty place still has what somebody left in it */
    for (const [slot, who] of [...MEMBERS.slice(0, 2), 5].entries()) {
        write(FF8_RAM.partyNow + slot * FF8_PARTY_NOW.stride + FF8_PARTY_NOW.who, 1, who);
        write(FF8_RAM.partyNow + slot * FF8_PARTY_NOW.stride + FF8_PARTY_NOW.maxHp, 2, 900 + who);
    }
    if (program === FF8_PROGRAM.battle) FIGHTERS.forEach(f => { putFighter(psx, f); });
    write(FF8_RAM.worldPlayer, 4, 4000);
    write(FF8_RAM.worldPlayer + 4, 4, -9000);
    write(FF8_RAM.worldPlayer + 8, 4, -120);
    write(FF8_RAM.worldTurn, 2, 1024);
    return psx;
}
