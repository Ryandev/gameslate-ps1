import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { mgsCollision } from './collision.js';
import { mgsModel } from './model.js';
import { mgsColours, mgsPicture } from './pictures.js';
import { MGS_THING, mgsNumber, mgsThing, openMgsPlaces } from './place.js';
import { mgsScript } from './script.js';
import { MADE_UP, MADE_UP_PICTURE, madeUpDisc, madeUpFiles, madeUpModel, madeUpPicture, madeUpStage, madeUpWalls, script, thing, spot } from './stage.fixtures.js';
import { mgsNameCode, mgsStageFiles } from './stage-files.js';
import { MGS_COMMAND, mgsOption, mgsWalk } from './walk.js';

describe('Metal Gear Solid: the disc’s files', () => {
    it('MGS-01: takes every file out of a place, whichever of the two ways it is kept in', () => {
        const files = madeUpFiles();
        expect(mgsStageFiles('s03c', madeUpStage(files)).files).toEqual(files.map(f => ({ ...f })));
    });

    it('MGS-01: refuses a list of another version, and a place the disc hasn’t got', () => {
        const stage = madeUpStage(madeUpFiles());
        stage[0] = 3;
        expect(() => mgsStageFiles('s03c', stage)).toThrow('another version');
        expect(() => openMgsPlaces(madeUpDisc(['s03c'])).place('s99z')).toThrow('no place s99z');
        expect(openMgsPlaces(madeUpDisc(['s03c'])).ids).toEqual(['init', 's03c']);
    });

    it('MGS-01: knows a name by the game’s own number for it', () => {
        expect([mgsNameCode(''), mgsNameCode('a'), mgsNameCode('ab')]).toEqual([0, 0x61, 0x61 * 32 + 0x62]);
        /* what goes over the top of sixteen bits comes in again at the foot */
        expect(mgsNameCode('abc')).toBe(0x9040 + 1 + 0x63);
    });

    it('MGS-01: reads walls and floors of both versions, and leaves out a box that is the camera’s', () => {
        for (const version of [1, 2]) {
            const [group] = mgsCollision(madeUpWalls(version));
            guardNotNull(group, 'a group');
            expect([group.walls.length, group.floors.length]).toEqual([8, 1]);
            expect(group.walls[0]).toEqual({ from: [-5000, 0, -4000], to: [5000, 0, -4000], heights: [3000, 3000], marks: 0 });
            expect(group.boxes.map(b => b.name)).toEqual(['opens', 'leaves']);
            expect(group.boxes[1]).toMatchObject({ low: [1000, 0, 3000], high: [2000, 2000, 4000] });
        }
        expect(() => mgsCollision(madeUpWalls(3))).toThrow('version 3');
    });

    it('MGS-01: reads a model’s faces with their pictures, and refuses a corner that isn’t there', () => {
        const bytes = madeUpModel([{ left: 0, right: 2, near: 0, far: 3, y: 7 }]);
        const [part] = mgsModel(bytes);
        expect(part).toMatchObject({ isSeeThrough: false, isBothSides: false, parent: -1 });
        expect([...(part?.corners ?? [])]).toEqual([0, 7, 0, 2, 7, 0, 2, 7, 3, 0, 7, 3]);
        expect([...(part?.pictures ?? [])]).toEqual([MADE_UP.picture]);
        bytes[32 + 88 + 32] = 9;
        expect(() => mgsModel(bytes)).toThrow('isn’t there');
    });
});

describe('Metal Gear Solid: its pictures', () => {
    it('MGS-02: draws the game’s own dots, black being a hole', () => {
        const picture = mgsPicture(MADE_UP_PICTURE);
        expect([picture.width, picture.height, [...picture.dots]]).toEqual([2, 2, [1, 1, 2, 0]]);
        const [none, red, green] = mgsColours(picture, false);
        expect([none, red, green]).toEqual([0, 0xff0000ff, 0xff00ff00]);
    });

    it('MGS-02: draws a see-through colour by half, and only on a part that is see-through', () => {
        const picture = mgsPicture(madeUpPicture([[1]], [[0, 0, 0], [249, 0, 0]]));
        expect(mgsColours(picture, true)[1]).toBe(0x800000ff);
        expect(mgsColours(picture, false)[1]).toBe(0xff0000ff);
    });

    it('MGS-02: writes a run out, takes its mark alone as a colour, and refuses a picture cut short', () => {
        const whole = madeUpPicture([[0, 0, 0, 0]], []);
        const run = Uint8Array.from([...whole.subarray(0, 128), 0xc3, 5, 0xc0, ...whole.subarray(132)]);
        expect([...mgsPicture(run).dots]).toEqual([5, 5, 5, 0xc0]);
        expect(() => mgsPicture(whole.subarray(0, 130))).toThrow('cut short');
        expect(() => mgsPicture(new Uint8Array(200))).toThrow('no stamp');
    });
});

