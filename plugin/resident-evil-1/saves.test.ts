import { createEvaluationContext, evaluate, findNextStep } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { RE1_BANK, RE1_BEEN, RE1_PUT_DOWN, RE1_RAM, RE1_SAVED, RE1_WHO } from './addresses.js';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { RE1_ALL_GROUPS } from './evidence.js';
import { RE1_ITEMS } from './items.js';
import { re1Pack } from './pack.js';
import { readRe1Raw } from './raw.js';
import type { Re1Place } from './rooms-named.js';
import { re1RoomNamed } from './signs.js';
import { re1State } from './source.js';
import { re1RoomsIn, RE1_STORIES } from './stories.js';
import { SAVES, savesIn } from './saves.fixtures.js';

/** How many squares have something in them, as a save has it. */
const CARRIED = 7;
const markOf = ({ sheet, place }: Re1Place): number => (RE1_BEEN.rooms[sheet] ?? 0) + place;

describe.runIf(SAVES !== undefined && DISC !== undefined)('Resident Evil: saves that players shared', { timeout: 120_000 }, () => {
    const saves = savesIn(SAVES).map(({ where, psx }) => {
        const raw = readRe1Raw(psx.memory);
        if (!raw) throw new Error(`no read: ${where}`);
        const story = RE1_STORIES.find(s => !s.isArranged && s.who === Number((raw.who & RE1_WHO.bits) === RE1_WHO.jill));
        if (!story) throw new Error(`no story: ${where}`);
        const isLeft = new Set(raw.left);
        return { where, psx, raw, story, gone: Array.from({ length: RE1_SAVED.marks.left.bits }, (_, i) => i).filter(i => !isLeft.has(i) && !RE1_PUT_DOWN.includes(i)) };
    });

    it('RE1-18: every slot holds a thing with a name, and a new game has every thing where it was', () => {
        expect(saves.length).toBeGreaterThan(5);
        expect(saves.flatMap(({ where, raw }) => [...raw.bag, ...raw.box].filter(s => s.id !== 0 && !RE1_ITEMS.has(s.id)).map(s => `${where} ${s.id}`))).toEqual([]);
        const isNew = saves.filter(s => s.raw.locks.length === 0 && s.raw.been.length < 5);
        expect(isNew.length).toBeGreaterThan(0);
        for (const { where, gone } of isNew) expect(gone, where).toEqual([]);
    });

    it('RE1-18: the squares with something in them are as many as the save counts', () => {
        const counted = (psx: (typeof saves)[number]['psx']): number | undefined => psx.memory.read(BigInt(RE1_RAM.saved + CARRIED), 1)?.readUInt8(0);
        expect(saves.map(({ raw }) => raw.bag.filter(s => s.id !== 0).length)).toEqual(saves.map(({ psx }) => counted(psx)));
    });

    it('RE1-18: each thing marked as taken lies in a room that has been entered', () => {
        const { rooms } = openRe1Disc().read;
        const late = saves.filter(s => s.gone.length > 50);
        expect(late.length).toBeGreaterThan(0);
        for (const { where, raw, story, gone } of late) {
            const theirs = re1RoomsIn(rooms, story);
            const marks = new Map<number, number[]>();
            for (const room of theirs) for (const { mark } of room.things) marks.set(mark, [...(marks.get(mark) ?? []), markOf(room)]);
            expect(gone.filter(mark => marks.has(mark)).length, where).toBeGreaterThan(50);
            expect(gone.filter(mark => marks.get(mark)?.every(room => !raw.been.includes(room))), where).toEqual([]);
        }
    });

    it('RE1-18: each lock undone has its door, or what undoes it, in a room that has been entered', () => {
        const { rooms } = openRe1Disc().read;
        const seen = new Set<number>();
        for (const { where, raw, story } of saves) {
            const ways = re1RoomsIn(rooms, story).flatMap(room => [
                ...room.doors.flatMap(d => (d.lock ? [{ mark: d.lock.mark, been: [room, d.to].map(markOf) }] : [])),
                ...room.sets.filter(s => s.bank === RE1_BANK.locks && s.value === 'set').map(({ mark }) => ({ mark, been: [markOf(room)] })),
            ]);
            const known = raw.locks.filter(mark => ways.some(w => w.mark === mark));
            known.forEach(mark => seen.add(mark));
            expect(known.filter(mark => !ways.some(w => w.mark === mark && w.been.some(r => raw.been.includes(r)))), where).toEqual([]);
        }
        expect(seen.size).toBeGreaterThan(25);
    });

    it('RE1-18: the mark of the lift’s power is set by the power room alone, and is on the saves that had been in it and no other', () => {
        const LIFT_POWER = 45;
        const { rooms } = openRe1Disc().read;
        const power = re1RoomNamed('511');
        const changes = rooms.flatMap(room => room.sets.filter(s => s.bank === RE1_BANK.story && s.mark === LIFT_POWER).map(s => [room.sheet, room.place, s.value]));
        expect(changes.length).toBeGreaterThan(0);
        expect(changes.filter(([sheet, place, value]) => sheet !== power.sheet || place !== power.place || value !== 'set')).toEqual([]);
        const isOn = saves.map(({ raw }) => raw.story.includes(LIFT_POWER));
        expect(isOn).toEqual(saves.map(({ raw }) => raw.been.includes(markOf(power))));
        expect([isOn.filter(on => on).length, isOn.length]).toEqual([3, 10]);
    });

    it('RE1-26: Next on each save is a step whose way there is done: the first on a new game, and late in the story no step before it is left', () => {
        const { catalogue } = re1Pack;
        const walkthrough = catalogue.walkthrough ?? { chapters: [] };
        const LIFT_POWER = 45;
        const late: boolean[] = [];
        for (const { where, raw } of saves) {
            const state = re1State(raw, 1, RE1_ALL_GROUPS);
            if (!state) throw new Error(`no state: ${where}`);
            const ctx = createEvaluationContext(catalogue, state);
            const steps = walkthrough.chapters.flatMap(c => c.steps).filter(s => s.when !== undefined && evaluate(s.when, state, ctx) === 'met');
            const isDone = steps.map(s => s.done !== undefined && evaluate(s.done, state, ctx) === 'met');
            const main = steps.filter(s => walkthrough.chapters.some(c => c.optional !== true && c.steps.includes(s)));
            const next = findNextStep(walkthrough, state, ctx)?.step;
            const first = main.find(s => !isDone[steps.indexOf(s)]);
            expect(next?.id, where).toBe(first?.id);
            /* the lift has power, so the lowest floor is next until it has been entered, and the cell from then on */
            if (raw.story.includes(LIFT_POWER)) late.push(next?.id === (raw.been.includes(markOf(re1RoomNamed('513'))) ? 'step_cell' : 'step_lowest_floor'));
            /* nothing is ticked beyond the first that isn't: the order is the one these players came through */
            expect(main.filter((s, i) => i > main.findIndex(m => m === first) && isDone[steps.indexOf(s)]).map(s => s.id), where).toEqual([]);
        }
        expect(late).toEqual([true, true, true]);
    });

    it('RE1-20: whoever has the Lockpick or the Com. Radio has it in no square and in no item box', () => {
        const LOCKPICK_GIVEN = 124;
        const RADIO_TAKEN = [8, 59, 85];
        const having = saves.filter(({ raw }) => raw.story.includes(LOCKPICK_GIVEN) || RADIO_TAKEN.some(mark => !raw.left.includes(mark)));
        expect(having.length).toBeGreaterThanOrEqual(3);
        for (const { where, raw } of having) expect([...raw.bag, ...raw.box].filter(slot => ['lockpick', 'com-radio'].includes(RE1_ITEMS.get(slot.id) ?? '')), where).toEqual([]);
    });
});
