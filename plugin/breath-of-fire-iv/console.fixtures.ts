import { consolePsx } from '../fake-psx.js';
import { BOF4_FIGHTER, BOF4_FOE, BOF4_LEVELS, BOF4_MODE, BOF4_NOBODY, BOF4_RAM, BOF4_RECORD, BOF4_SAVE, BOF4_WALKER } from './addresses.js';
import { BOF4_BACKSTORY, BOF4_WHO } from './manual-text.js';
import { BOF4_STORY } from './story.js';

/* A console with made-up values in it: no save, dump or table of the game's. Values that could be read from two places
 * differ between them, so a test tells which was read. */
export const HERE = { map: 0x1000, section: 2 } as const;
export const PARTY = [1, 0, 4] as const;

/** Those of the fight: one that is hurt and lowered by a spell, one that fell, one with as long a name as there can be, one that ran, and one with no name that nothing brings down. */
const FOES = [
    { name: 'Moth', first: 0x0b, hp: 41, maxHp: 61, ownHp: 68 }, { name: 'Newt', first: 9, hp: 0, maxHp: 80, ownHp: 80 }, { name: 'Molehill', first: 0x0b, hp: 70_000, maxHp: 80_000, ownHp: 80_000 },
    { name: 'Moth', first: 0x0a, hp: 68, maxHp: 68, ownHp: 68 }, { name: '???', first: 0x0b, hp: 1_000_000, maxHp: 1_000_000, ownHp: 1_000_000 },
] as const;

/** A fight, where the party has other HP than in their records: by default it goes on. One that is over clears only the party's bits: what the enemies' own say then nobody has seen. */
export function seedBof4Fight({ goesOn = true } = {}) {
    const psx = seedBof4Console(BOF4_MODE.battle);
    PARTY.forEach((who, slot) => {
        const at = BOF4_RAM.fighters + slot * BOF4_FIGHTER.bytes;
        const record = at + BOF4_FIGHTER.record;
        /* the second has fallen: nobody has seen what the first byte is then */
        psx.write(at, 1, goesOn && slot !== 1 ? 0x0b : 0);
        psx.write(record + BOF4_FIGHTER.who, 1, who);
        psx.writeU32(record + BOF4_RECORD.hp, slot === 1 ? 0 : 200 + who);
        psx.writeU32(record + BOF4_RECORD.maxHp, 410 + who);
        psx.writeU32(record + BOF4_RECORD.ap, 30 + who);
        psx.writeU32(record + BOF4_RECORD.maxAp, 65 + who);
    });
    FOES.forEach(({ name, first, hp, maxHp, ownHp }, slot) => {
        const at = BOF4_RAM.foes + slot * BOF4_FOE.bytes;
        psx.write(at, 1, first);
        [...name].forEach((letter, i) => psx.write(at + BOF4_FOE.name + i, 1, letter.charCodeAt(0)));
        for (const [offset, value] of [[BOF4_FOE.hp, hp], [BOF4_FOE.maxHp, maxHp], [BOF4_FOE.ownHp, ownHp]] as const) psx.writeU32(at + offset, value);
    });
    return psx;
}

