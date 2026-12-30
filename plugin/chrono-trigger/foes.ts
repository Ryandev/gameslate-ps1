import type { Condition } from '@mabelguide/sdk';
import { CT_ENEMY_TIPS } from './foe-tips.js';
import { ctFlagSet } from './pickups.js';

/*
 * When the game's own record says a foe has been met (CT-28, CT-29). It keeps no list of foes, but each
 * boss's fight, as the room's script plays it, moves the story on or sets a flag of its own once won, and
 * nothing in the game clears one of these. An ordinary foe has no such mark: it counts once the place it
 * is first met in is behind the player. Steps and flags were read off the player's disc (`scripts.ts`).
 */
const step = (gte: number): Condition => ({ counter: 'storyline', gte });
const flag = (byte: number, bit: number): Condition => ctFlagSet(byte * 8 + bit);

const DEATH_PEAK_DONE = flag(100, 5);
const BLACK_OMEN_CLIMBED = flag(425, 0);
const ZEAL_BEATEN = flag(424, 7);
const LAST_MUTANTS: Condition = { all: [flag(346, 0), flag(346, 1)] };
const DALTON_PLUS_BEATEN = flag(186, 7);
const LAST_OF_THE_FORT = flag(417, 7);

export interface CtFoePlace {
    readonly placeId: string;
    /** the rooms of it this row is for; every one when left out */
    readonly rooms?: readonly number[];
    /** the place is behind the player */
    readonly doneWhen: Condition;
}

/* In the story's order: a foe is listed under the first of these it lives in */
export const CT_FOE_PLACES: readonly CtFoePlace[] = [
    { placeId: 'leene-square', doneWhen: step(0x0c) },
    { placeId: 'cathedral', doneWhen: step(0x1b) },
    { placeId: 'truce-canyon', doneWhen: step(0x27) },
    { placeId: 'guardia-forest-1000', doneWhen: step(0x2d) },
    { placeId: 'guardia-castle-1000', doneWhen: step(0x33) },
    { placeId: 'bangor-trann-lab16', doneWhen: step(0x3c) },
    { placeId: 'arris-dome', doneWhen: step(0x3c) },
    { placeId: 'lab32-proto-dome', rooms: [0x0df, 0x0e0, 0x0e2], doneWhen: step(0x42) },
    { placeId: 'factory-ruins', doneWhen: step(0x45) },
    { placeId: 'end-of-time', doneWhen: step(0x4e) },
    { placeId: 'medina-village', doneWhen: step(0x51) },
    { placeId: 'heckran-cave', doneWhen: step(0x51) },
    { placeId: 'zenan-dorino-600', doneWhen: step(0x5d) },
    { placeId: 'denadoro-mts', doneWhen: step(0x60) },
    { placeId: 'ioka-prehistory', doneWhen: step(0x78) },
    { placeId: 'reptite-lair', doneWhen: step(0x7c) },
    { placeId: 'cursed-woods', doneWhen: step(0x84) },
    { placeId: 'magus-castle', doneWhen: step(0x8a) },
    { placeId: 'tyrano-lair', doneWhen: step(0x99) },
    { placeId: 'zeal-palace', doneWhen: step(0xa8) },
    /* the sewers on the way to Keeper's Dome */
    { placeId: 'lab32-proto-dome', doneWhen: step(0xae) },
    { placeId: 'mountain-of-woe', doneWhen: step(0xba) },
    { placeId: 'ocean-palace', doneWhen: step(0xc9) },
    { placeId: 'blackbird', doneWhen: step(0xd2) },
    { placeId: 'last-village', doneWhen: step(0xd3) },
    { placeId: 'keepers-dome-death-peak', doneWhen: DEATH_PEAK_DONE },
    { placeId: 'sunken-desert', doneWhen: flag(419, 2) },
    { placeId: 'ozzies-fort', doneWhen: LAST_OF_THE_FORT },
    { placeId: 'northern-ruins', doneWhen: flag(419, 6) },
    { placeId: 'giants-claw', doneWhen: flag(169, 7) },
    { placeId: 'sun-palace', doneWhen: flag(314, 0) },
    { placeId: 'geno-dome', doneWhen: flag(315, 4) },
    { placeId: 'black-omen', doneWhen: BLACK_OMEN_CLIMBED },
];

