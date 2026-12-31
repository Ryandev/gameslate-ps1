import { Bytes, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { readsThatDontAbort } from '../fake-psx.js';
import { FF8_BUILDS, FF8_PROGRAM, FF8_RAM, FF8_SAVE, FF8_WALKER } from './addresses.js';
import { seedFf8Console, seedSave } from './console.fixtures.js';
import { FF8_ALL_GROUPS, FF8_TRACKED, type Ff8EvidenceGroup } from './evidence.js';
import { FF8_PEOPLE } from './names.js';
import { FF8_CARDS_WON_SET, FF8_GAME_ID, FF8_MARKS_SET, FF8_MENUS_ID, FF8_WORLD_ID } from './places.js';
import { readFf8Raw } from './raw.js';
import { readFf8Save } from './save.js';
import { ff8Source, ff8SourceFor, ff8State } from './source.js';

type Console = ReturnType<typeof seedFf8Console>;
const stateOf = ({ memory }: Console, tracked: ReadonlySet<Ff8EvidenceGroup> = FF8_ALL_GROUPS) => {
    const raw = readFf8Raw(memory);
    return raw && ff8State(raw, 1, tracked);
};
const known = (psx: Console, tracked?: ReadonlySet<Ff8EvidenceGroup>) => {
    const state = stateOf(psx, tracked);
    guardNotNull(state, 'the console read as nothing');
    return state;
};
const recordAt = (who: number): number => FF8_RAM.save + FF8_SAVE.people.at + who * FF8_SAVE.people.stride;
const without = (group: Ff8EvidenceGroup): Set<Ff8EvidenceGroup> => new Set([...FF8_ALL_GROUPS].filter(g => g !== group));

describe('FF8-01: nothing live is shown until a run has shown it', () => {
    it('tracks no value, so the source gives no state on a console that reads whole', () => {
        const psx = seedFf8Console();
        expect(readFf8Raw(psx.memory)).not.toBeNull();
        expect([...FF8_TRACKED]).toEqual([]);
        expect(ff8Source.createSession(psx.memory)?.poll()).toBeNull();
        expect(ff8SourceFor(FF8_BUILDS, FF8_ALL_GROUPS).createSession(psx.memory)?.poll()).toMatchObject({ locationId: 'field-232' });
    });

    it('is in none of the plugin’s lists while that is so', () => {
        const isTracked = FF8_TRACKED.size > 0;
        expect(plugin.packs.some(p => p.id === FF8_GAME_ID)).toBe(isTracked);
        expect(plugin.sources.some(s => s.gameId === FF8_GAME_ID)).toBe(isTracked);
    });

    it('knows the four discs read here, which boot one program, and no other', () => {
        expect(FF8_BUILDS.map(b => b.id)).toEqual(['SLUS-00892', 'SLUS-00908', 'SLUS-00909', 'SLUS-00910'].map(serial => `${serial}.0c172592`));
        expect([...ff8Source.supportedBuildIds.keys()]).toEqual(FF8_BUILDS.map(b => b.id));
    });

    it.each<[Ff8EvidenceGroup, string]>([
        ['gil', 'gil'], ['playtime', 'playtimeMs'], ['story', 'storyProgress'], ['party', 'person0_hp'], ['spells', 'magic0_1'],
        ['items', 'item_1'], ['guardians', 'guardians'], ['seed', 'seedLevel'], ['cards', 'cards'],
    ])('leaves %s out while no run has shown it', (group, counter) => {
        const psx = seedFf8Console();
        expect(known(psx).counters?.[counter]).toBeTypeOf('number');
        expect(known(psx, without(group)).counters).not.toHaveProperty(counter);
    });

    it('gives no list of what is held, no marks and no place while theirs isn’t read', () => {
        expect(known(seedFf8Console()).inventory).toEqual(['item_1', 'item_33', 'guardian_0', 'guardian_2', 'card_0', 'card_76', 'card_78']);
        for (const group of ['items', 'guardians', 'cards'] as const) expect(known(seedFf8Console(), without(group)).inventory).toBeUndefined();
        expect(Object.keys(known(seedFf8Console()).flagSets ?? {})).toEqual([FF8_MARKS_SET, FF8_CARDS_WON_SET]);
        expect(Object.keys(known(seedFf8Console(), without('finds')).flagSets ?? {})).toEqual([FF8_CARDS_WON_SET]);
        expect(Object.keys(known(seedFf8Console(), without('cards')).flagSets ?? {})).toEqual([FF8_MARKS_SET]);
        expect(known(seedFf8Console(), without('position'))).toMatchObject({ position: null, locationId: 'field-232' });
        const outside = seedFf8Console(FF8_PROGRAM.world);
        expect(known(outside, without('worldMap')).position).toBeNull();
        /* the World Map's stage is the story's to say */
        expect(known(outside, without('story')).locationId).toBe(FF8_WORLD_ID);
        expect(stateOf(seedFf8Console(), without('place'))).toBeNull();
    });
});

describe('FF8-02: what is read, and from where', () => {
    it('reads the field, the player in it and the party', () => {
        const state = known(seedFf8Console());
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'field-232', position: { x: -40, y: -20, z: 253, headingDeg: 90, roomId: 232 }, flags: { inBattle: false } });
        expect(state.counters).toMatchObject({
            who: 0, member2Who: 3, person0_level: 8, person0_hp: 300, magic0_1: 10, magic0_21: 30, person3_level: 11, person3_hp: 303, magic3_1: 13,
            gil: 123_456, playtimeMs: 125_000, storyProgress: 350, worldStage: 2, seedLevel: 10, guardians: 2, cards: 5, card_0: 3, card_76: 1, item_1: 9, item_33: 1,
        });
        for (const id of ['member3Who', 'person1_hp', 'magic0_5', 'item_7', 'card_1', 'card_78', 'guardian_1_with']) expect(state.counters).not.toHaveProperty(id);
        expect(state.flagSets?.[FF8_MARKS_SET]?.[450]).toBe(0b10);
    });

    it('has the World Map, a fight, a menu and the title apart', () => {
        const { world, field, battle, menu, cards, discChange } = FF8_PROGRAM;
        expect(known(seedFf8Console(world))).toMatchObject({ locationId: 'world-map-2', position: { x: 4000, y: 120, z: -9000, headingDeg: 90 } });
        expect(known(seedFf8Console(battle))).toMatchObject({ locationId: 'field-232', position: null, flags: { inBattle: true } });
        /* a fight and a menu are where they were come to from */
        expect([battle, menu].map(p => known(seedFf8Console(p, world)).locationId)).toEqual(['world-map-2', 'world-map-2']);
        expect(known(seedFf8Console(field, world)).locationId).toBe('field-232');
        expect([menu, discChange, cards].map(p => known(seedFf8Console(p)).phase)).toEqual(['paused', 'paused', 'in_stage']);
        const title = seedFf8Console();
        title.write(FF8_RAM.field, 2, 0);
        expect(known(title)).toMatchObject({ phase: 'title', locationId: FF8_MENUS_ID, counters: {}, position: null });
    });

    it('FF8-11: calls each of the eleven who walk with the player by their own number, whichever place they have', () => {
        FF8_PEOPLE.forEach((_, who) => {
            const psx = seedFf8Console();
            psx.write(FF8_RAM.save + FF8_SAVE.party.at + 1, 1, who);
            /* in the dream they have Zell's record, which says so */
            if (who >= FF8_SAVE.party.dreamers) psx.write(recordAt(1) + FF8_SAVE.people.actsAs, 1, who);
            const { counters } = known(psx);
            expect(counters?.member2Who).toBe(who);
            const record = who >= FF8_SAVE.party.dreamers ? 1 : who;
            expect(counters).toMatchObject({ [`person${who}_hp`]: 300 + record, [`person${who}_level`]: 8 + record });
            if (record !== who) expect(counters).not.toHaveProperty(`person${record}_hp`);
        });
    });

    it('FF8-11: in the dream shows its own purse, and leaves out one nobody stands in for', () => {
        const psx = seedFf8Console();
        [8, 9, 0xff].forEach((who, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.at + slot, 1, who); });
        psx.write(recordAt(5) + FF8_SAVE.people.actsAs, 1, 8);
        const { counters } = known(psx);
        expect(counters).toMatchObject({ who: 8, person8_hp: 305, gil: 777 });
        for (const id of ['member2Who', 'person9_hp', 'person5_hp', 'person0_hp']) expect(counters).not.toHaveProperty(id);
    });

    it('FF8-12: leaves HP out while a fight goes on, as the record waits for its end', () => {
        for (const program of [FF8_PROGRAM.battle, FF8_PROGRAM.battleWon]) {
            const { counters } = known(seedFf8Console(program));
            expect(counters).toMatchObject({ who: 0, person0_level: 8 });
            for (const id of ['person0_hp', 'person3_hp']) expect(counters).not.toHaveProperty(id);
        }
        expect(known(seedFf8Console(FF8_PROGRAM.menu)).counters?.person0_hp).toBe(300);
    });

    it('FF8-13: a Guardian Force somebody has junctioned is still held', () => {
        const psx = seedFf8Console();
        const junctioned = readFf8Raw(psx.memory)?.save.party[0]?.guardians;
        expect(junctioned).toEqual([0, 2]);
        expect(known(psx).inventory).toEqual(expect.arrayContaining(['guardian_0', 'guardian_2']));
        expect(known(psx).counters).toMatchObject({ guardian_0_with: 0, guardian_2_with: 0 });
        expect(known(psx).counters).not.toHaveProperty('guardian_1_with');
    });

    it('FF8-18: gives no count of what a new game hasn’t begun: Guardian Forces, cards', () => {
        const psx = seedFf8Console();
        const { guardians, cards } = FF8_SAVE;
        for (const id of [0, 2]) psx.write(FF8_RAM.save + guardians.at + id * guardians.stride + guardians.isHere, 1, 0);
        for (const at of [0, cards.common - 1, cards.common + 1]) psx.write(FF8_RAM.save + cards.at + at, 1, 0);
        const { counters } = known(psx);
        expect(counters?.gil).toBe(123_456);
        for (const id of ['guardians', 'cards']) expect(counters).not.toHaveProperty(id);
    });

    it('gives no state for a part of the game nobody has named', () => {
        for (const program of [FF8_PROGRAM.none, 7, 200]) {
            expect(readFf8Raw(seedFf8Console(program).memory)).not.toBeNull();
            expect(stateOf(seedFf8Console(program))).toBeNull();
        }
    });

    it('has no player while the field’s people aren’t there', () => {
        for (const pointer of [0, 0x801fff00, 0x80140002]) {
            const psx = seedFf8Console();
            psx.writeU32(FF8_RAM.people, pointer);
            expect(known(psx)).toMatchObject({ position: null, locationId: 'field-232' });
        }
        const nobody = seedFf8Console();
        nobody.write(FF8_RAM.save + FF8_SAVE.marks.at + FF8_SAVE.walkers, 1, FF8_WALKER.most);
        expect(known(nobody).position).toBeNull();
    });

    it('has no SeeD level before the exam, and none for a person past the last level', () => {
        const psx = seedFf8Console();
        psx.write(FF8_RAM.save + FF8_SAVE.marks.at + FF8_SAVE.seed, 2, 99);
        psx.writeU32(FF8_RAM.save + FF8_SAVE.people.at + FF8_SAVE.people.exp, 5_000_000);
        expect(known(psx).counters).not.toHaveProperty('seedLevel');
        expect(known(psx).counters?.person0_level).toBe(100);
    });

    it('reads a memory card’s save as it reads the console', () => {
        const image = new Uint8Array(FF8_SAVE.bytes);
        const view = new DataView(image.buffer);
        seedSave((offset, size, value) => {
            if (size === 1) view.setUint8(offset, value);
            else if (size === 2) view.setUint16(offset, value, true);
            else view.setUint32(offset, value, true);
        });
        expect(readFf8Save(new Bytes(image))).toEqual(readFf8Raw(seedFf8Console().memory)?.save);
    });
});

describe('FF8-03: a read that fails gives no state at all', () => {
    it.each([['a field', FF8_PROGRAM.field, 7], ['the World Map', FF8_PROGRAM.world, 7]])('in %s, whichever it is', (_, program, count) => {
        const { memory } = seedFf8Console(program);
        const { reads, survivors } = readsThatDontAbort(memory, m => readFf8Raw(m));
        expect(reads).toHaveLength(count);
        expect(reads).toEqual(expect.arrayContaining([FF8_RAM.frames, FF8_RAM.program, FF8_RAM.previousProgram, FF8_RAM.field, FF8_RAM.save]));
        expect(survivors).toEqual([]);
    });
});
