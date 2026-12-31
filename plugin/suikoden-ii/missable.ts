import type { CatalogueMission, Condition } from '@mabelguide/sdk';
import { SUIKODEN2_BEEN, SUIKODEN2_JOINED } from './addresses.js';
import { SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET } from './places.js';
import { SUIKODEN2_TOWN } from './recruits.js';
import { SUIKODEN2_STARS, SUIKODEN2_STARS_COUNTER } from './stars.js';

/*
 * What the story takes away for good, told while it can still be had. An answer that loses somebody is told where they
 * are (recruits.ts). A row says what to do and by when, never what comes of it. The marks and the hours are those the
 * game's own scripts ask (recruits.disc.test.ts).
 */
const bit = (set: string, index: number, mask: number): Condition => ({ bit: { set, index, mask } });
const mark = (index: number, mask: number): Condition => bit(SUIKODEN2_MARKS_SET, index, mask);
const been = (town: number): Condition => bit(SUIKODEN2_TOWNS_SET, town, SUIKODEN2_BEEN);
const not = (condition: Condition): Condition => ({ not: condition });
const all = (...conditions: Condition[]): Condition => ({ all: conditions });
const joined = (who: number): Condition => bit(SUIKODEN2_JOINED_SET, who, SUIKODEN2_JOINED.here);

/** The hunt's stages: the mark each sets, where, and before how many hours of play. The last but one has no hour of its own. */
export const SUIKODEN2_HUNT: readonly { readonly mask: number; readonly where: string; readonly hours: number | null }[] = [
    { mask: 4, where: 'Lakewest’s inn', hours: 11 },
    { mask: 8, where: 'Forest Village', hours: 13 },
    { mask: 16, where: 'Rockaxe’s inn', hours: 14 },
    { mask: 32, where: 'Radat’s inn', hours: 15 },
    { mask: 64, where: 'Muse’s hill, once the story is back there', hours: null },
    { mask: 128, where: 'Sajah', hours: 20 },
];
export const SUIKODEN2_HUNT_MARKS = { index: 94, over: { index: 89, mask: 128 } } as const;
export const SUIKODEN2_RUIN_CHESTS = { index: 10, masks: [1, 2, 4, 8, 16, 32] } as const;
const [HUNTER, SHEPHERD, CASTLE] = [6, 102, 'castle'];
/** The news on the morning after the war. */
const WAR_OVER = mark(134, 1);
const huntOver = mark(SUIKODEN2_HUNT_MARKS.over.index, SUIKODEN2_HUNT_MARKS.over.mask);

const row = (id: string, title: string, detail: string, when: Condition, done: Condition, more: Partial<CatalogueMission> = {}): CatalogueMission =>
    ({ id: `miss_${id}`, title, group: 'side', section: 'Don’t miss', detail, when, done, ...more });

const HOUR_MS = 3_600_000;
/** A row for the place the hunt is at, and no word of the next before it is over. Late is late: the game asks the hours as one comes in, and the hunt ends there. */
const HUNT_ROWS = SUIKODEN2_HUNT.map(({ mask, where, hours }, i) => {
    const before = SUIKODEN2_HUNT[i - 1];
    const stage = mark(SUIKODEN2_HUNT_MARKS.index, mask);
    return row(`hunt_${i + 1}`, 'The hunt that runs by the clock',
        `Come with the hunter in the party${hours === null ? '' : `, before ${hours} hours of play`}. Late once, and the hunt is over.`,
        before ? all(joined(HUNTER), mark(SUIKODEN2_HUNT_MARKS.index, before.mask), not(stage)) : all(joined(HUNTER), not(stage)),
        stage, { where, failed: hours === null ? huntOver : { any: [huntOver, { counter: 'playtimeMs', gte: hours * HOUR_MS }] } });
});

export const SUIKODEN2_MISSABLE: readonly CatalogueMission[] = [
    row('favour', 'Muse: a favor in an alley, early on',
        'By the stairs on the east side of town somebody asks you to hold something. Say yes, walk down the next alley, then go to the south gate. Do it before the story has you wait through a night in Muse. It brings a Sound Set, and somebody to look for later.',
        all(been(SUIKODEN2_TOWN.muse), mark(9, 2), not(mark(10, 64)), not(huntOver)), mark(94, 1)),
    row('chests', 'North Window: six chests in the ruined castle',
        'Take them on your first way through. They can’t be had later.',
        all(been(SUIKODEN2_TOWN.northWindow), not({ counter: CASTLE, gte: 1 })), { all: SUIKODEN2_RUIN_CHESTS.masks.map(mask => bit(SUIKODEN2_TAKEN_SET, SUIKODEN2_RUIN_CHESTS.index, mask)) }),
    ...HUNT_ROWS,
    row('lamb', 'The woods by the Kobold Village: a chest or a lamb',
        'The game keeps one mark for both, so whichever you take, the other is gone. The chest holds a Necklace. The lamb goes to your farm.',
        all(joined(SHEPHERD), not(bit(SUIKODEN2_TAKEN_SET, 6, 8))), bit(SUIKODEN2_TAKEN_SET, 6, 8)),
    row('night', 'Tinto: a question in the night',
        'Save before you sleep in the mayor’s house. You are asked something more than once, and if you agree in the end to go away, somebody is lost for good.',
        all(been(SUIKODEN2_TOWN.tinto), mark(191, 1), not(mark(193, 4))), mark(193, 8)),
    row('crystal', 'Tinto: a thank-you from the miners',
        'Talk to the miners in Tinto once the trouble there is over. They keep a Mother Earth Crystal for you, but not for long.',
        all(been(SUIKODEN2_TOWN.tinto), mark(202, 4), not(WAR_OVER)), bit(SUIKODEN2_TAKEN_SET, 23, 8)),
    row('war', 'War battles: somebody can be lost for good',
        'When a unit is beaten, whoever is in it may not come back, and then you never have all 108. Save before each battle, and load it if you lose somebody.',
        all({ counter: CASTLE, gte: 1 }, not(WAR_OVER)), WAR_OVER),
    row('council', 'All 108 before the council about Rockaxe',
        'The council that sets out for Rockaxe is the last moment that counts. Have all 108 with you before you go to it: more hangs on it than the game says.',
        all({ counter: CASTLE, gte: 3 }, not(mark(129, 8))), { counter: SUIKODEN2_STARS_COUNTER.id, gte: SUIKODEN2_STARS }),
    row('choice', 'Rockaxe Castle: a choice with little time',
        'Answer before the time runs out. Either answer will do.',
        all(mark(129, 8), not(mark(20, 2))), mark(20, 64)),
];