/** A foe with a record of its own: met once its own fight is behind the player. */
export const CT_FOE_RECORDS: ReadonlyMap<number, Condition> = new Map([
    [0x90, step(0x1b)],
    [0x93, step(0x33)],
    [0x94, step(0x33)],
    [0xad, step(0x33)],
    [0xd4, flag(236, 0)],
    [0xcf, flag(236, 0)],
    [0xf8, step(0x42)],
    [0xa9, step(0x51)],
    [0xb3, step(0x5d)],
    [0x97, step(0x60)],
    [0x98, step(0x60)],
    [0x99, step(0x60)],
    [0x9b, step(0x7c)],
    [0x9d, flag(163, 2)],
    [0x9e, flag(163, 2)],
    [0x9f, flag(163, 3)],
    [0xa7, step(0x89)],
    [0xf9, step(0x8a)],
    [0x9c, flag(238, 0)],
    [0x9a, step(0x99)],
    [0xbc, step(0x99)],
    [0x95, step(0xa8)],
    [0x7e, step(0xb7)],
    [0x7f, step(0xb7)],
    [0xd1, step(0xba)],
    [0xa1, step(0xbd)],
    [0xf3, DALTON_PLUS_BEATEN],
    [0xa2, DALTON_PLUS_BEATEN],
    [0xfa, flag(312, 1)],
    [0xd7, { any: [flag(100, 3), flag(100, 4), DEATH_PEAK_DONE] }],
    [0x3a, flag(419, 2)],
    [0xbb, flag(417, 2)],
    [0xba, flag(417, 3)],
    [0xa0, flag(417, 6)],
    [0xa5, flag(417, 6)],
    [0xa8, LAST_OF_THE_FORT],
    [0xbd, flag(169, 7)],
    [0xc7, flag(80, 7)],
    [0xf6, flag(314, 0)],
    [0xc0, flag(315, 4)],
    [0xbe, flag(315, 4)],
    [0xb8, flag(424, 0)],
    [0x35, LAST_MUTANTS],
    [0x37, LAST_MUTANTS],
    [0x6f, BLACK_OMEN_CLIMBED],
    /* three fights in a row, with nowhere to save until the third is won */
    [0x25, ZEAL_BEATEN],
    [0x0a, ZEAL_BEATEN],
    [0xb0, ZEAL_BEATEN],
]);

/** Where a boss is fought, for one its first place's script would misplace, or that only a scene's room loads. */
export const CT_FOUGHT_IN: ReadonlyMap<number, string> = new Map([
    [0x9a, 'tyrano-lair'],
    [0x0a, 'black-omen'],
]);

/** Bosses the Map gives no bar along the top (`CT_BOSS_KINDS`), for how little it would tell: both Ozzies and the Golem Boss. */
export const CT_BOSSES_WITHOUT_BAR: ReadonlySet<number> = new Set([0xa7, 0xa8, 0xf3]);

/** Fights the guides count among the bosses, whose foes come as a group and get no bar: for the Bosses button. */
export const CT_OTHER_BOSSES: ReadonlySet<number> = new Set([0x7e, 0x7f, 0xf8]); // Blue Beast, Red Beast, R Series

/** Magus's barrier lets another element through each time, so what his record says of them would mislead. */
export const CT_SHIFTING_BARRIER = 0xf9;

/** What the disc names among the foes that isn't one to fight: friends, stand-ins and a boss's helpers. */
export const CT_NOT_FOES: ReadonlySet<number> = new Set([
    0x06, // Omicrone, with nothing to it
    0x72, // Ogre, who works a trap in Ozzie's Fort
    0x8f, // Cyrus
    0xa6, // Ozzie, before he can be fought
    0xb7, // Display: Mother Brain's card says what to do with them
    0xf0, // Flea?: naming it would give its trick away
]);

const FIRST_SPEKKIO = 0xe0;
const LAST_SPEKKIO = 0xe5;

/** What a foe's card is filed under. Spekkio's six shapes share one, which gives no strength. */
export const ctFoeKey = (kind: number): string =>
    isCtSpekkio(kind) ? 'foe-spekkio' : `foe-${kind.toString(16).padStart(2, '0')}`;

export const isCtSpekkio = (kind: number): boolean => kind >= FIRST_SPEKKIO && kind <= LAST_SPEKKIO;

export const ctFoeTip = (kind: number): string | undefined => CT_ENEMY_TIPS.get(kind)?.tip;
