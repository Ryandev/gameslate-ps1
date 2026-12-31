import { describe, expect, it } from 'vitest';
import { RE1_ASKS, RE1_BANK } from './addresses.js';
import type { Re1DiscRoom } from './rooms-disc.js';
import { re1IsAsked, re1RoomsIn, RE1_STORIES } from './stories.js';

const file = (stage: number, place: number, who: number): Re1DiscRoom => ({ stage, sheet: stage % 7 % 5, place, who, cameras: 1, shapes: [], doors: [], things: [], spots: [], sets: [], creatures: [] });
const storyOf = (id: string) => {
    const story = RE1_STORIES.find(s => s.id === id);
    if (!story) throw new Error(`no story ${id}`);
    return story;
};

describe('Resident Evil: whose files a story reads', () => {
    /* a room with a file each, one with the one file for both, and one of each that Arrange has again */
    const rooms = [file(0, 1, 0), file(0, 1, 1), file(0, 2, 0), file(7, 1, 0), file(7, 1, 1), file(0, 3, 0), file(0, 3, 1), file(7, 3, 0)];
    it.each([
        ['chris', ['0 1 0', '0 2 0', '0 3 0']],
        ['jill', ['0 1 1', '0 2 0', '0 3 1']],
        ['chris-arrange', ['0 2 0', '7 1 0', '7 3 0']],
        ['jill-arrange', ['0 2 0', '7 1 1', '7 3 0']],
    ])('RE1-05: %s has their own file of a room, the one there is where both have one, and Arrange’s where it has it again', (id, files) => {
        expect(re1RoomsIn(rooms, storyOf(id)).map(r => `${r.stage} ${r.place} ${r.who}`).sort()).toEqual(files);
    });

    it('RE1-06: answers a script that asks which story it is, and nothing else', () => {
        const answers = RE1_STORIES.map(s => [re1IsAsked(s, RE1_BANK.system, RE1_ASKS.second), re1IsAsked(s, RE1_BANK.system, RE1_ASKS.arrange)]);
        expect(answers).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
        expect(re1IsAsked(storyOf('jill'), RE1_BANK.system, 3)).toBeUndefined();
        expect(re1IsAsked(storyOf('jill'), RE1_BANK.story, RE1_ASKS.arrange)).toBeUndefined();
    });
});
