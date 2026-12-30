import { createEvaluationContext, evaluate, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { RE2_SAVE } from './addresses.js';
import { HERE, markOf, seedRe2Console } from './console.fixtures.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2Pack } from './pack.js';
import { re2PageOf } from './pages.js';
import { re2PinsOn, type Re2Story } from './pins.js';
import { readRe2Raw } from './raw.js';
import type { Re2Exit } from './scripts.js';
import { re2FloorDotsIn } from './set-out.js';
import { re2SpotOn, readRe2Floors, type Re2Floors } from './sheets.js';
import { re2State } from './source.js';
import { re2RoomOf, re2StepPin } from './steps.js';

/* a made-up floor with its rooms in a row, the player in one, and a step of the game in another */
const seeded = readRe2Floors(seedRe2Console().memory);
if (!seeded) throw new Error('no floors');
const floors: Re2Floors = seeded.map(f => ({ ...f, pieces: f.pieces.map((p, i) => ({ ...p, width: 10, height: 10, x: 12 * i, y: 0, arrowX: 12 * i, arrowY: 5 })) }));
const floorOf = ({ floor, piece }: { readonly floor: number; readonly piece: number }) => {
    const on = floors[floor]?.pieces[piece];
    return on ? re2FloorDotsIn(on, (x, y) => x >= on.x && y >= on.y && x < on.x + on.width && y < on.y + on.height) : [];
};
const pageOf = (room: string) => re2PageOf({ ...re2RoomOf(room), level: 0, isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: () => false });
const step = RE2_CHAPTERS.flatMap(c => c.steps).find(s => s.stories.includes('leon-a') && pageOf(s.room).floor === HERE.floor && [2, 3, 4].includes(Math.abs(pageOf(s.room).piece - HERE.piece)));
if (!step) throw new Error('no step on the floor');
const goal = pageOf(step.room);
const exit: Re2Exit = { kind: 'exit', x: -28000 + 450 * 2, z: -28000, reach: 1000, level: 0, when: [], to: re2RoomOf(step.room) };
const storyWith = (...found: Re2Exit[]): Re2Story => ({ character: 'leon', rooms: [{ stage: HERE.stage, room: HERE.room, found }] });

/** The game counts the room the player is in as seen. */
function stateWith(...seen: readonly number[]): GameState {
    const console = seedRe2Console();
    for (const piece of [HERE.piece, ...seen]) console.setMark(RE2_SAVE.roomsSeen.at, markOf(HERE.floor, piece));
    const raw = readRe2Raw(console.memory);
    const state = raw && re2State(raw, 1, () => floors);
    if (!state) throw new Error('no state');
    return { ...state, variant: 'leon-a' };
}
const isMet = (condition: Parameters<typeof evaluate>[0] | undefined, state: GameState): boolean =>
    condition !== undefined && evaluate(condition, state, createEvaluationContext(re2Pack.catalogue, state)) === 'met';
/** Where the step's marks are that the Map has up. */
const marksUp = (story: Re2Story, state: GameState) =>
    re2PinsOn([story], floors, floorOf)(HERE.floor).filter(p => p.goal?.pinId === re2StepPin(step) && !isMet(p.hiddenWhen, state)).map(p => p.world);
const inPiece = (piece: number, [x]: readonly [number, number, number]): boolean => x >= 12 * piece && x < 12 * piece + 10;

describe("Resident Evil 2: Next's mark while its room isn't drawn", () => {
    it('RE2-47: is on the door that leads there, from the room next to it', () => {
        const door = re2SpotOn(floors, HERE, exit);
        expect(marksUp(storyWith(exit), stateWith())).toEqual([[door?.x, 0, door?.y]]);
    });

    it('RE2-47: is in the nearest room that is drawn, from anywhere else', () => {
        const up = marksUp(storyWith(), stateWith());
        expect(up.map(at => inPiece(HERE.piece, at))).toEqual([true]);
        const between = HERE.piece + Math.sign(goal.piece - HERE.piece);
        expect(marksUp(storyWith(), stateWith(between)).map(at => inPiece(between, at))).toEqual([true]);
    });

    it('RE2-47: is in its own room and nowhere else once that is drawn', () => {
        const up = marksUp(storyWith(exit), stateWith(goal.piece));
        expect(up.map(at => inPiece(goal.piece, at))).toEqual([true]);
    });

    it('RE2-47: takes no door a scene alone uses, nor one of another story', () => {
        const scenes = [{ ...exit, reach: 10 }, { ...exit, when: [{ isOther: false, tests: [{ bank: 1, mark: 1, value: 1 }] }] }];
        for (const found of scenes) expect(marksUp(storyWith(found), stateWith()).map(at => inPiece(HERE.piece, at))).toEqual([true]);
        const door = re2SpotOn(floors, HERE, exit);
        for (const found of scenes) expect(marksUp(storyWith(found), stateWith())).not.toContainEqual([door?.x, 0, door?.y]);
    });
});
