import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { RE2_OTHERS } from './addresses.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import type { Re2Sign, Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { markKey, playRe2, re2WorldOf, type Re2Reached, type Re2Start, type Re2World } from './playthrough.fixtures.js';
import { re2ItemLabel } from './things.js';

/*
 * Each story gone through by the discs' own scripts, step after step. A way is found by the doors, their keys, what a script shuts
 * and opens, and what a place asks for. What stands inside a room (a wall, water, a ladder that isn't down) is in no script, so a way
 * found here may still be shut in the game, and a step nothing here waits for may still be needed.
 *
 * Nor does it see these, all of which make it find more than there is:
 * - a thing used up still opens the next place that asks for it: a script's step that takes it away isn't followed;
 * - what is left behind a way that goes only one way can still be fetched;
 * - a door that a mark shuts for good stays open, since it was open before the mark;
 * - a mark asked for that no script sets counts as set where that helps: `TAKEN_AS_SET` names each;
 * - a thing that is needed and that no step says to take is taken all the same: `NO_STEP_TAKES` names each;
 * - the partner may walk on past where they are handed back.
 */

const STORIES: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
const BANKS = { pickups: 8, latePickups: 34, story: 4, scenes: 3 } as const;
const ITEM = { knife: 1, handgunLeon: 2, handgunClaire: 3, lighter: 47, lockpick: 48, blueCard: 53, serpentStone: 54, jaguarStone: 55, jaguarLeft: 56, jaguarRight: 57, eagleStone: 58, detonator: 64, plasticBomb: 65, bombReady: 66 } as const;
/* the computer's mark is the program's own (`steps.disc.test.ts`); the others are put together in the bag */
const DEEDS: Re2Start['deeds'] = [
    { needs: [ITEM.blueCard], room: '200', mark: markKey(BANKS.story, 70) },
    { needs: [ITEM.detonator, ITEM.plasticBomb], item: ITEM.bombReady },
    { needs: [ITEM.jaguarLeft, ITEM.jaguarRight], item: ITEM.jaguarStone },
];
/** Behind the picture, which three stones open: no script on Leon's disc asks for one. */
const PICTURE = '21b>308';
/** The dump, the room the partner is played from in Claire's second story, and the mark of the way down under the chief's room. */
const [DUMP, PARTNERS_START, WAY_DOWN] = ['410', '30d', markKey(BANKS.story, 58)];
/** The mark that opens the door between the kennel's basement and the sewer, set on its sewer side. */
const DOOR_FROM_THE_SEWER = markKey(BANKS.story, 88);
/** The medal the partner finds and throws away: walking on past the hand-over, they would put it in the wall for her. */
const PARTNERS_MEDAL = markKey(BANKS.pickups, 45);
const CARRIES = { leon: [ITEM.knife, ITEM.handgunLeon, ITEM.lighter], claire: [ITEM.knife, ITEM.handgunClaire, ITEM.lockpick] } as const;
const startOf = (story: Re2StoryId): Re2Start => {
    const scenario = story.endsWith('a') ? 'a' : 'b';
    const isLeon = story.startsWith('leon');
    return { scenario, room: scenario === 'a' ? '100' : '104', carries: isLeon ? CARRIES.leon : CARRIES.claire, deeds: DEEDS, closed: isLeon ? [PICTURE] : [] };
};

/** "53 in 200", by the thing's name. */
const named = (want: string): string => want.replace(/^\d+/, item => re2ItemLabel(Number(item)) ?? item);

const keyOf = (sign: Re2Sign): string => (sign.kind === 'been' ? sign.room : markKey(BANKS[sign.kind], sign.mark));
const signsOf = (step: Re2Step): string[] => [...step.done, ...(step.orDone ?? [])].map(keyOf);
const stepsOf = (story: Re2StoryId, isDetour: boolean): Re2Step[] =>
    RE2_CHAPTERS.filter(c => (c.optional ?? false) === isDetour).flatMap(c => c.steps.filter(s => s.stories.includes(story)));