describe('Metal Gear Solid: a place’s script', () => {
    const { block, command, call, given, kept, name, number, proc, sign, sum } = script;
    const door = (own: number[]): number[] => command(MGS_COMMAND.thing, [name(MGS_THING.door), own], { p: spot(1, 2, 3) });

    it('MGS-03: follows it down every branch, keeping what each one asks', () => {
        const isOver = sum(kept(0x11800016), number(5), sign(12));
        const main = block(command(MGS_COMMAND.if, [isOver, block(door(name(1)))], { e: [block(door(name(2)))] }));
        const [first, second] = mgsWalk(mgsScript(script.file(main)));
        expect([mgsNumber(first?.step.values[1]), mgsNumber(second?.step.values[1])]).toEqual([1, 2]);
        expect([first?.tests.map(t => t.is), second?.tests.map(t => t.is)]).toEqual([[true], [false]]);
    });

    it('MGS-03: puts in what a proc is called with, and doesn’t follow one that starts itself again', () => {
        const again = 0x9999;
        const procs = new Map([[again, block(door(given(1)), command(MGS_COMMAND.delay, [], { p: [proc(again)] }))]]);
        const found = mgsWalk(mgsScript(script.file(block(call(again, name(7))), procs)));
        const doors = found.filter(f => mgsThing(f) === MGS_THING.door);
        expect(doors.map(f => mgsNumber(f.step.values[1]))).toEqual([7]);
        expect(mgsOption(doors[0]?.step ?? { kind: 'command', command: 0, values: [], options: [] }, 'p')?.map(mgsNumber)).toEqual([1, 2, 3]);
    });

    it('MGS-03: goes on in the part it was in, whatever part a trap’s own steps turn to when he walks into it', () => {
        const turnTo = (part: number): number[] => command(MGS_COMMAND.map, [], { a: [name(part)] });
        const trap = command(MGS_COMMAND.trap, [name(9), number(0), number(0), block(turnTo(12), thing(MGS_THING.item, 1, {}))]);
        const found = mgsWalk(mgsScript(script.file(block(turnTo(11), trap, thing(MGS_THING.item, 2, {})))));
        expect(found.filter(one => mgsThing(one) === MGS_THING.item).map(({ step, parts }) => [mgsNumber(step.values[1]), parts])).toEqual([[1, [12]], [2, [11]]]);
    });

    it('MGS-03: reads a number below zero as the script writes it, and no number out of a sum it can’t', () => {
        const main = block(command(1, [sum(number(0), number(250), sign(1)), sum(kept(0x11800016), number(2), sign(2)), script.text('gate')]));
        const [step] = mgsScript(script.file(main)).main;
        expect(step?.kind === 'command' ? step.values.map(mgsNumber) : null).toEqual([-250, undefined, undefined]);
        expect(step).toMatchObject({ values: [{}, {}, { kind: 'text', value: 'gate' }] });
        expect(() => mgsScript(script.file(block(command(1, [[0x0f, 0]]))))).toThrow('kind 15');
    });

    it('MGS-03: sets out the place: its parts, and each thing that stands in it, once', () => {
        const place = openMgsPlaces(madeUpDisc(['s03c'])).place('s03c');
        expect(place.parts.map(p => [p.name, p.models])).toEqual([[MADE_UP.part, [MADE_UP.ground]]]);
        expect(place.placed).toEqual([{ model: MADE_UP.crate, at: [-2000, 0, 0], turn: [0, 0, 0], parts: [MADE_UP.part] }]);
        expect(place.model(MADE_UP.crate)).toHaveLength(1);
        expect(thing(1, 2, {}).length).toBeGreaterThan(0);
    });

    it('MGS-36: has a room that the script says twice as it is said last, and as it is first until the story opens it', () => {
        const said = (model: number): number[] => command(MGS_COMMAND.mapDefine, [name(MADE_UP.part)], { h: [name(MADE_UP.walls), number(0)], k: [name(model)] });
        const STORY = 0x1100000a;
        const files = madeUpFiles().map(file => (file.kind === 'g' ? { ...file, bytes: script.file(block(command(MGS_COMMAND.if, [sum(kept(STORY), number(40), sign(11)), block(said(MADE_UP.ground))], { e: [block(said(MADE_UP.crate))] }))) } : file));
        const place = openMgsPlaces(madeUpDisc(['s03c'], files)).place('s03c');
        expect(place.parts.map(p => [p.name, p.models])).toEqual([[MADE_UP.part, [MADE_UP.crate]]]);
        expect(place.opens?.when).toEqual({ counter: 'story', gte: 40 });
        expect(place.opens?.before.map(p => p.models)).toEqual([[MADE_UP.ground]]);
        expect(openMgsPlaces(madeUpDisc(['s03c'])).place('s03c').opens).toBeUndefined();
    });
});
