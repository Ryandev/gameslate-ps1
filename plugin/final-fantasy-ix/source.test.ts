import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import plugin from '../live.js';
import { FF9_BUILDS, FF9_FIGHTER, FF9_MARKS, FF9_PARTY, FF9_PERSON, FF9_PROGRAM, FF9_RAM, FF9_SCRIPTS, FF9_SYSTEM } from './addresses.js';
import { LAST_NODE, PLAYER_BODY, SCRIPTS_PLACE, seat, seedFf9Console } from './console.fixtures.js';
import { FF9_ALL_GROUPS, FF9_TRACKED, type Ff9EvidenceGroup } from './evidence.js';
import { FF9_GAME_ID, FF9_MARKS_SET, FF9_MENUS_ID, FF9_WORLD_ID } from './places.js';
import { readFf9Raw } from './raw.js';
import { ff9Pack } from './pack.js';
import { ff9Source, ff9State, FF9_WHO_COUNTERS } from './source.js';

type Console = ReturnType<typeof seedFf9Console>;
const stateOf = ({ memory }: Console, tracked: ReadonlySet<Ff9EvidenceGroup> = FF9_ALL_GROUPS) => {
    const raw = readFf9Raw(memory);
    return raw && ff9State(raw, 1, tracked);
};
const known = (psx: Console) => {
    const state = stateOf(psx);
    guardNotNull(state, 'the console read as nothing');
    return state;
};
const without = (group: Ff9EvidenceGroup): Set<Ff9EvidenceGroup> => new Set([...FF9_ALL_GROUPS].filter(g => g !== group));

describe('FF9-01: a live value is shown once a run has shown it', () => {
    /* README, "Untracked" */
    const UNSEEN: readonly Ff9EvidenceGroup[] = ['camera'];

    it('tracks all but what no run has shown', () => {
        expect([...FF9_ALL_GROUPS].filter(g => !FF9_TRACKED.has(g))).toEqual(UNSEEN);
        const psx = seedFf9Console();
        const state = ff9Source.createSession(psx.memory)?.poll();
        /* the made-up console is on the third camera */
        expect(state).toMatchObject({ locationId: 'field-303', position: { roomId: 303 }, flags: { bagRead: true } });
    });

    it('is in the plugin’s lists', () => {
        expect(plugin.packs.some(p => p.id === FF9_GAME_ID)).toBe(true);
        expect(plugin.sources.some(s => s.gameId === FF9_GAME_ID)).toBe(true);
    });

    it('knows the four discs read here, which boot one program, and no other', () => {
        expect(FF9_BUILDS.map(b => b.id)).toEqual(['SLUS-01251', 'SLUS-01295', 'SLUS-01296', 'SLUS-01297'].map(serial => `${serial}.44df2df8`));
        expect([...ff9Source.supportedBuildIds.keys()]).toEqual(FF9_BUILDS.map(b => b.id));
    });

    it.each<[Ff9EvidenceGroup, string]>([
        ['gil', 'gil'], ['playtime', 'playtimeMs'], ['story', 'storyProgress'], ['party', 'person0_hp'], ['items', 'item_236'],
    ])('leaves %s out while no run has shown it', (group, counter) => {
        const psx = seedFf9Console();
        expect(stateOf(psx)?.counters?.[counter]).toBeTypeOf('number');
        const state = stateOf(psx, without(group));
        expect(state).not.toBeNull();
        expect(state?.counters?.[counter]).toBeUndefined();
    });

    it('gives no list of what is held while a part of it isn’t read', () => {
        for (const group of ['items', 'keyItems', 'party', 'finds'] as const) {
            const state = stateOf(seedFf9Console(), without(group));
            expect(state).not.toBeNull();
            expect(state?.inventory).toBeUndefined();
            expect(state?.flags.bagRead).toBe(false);
        }
    });

    it('gives no place while its group isn’t proven', () => {
        expect(stateOf(seedFf9Console(), without('position'))).toMatchObject({ position: null, locationId: 'field-303' });
        /* a camera nobody has seen read right is the field's first */
        expect(stateOf(seedFf9Console(), without('camera'))?.position?.roomId).toBe(303);
        expect(stateOf(seedFf9Console(FF9_PROGRAM.world), without('worldMap'))).toMatchObject({ position: null, locationId: FF9_WORLD_ID });
        expect(stateOf(seedFf9Console(), without('place'))).toBeNull();
    });
});

