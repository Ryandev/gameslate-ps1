import { consolePsx } from '../fake-psx.js';
import { FFIV_BUILD, FFIV_FIGHT, FFIV_MEMBER, ffivRam, FFIV_RUNNING, FFIV_SAVE } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. Values that could be read
 * from two places differ between them, so a test tells which was read. */

/** Who stands where: nobody second and fourth. A first byte says which hand too. */
const PARTY = [0x81, 0, 0x43, 0, 0xcb] as const;
export const LOST = 33;

/** `where` is the game's own number of a world, or a map of 384. */
export function seedFfivConsole({ running = FFIV_RUNNING.walking, world = 3, map = 0x12a }: { running?: number; world?: number; map?: number } = {}) {
    const psx = consolePsx(FFIV_BUILD);
    const put = (address: number, size: 1 | 2 | 4, value: number): void => psx.write(ffivRam(address), size, value);
    const member = (base: number, who: number, i: number, lost: number): void => {
        put(base + FFIV_MEMBER.who, 1, who);
        put(base + FFIV_MEMBER.level, 1, 10 + i);
        put(base + FFIV_MEMBER.hp, 2, 300 + i - lost);
        put(base + FFIV_MEMBER.maxHp, 2, 400 + i);
        put(base + FFIV_MEMBER.mp, 2, 50 + i - lost);
        put(base + FFIV_MEMBER.maxMp, 2, 90 + i);
        put(base + FFIV_MEMBER.experience, 4, 0xff000000 + 70_000 + i);
        /* a Mythril helmet, Leather, Rune; a Kunai and, for the first, nothing in the left hand */
        for (const [offset, item] of [[FFIV_MEMBER.head, 114], [FFIV_MEMBER.body, 142], [FFIV_MEMBER.arms, 171], [FFIV_MEMBER.right, 43], [FFIV_MEMBER.left, i === 0 ? 0 : 97]] as const) put(base + offset, 1, item);
    };
    for (const [i, who] of PARTY.entries()) {
        if (who === 0) continue;
        member(FFIV_SAVE.party + i * FFIV_MEMBER.bytes, who, i, 0);
        /* what a fight once left there, or has there now */
        member(FFIV_FIGHT.from + i * FFIV_FIGHT.bytes, who, i, LOST);
    }
    put(FFIV_RUNNING.at, 1, running);
    put(FFIV_SAVE.where, 1, world);
    put(FFIV_SAVE.half, 1, map >> 8);
    put(FFIV_SAVE.map, 1, map & 0xff);
    put(FFIV_SAVE.x, 1, 12);
    put(FFIV_SAVE.y, 1, 34);
    put(FFIV_SAVE.facing, 1, 3);
    put(FFIV_SAVE.gil, 4, 0x07000000 + 123_456);
    /* 41 pictures into the second */
    put(FFIV_SAVE.pictures, 1, 41);
    put(FFIV_SAVE.seconds, 2, 0x1234);
    put(FFIV_SAVE.seconds + 2, 1, 1);
    /* six Potions in two places, a Pass, one place with none left, and what sorts the bag */
    for (const [i, [item, count]] of ([[206, 4], [236, 1], [207, 0], [206, 2], [254, 1]] as const).entries()) {
        put(FFIV_SAVE.bag + 2 * i, 1, item);
        put(FFIV_SAVE.bag + 2 * i + 1, 1, count);
    }
    put(FFIV_SAVE.events + 2, 1, 0b10000);
    put(FFIV_SAVE.chests + 5, 1, 0b100);
    return { ...psx, put };
}
