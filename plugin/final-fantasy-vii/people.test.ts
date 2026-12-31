import { isPinHidden, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { letters, peopleBytes, u16 } from './field.fixtures.js';
import { readFf7People } from './field-people.js';
import { stateAt, withMarks } from './guide.fixtures.js';
import { ff7Pack } from './pack.js';
import { ff7StandingPin, withFf7People } from './people-pins.js';

/* Made-up people and words: how the game's scripts are read, and none of what they say. */
const model = [0xa1, 0];
const placed = (x: number, y: number, z: number): number[] => [0xa5, 0, 0, ...u16(x, y, z, 0)];
const away = [0xa4, 0];
const noTalk = [0x7e, 1];
const say = (text: number): number[] => [0x40, 0, text];
const END = 0;
/** "if the story is <how> `value`": the jump is counted from its own byte, and skips `then`. */
const ifStory = (value: number, how: number, then: readonly number[]): number[] => [0x16, 0x20, ...u16(0), ...u16(value), how, then.length + 1, ...then].flat();
const jumpOver = (orders: readonly number[]): number[] => [0x10, orders.length + 1];
const ifBit = (index: number, bit: number, then: readonly number[]): number[] => [0x14, 0x30, index, bit, 9, then.length + 1, ...then];
const ifInParty = (then: readonly number[]): number[] => [0xcb, 2, then.length + 1, ...then];
const EQUAL = 0;
const FROM = 4;

const spoken = (name: string, words: string): number[] => [...letters(name).slice(0, -1), 0xe7, 0xb2, ...letters(words)];
const TEXTS = [spoken('Tom', 'Hello'), letters('No name at all'), spoken('Ann', 'Hello')];

const named = (setup: readonly number[], text = 0): readonly number[][] => [[...model, ...setup], say(text)];
const read = (people: Parameters<typeof peopleBytes>[0], names: readonly string[] = []): ReturnType<typeof readFf7People> => readFf7People(peopleBytes(people, TEXTS, names));
const pinsOf = (people: Parameters<typeof peopleBytes>[0], names: readonly string[] = [], pins: readonly MapLandmark[] = []): MapLandmark[] => withFf7People(300, pins, read(people, names), ([x, y, z]) => [x, z, y]);
const shownIn = (pins: readonly MapLandmark[], state: ReturnType<typeof stateAt>): string[] => pins.filter(pin => !isPinHidden(pin, [], state)).map(p => p.id);

describe('Final Fantasy VII: the people on the Map', () => {
    it('FF7-39: marks who speaks by a name of their own, where the script stands them', () => {
        expect(pinsOf([named(placed(1, 2, 3)), named(placed(4, 5, 6), 1), [[...placed(7, 8, 9)], say(2)]])).toEqual([
            { id: 'who_f300_0_0', label: 'Tom', kind: 'npc', category: 'people', area: 'field-300', world: [1, 3, 2] },
        ]);
    });

    it('FF7-39: who says a name’s lines most has the name, not someone who says them once', () => {
        const [other, tom] = [named(placed(1, 1, 1)), [[...model, ...placed(2, 2, 2)], [...say(0), ...say(0)]]];
        expect(read([other, tom]).named.map(p => [p.person, p.name])).toEqual([[1, 'Tom']]);
    });

    it('FF7-39: they are there only while the story and the save’s bits have them there', () => {
        const early = [...placed(1, 1, 1), ...ifStory(300, EQUAL, away), ...ifBit(7, 2, away)];
        const pins = pinsOf([named([...ifStory(400, FROM, [...placed(5, 5, 5), ...jumpOver(early)]), ...early])]);
        expect(pins.map(p => [p.id, p.world])).toEqual([['who_f300_0_0', [5, 5, 5]], ['who_f300_0_1', [1, 1, 1]]]);
        expect([299, 300, 301, 399, 400, 900].map(story => shownIn(pins, stateAt(story)))).toEqual([['who_f300_0_1'], [], ['who_f300_0_1'], ['who_f300_0_1'], ['who_f300_0_0'], ['who_f300_0_0']]);
        expect(shownIn(pins, withMarks(stateAt(299), { index: 0x107, bit: 2 }))).toEqual([]);
    });

    it('FF7-39: one who is unseen or can’t be spoken to is not there', () => {
        expect(read([named([...placed(1, 1, 1), ...away]), named([...placed(1, 1, 1), ...noTalk], 2)]).named.map(p => p.stands)).toEqual([[], []]);
    });

    it('FF7-39: what the save can’t tell puts nobody on the Map, unless it makes no difference', () => {
        const [stand] = read([named([...placed(1, 1, 1), ...ifInParty(away)])]).named;
        expect(stand).toMatchObject({ stands: [], partly: true });
        const [same] = read([named([...placed(1, 1, 1), ...ifInParty([0x5f])])]).named;
        expect(same).toMatchObject({ stands: [{ spot: [1, 1, 1] }], partly: false });
    });

    it('FF7-39: a scene that moves them later is not where they stand', () => {
        const [stand] = read([named([...placed(1, 1, 1), END, 0x24, ...u16(30), ...placed(9, 9, 9)])]).named;
        expect(stand?.stands.map(s => s.spot)).toEqual([[1, 1, 1]]);
    });

    it('FF7-39: marks save points, and who gives the party their HP and MP back', () => {
        const heal = [0x3e];
        const pay = [0x3a, 0, 0, 0, 0, 0];
        const people = [[[...model, ...placed(1, 1, 1)]], [[...model, ...placed(2, 2, 2)], [], [...pay, ...heal]], [[...model, ...placed(3, 3, 3)], [], heal]];
        expect(pinsOf(people, ['SAVE', 'clerk', 'scene'])).toEqual([
            { id: 'who_f300_0_0', label: 'Save point', kind: 'poi', category: 'saves', tint: 'blue', world: [1, 1, 1] },
            { id: 'who_f300_1_0', label: 'Rest', kind: 'poi', category: 'rests', tint: 'blue', world: [2, 2, 2], context: 'Gives everyone their HP and MP back.' },
        ]);
    });

    it('FF7-39: a shop’s keeper has the one pin, with who they are and what else they do', () => {
        const shop: MapLandmark = { id: 'shop_f300_0', label: 'Shop', world: [1, 1, 1], kind: 'npc' };
        const keeper = [[...model, ...placed(1, 1, 1)], [...say(0), 0x3e, 0x49, 0, 14, 0]];
        expect(pinsOf([keeper], [], [shop])).toEqual([{ ...shop, context: 'Tom. Gives everyone their HP and MP back. Saves the game for you.' }]);
    });

    it('FF7-39: whoever a fight or a side quest is with has that pin alone', () => {
        const [tom, ann] = [[...model, ...placed(1, 1, 1)], [...model, ...placed(9, 9, 9)]].map((setup, i) => [setup, say(2 * i)]);
        const pin = (category: string): MapLandmark => ({ id: 'its_own', label: 'Boss', world: [1, 1, 1], kind: 'poi', category });
        const others = (category: string) => pinsOf([tom ?? [], ann ?? []], [], [pin(category)]).slice(1).length;
        expect(['bosses', 'side_quests', 'shops'].map(others)).toEqual([1, 1, 2]);
        /* a quest that isn't told yet has no pin, and whoever it is with has their own until then */
        const told = { not: { counter: 'storyProgress', gte: 500 } };
        const both = pinsOf([tom ?? []], [], [{ ...pin('side_quests'), hiddenWhen: told }]);
        expect([499, 500].map(story => shownIn(both, stateAt(story)))).toEqual([['who_f300_0_0'], ['its_own']]);
    });

    it('FF7-39: each kind has its row in the Map’s list', () => {
        const rows = (ff7Pack.catalogue.pinCategories ?? []).map(c => c.id);
        expect(rows).toEqual(expect.arrayContaining(['people', 'saves', 'rests']));
        expect(ff7StandingPin(1, 2, 3)).toBe('who_f1_2_3');
    });
});