export function seedBof4Console(mode: number = BOF4_MODE.field) {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    write(BOF4_RAM.mode, 2, mode);
    writeU32(BOF4_RAM.frames, 1234);
    write(BOF4_RAM.map, 2, HERE.map);
    write(BOF4_RAM.section, 1, HERE.section);
    write(BOF4_RAM.loaded, 2, HERE.map);
    write(BOF4_RAM.leader, 1, 1);
    for (const n of [0, 1, 2]) {
        const at = BOF4_RAM.walkers + n * BOF4_WALKER.bytes;
        writeU32(at + BOF4_WALKER.x, (10 + n) * 65536 + 0x4000);
        writeU32(at + BOF4_WALKER.height, (2 + n) * 65536);
        writeU32(at + BOF4_WALKER.z, (20 + n) * 65536);
        write(at + BOF4_WALKER.floor, 1, n);
        write(at + BOF4_WALKER.facing, 1, 2 + n);
    }
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => write(BOF4_RAM.save + offset, size, value);
    for (let who = 0; who < BOF4_SAVE.recordCount; who++) {
        const from = who * BOF4_SAVE.recordBytes;
        save(from + BOF4_RECORD.level, 2, 10 + who);
        save(from + BOF4_RECORD.experience, 4, 7000 + who);
        save(from + BOF4_RECORD.hp, 4, 300 + who);
        save(from + BOF4_RECORD.maxHp, 4, 400 + who);
        save(from + BOF4_RECORD.ap, 4, 50 + who);
        save(from + BOF4_RECORD.maxAp, 4, 60 + who);
        save(from + BOF4_RECORD.weapon, 1, 70 + who);
        save(from + BOF4_RECORD.armor, 1, 80 + who);
        save(from + BOF4_RECORD.other, 1, 90 + who);
        /* one spell each, a gap, and one more */
        save(from + BOF4_RECORD.magic, 1, 1 + who);
        save(from + BOF4_RECORD.magic + 15, 1, 29 + who);
    }
    /* each level takes one more than the last, and somewhat more for each of the seven; the last of them has no more to come */
    for (let at = 0; at < BOF4_SAVE.recordCount * 100; at++) write(BOF4_RAM.levels + at * BOF4_LEVELS.bytes, 2, at < 600 ? 400 + (at % 100) + Math.floor(at / 100) : 1);
    for (let slot = 0; slot < BOF4_SAVE.partySlots; slot++) save(BOF4_SAVE.party + slot, 1, PARTY[slot] ?? BOF4_NOBODY);
    save(BOF4_SAVE.zenny, 4, 123_456);
    save(BOF4_SAVE.hours, 4, 3);
    save(BOF4_SAVE.minutes, 1, 25);
    /* two of a thing, one weapon, a slot that is used up, and one the story gave */
    for (const [list, slot, item, count] of [[0, 0, 5, 2], [1, 3, 9, 1], [2, 0, 8, 0], [3, 127, 6, 4], [4, 23, 3, 1]] as const) {
        save(BOF4_SAVE.held[list][0] + slot * 2, 1, item);
        save(BOF4_SAVE.held[list][0] + slot * 2 + 1, 1, count);
    }
    /* what the other party has isn't this one's */
    save(BOF4_SAVE.held[0][0] + 0x100, 1, 44);
    save(BOF4_SAVE.held[0][0] + 0x101, 1, 1);
    save(BOF4_SAVE.marks + 2 * 4 + 1, 1, 0x20);
    /* a chest and a hidden thing, each by its number */
    save(BOF4_SAVE.chests + 0x15, 1, 0x08);
    save(BOF4_SAVE.finds + 5, 1, 0x02);
    /* an empty hand, two things and a weapon were held once, and what has no name */
    save(BOF4_SAVE.had, 1, 0x25);
    save(BOF4_SAVE.had + 0x10, 1, 0x02);
    save(BOF4_SAVE.had + BOF4_SAVE.hadBytes - 1, 1, 0x80);
    /* what the masters count, no two alike */
    save(BOF4_SAVE.hits, 1, 17);
    save(BOF4_SAVE.combo, 4, 70_001);
    save(BOF4_SAVE.blow, 4, 5002);
    save(BOF4_SAVE.fights, 4, 298);
    save(BOF4_SAVE.kinds, 1, 0x81);
    save(BOF4_SAVE.kinds + BOF4_SAVE.kindBytes - 1, 1, 0x10);
    save(BOF4_SAVE.fishing.at, 2, 300);
    save(BOF4_SAVE.fishing.at + (BOF4_SAVE.fishing.count - 1) * 2, 2, 41);
    for (const home of [0, BOF4_SAVE.faeries.count - 1]) save(BOF4_SAVE.faeries.at + home * BOF4_SAVE.faeries.bytes, 1, 3);
    /* the first master has given twice, and the last all there is */
    save(BOF4_SAVE.gave, 1, 2);
    save(BOF4_SAVE.gave + BOF4_SAVE.masters - 1, 1, 0xff);
    /* the third shape is there, and the sixth is there and has grown */
    save(BOF4_SAVE.shapes.at + 2 * BOF4_SAVE.shapes.bytes, 1, 0x01);
    save(BOF4_SAVE.shapes.at + 5 * BOF4_SAVE.shapes.bytes, 1, 0x81);
    return psx;
}

/** A shape's name that is also the first word of a ring's, Aura Ring: the ring's name tells nothing of the shape. */
export const BOF4_WITHIN_ANOTHER: readonly string[] = ['Aura'];
/**
 * What a check of the pack's words alone can't tell from a secret told: a chapter's part of the story has the chapter's own title, and
 * is told after it. When each person may be named is held by its order in the story, everywhere, in manual.test.ts.
 */
export const BOF4_NAMED_IN_ORDER: readonly string[] = [...BOF4_WITHIN_ANOTHER, ...BOF4_STORY.map(({ title }) => title), ...[...BOF4_BACKSTORY, ...BOF4_WHO].map(({ title }) => title)];
