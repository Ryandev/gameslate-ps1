import { createEvaluationContext, evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import registry from '../registry/games/final-fantasy-vii/manifest.json';
import { FF7_RAM, FF7_SAVE } from './addresses.js';
import { seedFf7Console } from './console.fixtures.js';
import { heldBack, nextIn, stateAt, withMarks } from './guide.fixtures.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7Pack } from './pack.js';
import { FF7_WORLD_NAMED } from './place-story.js';
import { FF7_MENUS_ID, FF7_SEABED_ID, FF7_SNOWFIELD_ID, FF7_WORLD_ID, ff7FieldLocation } from './places.js';
import { readFf7Raw } from './raw.js';
import { ff7State } from './source.js';
import { FF7_STEP_PLACE, FF7_STEP_SHOWN, FF7_TRAIN_OVER } from './steps.js';
import { FF7_STORY_POINTS } from './story.js';

const { catalogue } = ff7Pack;
const steps = WALKTHROUGH.flatMap(c => c.steps);
const drawn = catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];

const statusOf = (id: string, state: GameState): string | undefined => {
    const done = drawn.find(s => s.id === id)?.done;
    return done && evaluate(done, state, createEvaluationContext(catalogue, state));
};

describe('Final Fantasy VII’s guide on its pages', () => {
    it('FF7-07: names each ground from the step that comes to it, as the registry has it', () => {
        const from = (step: string) => ({ counter: 'storyProgress', gte: FF7_STEP_SHOWN[step]?.from });
        expect(Object.fromEntries(Object.entries(registry.locations).map(([id, place]) => [id, 'reachedWhen' in place ? place.reachedWhen : undefined]))).toEqual({
            [FF7_WORLD_ID]: FF7_WORLD_NAMED,
            /* no ground: when the World Map may name what waits longer than its own place does (FF7-32) */
            ...Object.fromEntries([427, 523, 677].map(gte => [`world-from-${gte}`, { counter: 'storyProgress', gte }])),
            [FF7_SEABED_ID]: from('step_seabed_huge_materia'),
            [FF7_SNOWFIELD_ID]: from('step_snowboard'),
            [FF7_MENUS_ID]: undefined,
        });
    });

    it('FF7-08: has every step, and never what a note to us gives away', () => {
        expect(drawn.map(s => s.id)).toEqual(steps.map(s => s.id));
        const page = JSON.stringify(ff7Pack);
        const asWritten = (text: string): string => JSON.stringify(text).slice(1, -1);
        const kept = steps.flatMap(s => [s.doneWhen, ...(s.spoiler === undefined ? [] : [s.spoiler])]);
        expect(kept.length).toBeGreaterThan(steps.length);
        expect(kept.filter(text => page.includes(asWritten(text)))).toEqual([]);
        expect(page).not.toMatch(/doneWhen|"spoiler"/);
        /* and the check can fail: what does belong on the page is found the same way */
        expect(steps.filter(s => !page.includes(asWritten(s.text)))).toEqual([]);
    });

    it('wires only steps there are, by things the game has', () => {
        expect(Object.keys(FF7_STEP_SHOWN).filter(id => !steps.some(s => s.id === id))).toEqual([]);
        expect(drawn.filter(s => s.done !== undefined).map(s => s.id).sort()).toEqual(Object.keys(FF7_STEP_SHOWN).sort());
    });

    it.each(Object.entries(FF7_STEP_SHOWN))('FF7-09: %s is done by each thing that shows it, and not before', (id, { story, from, at = [], mark, holds = [] }) => {
        if (story !== undefined) {
            expect(statusOf(id, stateAt(story))).toBe('met');
            expect(statusOf(id, stateAt(story - 1))).toBe('unmet');
        }
        for (const held of holds) expect(statusOf(id, stateAt(0, undefined, [held])), held).toBe('met');
        for (const place of at) {
            const spot = typeof place === 'string' ? place : ff7FieldLocation(typeof place === 'number' ? place : place[1]);
            expect(statusOf(id, stateAt(from ?? NaN, spot)), spot).toBe('met');
            expect(statusOf(id, stateAt((from ?? NaN) - 1, spot)), spot).toBe('unmet');
        }
        if (mark !== undefined) {
            expect(statusOf(id, stateAt(from ?? NaN, undefined, [], { [mark]: true }))).toBe('met');
            expect(statusOf(id, stateAt(from ?? NaN))).toBe('unmet');
            expect(statusOf(id, stateAt((from ?? NaN) - 1, undefined, [], { [mark]: true }))).toBe('unmet');
        }
    });

    it('FF7-09: is done by whatever shows a later step is over, but for a thing held', () => {
        const shown = Object.entries(FF7_STEP_SHOWN);
        shown.forEach(([later, { story, from = NaN, at = [], mark }], n) => {
            const states = [
                ...(story === undefined ? [] : [stateAt(story)]),
                ...at.map(place => stateAt(from, typeof place === 'string' ? place : ff7FieldLocation(typeof place === 'number' ? place : place[0]))),
                ...(mark === undefined ? [] : [stateAt(from, undefined, [], { [mark]: true })]),
            ];
            for (const [id] of shown.slice(0, n)) expect(states.map(s => statusOf(id, s)), `${id}, by ${later}`).toEqual(states.map(() => 'met'));
        });
    });

    it('waits only for story numbers the game sets', () => {
        const numbers = Object.values(FF7_STEP_SHOWN).flatMap(s => [s.story, s.from]).filter(n => n !== undefined);
        expect(numbers.filter(n => !FF7_STORY_POINTS.has(n))).toEqual([]);
    });

    it('FF7-09: gives the steps in the order the story number rises', () => {
        const shown = steps.flatMap(({ id }) => FF7_STEP_SHOWN[id] ?? []);
        for (const numbers of [shown.flatMap(s => s.story ?? []), shown.flatMap(s => s.from ?? s.story ?? [])]) {
            expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
        }
        /* a place with no story value to start from would tick a step on every visit */
        expect(shown.filter(s => (s.from === undefined) !== (s.at === undefined && s.mark === undefined))).toEqual([]);
    });

    it('FF7-09: tracks no step and points to none where the story isn’t read', () => {
        /* the title screen too, where a place alone could point at the last steps */
        const state = stateAt(500, undefined, ['key_33']);
        const { storyProgress: _, ...counters } = state.counters ?? {};
        const unread = { ...state, counters };
        for (const id of Object.keys(FF7_STEP_SHOWN)) expect(statusOf(id, unread), id).toBe('unknown');
        expect(nextIn(unread)).toBeUndefined();
    });

    /* the story numbers and places of the shared saves (README, Verification) */
    it.each<[story: number, place: string, next: string, held?: string[], flags?: GameState['flags']]>([
        [1, 'field-116', 'step_station_guards'],
        [158, 'field-173', 'step_sector5_town'],
        [320, 'field-264', 'step_bike_chase'],
        [566, 'world-map', 'step_keystone_clue'],
        [583, 'field-496', 'step_saucer_night'],
        /* the parade is over, and the drill in the locker room is what is next, not once it is learned */
        [406, 'field-360', 'step_junon_parade'],
        [406, 'field-387', 'step_junon_sendoff', [], { paradeOver: true }],
        /* Cid has told of his rocket, and his house is next */
        [538, 'field-564', 'step_rocket_captain'],
        [538, 'field-564', 'step_rocket_visit', [], { captainHeard: true }],
        [550, 'field-558', 'step_rocket_visit'],
        /* back on the airship, before the pilot has been asked for anything */
        [1106, 'field-73', 'step_mideel_first'],
        [1108, 'field-73', 'step_corel_train'],
        /* Bugenhagen has asked for the key: to be found, then brought */
        [1396, 'world-map', 'step_ancient_key'],
        [1396, 'world-seabed', 'step_key_to_crystal', ['key_24']],
        [1397, 'world-map', 'step_key_to_crystal'],
        [604, 'world-map', 'step_temple_gate'],
        [664, 'field-646', 'step_capital_night'],
        [677, 'field-634', 'step_shell_climb'],
        [1391, 'field-633', 'step_capital_return'],
        [1603, 'field-739', 'step_raid_cannon'],
        [1620, 'field-744', 'step_disc3_prepare'],
        [1998, 'field-764', 'step_final_meeting'],
        [1998, 'world-map', 'step_final_meeting'],
        /* over the mountain or not yet, which only the guard's mark tells */
        [523, 'world-map', 'step_nibelheim'],
        [523, 'world-map', 'step_rocket_plane', [], { nibelGuardBeaten: true }],
        [677, 'world-snowfield', 'step_great_glacier', ['key_50']],
        /* the red submarine is sunk, or got away: at the airfield, and once its plane has left */
        [1299, 'world-seabed', 'step_seabed_huge_materia'],
        [1299, 'field-385', 'step_rocket_launch'],
        [1299, 'world-map', 'step_rocket_launch', [], { planeGone: true }],
        [1299, 'field-561', 'step_rocket_launch'],
    ])('FF7-09: at story %i in %s the next step is %s', (story, place, next, held, flags) => {
        expect(nextIn(stateAt(story, place, held, flags))).toBe(next);
    });

    it('FF7-09: reads an edited save, with everyone and everything at once, and still points where its story is', () => {
        const psx = seedFf7Console(3);
        const save = FF7_RAM.save;
        psx.write(save + FF7_SAVE.story, 2, 1620);
        psx.write(save + FF7_SAVE.disc, 1, 3);
        psx.writeU32(save + FF7_SAVE.gil, 999_999_999);
        for (let i = 0; i < FF7_SAVE.keyItemBytes; i++) psx.write(save + FF7_SAVE.keyItems + i, 1, 0xff);
        for (let i = 0; i < FF7_SAVE.itemSlots; i++) psx.write(save + FF7_SAVE.items + 2 * i, 2, (99 << 9) | i);
        [0, 3, 7].forEach((who, slot) => psx.write(save + FF7_SAVE.party + slot, 1, who));
        const raw = readFf7Raw(psx.memory);
        const state = raw && ff7State(raw, 1);
        expect(state).toMatchObject({ locationId: 'world-map', counters: { gil: 999_999_999, item_0: 99 } });
        expect(state?.inventory).toEqual(expect.arrayContaining(['char_3', 'key_0', 'key_50']));
        expect(state && nextIn(state)).toBe('step_disc3_prepare');
        /* and at no point of the story does holding everything point past it */
        const everything = state?.inventory ?? [];
        expect(nextIn(stateAt(158, 'field-173', everything))).toBe('step_sector5_town');
    });

    /* the app folds a done step away, so what is still to do must stand in one that isn't done (FF7-12) */
    it.each<[what: RegExp, story: number, place: string, held?: string[]]>([
        [/chest on the ceiling/, 105, 'field-148', ['materia_23']],
        [/Heal and save/, 128, 'field-128'],
        [/fitting room/, 191, 'field-195', ['key_1', 'key_5']],
        [/cupboards/, 385, 'field-332'],
        [/goes on in the west, in the village below Junon\.$/, 387, 'field-355'],
        [/rest in the house/, 388, 'field-434'],
        [/under the rails/, 422, 'field-461'],
        [/Deathblow/, 469, 'field-518', ['materia_78']],
        [/sealed door/, 502, 'field-526'],
        [/people in black/, 523, 'field-282'],
        [/ropeway in North Corel/, 566, 'world-map'],
        [/equip Cloud well/, 566, 'field-496'],
        [/take his snowboard/, 677, 'field-654'],
        [/Poison Ring/, 677, 'field-711'],
        [/Tifa’s piano/, 1033, 'world-map'],
        [/Phoenix materia/, 1110, 'field-355', ['key_21']],
        [/open the chests/, 1256, 'field-392'],
        [/Venus Gospel/, 1389, 'world-map'],
        [/Bahamut ZERO/, 1391, 'world-map'],
        [/Wutai side quest/, 1580, 'world-map'],
        [/right side leads to the Shinra building/, 1602, 'field-737'],
    ])('FF7-12: Next still says %s at story %i in %s', (what, story, place, held) => {
        const next = nextIn(stateAt(story, place, held));
        expect(drawn.find(s => s.id === next)?.text).toMatch(what);
    });

    it('FF7-12: a thing held that ticks a step is the last thing the step asks for', () => {
        const LAST: Record<string, RegExp> = {
            step_market_dress: /back to the shop\.$/,
            step_market_wig: /You get a wig[^.]*\.$/,
            step_hq_59_60: /same way\.$/,
            step_hq_61: /next card\.$/,
            step_hq_62: /spell the word\.$/,
            step_hq_63_64: /nothing comes out\.$/,
            step_hq_65: /next card\.$/,
            step_kalm_leave: /handed the PHS[^.]*\.$/,
            step_chocobo_farm: /then the Chocobo Lure materia\.$/,
            step_keystone: /get the Keystone[^.]*\.$/,
            step_gongaga_wake: /Bone Village\.$/,
            step_bone_village: /chest in the morning\.$/,
            step_icicle_inn: /take his snowboard\.$/,
            step_corel_train: /stop it with both levers[^.]*\.$/,
            step_seabed_huge_materia: /down there\.$/,
            step_rocket_launch: /enter the code[^.]*\.$/,
            step_ancient_key: /has the key at its end\.$/,
        };
        expect(Object.keys(LAST)).toEqual(Object.keys(FF7_STEP_SHOWN).filter(id => FF7_STEP_SHOWN[id]?.holds));
        expect(Object.entries(LAST).filter(([id, last]) => !last.test(steps.find(s => s.id === id)?.text ?? '')).map(([id]) => id)).toEqual([]);
    });

    it('takes a thing held as proof of its own step only', () => {
        /* Fort Condor's Huge Materia can be had before Corel's, and the other way round */
        expect(nextIn(stateAt(1110, undefined, ['key_20']))).toBe('step_corel_train');
        expect(nextIn(stateAt(1110, undefined, ['key_21']))).toBe('step_fort_condor_last');
    });

    it('FF7-34: goes on from the train once it is over, won or lost', () => {
        const lost = withMarks(stateAt(1110), FF7_TRAIN_OVER);
        expect(lost.inventory).toEqual([]);
        expect(nextIn(lost)).toBe('step_fort_condor_last');
        /* its own step only: the mark is no proof of what comes before or after */
        expect(statusOf('step_fort_condor_last', lost)).toBe('unmet');
        expect(nextIn(stateAt(1110))).toBe('step_corel_train');
    });

    it('goes on to the forest with the harp in hand, wherever the player stands', () => {
        expect(nextIn(stateAt(641, 'world-map', ['key_27']))).toBe('step_sleeping_forest');
    });

    it('goes on through a stretch where only the place changes', () => {
        const stretch = ['field-634', 'field-628', 'world-map', 'field-658', 'field-687', 'field-689', 'field-694', 'field-700', 'field-709', 'field-702'];
        expect(stretch.map(place => nextIn(stateAt(677, place)))).toEqual([
            'step_shell_climb', 'step_valley_cave', 'step_icicle_inn', 'step_great_glacier', 'step_holzoff',
            'step_gaea_lower', 'step_gaea_upper', 'step_crater_path', 'step_crater_wind', 'step_crater_centre',
        ]);
    });

    it('FF7-09: goes back to no step the player has passed, but for those whose way on leads in again', () => {
        /* out on the World Map after a place that only being there shows, by story number */
        const AGAIN: Readonly<Record<number, readonly [step: string, why: string]>> = {
            335: ['step_kalm_arrive', 'the story waits in Kalm'],
            341: ['step_kalm_arrive', 'and still does'],
            385: ['step_cross_marsh', 'back out of the mine before going through it'],
            387: ['step_fort_condor_first', 'its text ends with the way to the village'],
            469: ['step_gongaga', 'Cosmo Canyon is what is next, and its text ends with the way there'],
            535: ['step_rocket_plane', 'the story waits in Rocket Town'],
            566: ['step_keystone_clue', 'the story waits up at the Gold Saucer, and it tells the way'],
            604: ['step_temple_gate', 'the way on is inside the Temple'],
            609: ['step_temple_maze', 'the same'],
            618: ['step_temple_clock', 'the same'],
            641: ['step_gongaga_wake', 'the harp is still to be dug up, and its text ends with where'],
            652: ['step_sleeping_forest', 'the way on is through the forest'],
            677: ['step_icicle_inn', 'the snows lie past the inn'],
            1299: ['step_seabed_huge_materia', 'its text says what to do if the red submarine got away'],
            1601: ['step_raid_ducts', 'the way on is down in the tunnels'],
            1620: ['step_disc3_prepare', 'the way on is in the crater'],
        };
        /* before the end of Midgar, on the ship, in prison, after the crater and in the last fights there is no way out there */
        const canGoOut = (story: number): boolean => story >= 335 && ![409, 457, 1999].includes(story) && !(story > 770 && story < 1033);
        const order: readonly string[] = steps.map(s => s.id);
        const placesAt = (story: number): string[] =>
            Object.values(FF7_STEP_SHOWN).filter(s => s.from === story).flatMap(s => (s.at ?? []).map(p => (typeof p === 'string' ? p : ff7FieldLocation(typeof p === 'number' ? p : p[1]))));
        let furthest = 0;
        const back: Record<number, string> = {};
        for (const story of [...FF7_STORY_POINTS].sort((a, b) => a - b)) {
            /* what the player has by then for certain */
            const held = ['key_40', 'materia_9'].filter(() => story >= 385);
            /* Rocket Town lies past the guard */
            const at = (place: string): number =>
                order.indexOf(nextIn(stateAt(story, place, held, { nibelGuardBeaten: story > 523 || placesPassed.has('field-561'), planeGone: story > 1299 })) ?? '');
            const placesPassed = new Set<string>();
            for (const place of [...placesAt(story), ...(canGoOut(story) ? ['world-map'] : [])]) {
                placesPassed.add(place);
                const now = at(place);
                if (now < furthest) back[story] = order[now] ?? '';
                furthest = Math.max(furthest, now);
            }
        }
        expect(back).toEqual(Object.fromEntries(Object.entries(AGAIN).map(([story, [step]]) => [story, step])));
    });

    it('FF7-16: names in Next only what the app takes as safe to name by then', () => {
        expect(heldBack()).toEqual([]);
        /* and it can fail: a place not come to yet is one the app would hold back */
        expect(heldBack({ 'field-1': { name: 'The Sector 5 slums' } })).not.toEqual([]);
    });

    it('names a story fight only in what the player opens', () => {
        const fights = catalogue.reference.find(s => s.id === 'story-fights')?.entries ?? [];
        const fought = steps.filter(s => s.fight);
        expect(fights).toHaveLength(fought.length);
        for (const [i, { fight }] of fought.entries()) {
            const [line, opened] = [`${fights[i]?.title} ${fights[i]?.summary}`, fights[i]?.notes?.join(' ')];
            expect(opened).toContain(fight?.name);
            expect(line).not.toContain(fight?.name);
        }
    });

    it('FF7-13: holds a story fight’s place back until the player has come to it', () => {
        const fights = catalogue.reference.find(s => s.id === 'story-fights')?.entries ?? [];
        const ids = fights.map(f => f.id.replace('fight_', ''));
        const open = (state: GameState): string[] =>
            ids.filter((_, i) => {
                const reveal = fights[i]?.revealWhen;
                return !reveal || evaluate(reveal, state, createEvaluationContext(catalogue, state)) === 'met';
            });
        const upTo = (id: string): string[] => ids.slice(0, ids.indexOf(id) + 1);
        expect(open(stateAt(1, 'field-116'))).toEqual([]);
        expect(open(stateAt(15, 'field-125'))).toEqual(['step_reactor1_bomb']);
        expect(open(stateAt(127, 'field-128'))).toEqual(['step_reactor1_bomb']);
        expect(open(stateAt(128, 'field-128'))).toEqual(upTo('step_reactor5_bridge'));
        expect(open(stateAt(1999, 'field-767'))).toEqual(ids);
        /* and whichever step is Next, its fight and those before it are there, and none after */
        for (const [story, place] of [[33, 'field-119'], [272, 'field-256'], [677, 'field-700'], [1308, 'field-566'], [1602, 'field-737']] as const) {
            const state = stateAt(story, place);
            const at = steps.findIndex(s => s.id === nextIn(state));
            expect(open(state), `${story}`).toEqual(steps.slice(0, at + 1).filter(s => s.fight).map(s => s.id));
        }
    });

    it('FF7-14: gives every step its own place, and none that shows the step over', () => {
        expect(drawn.filter(s => s.locationId === undefined).map(s => s.id)).toEqual(['step_lifestream']);
        expect(Object.keys(FF7_STEP_PLACE).filter(id => !steps.some(s => s.id === id))).toEqual([]);
        const ticked = Object.entries(FF7_STEP_SHOWN).filter(([id, { from }]) => {
            const place = drawn.find(s => s.id === id)?.locationId;
            return from !== undefined && statusOf(id, stateAt(from, place)) !== 'unmet';
        });
        expect(ticked.map(([id]) => id)).toEqual([]);
    });

    it('FF7-33: marks the place of a step’s first job, not of what follows it', () => {
        /* read off the disc: Aeris’ house, Tifa’s floor, the ropeway that is out of order, Cid’s house, the sea with the key */
        const first = { step_back_to_aeris_house: 188, step_bike_chase: 264, step_saucer_night: 496, step_rocket_visit: 558 };
        for (const [id, field] of Object.entries(first)) expect(drawn.find(s => s.id === id)?.locationId, id).toBe(ff7FieldLocation(field));
        expect(drawn.find(s => s.id === 'step_ancient_key')?.locationId).toBe(FF7_SEABED_ID);
    });

    it('ticks who has joined', () => {
        const entry = catalogue.reference.flatMap(s => s.entries).find(e => e.id === 'party-vincent');
        expect(entry?.done && evaluate(entry.done, stateAt(0, undefined, ['char_7']))).toBe('met');
        expect(entry?.done && evaluate(entry.done, stateAt(0))).toBe('unmet');
    });
});
