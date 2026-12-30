import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import type { Re2Sign, Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { markKey, playRe2, re2WorldOf, type Re2Reached, type Re2Start, type Re2World } from './playthrough.fixtures.js';
import { re2ItemLabel } from './things.js';

/*
 * Each story gone through by the discs' own scripts, step after step. A way is found by the doors, their keys, what a script shuts
 * and opens, and what a place asks for. What stands inside a room (a wall, water, a ladder that isn't down) is in no script, so a way
 * found here may still be shut in the game, and a step nothing here waits for may still be needed.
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
const CARRIES = { leon: [ITEM.knife, ITEM.handgunLeon, ITEM.lighter], claire: [ITEM.knife, ITEM.handgunClaire, ITEM.lockpick] } as const;
const startOf = (story: Re2StoryId): Re2Start => {
    const scenario = story.endsWith('a') ? 'a' : 'b';
    const isLeon = story.startsWith('leon');
    return { scenario, room: scenario === 'a' ? '100' : '104', carries: isLeon ? CARRIES.leon : CARRIES.claire, deeds: DEEDS, closed: isLeon ? [PICTURE] : [] };
};

const keyOf = (sign: Re2Sign): string => (sign.kind === 'been' ? sign.room : markKey(BANKS[sign.kind], sign.mark));
const signsOf = (step: Re2Step): string[] => [...step.done, ...(step.orDone ?? [])].map(keyOf);
const stepsOf = (story: Re2StoryId, isDetour: boolean): Re2Step[] =>
    RE2_CHAPTERS.filter(c => (c.optional ?? false) === isDetour).flatMap(c => c.steps.filter(s => s.stories.includes(story)));

/** Whether the player can be where the step is, and what ends it can happen. */
function canEnd({ rooms, marks }: Re2Reached, step: Re2Step): boolean {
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

/** Steps the scripts don't show to be needed: without one, every later step can still be come to by the doors. Nothing says one can be left out. */
const NOT_SHOWN: Readonly<Record<Re2StoryId, readonly string[]>> = {
    'leon-a': ['step_computer', 'step_crank_a', 'step_statues', 'step_fire_a', 'step_fireplace', 'step_diamond_a', 'step_cells', 'step_manhole', 'step_club_key', 'step_sewer_lift', 'step_after_her', 'step_dump', 'step_medals', 'step_ride', 'step_lab_power', 'step_exit_door'],
    'claire-a': ['step_computer', 'step_crank_ca', 'step_statues', 'step_fireplace', 'step_diamond_a', 'step_interrogation', 'step_blow_wall', 'step_club_key', 'step_stones', 'step_below_chief', 'step_on_claire', 'step_sewer_lift', 'step_dump', 'step_medals', 'step_ride', 'step_lab_power', 'step_cartridge', 'step_exit_door'],
    'leon-b': ['step_fire_b', 'step_computer', 'step_statues', 'step_diamond_lb', 'step_fireplace', 'step_cells', 'step_manhole', 'step_club_key', 'step_crank_lb', 'step_sewer_lift', 'step_after_her', 'step_dump', 'step_medals', 'step_up_key', 'step_ride', 'step_shaft_power', 'step_lab_power', 'step_power_room', 'step_down_to_train', 'step_joint_plugs', 'step_train_start'],
    'claire-b': ['step_computer', 'step_statues', 'step_diamond_cb', 'step_fireplace', 'step_interrogation', 'step_blow_wall', 'step_heart_key_c', 'step_basement', 'step_club_key', 'step_crank_cb', 'step_stones', 'step_sewer_lift', 'step_dump_cb', 'step_medals', 'step_up_key', 'step_ride', 'step_shaft_power', 'step_lab_power', 'step_down_to_train', 'step_joint_plugs', 'step_train_start'],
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
    const play = (story: Re2StoryId, held: readonly string[]): Re2Reached => {
        const world = worlds.get(story.startsWith('leon') ? 'leon' : 'claire');
        if (!world) throw new Error(`no disc for ${story}`);
        return playRe2(world, startOf(story), new Set(held));
    };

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
        const lacks = [...reached.lacks].map(lack => lack.replace(/^\d+/, item => re2ItemLabel(Number(item)) ?? item));
        expect(lacks.sort()).toEqual(ASKED_IN_VAIN[story]);
        /* and with none of those to be had, every step is still ended */
        expect([...stepsOf(story, false), ...stepsOf(story, true)].filter(step => !canEnd(reached, step)).map(s => s.id)).toEqual([]);
    }, 120_000);

    it.each(STORIES)('RE2-45: in %s a later step waits for each step, but for those named', story => {
        const main = stepsOf(story, false);
        const alone = main.slice(0, -1).filter((step, i) => {
            const without = play(story, signsOf(step));
            return main.slice(i + 1).every(later => canEnd(without, later));
        });
        expect(alone.map(s => s.id)).toEqual(NOT_SHOWN[story]);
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
