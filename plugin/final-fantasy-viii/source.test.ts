import fs from 'node:fs';
import { Bytes, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { readsThatDontAbort } from '../fake-psx.js';
import { FF8_BUILDS, FF8_FIGHTER, FF8_PART, FF8_PARTY_NOW, FF8_PROGRAM, FF8_RAM, FF8_SAVE, FF8_WALKER } from './addresses.js';
import { DISC, putFighter, seedFf8Console, seedSave } from './console.fixtures.js';
import { FF8_ENEMY_NAMES } from './enemy-names.js';
import { FF8_ALL_GROUPS, FF8_EVIDENCE_GROUPS, FF8_TRACKED, type Ff8EvidenceGroup } from './evidence.js';
import { FF8_PEOPLE, FF8_WEAPONS, ff8WeaponHeld } from './names.js';
import { FF8_FIRST_FIELD, FF8_FIRST_PLACE, FF8_GAME_ID, FF8_MARKS_SET, FF8_MENUS_ID, FF8_WORLD_ID } from './places.js';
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

describe('FF8-01: a value is live only once a run has shown it', () => {
    it('ships what the runs of the README showed and nothing of the rest', () => {
        const poll = (psx: Console) => ff8SourceFor(FF8_BUILDS).createSession(psx.memory)?.poll();
        const state = poll(seedFf8Console());
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'field-232', position: { x: -40, z: 253, headingDeg: 90 }, flags: { inBattle: false } });
        expect(state?.counters).toMatchObject({ who: 3, p0_3_hp: 303, m3_1: 13, gil: 123_456, playtimeMs: 125_000, seedLevel: 10, item_1: 9, cards: 5, guardians: 2, guardian_0_with: 0 });
        expect(state?.inventory).toEqual(['item_1', 'item_33', 'guardian_0', 'guardian_2', 'card_0', 'card_76', 'card_78']);
        expect(state?.flagSets?.[FF8_MARKS_SET]?.[450]).toBe(0b10);
        expect(state?.counters).toMatchObject({ story: 350 });
        expect(poll(seedFf8Console(FF8_PROGRAM.world))).toMatchObject({ locationId: FF8_WORLD_ID, position: { x: 4000, z: -9000, headingDeg: 90 } });
        const fight = poll(seedFf8Console(FF8_PROGRAM.battle));
        expect(fight).toMatchObject({ locationId: 'field-232', flags: { inBattle: true }, counters: { who: 3 } });
        expect(fight?.counters).not.toHaveProperty('p0_3_hp');
        /* read, and still to be shown right */
        expect(FF8_EVIDENCE_GROUPS.filter(g => !FF8_TRACKED.has(g))).toEqual(['battle']);
        expect(Object.keys(fight?.counters ?? {}).filter(id => /_(?:maxHp|hp)$|^enem/.test(id))).toEqual([]);
        expect(state?.counters).toMatchObject({ p0_3_maxHp: 903, p0_3_weapon: 18 });
        expect(fight).toMatchObject({ position: null });
        expect(fight).not.toHaveProperty('enemies');
    });

    it('has every group either in the README’s table of what was seen or in the one of what wasn’t', () => {
        const readme = fs.readFileSync(`${import.meta.dirname}/README.md`, 'utf8');
        const [seen = '', untracked = ''] = readme.slice(readme.indexOf('## Verification')).split('### Untracked');
        const rows = (text: string) => FF8_EVIDENCE_GROUPS.filter(g => text.includes(`\n| \`${g}\` |`));
        expect(rows(seen)).toEqual(FF8_EVIDENCE_GROUPS.filter(g => FF8_TRACKED.has(g)));
        expect(rows(untracked)).toEqual(FF8_EVIDENCE_GROUPS.filter(g => !FF8_TRACKED.has(g)));
    });

    it('is in the plugin’s lists', () => {
        expect(plugin.packs.some(p => p.id === FF8_GAME_ID)).toBe(true);
        expect(plugin.sources.some(s => s.gameId === FF8_GAME_ID)).toBe(true);
    });

    it('knows the four discs read here, which boot one program, and no other', () => {
        expect(FF8_BUILDS.map(b => b.id)).toEqual(['SLUS-00892', 'SLUS-00908', 'SLUS-00909', 'SLUS-00910'].map(serial => `${serial}.0c172592`));
        expect([...ff8Source.supportedBuildIds.keys()]).toEqual(FF8_BUILDS.map(b => b.id));
    });

    it.each<[Ff8EvidenceGroup, string]>([
        ['gil', 'gil'], ['playtime', 'playtimeMs'], ['story', 'story'], ['party', 'p1_0_hp'], ['spells', 'm0_1'],
        ['items', 'item_1'], ['guardians', 'guardians'], ['junctions', 'guardian_0_with'], ['seed', 'seedLevel'], ['cards', 'cards'],
    ])('leaves %s out while no run has shown it', (group, counter) => {
        const psx = seedFf8Console();
        expect(known(psx).counters?.[counter]).toBeTypeOf('number');
        expect(known(psx, without(group)).counters).not.toHaveProperty(counter);
    });

    it('gives no list of what is held, no marks and no place while theirs isn’t read', () => {
        expect(known(seedFf8Console()).inventory).toEqual(['item_1', 'item_33', 'guardian_0', 'guardian_2', 'card_0', 'card_76', 'card_78']);
        for (const group of ['items', 'guardians', 'cards'] as const) expect(known(seedFf8Console(), without(group)).inventory).toBeUndefined();
        expect(Object.keys(known(seedFf8Console()).flagSets ?? {})).toEqual([FF8_MARKS_SET]);
        expect(known(seedFf8Console(), without('finds')).flagSets).toBeUndefined();
        expect(known(seedFf8Console(), new Set<Ff8EvidenceGroup>(['place'])).flagSets).toBeUndefined();
        expect(known(seedFf8Console(FF8_PROGRAM.battle), without('fights')).flags).toEqual({});
        expect(known(seedFf8Console(), without('position'))).toMatchObject({ position: null, locationId: 'field-232' });
        const outside = seedFf8Console(FF8_PROGRAM.world);
        expect(known(outside, without('worldMap')).position).toBeNull();
        outside.write(FF8_RAM.save + FF8_SAVE.marks.at + FF8_SAVE.story, 2, 600);
        expect(known(outside).locationId).toBe('world-map-2');
        /* the first of the World Maps, till the story is read */
        expect(known(outside, without('story')).locationId).toBe(FF8_WORLD_ID);
        expect(stateOf(seedFf8Console(), without('place'))).toBeNull();
    });
});

