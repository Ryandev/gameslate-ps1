import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { BOF4_PARTS } from './addresses.js';
import { Bof4Disc } from './disc.js';
import { discOf, mapBytes, namesBytes, OPEN, programBytes, stockBytes, EXIT, type MadeUpFloor, type MadeUpLists } from './files.fixtures.js';
import { bof4KeepersOf, BOF4_STOCK } from './keepers.js';
import { bof4IdOf, bof4PlaceOf } from './places.js';
import { Bof4Program } from './program.js';
import { bof4RoomNames, bof4WayOut, inWalkingOrder, type Bof4RoomKind } from './rooms.js';
import { bof4FigureOf, bof4ThereIn } from './there.js';
import { bof4ChestsOf, bof4FindsOf, bof4LootName, Bof4Names } from './treasure.js';
import { bof4ExitsOf, type Bof4Exit } from './ways.js';

const HERE = bof4IdOf('M000');
const programOf = (others: MadeUpLists, ways: Parameters<typeof programBytes>[0] = []): Bof4Program => new Bof4Program('made up', programBytes(ways, others), BOF4_PARTS.program);
const thereIn = (there: readonly number[], section = 0) => bof4ThereIn(programOf({ there }), BOF4_PARTS.program, section);
/** The game's own words for what it asks, and one short record: somebody of kind 14, with a number. */
const [IF, OR, OR_NOT, NOT, NEITHER, IF_THEN, SWITCH, CASE, CASE_END, OTHER, ELSE, END, SWITCH_END, LAST] = [0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff];
const [section, story] = [(n: number) => [7, n], (part: number, bit: number) => [14, part, bit]];
const one = (n: number): number[] => [14, n];
const mark = (part: number, bit: number) => ({ bit: { set: 'marks', index: part * 4 + (bit >> 3), mask: 1 << (bit & 7) } });

describe('BOF4-10: who and what is in a room, by the map’s own list', () => {
    const whens = (there: readonly number[], at = 0) => thereIn(there, at).map(t => t.when);

    it.each<[string, number[], unknown[]]>([
        ['a mark', [IF, ...story(3, 18), ...one(1), END, LAST], [mark(3, 18)]],
        ['a mark that isn’t set', [NOT, ...story(3, 18), ...one(1), END, LAST], [{ not: mark(3, 18) }]],
        ['either of two', [OR, ...story(1, 0), ...story(1, 1), ...one(1), END, LAST], [{ not: { all: [{ not: mark(1, 0) }, { not: mark(1, 1) }] } }]],
        ['one, or not the other', [OR_NOT, ...story(1, 0), ...story(1, 1), ...one(1), END, LAST], [{ not: { all: [{ not: mark(1, 0) }, mark(1, 1)] } }]],
        ['not both', [NEITHER, ...story(1, 0), ...story(1, 1), ...one(1), END, LAST], [{ not: { all: [mark(1, 0), mark(1, 1)] } }]],
        ['if one, then the other', [IF_THEN, ...story(1, 0), ...story(1, 1), ...one(1), END, LAST], [{ not: { all: [mark(1, 0), { not: mark(1, 1) }] } }]],
        ['a mark, else', [IF, ...story(1, 0), ...one(1), ELSE, ...one(2), END, LAST], [mark(1, 0), { not: mark(1, 0) }]],
        ['a second else, which the game never comes to', [IF, ...story(1, 0), ELSE, ELSE, ...one(2), END, ...one(3), LAST], [true]],
        ['one inside another', [IF, ...story(1, 0), IF, ...story(1, 1), ...one(1), END, END, LAST], [{ all: [mark(1, 0), mark(1, 1)] }]],
        ['the section and something not known', [IF, ...section(0), IF, 15, 9, ...one(1), END, END, IF, ...section(1), ...one(2), END, LAST], [null]],
    ])('understands %s', (_, there, expected) => expect(whens(there)).toEqual(expected));

    it('takes one case of many, and the rest for any other', () => {
        const list = [SWITCH, 7, CASE, 0, ...one(1), CASE_END, CASE, 1, CASE, 2, ...one(2), CASE_END, OTHER, ...one(3), CASE_END, SWITCH_END, ...one(4), LAST];
        const kinds = (at: number) => thereIn(list, at).map(t => programOf({ there: list }).u8(t.at + 1));
        expect([kinds(0), kinds(1), kinds(2), kinds(3)]).toEqual([[1, 4], [2, 4], [2, 4], [3, 4]]);
    });

    it('refuses a list that is something else', () => {
        expect(() => thereIn([0x40, 1, 2, LAST])).toThrow('is no record');
        expect(thereIn([LAST])).toEqual([]);
        expect(bof4ThereIn(programOf({}), BOF4_PARTS.program, 0)).toEqual([]);
    });

    it('draws a thing with a shape of its own only when it is always there', () => {
        const figure = [11, 5, 2, 0xe0, 0x15, 0x20, 0, 0, 0x14, 0, 0, 0, 0, 0, 0, 0, 0, 0x10, 0x80, 0];
        const program = programOf({ there: [...figure, IF, ...story(1, 0), ...figure, END, LAST] });
        const [always, sometimes] = bof4ThereIn(program, BOF4_PARTS.program, 0).map(t => bof4FigureOf(program, t));
        expect(always).toEqual({ shape: 5, x: 0x15e0 / 2, y: 16, z: 0xa00, lean: 1 / 16 });
        expect(sometimes).toBeNull();
        /* in the map's corner: a scene moves it from there */
        const corner = programOf({ there: [11, 5, 2, 0, 0, 0x20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x80, 0, LAST] });
        expect(bof4ThereIn(corner, BOF4_PARTS.program, 0).map(t => bof4FigureOf(corner, t))).toEqual([null]);
    });
});