/** Whether the story's own character can be where the step is, and what ends it can happen to them. */
function canEnd({ ownRooms: rooms, ownMarks: marks }: Re2Reached, step: Re2Step): boolean {
    const has = (sign: Re2Sign): boolean => rooms.has(keyOf(sign)) || marks.has(keyOf(sign));
    return rooms.has(step.room) && (step.untracked !== undefined || (step.done.length > 0 && step.done.every(has)) || (step.orDone ?? []).some(has));
}

/** Whether a step may be run in the story, by the test for the second one alone. */
const IS_SECOND = '1/1';
const isInScenario = (when: readonly { readonly isOther: boolean; readonly asks: readonly { readonly kind: string; readonly mark?: string; readonly value?: number }[] }[], story: Re2StoryId): boolean =>
    when.every(({ isOther, asks }) => {
        const [ask] = asks;
        if (asks.length !== 1 || ask?.mark !== IS_SECOND) return true;
        return ((ask.value === 1) !== isOther) === story.endsWith('b');
    });

/** What the rooms of a story ask for though it never has it, by the room: each is another story's way, or for a thing of no step. */
const ASKED_IN_VAIN: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': ['Film C in 208', 'Master Key in 601', 'Power Room Key in 603', 'Up Key in 503'],
    'claire-a': ['Manhole Opener in 21a', 'Master Key in 601', 'Power Room Key in 603', 'Up Key in 503'],
    'leon-b': ['Cord in 204', 'Cord in 20f', 'Down Key in 504', 'Film A in 208', 'MO Disk in 616'],
    'claire-b': ['Base Vaccine in 615', 'Cord in 204', 'Cord in 20f', 'Down Key in 504', 'Film A in 208', 'MO Disk in 616', 'Manhole Opener in 21a', 'Vaccine Cartridge in 610'],
};

/** What the rooms ask for that is there to take though no step says so, by the room it is asked for in. */
const NO_STEP_TAKES: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': ['Cabin Key in 105', 'Film A in 208', 'Film B in 208', 'Film D in 208', 'Joint N Plug in 702', 'Joint S Plug in 702', 'Platform Key in 700', 'Special Key in 208'],
    'claire-a': ['Cabin Key in 105', 'Film A in 208', 'Film B in 208', 'Film C in 208', 'Film D in 208', 'Joint N Plug in 702', 'Joint S Plug in 702', 'Platform Key in 700', 'Special Key in 208'],
    'leon-b': ['Film B in 208', 'Film C in 208', 'Film D in 208', 'Small Key in 401', 'Spade Key in 204', 'Special Key in 208', 'Unicorn Medal in 200'],
    'claire-b': ['Film B in 208', 'Film C in 208', 'Film D in 208', 'Special Key in 208'],
};

/** The marks asked for that no script sets, by the bank: the program's own, or left over. A way that hangs on one is taken to be open. */
const TAKEN_AS_SET: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': ['1: 5 11', '4: 91', '5: 30', '6: 0 1 2 3 4 5 28 56 60 61 62 63 64 65 66 67 79 80 88 89 90 98 107 108 195 213', '7: 0 17 19 21 22 23 27 33 34 35 36 37 40 46 164 165', '11: 29 30 31', '26: 0', '31: 16 24'],
    'claire-a': ['1: 5 11', '4: 91', '6: 0 1 2 3 4 5 28 56 60 61 62 63 64 65 66 67 79 80 87 88 89 90 98 107 108 195 213', '7: 0 19 21 22 23 27 33 34 35 36 37 40 46 164 165', '11: 29 30 31', '31: 16 24'],
    'leon-b': ['1: 5 11', '4: 91', '5: 30', '6: 0 1 2 3 4 5 20 28 56 60 61 66 67 79 80 98 108 195 196 197 198', '7: 0 17 19 21 22 23 27 33 34 35 36 37 40 46 142 164 165', '11: 29 30 31', '26: 0', '31: 16 24'],
    'claire-b': ['1: 5 11', '4: 91', '6: 0 1 2 3 4 5 20 28 56 60 61 66 67 79 80 87 98 108 195 197 198', '7: 0 19 21 22 23 27 33 34 35 36 37 40 46 142 164 165', '11: 29 30 31', '31: 16 24'],
};

