import type { Condition } from '@mabelguide/sdk';

/*
 * The conditions the guide is crossed off by, each the game's own record: a time-attack record
 * (`ta_<n>`, `TIMEATTACK_EVENT_*` in sotn-decomp `include/game.h`), a castle flag
 * (`addresses.ts`'s SOTN_CASTLE_FLAG), or a relic or piece of gear held.
 */

/** `timeAttackRecords[n]` set: the event's first clear (SOTN-08). */
export const timeAttack = (n: number): Condition => ({ flag: `ta_${n}` });

export const TA = {
    dracula: 0,
    olrox: 1,
    doppleganger10: 2,
    granfaloon: 3,
    minotaurWerewolf: 4,
    scylla: 5,
    slograGaibon: 6,
    hippogryph: 7,
    beelzebub: 8,
    succubus: 9,
    karasuman: 10,
    trevorGrantSypha: 11,
    death: 12,
    cerberus: 13,
    saveRichter: 14,
    medusa: 15,
    theCreature: 16,
    lesserDemon: 17,
    doppleganger40: 18,
    akmodanII: 19,
    darkwingBat: 20,
    galamoth: 21,
    finalSavepoint: 22,
    meetDeath: 23,
    holyGlasses: 24,
    masterLibrarian: 25,
    firstMaria: 26,
    finalBoss: 28,
} as const;

export const has = (id: string): Condition => ({ has: id });

/** Held, or a later record only reached with it: a record stands whatever has become of the ring. (The Librarian buys gems alone, so not by a sale.) */
export const heldOrDone = (id: string, done: Condition): Condition => ({ any: [has(id), done] });

/** Both rings worn in the clock room opened the floor to Castle Center (`st/no0/clock_room.c`). */
export const CENTER_OPEN: Condition = { flag: 'cenOpen' };

/** The five relics opened the second clock room's floor (`st/rno0/e_clock_room.c`). */
export const SECOND_CENTER_OPEN: Condition = { flag: 'rcenOpen' };

/** The Librarian's first talk (`st/lib/e_shop.c`), or the time-attack record of it. */
export const MET_LIBRARIAN: Condition = {
    any: [{ flag: 'metLibrarian' }, timeAttack(TA.masterLibrarian)],
};

/** Richter's moves are of use: he is played, the prologue included, or the game is beaten. For his own game alone, RICHTERS_GAME_REACHED (reference.ts). */
export const RICHTER_PLAYED: Condition = { any: [{ flag: 'isRichter' }, timeAttack(TA.finalBoss)] };

/* Richter's own game: the prologue, Richter's too, is the start of Alucard's (SOTN-41) */
export const NOT_RICHTER: Condition = { not: { flag: 'richterGame' } };