describe('BOF4-11: what can be picked up', () => {
    const chest = (number: number, ...rest: readonly number[]): number[] => [9, number, 1, 4, 6, 0, ...rest];
    const chestsIn = (there: readonly number[]) => {
        const program = programOf({ there });
        return bof4ChestsOf(program, bof4ThereIn(program, BOF4_PARTS.program, 0));
    };

    it('reads a chest, a bag and zenny, each with its mark, and not what a clearing makes up', () => {
        expect(chestsIn([...chest(3, 1, 9, 2, 0), ...chest(12, 0xff, 0x2c, 1, 2), ...chest(0xff, 0, 1, 1, 0), LAST])).toEqual([
            { set: 'chests', mark: 3, floor: 1, at: { x: 4, z: 6 }, look: 'chest', loot: { list: 1, item: 9, count: 2 }, goneWhen: undefined },
            { set: 'chests', mark: 12, floor: 1, at: { x: 4, z: 6 }, look: 'bag', loot: { zenny: 300 }, goneWhen: undefined },
        ]);
    });

    it('is one chest where the list has it for two answers, and says when it is gone', () => {
        const again = chest(3, 0, 1, 1, 0);
        expect(chestsIn([NOT, ...story(23, 3), ...again, END, LAST]).map(c => c.goneWhen)).toEqual([mark(23, 3)]);
        expect(chestsIn([IF, ...story(1, 0), ...again, ELSE, ...again, END, LAST]).map(c => c.goneWhen)).toEqual([{ all: [{ not: mark(1, 0) }, mark(1, 0)] }]);
        expect(chestsIn([IF, 15, 9, ...again, END, LAST]).map(c => c.goneWhen)).toEqual([undefined]);
    });

    it('is there too while a shape stands for it, whose scene hands it over', () => {
        const [SHUT, EMPTIED] = [0, 1];
        const shape = (number: number, x = 4): number[] => [11, number, 2, 0, x, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        const chestThen = [IF, ...story(1, 0), ...chest(3, 0, 1, 1, 0), END];
        const goneIn = (there: readonly number[]) => chestsIn([...there, ...chestThen, LAST]).map(c => c.goneWhen);
        const stands = [NOT, ...story(1, 0), NOT, ...story(1, 7), ...shape(SHUT), ELSE, ...shape(EMPTIED), END, END];
        expect(goneIn(stands)).toEqual([{ all: [{ not: { all: [{ not: mark(1, 0) }, { not: mark(1, 7) }] } }, { not: mark(1, 0) }] }]);
        /* one that stands elsewhere says nothing of it */
        expect(goneIn([NOT, ...story(1, 0), ...shape(SHUT, 5), END])).toEqual([{ not: mark(1, 0) }]);
    });

    it('reads the hidden things of one floor, and not the spots that only say a line', () => {
        const program = programOf({ spots: [[1, 1, 0, 1, 0, 1, 0, 1], [5, 2, 0x82, 3, 0, 7, 8, 2, 9, 9, 0, 1, 0x28, 0, 6, 0x10, 3, 3, 0, 1, 1, 1, 1, 0x20]] });
        expect(bof4FindsOf(program, BOF4_PARTS.program, 0, 1)).toEqual([
            { set: 'finds', mark: 8, floor: 1, at: { x: 5, z: 3 }, look: 'hidden', loot: { list: 0, item: 7, count: 2 }, goneWhen: undefined },
            { set: 'finds', mark: 6, floor: 1, at: { x: 9, z: 9 }, look: 'hidden', loot: { zenny: 40 }, goneWhen: undefined },
        ]);
        expect(bof4FindsOf(program, BOF4_PARTS.program, 4, 0)).toEqual([]);
    });

    it('names it in the game’s own words, and says so when it has none', () => {
        const names = new Bof4Names(namesBytes());
        expect([[0, 1, 1], [2, 1, 3], [0, 0, 1], [1, 2, 1]].map(([list = 0, item = 0, count = 0]) => bof4LootName(names, { list, item, count }))).toEqual(['thing 1', 'armor 1 (3)', 'something', 'something']);
        expect(bof4LootName(names, { zenny: 40 })).toBe('40 zenny');
    });

    it('is a pin that says what it is, and what it held once its mark is set', () => {
        const [o, X] = [OPEN, EXIT];
        const room: MadeUpFloor = { tiles: [[0, 0]], cells: [[o, o, o, X], [o, o, o, o]] };
        const there = [9, 10, 0, 1, 1, 0, 0, 1, 1, 0, LAST];
        const disc = new Bof4Disc(discOf({ D033: mapBytes([[room]], [[{ map: 1, section: 0, at: [3, 0], count: 1 }]], { there, spots: [[0, 1, 0, 1, 0, 1, 9, 1]] }) }));
        const place = buildBof4Part('near-dam', disc).find(out => out.kind === 'location');
        guardNotNull(place, 'no place');
        const pins = place.location.map?.layers[0]?.landmarks.filter(p => p.kind !== 'calibration') ?? [];
        const [taken, found] = [{ bit: { set: 'chests', index: 1, mask: 4 } }, { bit: { set: 'finds', index: 1, mask: 2 } }];
        expect(pins.map(p => [p.id, p.label, p.world])).toEqual([
            ['exit_d033-0-0_0', 'To the World Map', [3.5, 0, 0.5]],
            ['chests_d033-0-0_10', 'Treasure chest', [1.5, 0, 1.5]], ['chests_d033-0-0_10_taken', 'Treasure chest: thing 1', [1.5, 0, 1.5]],
            ['finds_d033-0-0_9', 'Something hidden', [0.5, 0, 1.5]], ['finds_d033-0-0_9_taken', 'Something hidden: thing 1', [0.5, 0, 1.5]],
        ]);
        expect(pins.map(p => [p.collectedBy, p.hiddenWhen])).toEqual([[undefined, undefined], [taken, taken], [taken, { not: taken }], [found, found], [found, { not: found }]]);
        /* what it holds isn't said until it is taken */
        expect(pins[1]).toMatchObject({ context: 'Holds thing 1.', contextRevealWhen: taken });
    });
});

describe('BOF4-22: who sells, swaps and keeps an inn', () => {
    const { shops, fish } = stockBytes();
    const stock = { shops: new Bof4Program('shops', shops, BOF4_STOCK.shops.at), fish: new Bof4Program('fish', fish, BOF4_STOCK.fish.at) };
    /* a kind of record, where they stand, and which list of stock is theirs */
    const keeper = (kind: number, x: number, z: number, which: number): number[] => [kind, 9, 9, x, z, 9, 9, 9, 9, 9, 9, 9, which];
    const keepersIn = (there: readonly number[]) => bof4KeepersOf(programOf({ there }), thereIn(there), stock, new Bof4Names(namesBytes()));

    it('has each where they stand, with what they have by the disc’s own names', () => {
        expect(keepersIn([...keeper(5, 4, 6, 0), ...keeper(5, 5, 6, 1), ...keeper(6, 1, 2, 7), ...keeper(21, 3, 3, 6), ...keeper(1, 8, 8, 0), LAST])).toEqual([
            { trade: 'shop', at: { x: 4, z: 6 }, has: ['thing 1', 'weapon 1'], gives: [{ list: 0, item: 1 }, { list: 1, item: 1 }], goneWhen: undefined },
            { trade: 'shop', at: { x: 5, z: 6 }, has: ['armor 1'], gives: [{ list: 2, item: 1 }], goneWhen: undefined },
            { trade: 'inn', at: { x: 1, z: 2 }, has: [], gives: [], goneWhen: undefined },
            { trade: 'fish', at: { x: 3, z: 3 }, has: Array.from({ length: 8 }, () => 'other 1 for 3 something and 1 something'), gives: Array.from({ length: 8 }, () => ({ list: 3, item: 1 })), goneWhen: undefined },
        ]);
    });
    it('is one where the list has them for two answers, and is gone with the last', () => {
        const either = [IF, ...story(1, 1), ...keeper(5, 4, 6, 0), END, IF, ...story(1, 2), ...keeper(5, 4, 6, 0), END, LAST];
        expect(keepersIn(either).map(k => k.goneWhen)).toEqual([{ all: [{ not: mark(1, 1) }, { not: mark(1, 2) }] }]);
        /* the same spot with other stock is another shop, for another time */
        const [before, after] = keepersIn([IF, ...story(1, 1), ...keeper(5, 4, 6, 0), ELSE, ...keeper(5, 4, 6, 1), END, LAST]);
        expect([before?.has, before?.goneWhen, after?.has, after?.goneWhen]).toEqual([['thing 1', 'weapon 1'], { not: mark(1, 1) }, ['armor 1'], mark(1, 1)]);
    });
    it('is a pin that says what they have', () => {
        const o = OPEN;
        const room: MadeUpFloor = { tiles: [[0, 0]], cells: [[o, o, o, EXIT], [o, o, o, o]] };
        const there = [...keeper(5, 1, 1, 1), ...keeper(6, 2, 1, 0), ...keeper(21, 0, 1, 0), LAST];
        const disc = new Bof4Disc(discOf({ D033: mapBytes([[room]], [[{ map: 1, section: 0, at: [3, 0], count: 1 }]], { there }) }));
        const place = buildBof4Part('near-dam', disc).find(out => out.kind === 'location');
        guardNotNull(place, 'no place');
        const pins = place.location.map?.layers.flatMap(l => l.landmarks).filter(p => p.category === 'trade') ?? [];
        expect(pins.map(p => [p.id, p.label, p.world, p.context?.slice(0, 40)])).toEqual([
            ['shop_d033-0-0_0', 'Shop', [1.5, 0, 1.5], 'Sells armor 1.'],
            ['inn_d033-0-0_1', 'Inn', [2.5, 0, 1.5], undefined],
            ['fish_d033-0-0_2', 'Fish trader', [0.5, 0, 1.5], 'Gives other 1 for 3 something and 1 some'],
        ]);
    });
});

describe('BOF4-09: the ways out', () => {
    const at = { at: [3, 4], count: 1 } as const;
    const exitsOf = (ways: Parameters<typeof programBytes>[0], others: MadeUpLists = {}) => bof4ExitsOf(programOf(others, ways), BOF4_PARTS.program, HERE, 0);

    it('reads the numbers that are no map: back, the World Map, this same map, and what the story chooses', () => {
        const [first, later] = [[...[0x04, 0x02, 0, 2, 0, 3], 1, 0, 0xff, 0, 0, 0], [...[0x06, 0x02, 0, 5, 0, 6], 2, 7, 9, 0, 0, 0]];
        const exits = exitsOf([[{ map: 0, section: 0, ...at }, { map: 1, section: 0, ...at }, { map: 2, section: 3, ...at, arrives: [1, 2] }, { map: 0xfffe, section: 0, ...at }]], { choices: [[...later, ...first]] });
        expect(exits.map(({ to, leads }) => [to, leads])).toEqual([
            ['back', []], ['world', []], ['map', [{ map: HERE, section: 3, arrives: { x: 1, z: 2 } }]],
            ['map', [{ map: bof4IdOf('S004'), section: 1, arrives: { x: 2, z: 3 } }, { map: bof4IdOf('S006'), section: 2, arrives: { x: 5, z: 6 } }]],
        ]);
    });

    it('has none where the list is something else', () => expect(exitsOf([[{ map: HERE, section: 0, ...at }, { map: 0x1234, section: 0, ...at }]])).toEqual([]));

    const room = (file: string, number: number, more: Partial<Bof4RoomKind> = {}): Bof4RoomKind => ({ file, section: number, floors: [number], hasShop: false, hasInn: false, ways: [], ...more });
    it('counts the rooms as one comes to them, and calls an inn an inn', () => {
        const rooms = [room('D034', 0, { ways: ['D036:1', 'S013:0'] }), room('D035', 0), room('D036', 0, { floors: [0, 1], ways: ['D035:0'] }), room('S013', 0, { hasInn: true }), room('S013', 1, { hasShop: true }), room('S013', 2), room('S013', 3)];
        const names = bof4RoomNames(inWalkingOrder(rooms));
        expect(Object.fromEntries([...names].map(([key, { after }]) => [key, after]))).toEqual({
            'D034:0': ', part 1', 'D036:0': ', part 2', 'D036:1': ', part 2', 'D035:0': ', part 3', 'S013:0': ', the inn', 'S013:1': ', the shop', 'S013:2': ', room 1', 'S013:3': ', room 2',
        });
    });

    it('counts an island with the parts in the open, though its number is a room’s', () => {
        expect([...bof4RoomNames([room('E033', 0), room('S056', 0)]).values()].map(n => n.after)).toEqual([', part 1', ', part 2']);
    });

    it('calls a room that is there again at another time by the same name', () => {
        const names = bof4RoomNames([room('E015', 0), room('E016', 0), room('E017', 0)]);
        expect([...names.values()].map(n => n.after)).toEqual(['', ', another time', ', another time (2)']);
        expect(() => bof4RoomNames([room('E016', 0)])).toThrow('is there again');
    });

    it('says where each leads', () => {
        const here = bof4PlaceOf('M000');
        guardNotNull(here, 'no Sarai');
        const names = bof4RoomNames([room('M000', 0), room('S001', 0, { hasInn: true }), room('S004', 0)]);
        const say = (from: string, ...files: readonly string[]) => {
            const leads = files.map(file => ({ map: bof4IdOf(file), section: 0, arrives: null }));
            return bof4WayOut(here, from, { to: 'map', leads, cells: [] } satisfies Bof4Exit, names);
        };
        expect([say('M000:0', 'S001'), say('S001:0', 'M000'), say('M000:0', 'S004')]).toEqual([{ label: 'To the inn', area: 'sarai' }, { label: 'Outside', area: 'sarai' }, { label: 'Inside', area: 'sarai' }]);
        expect([say('M000:0', 'M003'), say('M000:0', 'D110'), say('M000:0', 'E068')]).toEqual([{ label: 'To Chamba', area: 'chamba' }, { label: 'Near Valley', area: 'near-valley' }, { label: 'To Astana', area: 'astana-later' }]);
        /* the World Map by its own number, a scene that is in no place, itself, and where the story chooses the one that is here */
        expect([say('M000:0', 'E005'), say('M000:0', 'M019'), say('M000:0', 'M000').label, say('M000:0', 'M003', 'S001').label]).toEqual([{ label: 'To the World Map' }, { label: 'Way out' }, 'Way out', 'To the inn']);
    });
});