/** Steps the scripts don't show to be needed: without one, every later step can still be come to by the doors. Nothing says one can be left out. */
const NOT_SHOWN: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': ['step_computer', 'step_crank_a', 'step_statues', 'step_fire_a', 'step_fireplace', 'step_diamond_a', 'step_cells', 'step_manhole', 'step_club_key', 'step_sewer_lift', 'step_after_her', 'step_dump', 'step_medals', 'step_ride', 'step_lab_power', 'step_exit_door'],
    'claire-a': ['step_computer', 'step_crank_ca', 'step_statues', 'step_fireplace', 'step_diamond_a', 'step_interrogation', 'step_blow_wall', 'step_club_key', 'step_stones', 'step_below_chief', 'step_on_claire', 'step_sewer_lift', 'step_dump', 'step_medals', 'step_ride', 'step_lab_power', 'step_cartridge', 'step_exit_door'],
    'leon-b': ['step_fire_b', 'step_computer', 'step_statues', 'step_diamond_lb', 'step_fireplace', 'step_cells', 'step_manhole', 'step_club_key', 'step_crank_lb', 'step_sewer_lift', 'step_after_her', 'step_dump', 'step_medals', 'step_up_key', 'step_ride', 'step_shaft_power', 'step_lab_power', 'step_power_room', 'step_down_to_train', 'step_joint_plugs', 'step_train_start'],
    'claire-b': ['step_computer', 'step_statues', 'step_diamond_cb', 'step_fireplace', 'step_interrogation', 'step_blow_wall', 'step_heart_key_c', 'step_basement', 'step_club_key', 'step_crank_cb', 'step_stones', 'step_sewer_lift', 'step_dump_cb', 'step_medals', 'step_up_key', 'step_ride', 'step_shaft_power', 'step_lab_power', 'step_down_to_train', 'step_joint_plugs', 'step_train_start'],
};

/** A chapter's last step that the scripts let be done before another: the fire on the roof and the falling water bar the way, and both are
 * in the room itself, which no script says. */
const TRAM = ['step_tram without step_wolf_medal', 'step_tram without step_eagle_medal'];
const BY_NO_SCRIPT: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': TRAM,
    'claire-a': ['step_tram without step_wolf_medal_ca', 'step_tram without step_eagle_medal'],
    'leon-b': ['step_blue_card_b without step_valve_b', ...TRAM],
    'claire-b': ['step_blue_card_b without step_valve_b', 'step_blue_card_b without step_fire_b', ...TRAM],
};