describe('FF9-02: what is read, and from where', () => {
    it('reads the field, the player in it and the party', () => {
        const state = known(seedFf9Console());
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'field-303', position: { x: -40, y: 170, z: 250, headingDeg: 90, roomId: 20_303 } });
        expect(state.counters).toMatchObject({
            who: 0, member2Who: 1, member3Who: 4, person0_level: 10, person0_hp: 300, person0_maxHp: 400, person4_mp: 54, person4_maxMp: 64, person1_stones: 2, person1_maxStones: 5,
            gil: 123_456, playtimeMs: 125_000, storyProgress: 2400,
        });
        expect(state.counters).not.toHaveProperty('member4Who');
        expect(state.counters).not.toHaveProperty('person2_hp');
    });

    it('reads what is held: two bits for each key item, the first of them for holding it', () => {
        const state = known(seedFf9Console());
        expect(state.inventory?.filter(id => ['item_236', 'item_1'].includes(id) || id.startsWith('key_'))).toEqual(['item_236', 'item_1', 'key_1', 'key_5']);
        expect(state.counters).toMatchObject({ item_236: 9 });
        expect(state.counters).not.toHaveProperty('item_240');
        expect(state.flagSets?.[FF9_MARKS_SET]?.[908]).toBe(0b100);
    });

    it('FF9-26: holds what is worn too, by everyone who has joined and by nobody else', () => {
        const worn = (who: number) => [1 + who, 112 + who, 148 + who, 224 + who].map(n => `item_${n}`);
        const psx = seedFf9Console();
        const { inventory, counters } = known(psx);
        /* the party, and one who is away from it; the others' records are there already, with things in them */
        for (const who of [0, 1, 3, 4]) expect(inventory, String(who)).toEqual(expect.arrayContaining(worn(who)));
        for (const who of [2, 5, 6, 7, 8]) expect(inventory?.filter(id => worn(who).includes(id)), String(who)).toEqual([]);
        /* one in the bag and one worn */
        expect(counters).toMatchObject({ item_1: 2, item_2: 1, gearHeld: 16 });
        expect(new Set(inventory).size).toBe(inventory?.length);
        /* a guest's things are not the player's, though the person whose record it is has joined before */
        seat(psx, { slot: 3, who: 5, flags: FF9_PERSON.guest });
        psx.write(FF9_RAM.marks + FF9_MARKS.joined, 1, 0xff);
        expect(known(psx).inventory?.filter(id => worn(5).includes(id))).toEqual([]);
    });

    it('FF9-20: has a guest by their own name, never by that of the person whose record they have', () => {
        const nameOf = (person: number | undefined) => ff9Pack.catalogue.counters?.find(c => c.id === 'who')?.display?.[String(person)];
        const inParty = (psx: Console) => FF9_WHO_COUNTERS.flatMap(id => nameOf(known(psx).counters?.[id]) ?? []);
        const opening = seedFf9Console(FF9_PROGRAM.battle);
        for (const [i, who] of [5, 6, 7].entries()) seat(opening, { slot: i + 1, who, flags: 0x15 });
        expect(inParty(opening)).toEqual(['Zidane', 'Cinna', 'Marcus', 'Blank']);
        expect(known(opening).counters).toMatchObject({ person8_level: 15, person9_level: 16, person10_level: 17 });
        for (const later of [5, 6, 7]) expect(known(opening).counters).not.toHaveProperty(`person${later}_level`);
        const later = seedFf9Console();
        for (const [i, who] of [5, 6, 7].entries()) seat(later, { slot: i + 1, who, flags: 0x05 });
        expect(inParty(later)).toEqual(['Zidane', 'Quina', 'Eiko', 'Amarant']);
        const last = seedFf9Console();
        seat(last, { slot: 1, who: 8, flags: 0x16 });
        expect(inParty(last)).toEqual(['Zidane', 'Beatrix', 'Freya']);
        /* a record that can't be told is nobody, rather than somebody else */
        seat(last, { slot: 1, who: 8, flags: 0x05 });
        seat(last, { slot: 2, who: 2, flags: 0x15 });
        expect(inParty(last)).toEqual(['Zidane']);
    });

    it('FF9-27: has everyone’s health and magic in a fight as the fight has it, not as they came to it', () => {
        const psx = seedFf9Console(FF9_PROGRAM.battle);
        expect(known(psx).counters).toMatchObject({ person0_hp: 189, person0_maxHp: 400, person0_mp: 43, person1_hp: 190, person4_hp: 193, person4_mp: 47 });
        /* what is left there of a fight before is no news in a field, nor what is there of somebody else */
        psx.write(FF9_RAM.system + FF9_SYSTEM.program, 1, FF9_PROGRAM.field);
        expect(known(psx).counters).toMatchObject({ person0_hp: 300, person0_mp: 50 });
        const settingUp = seedFf9Console(FF9_PROGRAM.battle);
        settingUp.writeU32(FF9_RAM.fighters + FF9_FIGHTER.person, 0);
        expect(known(settingUp).counters).toMatchObject({ person0_hp: 300, person1_hp: 190 });
    });

    it.each<[string, readonly number[], Record<string, number>]>([
        ['in the middle', [0, -1, 1, 4], { person0_hp: 189, person1_hp: 190, person1_mp: 44, person4_hp: 193, person4_mp: 47 }],
        ['first', [-1, 0, 1, 4], { person0_hp: 189, person0_mp: 43, person1_hp: 190, person4_hp: 193 }],
    ])('FF9-27: has it so too with an empty place %s: the fight leaves no gap', (_, places, health) => {
        /* the made-up fight has its three one after the other */
        const psx = seedFf9Console(FF9_PROGRAM.battle);
        for (const [slot, who] of places.entries()) {
            if (who >= 0) seat(psx, { slot, who });
            else psx.writeU32(FF9_RAM.party + FF9_PARTY.slots + 4 * slot, 0);
        }
        expect(known(psx).counters).toMatchObject(health);
    });

    it('has the World Map, a fight and the title apart', () => {
        expect(known(seedFf9Console(FF9_PROGRAM.world))).toMatchObject({ locationId: FF9_WORLD_ID, position: { x: -40, y: 170, z: 250 } });
        expect(known(seedFf9Console(FF9_PROGRAM.battle))).toMatchObject({ locationId: 'field-303', position: null, flags: { inBattle: true } });
        expect(known(seedFf9Console(FF9_PROGRAM.title))).toMatchObject({ phase: 'title', locationId: FF9_MENUS_ID, counters: {} });
    });

    it('FF9-19: says when there is nothing to play, and when all stands still', () => {
        expect([FF9_PROGRAM.ending, FF9_PROGRAM.gameOver, FF9_PROGRAM.battleWon, FF9_PROGRAM.cards].map(p => known(seedFf9Console(p)).phase)).toEqual(['cutscene', 'cutscene', 'in_stage', 'in_stage']);
        for (const [bits, phase] of [[FF9_PARTY.menuOpen, 'paused'], [FF9_PARTY.paused, 'paused'], [0x1e, 'paused'], [0x1, 'in_stage'], /* a fight begins: the menu is shut off, not open */ [0x0f, 'in_stage'], [0x43, 'in_stage']] as const) {
            const console = seedFf9Console();
            console.writeU32(FF9_RAM.party + FF9_PARTY.doing, bits);
            expect(known(console).phase).toBe(phase);
        }
    });

    it('gives no state for a part of the game nobody has named', () => {
        for (const program of [5, 6, 200]) {
            expect(readFf9Raw(seedFf9Console(program).memory)).not.toBeNull();
            expect(stateOf(seedFf9Console(program))).toBeNull();
        }
    });

    it('has no player until they are placed, and none when nobody is moved', () => {
        const unplaced = seedFf9Console();
        unplaced.write(PLAYER_BODY + FF9_SCRIPTS.thing.y, 4, FF9_SCRIPTS.thing.unplaced);
        expect(known(unplaced).position).toBeNull();
        const nobody = seedFf9Console();
        nobody.write(PLAYER_BODY + FF9_SCRIPTS.thing.id, 1, 99);
        expect(known(nobody).position).toBeNull();
        const noScripts = seedFf9Console();
        noScripts.writeU32(FF9_RAM.scriptsPointer, 0);
        expect(known(noScripts).position).toBeNull();
    });

    /* on the run the new place came one or two seconds before its scripts, and the old spot was read as one in it */
    it('FF9-23: has no player while the place is changing, only the new place', () => {
        const nextField = seedFf9Console();
        nextField.write(FF9_RAM.party + FF9_PARTY.field, 2, 304);
        expect(known(nextField)).toMatchObject({ locationId: 'field-304', position: null });
        nextField.write(SCRIPTS_PLACE, 2, 304);
        expect(known(nextField).position).toMatchObject({ x: -40, roomId: 20_304 });

        const outside = seedFf9Console();
        outside.write(FF9_RAM.system + FF9_SYSTEM.program, 1, FF9_PROGRAM.world);
        expect(known(outside)).toMatchObject({ locationId: FF9_WORLD_ID, position: null });
        outside.write(SCRIPTS_PLACE, 2, 9009);
        expect(known(outside).position).toMatchObject({ x: -40 });
    });

    it('FF9-24: keeps a fight, and what follows it, where it began', () => {
        for (const program of [FF9_PROGRAM.battle, FF9_PROGRAM.battleWon]) {
            const psx = seedFf9Console(program);
            expect(known(psx).locationId).toBe('field-303');
            psx.write(FF9_RAM.system + FF9_SYSTEM.before, 1, FF9_PROGRAM.world);
            expect(known(psx)).toMatchObject({ locationId: FF9_WORLD_ID, position: null });
        }
        /* what came before says nothing of a field one is in */
        const inField = seedFf9Console();
        inField.write(FF9_RAM.system + FF9_SYSTEM.before, 1, FF9_PROGRAM.world);
        expect(known(inField).locationId).toBe('field-303');
    });

    it('stops at a list that goes round', () => {
        const psx = seedFf9Console();
        psx.write(PLAYER_BODY + FF9_SCRIPTS.thing.id, 1, 99);
        psx.writeU32(LAST_NODE, LAST_NODE);
        expect(known(psx).position).toBeNull();
    });

    it('leaves out a story number the game never gets to, and a record not filled in', () => {
        const psx = seedFf9Console();
        psx.write(FF9_RAM.marks, 2, 12_001);
        psx.write(FF9_RAM.party + FF9_PARTY.people + FF9_PERSON.maxHp, 2, 0);
        const { counters } = known(psx);
        expect(counters).not.toHaveProperty('storyProgress');
        expect(counters).not.toHaveProperty('who');
        expect(counters).toHaveProperty('member2Who', 1);
    });
});

describe('FF9-03: a read that fails gives no state', () => {
    it.each([['a field', FF9_PROGRAM.field], ['the World Map', FF9_PROGRAM.world], ['a fight', FF9_PROGRAM.battle]])('in %s', (_, program) => {
        const psx = seedFf9Console(program);
        const { reads, survivors } = readsThatDontAbort(psx.memory, readFf9Raw);
        expect(survivors).toEqual([]);
        for (const address of [FF9_RAM.frames, FF9_RAM.system, FF9_RAM.party, FF9_RAM.marks]) expect(reads).toContain(address);
        expect(reads.includes(FF9_RAM.camera)).toBe(program === FF9_PROGRAM.field);
        expect(reads.includes(PLAYER_BODY)).toBe(program !== FF9_PROGRAM.battle);
        expect(reads.includes(FF9_RAM.fighters)).toBe(program === FF9_PROGRAM.battle);
    });

    it('when a place in the party points at nobody’s record', () => {
        const psx = seedFf9Console();
        psx.writeU32(FF9_RAM.party + FF9_PARTY.slots, FF9_RAM.party + FF9_PARTY.people + 4);
        expect(readFf9Raw(psx.memory)).toBeNull();
    });
});
