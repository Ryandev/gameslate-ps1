/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import fs from 'node:fs';
import { CollectibleEntrySchema, evaluate, type CollectibleEntry, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { VS_ACTIONS, VS_EXE_ACTIONS_FILE_OFFSET, VS_EXE_ARTS_POINTS_FILE_OFFSET } from './addresses.js';
import { vsExtractor } from './assets.js';
import {
    CHECKLISTS_ASSET_ID,
    VS_ABILITY_IDS,
    VS_ACTIONS_SET,
    VS_AREAS_SET,
    VS_ART_IDS,
    VS_CHECKLISTS_FILE,
    VS_COUNTED_ROOM_IDS,
    VS_ROOMS_SET,
    VS_SPELL_IDS,
    vsChecklistsFile,
    type VsChecklistInput,
} from './checklists.js';
import type { VsDoorExit, VsRoomFloorplan, VsRoomItem } from './mpd.js';
import { vsPack } from './pack.js';

/* a made-up disc: every action is named "A<id>", each art takes its id in kills */
function madeUpExe(): Uint8Array {
    const exe = new Uint8Array(VS_EXE_ARTS_POINTS_FILE_OFFSET + 80);
    const view = new DataView(exe.buffer);
    for (let id = 0; id < VS_ACTIONS.COUNT; id++) {
        const at = VS_EXE_ACTIONS_FILE_OFFSET + id * VS_ACTIONS.STRIDE + VS_ACTIONS.NAME;
        const digits = [...String(id)].map(Number);
        /* a spell with levels names its first "1", after a space */
        exe.set([0x0a, ...digits, ...(id === 110 ? [0x8f, 0x01] : []), 0xe7], at);
    }
    for (let i = 0; i < 40; i++) view.setUint16(VS_EXE_ARTS_POINTS_FILE_OFFSET + 2 * i, 100 + i, true);
    return exe;
}

/* the grimoire of the n-th spell is item 323 + n */
const itemOf = (spell: number): number => 323 + VS_SPELL_IDS.indexOf(spell);

const door = (destMpdId: number, lockLabel?: string): VsDoorExit => ({
    destMpdId,
    position: [0, 0, 0],
    ...(lockLabel ? { lockLabel } : {}),
});

function room(mpdId: number, sceneId: number, more: { doors?: VsDoorExit[]; items?: VsRoomItem[] } = {}): VsRoomFloorplan {
    return {
        mpdId, sceneId, isWorkshop: false, width: 1, height: 1,
        lowerTiles: [], upperTiles: [], wallSegments: [], chests: [],
        ground: () => ({ triangles: [], edges: [] }),
        doors: more.doors ?? [], items: more.items ?? [],
    };
}

/* counted rooms in the Wine Cellar (1) but for 28 to 30 in the Catacombs (2); room 9 holds every
 * grimoire but the three under test */
const TESTED = [97, 96, 106];
function madeUpInput(): VsChecklistInput {
    const special = new Map<number, VsRoomFloorplan>([
        [9, room(9, 1, { items: VS_SPELL_IDS.filter(s => !TESTED.includes(s)).map(s => ({ itemId: itemOf(s), from: 'chest' })) })],
        [10, room(10, 1, { doors: [door(11), door(28, 'Bronze Key')], items: [{ itemId: itemOf(96), from: 'foe-sometimes' }, { itemId: itemOf(97), from: 'foe-sometimes' }] })],
        [11, room(11, 1, { doors: [door(11), door(10, 'Latch')], items: [{ itemId: itemOf(97), from: 'foe-sometimes' }, { itemId: itemOf(106), from: 'foe' }] })],
        [28, room(28, 2, { doors: [door(10)], items: [{ itemId: itemOf(96), from: 'chest' }, { itemId: itemOf(106), from: 'chest' }] })],
        [29, room(29, 2)],
        [30, room(30, 2, { doors: [door(28)] })],
    ]);
    const rooms = VS_COUNTED_ROOM_IDS.map(id => special.get(id) ?? room(id, 1));
    return {
        exe: madeUpExe(),
        itemActions: Uint8Array.from(VS_SPELL_IDS),
        rooms,
        roomTitles: new Map([
            [54, 'The drawn one'],
            ...rooms
                .filter(r => r.mpdId !== 30 && r.mpdId !== 55)
                .map((r): [number, string] => [r.mpdId, `Room ${r.mpdId}`]),
        ]),
    };
}

/** A state with these ids' bits set, and these counters. */
function stateWith(sets: Record<string, number[]>, counters: Record<string, number> = {}): GameState {
    const bytes = (ids: number[]) =>
        ids.reduce((all, id) => {
            all[id >> 3] = (all[id >> 3] ?? 0) | (1 << (id & 7));
            return all;
        }, new Array<number>(64).fill(0));
    return {
        flags: {},
        counters,
        flagSets: Object.fromEntries(
            [VS_ACTIONS_SET, VS_ROOMS_SET, VS_AREAS_SET].map(set => [set, bytes(sets[set] ?? [])]),
        ),
    } as unknown as GameState;
}

const lists = vsChecklistsFile(madeUpInput());
function rowOf(key: string, id: string): CollectibleEntry {
    const row = lists[key]?.find(r => r.id === id);
    if (!row) throw new Error(`no row ${id} in ${key}`);
    return row;
}
const collected = (row: CollectibleEntry, state: GameState) =>
    row.collectedBy ? evaluate(row.collectedBy, state) : 'untracked';
const named = (row: CollectibleEntry, state: GameState) =>
    row.revealWhen ? evaluate(row.revealWhen, state) : 'always';

describe("Vagrant Story's checklists (design rule 12)", () => {
    it('each count opens its own list, as long as its maximum, in the file the extractor writes', () => {
        const opens = vsPack.catalogue.collectibles.map(set => {
            const max = vsPack.catalogue.counters.find(c => c.id === set.counter)?.max;
            expect(set.localSource?.file).toBe(VS_CHECKLISTS_FILE);
            return [set.counter, max, lists[set.localSource?.key ?? '']?.length];
        });
        expect(opens).toEqual([
            ['spellsLearned', 50, 50],
            ['breakArtsLearned', 40, 40],
            ['battleAbilitiesLearned', 28, 28],
            ['roomsVisited', 361, 361],
        ]);
        for (const row of Object.values(lists).flat()) {
            expect(CollectibleEntrySchema.safeParse(row).success, row.id).toBe(true);
            expect(row.where && row.locationName && row.collectedBy && row.revealWhen, row.id).toBeTruthy();
        }
        expect(new Set([...VS_SPELL_IDS, ...VS_ART_IDS, ...VS_ABILITY_IDS]).size).toBe(50 + 40 + 28);
    });

    it('VS-06: a spell says where its grimoire is, the sure places over the chances, by its class', () => {
        expect(rowOf('spells', 'spell_96')).toMatchObject({
            name: 'A96',
            locationName: 'Shaman spells',
            where: 'Use its grimoire: in the chest in Room 28 (Catacombs).',
        });
        /* the levels run from Explosion to the last of its kind: the spells either side have none,
           and the level the disc puts in the name isn't shown */
        const levelled = VS_SPELL_IDS.filter(id =>
            rowOf('spells', `spell_${id}`).where?.includes('raises the spell a level'),
        );
        expect(levelled.sort((a, b) => a - b)).toEqual([106, 110, 114, 118, 122, 126, 130]);
        expect(rowOf('spells', 'spell_110').name).toBe('A110');
        expect(rowOf('spells', 'spell_97').where).toBe(
            'Use its grimoire: sometimes dropped by a foe in Room 10 (Wine Cellar) or Room 11 (Wine Cellar).',
        );
        expect(rowOf('spells', 'spell_106').where).toBe(
            'Use its grimoire: in the chest in Room 28 (Catacombs); dropped by a foe in Room 11 (Wine Cellar). Each further copy raises the spell a level.',
        );
    });

    it('VS-06: a foe’s sure drop, or a spell with levels, also names the foes that may drop it; every sure place is named', () => {
        const madeUp = madeUpInput();
        const at = (spell: number, from: VsRoomItem['from']): VsRoomItem => ({ itemId: itemOf(spell), from });
        const add: Record<number, VsRoomItem[]> = {
            /* 97: a foe's sure drop beside its chances; 96: a chest beside them */
            29: [at(97, 'foe')],
            /* 106, a spell with levels: five sure places in all, and four chances */
            31: [at(106, 'chest'), at(106, 'foe-sometimes')],
            32: [at(106, 'chest'), at(106, 'foe-sometimes')],
            33: [at(106, 'chest'), at(106, 'foe-sometimes')],
            34: [at(106, 'foe-sometimes')],
        };
        const rows = vsChecklistsFile({
            ...madeUp,
            rooms: madeUp.rooms.map(r => ({ ...r, items: [...r.items, ...(add[r.mpdId] ?? [])] })),
        })['spells'] ?? [];
        const where = (id: string) => rows.find(r => r.id === id)?.where ?? '';
        expect(where('spell_97')).toBe(
            'Use its grimoire: dropped by a foe in Room 29 (Catacombs); sometimes dropped by a foe in Room 10 (Wine Cellar) or Room 11 (Wine Cellar).',
        );
        expect(where('spell_96')).not.toContain('sometimes');
        for (const room of [28, 31, 32, 33, 11]) expect(where('spell_106')).toContain(`Room ${room} (`);
        const chances = where('spell_106').split('sometimes dropped')[1] ?? '';
        expect(chances.match(/Room \d+/g)).toEqual(['Room 31', 'Room 32', 'Room 33']);
    });

    it('VS-06: a spell is ticked by its own bit, and named once an area holding its grimoire is entered', () => {
        const heal = rowOf('spells', 'spell_96');
        expect(collected(heal, stateWith({ [VS_ACTIONS_SET]: [96] }))).toBe('met');
        expect(collected(heal, stateWith({ [VS_ACTIONS_SET]: [97, 88] }))).toBe('unmet');
        expect(named(heal, stateWith({ [VS_AREAS_SET]: [1] }))).toBe('unmet');
        expect(named(heal, stateWith({ [VS_AREAS_SET]: [2] }))).toBe('met');
        /* in two areas: either names it */
        const explosion = rowOf('spells', 'spell_106');
        expect(named(explosion, stateWith({ [VS_AREAS_SET]: [1] }))).toBe('met');
        expect(named(explosion, stateWith({ [VS_AREAS_SET]: [2] }))).toBe('met');
        expect(named(explosion, stateWith({ [VS_AREAS_SET]: [3] }))).toBe('unmet');
    });

    it('VS-07: a Break Art says its weapon and kills, and is named once the one before is learned', () => {
        /* the first dagger art is the fifth on the disc's table: bare hands come first */
        const first = rowOf('breakArts', 'art_184');
        expect(first).toMatchObject({
            name: 'A184',
            locationName: 'Dagger',
            where: "Defeat 104 foes in all with a dagger (a kill by a spell doesn't count), then learn it when the game offers.",
        });
        expect(rowOf('breakArts', 'art_223').where).toContain('103 foes in all with your bare hands');
        /* the ten types, each with its own first art and its own row of the disc's table */
        const firsts = (lists.breakArts ?? []).filter((_, i) => i % 4 === 0);
        expect(firsts.map(r => [r.id, r.locationName, /\d+/.exec(r.where ?? '')?.[0]])).toEqual([
            ['art_220', 'Bare Hands', '100'],
            ['art_184', 'Dagger', '104'],
            ['art_188', 'Sword', '108'],
            ['art_192', 'Great Sword', '112'],
            ['art_196', 'Axe & Mace', '116'],
            ['art_200', 'Great Axe', '120'],
            ['art_204', 'Staff', '124'],
            ['art_208', 'Heavy Mace', '128'],
            ['art_212', 'Polearm', '132'],
            ['art_216', 'Crossbow', '136'],
        ]);
        const second = rowOf('breakArts', 'art_185');
        const learned = stateWith({ [VS_ACTIONS_SET]: [184] }, { artKills1: 104, artKills2: 0 });
        expect([collected(first, learned), collected(second, learned)]).toEqual(['met', 'unmet']);
        expect(named(second, learned)).toBe('met');
        const none = stateWith({}, { artKills1: 0, artKills2: 9 });
        expect([named(first, none), named(second, none)]).toEqual(['unmet', 'unmet']);
        expect(named(first, stateWith({}, { artKills1: 1 }))).toBe('met');
    });

    it('VS-08: an ability says whether the story gives it or you pick it, named once the first are given', () => {
        const given = rowOf('abilities', 'ability_22');
        const picked = rowOf('abilities', 'ability_53');
        expect(given).toMatchObject({ locationName: 'Chain Abilities', where: 'The story gives it to you early on.' });
        expect(picked.locationName).toBe('Defense Abilities');
        const fromStory = (lists.abilities ?? []).filter(r => r.where === given.where);
        expect(fromStory.map(r => r.id)).toEqual([22, 23, 28, 40, 43, 46].map(id => `ability_${id}`));
        expect(picked.where).toMatch(/lets you pick a new one/);
        const early = stateWith({ [VS_ACTIONS_SET]: [22, 23, 28, 40, 43, 46] });
        expect([collected(given, early), collected(picked, early), named(picked, early)]).toEqual(['met', 'unmet', 'met']);
        expect(named(picked, stateWith({}))).toBe('unmet');
        expect(collected(picked, stateWith({ [VS_ACTIONS_SET]: [53] }))).toBe('met');
    });

    it('VS-09: a room says the rooms with a door into it, by area, named once its area is entered', () => {
        expect(rowOf('rooms', 'room_11')).toMatchObject({
            name: 'Room 11',
            locationId: 'wine-cellar',
            locationName: 'Wine Cellar',
            /* not its own door back into itself */
            where: 'Through a door from Room 10.',
        });
        /* another area by its name, a key named, an untitled room of the same area left out */
        expect(rowOf('rooms', 'room_28').where).toBe('Through a door from Wine Cellar (Bronze Key).');
        /* a latch isn't something to hold */
        expect(rowOf('rooms', 'room_10').where).toBe('Through a door from Room 11 or Catacombs.');
        expect(rowOf('rooms', 'room_30').name).toBe('A room the game leaves unnamed');
        expect(rowOf('rooms', 'room_30').where).toMatch(/No door on the map/);
        /* the game counts 55 where its map draws, and titles, 54 */
        expect(rowOf('rooms', 'room_55').name).toBe('The drawn one');
        const row = rowOf('rooms', 'room_28');
        expect(collected(row, stateWith({ [VS_ROOMS_SET]: [28] }))).toBe('met');
        expect(collected(row, stateWith({ [VS_ROOMS_SET]: [27, 20] }))).toBe('unmet');
        expect(named(row, stateWith({ [VS_AREAS_SET]: [2] }))).toBe('met');
        expect(named(row, stateWith({ [VS_AREAS_SET]: [1] }))).toBe('unmet');
        /* grouped: an area's rooms together, in the areas' own order */
        const places = (lists.rooms ?? []).map(r => r.locationId);
        expect(places.filter((p, i) => p !== places[i - 1])).toEqual(['wine-cellar', 'catacombs']);
    });

    it('VS-09: lists only what is left, and leaves out the rooms of no area', () => {
        expect(vsPack.catalogue.collectibles.find(c => c.counter === 'roomsVisited')?.rows).toBe('left');
        const input = madeUpInput();
        const nowhere = room(0, 0, {
            doors: [door(11)],
            items: [{ itemId: itemOf(97), from: 'chest' }],
        });
        expect(vsChecklistsFile({ ...input, rooms: [nowhere, ...input.rooms] })).toEqual(lists);
    });

    it('throws on a disc whose tables are not the ones it knows', () => {
        const input = madeUpInput();
        const bad: ReadonlyArray<readonly [Partial<VsChecklistInput>, RegExp]> = [
            [{ itemActions: new Uint8Array(4) }, /no grimoire teaches action/],
            [{ rooms: input.rooms.map(r => ({ ...r, items: [] })) }, /is in no room/],
            [{ rooms: input.rooms.filter(r => r.mpdId !== 29) }, /counted room 29 has no map/],
            [{ rooms: input.rooms.map(r => (r.mpdId === 29 ? { ...r, sceneId: 18 } : r)) }, /room 29 is in no Lea Monde area/],
            [{ exe: new Uint8Array(input.exe.length) }, /takes no kills|has no name/],
        ];
        for (const [change, message] of bad) {
            expect(() => vsChecklistsFile({ ...input, ...change })).toThrow(message);
        }
    });

    const romPath = process.env.VS_ROM;
    it.skipIf(!romPath)(
        "from the retail disc: every row's name, each list as long as the game's own",
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const [out] = vsExtractor().buildAsset(CHECKLISTS_ASSET_ID, [
                    {
                        name: 'vs.bin',
                        size: fs.fstatSync(fd).size,
                        read(offset: number, length: number): Uint8Array {
                            const buf = new Uint8Array(length);
                            return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
                        },
                    },
                ]);
                if (out?.kind !== 'notes') throw new Error('no notes');
                const file = JSON.parse(out.json) as Record<string, CollectibleEntry[]>;
                expect(Object.values(file).map(l => l.length)).toEqual([50, 40, 28, 361]);
                for (const row of Object.values(file).flat()) {
                    expect(CollectibleEntrySchema.safeParse(row).success, row.id).toBe(true);
                }
                /* the same name twice in one list would be the wrong table: rooms are named apart per area */
                for (const key of ['spells', 'breakArts', 'abilities']) {
                    const names = (file[key] ?? []).map(r => r.name);
                    expect(new Set(names).size, key).toBe(names.length);
                    expect(names.filter(n => /\d/.test(n)), key).toEqual([]);
                }
                const untitled = (file.rooms ?? []).filter(r => r.name.includes('leaves unnamed'));
                expect(untitled.map(r => r.id)).toEqual(['room_101', 'room_102']);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
