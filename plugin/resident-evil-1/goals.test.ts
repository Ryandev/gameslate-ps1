import { createEvaluationContext, evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { storyStepPin } from '../resident-evil-2/story-steps.js';
import { re1MarksIn, re1PagesIn } from './assets.js';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { re1StepPinIn } from './goals.js';
import { momentOf } from './guide.fixtures.js';
import { RE1_CHAPTERS } from './notes/walkthrough.js';
import { re1Pack } from './pack.js';
import { RE1_AREAS, re1AreaOf, re1FloorOf } from './rooms-named.js';
import { re1RoomNamed } from './signs.js';
import { re1RoomsIn, RE1_STORIES } from './stories.js';

const STEPS = RE1_CHAPTERS.flatMap(c => c.steps);

describe('Resident Evil: where the steps are', () => {
    it('RE1-25: each is filed under the area its room is in', () => {
        expect(STEPS.filter(({ room, area }) => {
            const { sheet, place } = re1RoomNamed(room);
            return re1AreaOf(sheet, re1FloorOf(sheet, place)) !== area;
        }).map(s => s.id)).toEqual([]);
    });
});

describe.runIf(DISC !== undefined)('Resident Evil: the steps against the disc', { timeout: 240_000 }, () => {
    it('RE1-25: what a step sends for is in its room, in each game that has the step', () => {
        const { rooms } = openRe1Disc().read;
        const missing = RE1_STORIES.flatMap(story => {
            const theirs = re1RoomsIn(rooms, story);
            return STEPS.filter(s => s.stories.some(id => id === story.id)).flatMap(step => {
                const { sheet, place } = re1RoomNamed(step.room);
                const here = theirs.filter(r => r.sheet === sheet && r.place === place);
                return step.done.filter(sign => {
                    if (sign.kind === 'been') return !theirs.some(r => r.sheet === re1RoomNamed(sign.room).sheet && r.place === re1RoomNamed(sign.room).place);
                    if (sign.kind === 'pickups') return !here.some(r => r.things.some(t => t.mark === sign.mark));
                    return sign.kind === 'doors' ? !here.some(r => r.doors.some(d => d.lock?.mark === sign.mark)) : !here.some(r => r.sets.some(x => x.bank === 0 && x.mark === sign.mark && x.value === 'set'));
                }).map(sign => `${story.id} ${step.id} ${sign.kind}`);
            });
        });
        expect(missing).toEqual([]);
    });

    it('RE1-25: every step has a mark on the Map in each of its games, on its thing or door where that has a pin', () => {
        const { read, pins } = openRe1Disc();
        const areas = RE1_AREAS.map(area => ({ area, pages: re1PagesIn(area, read, pins) }));
        const marks = areas.flatMap(({ area, pages }) => re1MarksIn(pages).map(m => ({ ...m, area })));
        const placed = areas.flatMap(a => a.pages.flatMap(p => p.pins));
        for (const { area } of areas) expect(new Set(marks.filter(m => m.area === area).map(m => m.mark.id)).size, area).toBe(marks.filter(m => m.area === area).length);
        for (const step of STEPS) {
            const own = marks.filter(m => m.area === step.area && m.mark.id.startsWith(storyStepPin(step)) && m.mark.goal?.pinId === storyStepPin(step));
            expect(own.some(m => m.mark.id === storyStepPin(step)), step.id).toBe(true);
            for (const story of step.stories) {
                /* somewhere else, for a room that is stood in has been in */
                const start = momentOf({ story, room: step.room === '105' ? [0, 6] : [0, 5] });
                expect(own.some(m => /_near_/.exec(m.mark.id) === null && (m.mark.hiddenWhen === undefined || evaluate(m.mark.hiddenWhen, start, createEvaluationContext(re1Pack.catalogue, start)) !== 'met')), `${step.id} ${story}`).toBe(true);
                const pin = re1StepPinIn(placed, step, story);
                if (pin) expect(marks.find(m => m.mark.id === pin.mark.id)?.mark.goal, `${step.id} ${story}`).toEqual({ locationId: step.area, pinId: storyStepPin(step), always: true });
            }
        }
        const withoutPin = STEPS.filter(s => s.done.some(d => d.kind === 'pickups') && !re1StepPinIn(placed, s, s.stories[0] ?? 'jill')).map(s => s.id);
        /* what a scene or a drawer brings has no spot in the files (README, Limitations): its mark is in the middle of the room */
        expect(withoutPin).toEqual(expect.arrayContaining(['step_first_code', 'step_second_code', 'step_third_code']));
        expect(withoutPin.length).toBeLessThan(10);
    });
});