describe('FF8-02: what is read, and from where', () => {
    it('reads the field, the player in it and the party', () => {
        const state = known(seedFf8Console());
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'field-232', position: { x: -40, y: -20, z: 253, headingDeg: 90, roomId: 232 }, flags: { inBattle: false } });
        expect(state.counters).toMatchObject({
            who: 3, member2Who: 0, p1_0_level: 8, p1_0_hp: 300, m0_1: 10, m0_21: 30, p0_3_level: 11, p0_3_hp: 303, m3_1: 13,
            gil: 123_456, playtimeMs: 125_000, story: 350, seedLevel: 10, guardians: 2, cards: 5, card_0: 3, card_76: 1, item_1: 9, item_33: 1,
        });
        for (const id of ['member3Who', 'p0_1_hp', 'm0_5', 'item_7', 'card_1', 'card_78', 'guardian_1_with']) expect(state.counters).not.toHaveProperty(id);
        expect(state.flagSets?.[FF8_MARKS_SET]?.[450]).toBe(0b10);
    });

    it.each(Object.entries(FF8_PROGRAM))('FF8-22: is the title while the title’s part is loaded, though the last journey’s %s is still written there', (_, program) => {
        /* after a Game Over, a reset in a place, and with another disc in than that journey was on */
        for (const [field, inDrive] of [[75, DISC], [232, DISC], [232, 1]] as const) {
            const psx = seedFf8Console(program);
            psx.write(FF8_RAM.field, 2, field);
            psx.write(FF8_RAM.discInDrive, 1, inDrive);
            psx.writeU32(FF8_RAM.part, FF8_PART.title);
            const state = known(psx);
            expect(state).toMatchObject({ phase: 'title', locationId: FF8_MENUS_ID, position: null });
            expect(state.counters ?? {}).toEqual({});
        }
    });

    it('FF8-22: is the title in the intro before it, and loading on the page a new game begins on and on Game Over', () => {
        const at = (field: number, part = 0) => {
            const psx = seedFf8Console();
            psx.write(FF8_RAM.field, 2, field);
            psx.writeU32(FF8_RAM.part, part);
            return known(psx);
        };
        expect(at(232, FF8_PART.intro)).toMatchObject({ phase: 'title', locationId: FF8_MENUS_ID });
        for (const field of [74, 75, FF8_FIRST_FIELD, FF8_FIRST_PLACE - 1]) expect(at(field), `${field}`).toMatchObject({ phase: 'loading', locationId: FF8_MENUS_ID, position: null });
        expect(at(FF8_FIRST_PLACE)).toMatchObject({ phase: 'in_stage', locationId: `field-${FF8_FIRST_PLACE}` });
    });

    it('has the World Map, a fight, a menu and the title apart', () => {
        const { world, field, battle, menu, cards } = FF8_PROGRAM;
        expect(known(seedFf8Console(world))).toMatchObject({ locationId: 'world-map', position: { x: 4000, y: 120, z: -9000, headingDeg: 90 } });
        expect(known(seedFf8Console(battle))).toMatchObject({ locationId: 'field-232', position: null, flags: { inBattle: true } });
        /* a fight and a menu are where they were come to from */
        expect([battle, menu].map(p => known(seedFf8Console(p, world)).locationId)).toEqual(['world-map', 'world-map']);
        expect(known(seedFf8Console(field, world)).locationId).toBe('field-232');
        expect([menu, cards].map(p => known(seedFf8Console(p)).phase)).toEqual(['paused', 'in_stage']);
        const title = seedFf8Console();
        title.writeU32(FF8_RAM.part, FF8_PART.title);
        expect(known(title)).toMatchObject({ phase: 'title', locationId: FF8_MENUS_ID, counters: {}, position: null });
    });

    it.each([[482, 'world-map'], [483, 'world-map-1'], [569, 'world-map-1'], [570, 'world-map-2'], [1749, 'world-map-2'], [1750, 'world-map-3'], [4500, 'world-map-3']])('FF8-09: at %i of the story the World Map is %s', (story, map) => {
        const psx = seedFf8Console(FF8_PROGRAM.world);
        psx.write(FF8_RAM.save + FF8_SAVE.marks.at + FF8_SAVE.story, 2, story);
        expect(known(psx).locationId).toBe(map);
    });

    it('FF8-20: a page that asks for another disc is loading, and no place', () => {
        const nowhere = { phase: 'loading', locationId: FF8_MENUS_ID, position: null, counters: {}, flags: {} };
        /* a save of another disc: the field’s program shows the page, with that save’s field asked for */
        const loaded = seedFf8Console();
        loaded.write(FF8_RAM.discInDrive, 1, DISC - 1);
        expect(known(loaded)).toEqual({ ...nowhere, provenance: { source: 'ram', asOf: 1 }, objectives: {} });
        loaded.write(FF8_RAM.discInDrive, 1, DISC);
        expect(known(loaded)).toMatchObject({ phase: 'in_stage', locationId: 'field-232' });
        /* at the end of a disc the page has a program of its own, whichever disc is in by then */
        expect(known(seedFf8Console(FF8_PROGRAM.discChange))).toMatchObject(nowhere);
        /* the menu, a fight and the World Map never ask for one */
        const { menu, battle, world } = FF8_PROGRAM;
        for (const program of [menu, battle, world]) {
            const psx = seedFf8Console(program);
            psx.write(FF8_RAM.discInDrive, 1, DISC - 1);
            expect(known(psx).locationId).not.toBe(FF8_MENUS_ID);
        }
    });

    it('FF8-02: has the party in the menu’s order, not in the one they joined in', () => {
        const psx = seedFf8Console();
        [1, 0, 2].forEach((record, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.at + slot, 1, record); });
        [0, 1, 2].forEach((who, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.joined + slot, 1, who); });
        expect(known(psx).counters).toMatchObject({ who: 1, member2Who: 0, member3Who: 2 });
    });

    describe('FF8-21: while somebody’s own page of the menu is open', () => {
        const list = (psx: Console, records: readonly number[]) => { records.forEach((record, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.at + slot, 1, record); }); };
        const pageOf = (psx: Console, record: number) => { psx.write(FF8_RAM.program, 2, FF8_PROGRAM.menu); list(psx, [record, 0xff, 0xff]); };

        it('still has the whole party, with what each has by now', () => {
            const psx = seedFf8Console();
            const session = ff8SourceFor(FF8_BUILDS, FF8_ALL_GROUPS).createSession(psx.memory);
            expect(session?.poll()?.counters).toMatchObject({ who: 3, member2Who: 0, guardian_0_with: 0 });
            pageOf(psx, 0);
            psx.write(recordAt(3) + FF8_SAVE.people.hp, 2, 111);
            expect(session?.poll()?.counters).toMatchObject({ who: 3, member2Who: 0, p0_3_hp: 111, p1_0_hp: 300, guardian_0_with: 0 });
            /* closed again, with the two in the other order */
            list(psx, [0, 3, 0xff]);
            expect(session?.poll()?.counters).toMatchObject({ who: 0, member2Who: 3 });
            pageOf(psx, 3);
            expect(session?.poll()?.counters).toMatchObject({ who: 0, member2Who: 3 });
        });

        it('has only that one where Mabel came to it on that page, and one who walks alone stays alone', () => {
            const late = seedFf8Console();
            pageOf(late, 0);
            const first = ff8SourceFor(FF8_BUILDS).createSession(late.memory)?.poll();
            expect(first?.counters).toMatchObject({ who: 0 });
            expect(first?.counters).not.toHaveProperty('member2Who');
            /* two walk, then one leaves: both of the game’s lists say so */
            const psx = seedFf8Console();
            const session = ff8SourceFor(FF8_BUILDS).createSession(psx.memory);
            session?.poll();
            pageOf(psx, 0);
            [0, 0xff, 0xff].forEach((who, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.joined + slot, 1, who); });
            expect(session?.poll()?.counters).not.toHaveProperty('member2Who');
        });
    });

    it('FF8-11: calls each of the eleven who walk with the player by their own number, whichever place they have', () => {
        FF8_PEOPLE.forEach((_, who) => {
            const psx = seedFf8Console();
            /* in the dream they have Zell's record, which says so */
            const record = who >= FF8_SAVE.party.dreamers ? 1 : who;
            psx.write(FF8_RAM.save + FF8_SAVE.party.at + 1, 1, record);
            psx.write(recordAt(record) + FF8_SAVE.people.actsAs, 1, who);
            const { counters } = known(psx);
            expect(counters?.member2Who).toBe(who);
            expect(counters).toMatchObject({ [`p1_${who}_hp`]: 300 + record, [`p1_${who}_level`]: 8 + record });
            if (record !== who) expect(counters).not.toHaveProperty(`p1_${record}_hp`);
        });
    });

    it('FF8-11: in the dream shows its own purse, and leaves out a record that isn’t there or names nobody', () => {
        const psx = seedFf8Console();
        [5, 6, FF8_SAVE.people.count].forEach((record, slot) => { psx.write(FF8_RAM.save + FF8_SAVE.party.at + slot, 1, record); });
        psx.write(recordAt(5) + FF8_SAVE.people.actsAs, 1, 8);
        psx.write(recordAt(6) + FF8_SAVE.people.actsAs, 1, FF8_SAVE.party.all);
        const { counters } = known(psx);
        expect(counters).toMatchObject({ who: 8, p0_8_hp: 305, gil: 777 });
        for (const id of ['member2Who', 'member3Who', 'p1_6_hp', 'p0_5_hp', 'p1_0_hp']) expect(counters).not.toHaveProperty(id);
    });

    it('FF8-12: leaves HP out while a fight goes on, as the record waits for its end', () => {
        for (const program of [FF8_PROGRAM.battle, FF8_PROGRAM.battleWon]) {
            const { counters } = known(seedFf8Console(program), without('battle'));
            expect(counters).toMatchObject({ who: 3, p1_0_level: 8 });
            for (const id of ['p1_0_hp', 'p0_3_hp']) expect(counters).not.toHaveProperty(id);
        }
        expect(known(seedFf8Console(FF8_PROGRAM.menu)).counters?.p1_0_hp).toBe(300);
    });

    it('FF8-13: a Guardian Force somebody has junctioned is still held', () => {
        const psx = seedFf8Console();
        const junctioned = readFf8Raw(psx.memory)?.save.party[1]?.guardians;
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
        expect(known(psx).counters?.p1_0_level).toBe(100);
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

describe('FF8-35: what each of the party wears, and how far they are', () => {
    it('is the weapon of the record, and what is missing to the next level', () => {
        const psx = seedFf8Console();
        psx.writeU32(recordAt(3) + FF8_SAVE.people.exp, 10_250);
        expect(known(psx).counters).toMatchObject({ p0_3_level: 11, p0_3_next: 750, p0_3_weapon: 18, p1_0_next: 1, p1_0_weapon: 6 });
        /* nothing comes after the last level */
        psx.writeU32(recordAt(3) + FF8_SAVE.people.exp, 99_250);
        expect(known(psx).counters).toMatchObject({ p0_3_level: 100 });
        expect(known(psx).counters).not.toHaveProperty('p0_3_next');
    });
    it.each([['Laguna', 8, 'Machine Gun'], ['Kiros', 9, 'Katal'], ['Ward', 10, 'Harpoon']])('is in the dream the one %s has, not the dreamer’s that the record still holds', (_name, who, weapon) => {
        const psx = seedFf8Console();
        psx.write(recordAt(0) + FF8_SAVE.people.actsAs, 1, who);
        const { counters = {} } = known(psx);
        const held = Object.entries(counters).filter(([id]) => id.endsWith(`_${who}_weapon`)).map(([, number]) => FF8_WEAPONS[number]);
        expect(held).toEqual([weapon]);
    });
    it('is none where the record holds a weapon of somebody else’s, or hers whose hands are bare', () => {
        const psx = seedFf8Console();
        psx.write(recordAt(3) + FF8_SAVE.people.weapon, 1, 0);
        expect(known(psx).counters).toMatchObject({ p0_3_level: expect.any(Number) });
        expect(known(psx).counters).not.toHaveProperty('p0_3_weapon');
        expect(ff8WeaponHeld({ who: 7, recorded: 29 })).toBeUndefined();
    });
    it('has the most HP only where the game worked it out for that very person', () => {
        const psx = seedFf8Console();
        expect(known(psx).counters).toMatchObject({ p0_3_hp: 303, p0_3_maxHp: 903, p1_0_maxHp: 900 });
        psx.write(FF8_RAM.partyNow + FF8_PARTY_NOW.who, 1, 1);
        /* less than they have now is an old number */
        psx.write(FF8_RAM.partyNow + FF8_PARTY_NOW.stride + FF8_PARTY_NOW.maxHp, 2, 299);
        const { counters } = known(psx);
        for (const id of ['p0_3_maxHp', 'p1_0_maxHp']) expect(counters).not.toHaveProperty(id);
    });
});

describe('FF8-36: a fight as it goes', () => {
    it('has the party’s HP from the fight, and each enemy there with its own', () => {
        const { counters } = known(seedFf8Console(FF8_PROGRAM.battle));
        expect(counters).toMatchObject({
            p0_3_hp: 211, p0_3_maxHp: 911, p1_0_hp: 212, p1_0_maxHp: 912,
            enemiesLeft: 1, enemy1Who: 28, enemy1Hp: 40, enemy1MaxHp: 77, enemy1Level: 9, enemy2Who: 4, enemy2Hp: 0,
        });
        for (const id of ['enemy3Hp', 'enemy4Hp']) expect(counters).not.toHaveProperty(id);
        /* the prizes are being counted: nobody is there any more */
        expect(Object.keys(known(seedFf8Console(FF8_PROGRAM.battleWon)).counters ?? {}).filter(id => id.startsWith('enem'))).toEqual([]);
    });
    it('gives no name to a number that is nobody, and nobody at all while a place is being set up', () => {
        const psx = seedFf8Console(FF8_PROGRAM.battle);
        putFighter(psx, { slot: 3, hp: 40, maxHp: 77, kind: 82 });
        expect(known(psx).counters).toMatchObject({ enemiesLeft: 1, enemy1Hp: 40 });
        expect(known(psx).counters).not.toHaveProperty('enemy1Who');
    });
    it('names an enemy as the game’s own Scan does', () => {
        /* the bytes of a fight on disc 2, whose Scan page said: Gayla, LEVEL 36, HP 3016/3016 */
        const psx = seedFf8Console(FF8_PROGRAM.battle);
        const at = FF8_RAM.fighters + FF8_FIGHTER.firstEnemy * FF8_FIGHTER.stride;
        for (const [offset, size, value] of [[FF8_FIGHTER.hp, 4, 3016], [FF8_FIGHTER.maxHp, 4, 3016], [FF8_FIGHTER.kind, 1, 49], [FF8_FIGHTER.level, 1, 36]] as const) psx.write(at + offset, size, value);
        const { counters } = known(psx);
        expect(counters).toMatchObject({ enemy1Hp: 3016, enemy1MaxHp: 3016, enemy1Level: 36 });
        expect(FF8_ENEMY_NAMES[counters?.enemy1Who ?? 0]).toBe('Gayla');
    });
    /* the first second of a fight on the game had three enemies, one with 218,897,962 HP */
    it.each([
        ['more HP than its most', { slot: 4, hp: 99, maxHp: 88, kind: 4 }],
        ['no level anybody has', { slot: 4, hp: 218_897_962, maxHp: 218_897_963, kind: 4, level: 101 }],
        ['somebody else in the party’s place', { slot: 0, hp: 40, maxHp: 77, kind: 9 }],
    ])('has nobody in a fight that isn’t set up: %s', (_, odd) => {
        const psx = seedFf8Console(FF8_PROGRAM.battle);
        const inFight = () => Object.keys(known(psx).counters ?? {}).filter(id => /^enem|_hp$/.test(id));
        expect(inFight()).not.toEqual([]);
        putFighter(psx, odd);
        expect(inFight()).toEqual([]);
    });
    it('has nobody while the party isn’t there yet', () => {
        const psx = seedFf8Console(FF8_PROGRAM.battle);
        for (const slot of [0, 1, 2]) putFighter(psx, { slot, hp: 1, maxHp: 1, kind: 0, isThere: false });
        expect(Object.keys(known(psx).counters ?? {}).filter(id => /^enem|_hp$/.test(id))).toEqual([]);
    });
    it.each([['a place', FF8_PROGRAM.field], ['the World Map', FF8_PROGRAM.world]])('draws who is left round where the player stood in %s, and nobody where that wasn’t seen', (_, from) => {
        const psx = seedFf8Console(from);
        const session = ff8SourceFor(FF8_BUILDS, FF8_ALL_GROUPS).createSession(psx.memory);
        const before = session?.poll()?.position;
        guardNotNull(before, 'nobody stood there');
        psx.write(FF8_RAM.program, 2, FF8_PROGRAM.battle);
        psx.write(FF8_RAM.previousProgram, 2, from);
        putFighter(psx, { slot: 0, hp: 211, maxHp: 911, kind: 3 });
        putFighter(psx, { slot: 3, hp: 40, maxHp: 77, kind: 61 });
        const state = session?.poll();
        expect(state?.position).toEqual(before);
        expect(state?.enemies).toMatchObject([{ id: 'enemy_3', label: 'Ifrit', notes: 'ifrit', boss: true, health: { left: 40, full: 77 } }]);
        /* a fight in another place, or one Mabel came to in the middle */
        psx.write(FF8_RAM.field, 2, 233);
        expect(session?.poll()).toMatchObject({ position: null });
        expect(ff8SourceFor(FF8_BUILDS, FF8_ALL_GROUPS).createSession(psx.memory)?.poll()).not.toHaveProperty('enemies');
    });
});

describe('FF8-03: a read that fails gives no state at all', () => {
    it.each([['a field', FF8_PROGRAM.field, 10], ['the World Map', FF8_PROGRAM.world, 10], ['a fight', FF8_PROGRAM.battle, 9]])('in %s, whichever it is', (_, program, count) => {
        const { memory } = seedFf8Console(program);
        const { reads, survivors } = readsThatDontAbort(memory, m => readFf8Raw(m));
        expect(reads).toHaveLength(count);
        expect(reads).toEqual(expect.arrayContaining([FF8_RAM.frames, FF8_RAM.program, FF8_RAM.previousProgram, FF8_RAM.field, FF8_RAM.save, FF8_RAM.discInDrive, FF8_RAM.part]));
        expect(survivors).toEqual([]);
    });
});
