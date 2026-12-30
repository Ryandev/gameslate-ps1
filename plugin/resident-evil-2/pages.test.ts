import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPsxCpu } from '../psx-cpu.js';
import { RE2_BUILDS, RE2_PLAYER, RE2_RAM, RE2_ROOMS_IN_STAGE, RE2_SAVE, RE2_STATUS } from './addresses.js';
import { RE2_STORY, re2PageOf, type Re2Where } from './pages.js';

const RUNS = process.env.RE2_RUNS;
/* the program's two routines: the floor for a part and a room, then the piece for a floor and a room */
const FLOOR_ROUTINE = 0x80069fc0;
const PIECE_ROUTINE = 0x8006a2b8;
/* on the second disc the code lies this far below the first's */
const CODE_BELOW = [0, 0x80];
const LEVELS = [0, 1, 2, 3, 4, 5, 8, 10];
const STORY = Object.values(RE2_STORY);

const where = (stage: number, room: number, more: Partial<Re2Where> = {}): Re2Where => ({
    stage, room, level: 0, isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: () => false, ...more,
});

describe("Resident Evil 2: the page of the game's map", () => {
    it('RE2-13: a stairway is on the page of the height the player stands at', () => {
        const [up, down] = [re2PageOf(where(0, 0x16, { level: 4 })), re2PageOf(where(0, 0x16))];
        expect(up.floor).not.toBe(down.floor);
        expect(re2PageOf(where(3, 1, { level: 4 })).floor).not.toBe(re2PageOf(where(3, 1)).floor);
    });

    it('RE2-13: the platform and the train are where the story has them', () => {
        const floors = (stage: number, room: number, more: Partial<Re2Where> = {}): number[] =>
            [undefined, ...STORY].map(now => re2PageOf(where(stage, room, { ...more, hasHappened: mark => mark === now })).floor);
        expect(new Set(floors(4, 5)).size).toBe(3);
        expect(new Set(floors(4, 5, { isScenarioB: true })).size).toBe(3);
        expect(new Set(floors(6, 3)).size).toBe(2);
        expect(new Set(floors(1, 3)).size).toBe(1);
    });
});

describe.runIf(RUNS !== undefined).each(RE2_BUILDS.map((build, i) => ({ build, below: CODE_BELOW[i] ?? NaN })))(
    "Resident Evil 2: the page of the game's map, by the program of $build.id",
    ({ build, below }) => {
        it("RE2-13: every room is on the page and the piece the game's own program puts it", { timeout: 120_000 }, () => {
            const run = path.join(RUNS ?? '', build.id, build.character === 'leon' ? 'newc1' : 'newc2', 'u0', 'ram.bin');
            const cpu = createPsxCpu({ stackTop: 0x801ffff0, hooks: new Map() });
            cpu.u8.set(fs.readFileSync(run));
            const data = (address: number): number => cpu.at(address - build.dataBelow);
            const savedAt = data(RE2_RAM.save);
            const storyAt = savedAt + RE2_SAVE.story.at;
            const wrong: string[] = [];
            let rooms = 0;
            const compare = (at: Re2Where): void => {
                cpu.u8[data(RE2_RAM.player) + RE2_PLAYER.level] = at.level;
                cpu.s32[data(RE2_RAM.status) >> 2] = at.isScenarioB ? RE2_STATUS.scenarioB : 0;
                cpu.s16[(savedAt + RE2_SAVE.cameFrom) >> 1] = at.cameFrom;
                cpu.u8[savedAt + RE2_SAVE.entry] = at.entry;
                cpu.u8.fill(0, storyAt, storyAt + 4 * RE2_SAVE.story.words);
                for (const mark of STORY.filter(at.hasHappened)) {
                    const word = (storyAt >> 2) + (mark >> 5);
                    cpu.s32[word] = (cpu.s32[word] ?? 0) | (1 << (31 - (mark & 31)));
                }
                const floor = cpu.call(FLOOR_ROUTINE - below, [at.stage, at.room]);
                const piece = cpu.call(PIECE_ROUTINE - below, [floor, at.room]);
                const ours = re2PageOf(at);
                rooms++;
                if (ours.floor !== floor || ours.piece !== piece) wrong.push(JSON.stringify({ ...at, game: [floor, piece], ours }));
            };
            RE2_ROOMS_IN_STAGE.forEach((count, stage) => {
                for (let room = 0; room < count; room++)
                    for (const isScenarioB of [false, true])
                        for (const now of [undefined, ...STORY]) {
                            const at = where(stage, room, { isScenarioB, hasHappened: mark => mark === now });
                            for (const level of LEVELS) compare({ ...at, level });
                            compare({ ...at, cameFrom: 0x602 });
                            compare({ ...at, entry: 1 });
                        }
            });
            expect(wrong.slice(0, 20)).toEqual([]);
            expect(rooms).toBeGreaterThan(1000);
        });
    },
);
