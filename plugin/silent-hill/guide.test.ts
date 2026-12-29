import { createEvaluationContext, evaluate, findNextStep, namesMatcher, unseenNames, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import registry from '../registry/games/silent-hill/manifest.json';
import { seedShConsole, sheetsOf } from './console.fixtures.js';
import { SH_ALL_GROUPS, SH_EVIDENCE_GROUPS } from './evidence.js';
import { SH_ITEM_NAMES, shItemId } from './items.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { shPack } from './pack.js';
import { SH_MENUS_ID, SH_PLACE_NAMES, SH_PLACE_REACHED, type ShPlace } from './places.js';
import { readShRaw } from './raw.js';
import { shState } from './source.js';
import { SH_STEP_SHOWN } from './steps.js';
import { SH_STORY_MARKS, type ShMark } from './story.js';

/* The guide as the app reads it, over the made-up console. */

const { catalogue } = shPack;
const written = WALKTHROUGH.flatMap(c => c.steps);
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(c => c.steps);
const entries = catalogue.reference.flatMap(s => s.entries);

function stateWith(marks: readonly ShMark[], place: ShPlace = 'old-town-start', holding: readonly string[] = [], groups = SH_ALL_GROUPS): GameState {
    const psx = seedShConsole();
    const raw = readShRaw(psx.memory);
    const state = raw && shState(raw, 1, sheetsOf(psx), groups);
    if (!state) throw new Error('the made-up console gives no state');
    const flags = { ...state.flags, ...Object.fromEntries(Object.keys(SH_STORY_MARKS).filter(m => m in state.flags).map(m => [m, marks.some(on => on === m)])) };
    return { ...state, locationId: place, inventory: [...holding], flags };
}
const nextIn = (state: GameState): string | undefined =>
    catalogue.walkthrough && findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
const statusOf = (id: string, state: GameState): string => {
    const done = steps.find(s => s.id === id)?.done;
    return done ? evaluate(done, state) : 'no condition';
};
const isOpen = (revealWhen: Parameters<typeof evaluate>[0] | undefined, state: GameState): boolean => revealWhen === undefined || evaluate(revealWhen, state) === 'met';

/** Where most of a chapter is done, for the walk below. */
const PLACES_IN_ORDER: Readonly<Record<string, ShPlace>> = {
    chapter_old_town: 'old-town',
    chapter_school: 'school',
    chapter_school_other: 'school-other',
    chapter_church: 'old-town',
    chapter_hospital: 'hospital',
    chapter_hospital_other: 'hospital-other',
    chapter_antique_shop: 'central',
    chapter_central_other: 'central-other',
    chapter_sewers: 'sewers',
    chapter_resort: 'resort',
    chapter_lake: 'resort-other',
    chapter_nowhere: 'nowhere',
};

const PLACES_IN_ORDER_IDS: ReadonlySet<string> = new Set(Object.values(PLACES_IN_ORDER));

/**
 * One player's way through, doing each step as the guide has it: the state as each step comes up. A step that ends
 * with a key in hand gives two for the next one: with the key, and the moment it is used, when the game takes it
 * away and only its mark is left. `leave` is what the player goes past without.
 */
function walk(leave: readonly string[] = []): { id: string; state: GameState }[] {
    const marks: ShMark[] = [];
    let usedKey: readonly ShMark[] | undefined;
    let held: string[] = [];
    let arrivedAt: ShPlace | undefined;
    return WALKTHROUGH.flatMap(chapter =>
        chapter.steps.flatMap(({ id }) => {
            const place = arrivedAt ?? PLACES_IN_ORDER[chapter.id];
            const states = [stateWith(marks, place, held)];
            if (usedKey) {
                marks.push(...usedKey);
                states.push(stateWith(marks, place, []));
            }
            [usedKey, held] = [undefined, []];
            const shown = SH_STEP_SHOWN[id];
            const isLeft = leave.includes(id);
            /* what the last step led to, where the next one begins */
            arrivedAt = (shown?.marks || shown?.holds) && !isLeft ? undefined : shown?.at?.[0];
            if (!isLeft && shown?.holds) [usedKey, held] = [shown.marks ?? [], [shItemId(shown.holds)]];
            else if (!isLeft) marks.push(...(shown?.marks ?? []));
            return states.map(state => ({ id, state }));
        }),
    );
}

/**
 * Each step the text says can be left or missed, and from where on Next never goes back to it: the end of the
 * chapter where the thing can be had until then, sooner where the story has gone on without it.
 */
const LEFT_BEHIND_BY: Readonly<Record<string, string>> = {
    step_alley_note: 'step_key_woodman',
    step_shotgun: 'step_library',
    step_police: 'step_basement_key',
    step_hospital_map: 'step_bottle',
    step_bottle: 'step_plates_third',
    step_hammer: 'step_examination',
    step_tape: 'step_examination',
    step_shop_hole: 'step_town_center',
    step_town_center_fight: 'step_rooftop',
    step_resort_map: 'step_bridge',
    step_bar: 'step_bridge',
    step_store: 'step_bridge',
    step_motel: 'step_bridge',
    step_garage: 'step_boat',
};
/** What can be missed in the fight's step is the rifle, whose mark is the step before's. */
const LEAVES: Readonly<Record<string, string>> = { step_town_center_fight: 'step_town_center' };

describe('Silent Hill’s places in the registry', () => {
    const places = Object.entries(registry.locations).map(([id, place]) => ({ id, name: place.name, reachedWhen: 'reachedWhen' in place ? place.reachedWhen : undefined }));

    it('SH1-16: has every place, named once a mark of the save shows it was been to', () => {
        expect(places.map(p => p.id).sort()).toEqual(Object.keys(SH_PLACE_NAMES).sort());
        const reached: Readonly<Record<string, ShMark>> = SH_PLACE_REACHED;
        expect(places.filter(p => p.reachedWhen === undefined).map(p => p.id).sort()).toEqual([SH_MENUS_ID, 'nowhere-end', 'police', 'motel', 'resort-indoors', 'somewhere'].sort());
        for (const { id, reachedWhen } of places) expect(reachedWhen, id).toEqual(reached[id] === undefined ? undefined : { flag: reached[id] });
    });

    it('SH1-16: names a place only once the walkthrough has been there', () => {
        const visited = new Set<string>();
        for (const { state } of walk()) {
            visited.add(state.locationId);
            const named = places.filter(p => p.reachedWhen !== undefined && evaluate(p.reachedWhen, state) === 'met');
            const early = named.filter(p => !visited.has(p.id) && PLACES_IN_ORDER_IDS.has(p.id));
            expect(early.map(p => p.id), state.locationId).toEqual([]);
        }
    });
});

describe('Silent Hill’s guide', () => {
    it('SH1-11: has every step, and never what a note to us gives away', () => {
        expect(steps.map(s => s.id)).toEqual(written.map(s => s.id));
        const drawn = JSON.stringify(catalogue);
        const notes = written.flatMap(s => [s.doneWhen, ...(s.spoiler === undefined ? [] : [s.spoiler])]);
        expect(notes.filter(n => drawn.includes(n))).toEqual([]);
    });

    it('wires only steps there are, and shows only earlier ones of the same chapter', () => {
        const known = WALKTHROUGH.map(c => c.steps.map(s => String(s.id)));
        expect(Object.keys(SH_STEP_SHOWN)).toEqual(known.flat().filter(id => id !== 'step_end'));
        for (const [id, { shows, marks, holds, at }] of Object.entries(SH_STEP_SHOWN)) {
            const chapter = known.find(c => c.includes(id)) ?? [];
            const earlier = chapter.slice(0, chapter.indexOf(id));
            expect((shows === undefined || shows === 'all' ? [] : shows).filter(s => !earlier.includes(s)), id).toEqual([]);
            expect((marks ?? []).length + (at ?? []).length + (holds === undefined ? 0 : 1), id).toBeGreaterThan(0);
        }
    });

    it('SH1-13: names each step in turn as the game is played', () => {
        const wrong = walk().filter(({ id, state }) => nextIn(state) !== id).map(({ id, state }) => `${id}: ${nextIn(state)}`);
        expect(wrong).toEqual([]);
    });

    it('SH1-13: leaves behind what a player skipped, once it can’t be had', () => {
        const skipped: string[] = written.filter(s => s.optional || s.missable).map(s => s.id);
        expect(Object.keys(LEFT_BEHIND_BY)).toEqual(skipped);
        const at = (id: string | undefined): number => written.findIndex(s => s.id === id);
        for (const step of skipped) {
            const later = walk([LEAVES[step] ?? step]).filter(({ id }) => at(id) > at(step));
            /* until then Next may still offer it, and never anything else that is over */
            const wrong = later.filter(({ id, state }) => nextIn(state) !== id && (nextIn(state) !== step || at(id) >= at(LEFT_BEHIND_BY[step])));
            expect(wrong.map(({ id, state }) => `${id}: ${nextIn(state)}`), `without ${step}`).toEqual([]);
        }
        const starts = walk(skipped).filter(({ id }) => WALKTHROUGH.some(c => c.steps[0]?.id === id));
        expect(starts.map(({ state }) => nextIn(state))).toEqual(starts.map(({ id }) => id));
    });

    it('SH1-13: keeps later steps open for a player who left behind what can be missed', () => {
        const isShut = (id: string, state: GameState): boolean => !isOpen(steps.find(s => s.id === id)?.revealWhen, state);
        for (const step of Object.keys(LEFT_BEHIND_BY)) {
            const shut = walk([LEAVES[step] ?? step]).filter(({ id, state }) => isShut(id, state));
            expect(shut.map(({ id }) => id), `without ${step}`).toEqual([]);
        }
    });

    it('SH1-08, SH1-13: keeps a puzzle’s answer open after the key that led to it is used up', () => {
        const atList = walk().filter(({ id }) => id === 'step_names');
        expect(atList.map(({ state }) => state.inventory)).toEqual([[shItemId('KeyOfOphiel')], []]);
        for (const { state } of atList) {
            for (const id of ['puzzle_names', 'puzzle_signs']) expect(isOpen(entries.find(e => e.id === id)?.revealWhen, state), id).toBe(true);
            expect(nextIn(state)).toBe('step_names');
        }
    });

    it('SH1-13: takes a thing found out of turn as proof of its own step only', () => {
        const start: ShMark[] = ['reachedCafe', 'kitchenKnife', 'flashlight', 'townMap', 'radio'];
        const state = stateWith([...start, 'lionKey'], 'old-town');
        expect(statusOf('step_key_lion', state)).toBe('met');
        for (const id of ['step_alley_note', 'step_doghouse', 'step_key_woodman', 'step_key_scarecrow']) expect(statusOf(id, state), id).toBe('unmet');
        expect(nextIn(state)).toBe('step_alley_note');
        /* the ball is needed for the drain, not for the key in the locker */
        expect(statusOf('step_ball', stateWith([...start, 'reserveKey'], 'school-other'))).toBe('unmet');
        expect(statusOf('step_ball', stateWith([...start, 'keyDownDrain'], 'school-other'))).toBe('met');
    });

    it('SH1-13: is not in the Town Center’s chapter over again for waking in that hospital first', () => {
        const before = stateWith(['antiqueShopKey', 'antiqueShopOpen', 'axe'], 'hospital-visit');
        expect(nextIn(before)).toBe('step_town_center');
        expect(statusOf('step_town_center_fight', before)).toBe('unmet');
        expect(statusOf('step_town_center_fight', stateWith(['huntingRifle'], 'hospital-visit'))).toBe('met');
        /* back out in the streets, where the place says nothing */
        expect(nextIn(stateWith(['huntingRifle', 'askedForWay'], 'central-other'))).toBe('step_rooftop');
    });

    it('SH1-13: says a step nothing shows isn’t tracked, and none is done where the story isn’t read', () => {
        expect(statusOf('step_end', stateWith([]))).toBe('no condition');
        const unread = stateWith([], 'nowhere', [], new Set(SH_EVIDENCE_GROUPS.filter(g => g !== 'story')));
        expect([...new Set(steps.filter(s => s.done).map(s => statusOf(s.id, unread)))]).toEqual(['unknown']);
    });

    it('SH1-10: opens a chapter, its steps and its fight only when the player gets there', () => {
        const early = stateWith(['reachedCafe', 'houseKey'], 'old-town');
        expect(chapters.filter(c => isOpen(c.revealWhen, early)).map(c => c.id)).toEqual(['chapter_old_town']);
        const open = (state: GameState): string[] => entries.filter(e => !e.id.startsWith('how_') && isOpen(e.revealWhen, state)).map(e => e.id);
        expect(open(early)).toEqual([]);
        const inSchool = stateWith(['reachedCafe', 'schoolMap', 'goldMedallion'], 'school');
        expect(open(inSchool)).toEqual(['puzzle_piano']);
        expect(open(stateWith(['keyDownDrain', 'libraryBookRead', 'classroomKey', 'reserveKey'], 'school-boiler'))).toContain('fight_step_boiler_fight');
    });

    it('SH1-10: opens a step only once the last one before it that has to be done is over', () => {
        for (const { id, state } of walk()) {
            const isOver = (step: string): boolean => statusOf(step, state) === 'met';
            const later = written.slice(written.findIndex(s => s.id === id) + 1);
            /* those that can be left out stay beside the one that is next */
            const beside = later.slice(0, later.findIndex((_, i) => !(i === 0 ? written.find(s => s.id === id) : later[i - 1])?.optional)).map(s => s.id);
            const early = later.filter(s => isOpen(steps.find(d => d.id === s.id)?.revealWhen, state) && !isOver(s.id) && !beside.includes(s.id));
            expect(early.map(s => s.id), id).toEqual([]);
            expect(isOpen(steps.find(s => s.id === id)?.revealWhen, state), id).toBe(true);
        }
        /* found out of turn, it is open for being done */
        const ball = steps.find(s => s.id === 'step_shotgun');
        expect(isOpen(ball?.revealWhen, stateWith(['shotgun'], 'school-other'))).toBe(true);
    });

    it('SH1-10: has everything the player has come to open by the time it is next', () => {
        for (const { id, state } of walk()) {
            const step = written.find(s => s.id === id);
            const puzzle = entries.find(e => e.id === `fight_${id}`);
            if (step?.fight) expect(isOpen(puzzle?.revealWhen, state), id).toBe(true);
        }
    });

    it('SH1-10: opens the endings by the player’s own Reveal and nothing else', () => {
        const everything = stateWith(Object.keys(SH_STORY_MARKS).filter((m): m is ShMark => m in SH_STORY_MARKS), 'nowhere-end', SH_ITEM_NAMES.map(shItemId));
        const later = catalogue.reference.find(s => s.id === 'after');
        expect(later?.entries.length).toBe(5);
        expect(later?.entries.filter(e => isOpen(e.revealWhen, everything))).toEqual([]);
        expect(later?.badge).toBe('');
    });

    it('SH1-10: names a story fight only in what the player opens', () => {
        const fights = entries.filter(e => e.id.startsWith('fight_'));
        expect(fights).toHaveLength(written.filter(s => s.fight).length);
        for (const { fight } of written) {
            if (!fight) continue;
            const names = namesMatcher([fight.name]);
            expect(fights.filter(f => names(`${f.title} ${f.summary ?? ''}`))).toEqual([]);
            expect(fights.filter(f => f.notes?.some(names))).toHaveLength(1);
        }
    });

    it('SH1-14: hides no part of the step that is next', () => {
        const held = walk().flatMap(({ id, state }) => {
            const ctx = createEvaluationContext(catalogue, state);
            const seen = SH_PLACE_NAMES[Object.keys(SH_PLACE_NAMES).find((p): p is ShPlace => p === state.locationId) ?? 'menus'];
            const names = unseenNames({ catalogue, state, ctx, level: 'left', isRevealed: () => false, unvisitedAreas: [] }).filter(n => n !== seen);
            const step = steps.find(s => s.id === id);
            return names.filter(name => namesMatcher([name])(`${step?.title} ${step?.text}`)).map(name => `${id}: ${name}`);
        });
        expect(held).toEqual([]);
    });

    it('SH1-12: says what can be lost in the step’s own text, before it is', () => {
        for (const { id, missable } of written) if (missable) expect(steps.find(s => s.id === id)?.text, id).toContain(`Can be lost: ${missable.what}, until ${missable.until}.`);
    });

    it('SH1-14: names a key only from the chapter that tells of it', () => {
        const reveal = (label: string) => catalogue.items.find(i => i.label === label)?.revealWhen;
        const early = stateWith(['reachedCafe'], 'old-town');
        expect(isOpen(reveal('Key of “Lion”'), early)).toBe(true);
        expect(isOpen(reveal('Examination Room Key'), early)).toBe(false);
        expect(isOpen(reveal('Channeling Stone'), early)).toBe(false);
        /* no step names it, so the app keeps it to itself until it is held */
        expect(catalogue.items.find(i => i.label === 'Bird Cage Key')).not.toHaveProperty('revealWhen');
    });
});