describe.runIf(DISCS.length > 1)("Resident Evil 2: each story, by the discs' own scripts", () => {
    const worlds = new Map<string, Re2World>();
    beforeAll(() => {
        for (const at of DISCS) {
            const disc = openPsxDisc(fileAt(at));
            if (!disc) throw new Error('not a disc');
            const world = re2WorldOf(disc);
            worlds.set(world.character, world);
        }
    });
    const worldOf = (story: Re2StoryId): Re2World => {
        const world = worlds.get(story.startsWith('leon') ? 'leon' : 'claire');
        if (!world) throw new Error(`no disc for ${story}`);
        return world;
    };
    const play = (story: Re2StoryId, held: readonly string[]): Re2Reached => playRe2(worldOf(story), startOf(story), new Set(held));

    it.each(STORIES)('RE2-43: in %s each step can be come to and ended with only what came before it', story => {
        const [main, detours] = [stepsOf(story, false), stepsOf(story, true)];
        const isLate = (step: Re2Step, before: readonly Re2Step[], later: readonly Re2Step[]): boolean => {
            const mine = new Set([...before, step].flatMap(signsOf));
            return !canEnd(play(story, later.flatMap(signsOf).filter(sign => !mine.has(sign))), step);
        };
        const late = [
            ...main.filter((step, i) => isLate(step, main.slice(0, i), [...main.slice(i + 1), ...detours])),
            ...detours.filter((step, i) => {
                const from = main.findIndex(s => s.id === step.after) + 1;
                expect(from, step.id).toBeGreaterThan(0);
                return isLate(step, [...main.slice(0, from), ...detours.slice(0, i)], [...main.slice(from), ...detours.slice(i + 1)]);
            }),
        ];
        expect(late.map(s => s.id)).toEqual([]);
        expect(main.length).toBeGreaterThan(40);
    }, 120_000);

    it.each(STORIES)('RE2-44: in %s no step needs a thing the story hasn’t', story => {
        const reached = play(story, []);
        const lacks = [...reached.wanted].filter(want => !reached.items.has(Number.parseInt(want, 10))).map(named);
        expect(lacks.sort()).toEqual(ASKED_IN_VAIN[story]);
        /* and with none of those to be had, every step is still ended */
        expect([...stepsOf(story, false), ...stepsOf(story, true)].filter(step => !canEnd(reached, step)).map(s => s.id)).toEqual([]);
    }, 120_000);

    it.each(STORIES)('RE2-43: in %s what is taken for granted is named', story => {
        const { items, wanted, assumed } = play(story, []);
        const steps = [...stepsOf(story, false), ...stepsOf(story, true)];
        const signs = new Set(steps.flatMap(signsOf));
        const things = [...(worldOf(story).rooms.values())].flat().flatMap(a => (a.kind === 'thing' && signs.has(a.mark) ? [a.item] : []));
        const told = new Set<number>([...things, ...startOf(story).carries, ...DEEDS.flatMap(d => d.item ?? [])]);
        const untold = [...wanted].filter(want => items.has(Number.parseInt(want, 10)) && !told.has(Number.parseInt(want, 10)));
        expect(untold.map(named).sort()).toEqual(NO_STEP_TAKES[story]);
        const marks = [...assumed].map(mark => mark.split('/').map(Number)).sort(([a = 0, x = 0], [b = 0, y = 0]) => a - b || x - y);
        const banks = [...new Set(marks.map(([bank]) => bank))];
        expect(banks.map(bank => `${bank}: ${marks.filter(([of]) => of === bank).map(([, mark]) => mark).join(' ')}`)).toEqual(TAKEN_AS_SET[story]);
    });

    it('RE2-43: nobody can be in the dump early in Claire’s second story, where being there ends the step', () => {
        const { rooms } = worldOf('claire-b');
        const waysIn = [...rooms].filter(([, acts]) => acts.some(a => a.kind === 'door' && a.to === DUMP)).map(([room]) => room);
        expect(waysIn.sort()).toEqual(['409', '40a']);
        /* the partner is played from one room on in that story, and can be before the way down is open: then nobody gets to the dump */
        const beginsIn = [...rooms].filter(([, acts]) => acts.some(a => a.kind === 'plays' && RE2_OTHERS.includes(a.model) && isInScenario(a.when, 'claire-b'))).map(([room]) => room);
        expect(beginsIn).toEqual([PARTNERS_START]);
        const early = play('claire-b', [WAY_DOWN]);
        expect(early.partnersRooms.has(PARTNERS_START)).toBe(true);
        expect(early.rooms.has(DUMP)).toBe(false);
        /* with that open first, the partner's only way is back up through the station and down there: shut anywhere along it, there is none */
        for (const shut of ['21b>308', '300>309', '309>30a', '400>401', '401>404']) {
            const { partnersRooms } = playRe2(worldOf('claire-b'), { ...startOf('claire-b'), closed: [shut] }, new Set([DOOR_FROM_THE_SEWER]));
            expect(partnersRooms.has(PARTNERS_START) && !partnersRooms.has(DUMP), shut).toBe(true);
        }
        /* and she comes there herself */
        expect(play('claire-b', [PARTNERS_START]).ownRooms.has(DUMP)).toBe(true);
    });

    it('RE2-43: each way a step ends can happen, and to the one whose story it is', () => {
        /* each character has their own mark for the same key */
        const others = ['step_jewels by 8/96 in leon-a', 'step_jewels by 8/95 in claire-a', 'step_jewels by 8/96 in leon-b', 'step_jewels by 8/95 in claire-b'];
        const never = STORIES.flatMap(story => {
            const { ownRooms, ownMarks } = play(story, []);
            return [...stepsOf(story, false), ...stepsOf(story, true)].flatMap(step => signsOf(step).filter(sign => !ownMarks.has(sign) && !ownRooms.has(sign)).map(sign => `${step.id} by ${sign} in ${story}`));
        });
        expect(never).toEqual(others);
    });

    it.each(STORIES)('RE2-45: in %s a later step waits for each step, but for those named', story => {
        const main = stepsOf(story, false);
        const alone = main.slice(0, -1).filter((step, i) => {
            const without = play(story, [...signsOf(step), PARTNERS_MEDAL]);
            return main.slice(i + 1).every(later => canEnd(without, later));
        });
        expect(alone.map(s => s.id)).toEqual(NOT_SHOWN[story]);
    }, 120_000);

    it.each(STORIES)('RE2-46: in %s Next leaves no chapter with a step undone that a later one waits for', story => {
        const chapters = RE2_CHAPTERS.filter(c => !c.optional).map(c => c.steps.filter(s => s.stories.includes(story)));
        const waits = (step: Re2Step) => (step.waitsFor ?? []).flatMap(w => (typeof w === 'string' ? [w] : w.stories.includes(story) ? [w.step] : []));
        const early = chapters.flatMap(steps => {
            const last = steps.at(-1);
            /* a story's own last step has no mark, so nobody is ever past it */
            if (!last || last.untracked) return [];
            const needed = steps.slice(0, -1).filter(s => !NOT_SHOWN[story].includes(s.id));
            /* one that isn't needed would hold Next there for good */
            expect(waits(last).filter(id => NOT_SHOWN[story].includes(id)), last.id).toEqual([]);
            return needed.filter(s => !waits(last).includes(s.id) && canEnd(play(story, [...signsOf(s), PARTNERS_MEDAL]), last)).map(s => `${last.id} without ${s.id}`);
        });
        expect(early).toEqual(BY_NO_SCRIPT[story]);
    }, 120_000);

    it('RE2-43: a mark a step ends on is of the same thing in every room of the story', () => {
        const others = STORIES.flatMap(story => {
            const { rooms } = play(story, []);
            const things = [...(worlds.get(story.startsWith('leon') ? 'leon' : 'claire')?.rooms ?? [])].flatMap(([room, acts]) =>
                rooms.has(room) ? acts.flatMap(a => (a.kind === 'thing' && isInScenario(a.when, story) ? [{ room, mark: a.mark, item: a.item }] : [])) : [],
            );
            return [...stepsOf(story, false), ...stepsOf(story, true)].flatMap(step => {
                const ends = things.filter(t => signsOf(step).includes(t.mark));
                const own = new Set(ends.filter(t => t.room === step.room).map(t => t.item));
                return own.size === 0 ? [] : ends.filter(t => !own.has(t.item)).map(t => `${step.id} in ${story}: ${re2ItemLabel(t.item)} in ${t.room}`);
            });
        });
        expect(others).toEqual([]);
    });

    it('RE2-45: Leon has no way behind the picture: nothing on his disc asks for a stone', () => {
        const stones: readonly number[] = [ITEM.serpentStone, ITEM.jaguarStone, ITEM.eagleStone];
        const asked = (character: string) => [...(worlds.get(character)?.rooms.values() ?? [])].flat().flatMap(act => [...act.when.flatMap(w => w.asks.flatMap(a => (a.kind === 'item' ? [a.item] : []))), ...(act.kind === 'loses' ? [act.item] : [])]);
        expect(asked('leon').filter(item => stones.includes(item))).toEqual([]);
        expect(new Set(asked('claire').filter(item => stones.includes(item)))).toEqual(new Set(stones));
    });
});
