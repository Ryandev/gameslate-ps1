import { BOF4_KINDS_SET } from './foe-notes.js';
import { evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { BOF4_BUILD, BOF4_FIGHTER, BOF4_MODE, BOF4_NOBODY, BOF4_RAM, BOF4_RECORD, BOF4_SAVE, BOF4_WALKER } from './addresses.js';
import { PARTY, seedBof4Console, seedBof4Fight } from './console.fixtures.js';
import { BOF4_ALL_GROUPS, BOF4_TRACKED, type Bof4EvidenceGroup } from './evidence.js';
import { BOF4_SHAPES_SET } from './masters.js';
import { BOF4_HAD_SET } from './thing-list.js';
import { BOF4_KNOWN_SET } from './skill-list.js';
import { bof4IdOf, bof4Room, BOF4_ELSEWHERE_ID, BOF4_WORLD } from './places.js';
import { readBof4Raw } from './raw.js';
import { BOF4_MARKS_SET } from './marks.js';
import { BOF4_CHESTS_SET, BOF4_FINDS_SET } from './treasure.js';
import { bof4Source, bof4SourceFor, bof4State } from './source.js';

type Console = ReturnType<typeof seedBof4Console>;
const stateOf = ({ memory }: Pick<Console, 'memory'>, tracked: ReadonlySet<Bof4EvidenceGroup> = BOF4_ALL_GROUPS) => {
    const raw = readBof4Raw(memory);
    return raw && bof4State(raw, 1, tracked);
};
const without = (group: Bof4EvidenceGroup): Set<Bof4EvidenceGroup> => new Set([...BOF4_ALL_GROUPS].filter(g => g !== group));

describe('BOF4-07: nothing is shown live until a run has shown it', () => {
    it('gives what the runs have shown, nothing without the place, and knows the one release', () => {
        const { memory } = seedBof4Console();
        expect([...BOF4_TRACKED]).toEqual(['place', 'position', 'party', 'gear', 'next', 'zenny', 'playtime', 'items', 'had', 'magic', 'marks', 'treasure', 'masters', 'kinds', 'foes', 'shapes']);
        expect(stateOf(seedBof4Console(), BOF4_TRACKED)?.flagSets).toHaveProperty(BOF4_CHESTS_SET);
        expect(bof4SourceFor(without('place')).createSession(memory)?.poll()).toBeNull();
        expect(bof4Source.createSession(memory)?.poll()).toMatchObject({ locationId: 'sarai' });
        expect([...bof4Source.supportedBuildIds.keys()]).toEqual([BOF4_BUILD]);
    });

    it.each<[Bof4EvidenceGroup, string]>([['zenny', 'zenny'], ['playtime', 'playtimeMs'], ['party', 'member1_hp'], ['gear', 'member1_level'], ['next', 'member1_toNext'], ['items', 'item_5'], ['had', 'thingsHad'], ['magic', 'magicKnown'], ['masters', 'feat_hits'], ['masters', 'gave_1'], ['shapes', 'shapes']])('leaves %s out while no run has shown it', (group, counter) => {
        expect(stateOf(seedBof4Console())?.counters?.[counter]).toBeTypeOf('number');
        const state = stateOf(seedBof4Console(), without(group));
        expect(state).not.toBeNull();
        expect(state?.counters?.[counter]).toBeUndefined();
    });

    it('leaves out the spot and the marks the same way', () => {
        expect(stateOf(seedBof4Console(), without('position'))).toMatchObject({ locationId: 'sarai', position: null });
        const state = stateOf(seedBof4Console(), without('marks'));
        expect(state).not.toBeNull();
        expect(Object.keys(state?.flagSets ?? {})).toEqual([BOF4_CHESTS_SET, BOF4_FINDS_SET, BOF4_HAD_SET, BOF4_KNOWN_SET, BOF4_KINDS_SET]);
        expect(Object.keys(stateOf(seedBof4Console(), without('treasure'))?.flagSets ?? {})).toEqual([BOF4_MARKS_SET, BOF4_HAD_SET, BOF4_KNOWN_SET, BOF4_KINDS_SET]);
        expect(Object.keys(stateOf(seedBof4Console(), without('kinds'))?.flagSets ?? {})).toEqual([BOF4_MARKS_SET, BOF4_CHESTS_SET, BOF4_FINDS_SET, BOF4_HAD_SET, BOF4_KNOWN_SET]);
        expect(Object.keys(stateOf(seedBof4Console(), without('had'))?.flagSets ?? {})).toEqual([BOF4_MARKS_SET, BOF4_CHESTS_SET, BOF4_FINDS_SET, BOF4_KNOWN_SET, BOF4_KINDS_SET]);
        expect(stateOf(seedBof4Console(), new Set(['place']))).not.toHaveProperty('flagSets');
    });
});

describe('BOF4-08: what is read, and from where', () => {
    it('reads the place, who leads, where they stand and on which floor, and which way they look', () => {
        expect(stateOf(seedBof4Console())).toMatchObject({
            phase: 'in_stage', locationId: 'sarai', flags: { inBattle: false },
            position: { x: 11.75, y: 3, z: 21.5, headingDeg: 135, roomId: bof4Room(0x1000, 3) },
        });
    });

    it('BOF4-23: ticks each shape by its own mark, grown or not, and names none that comes later before then', () => {
        const state = stateOf(seedBof4Console());
        const shown = (BOF4_SHAPES_SET.entries ?? []).map(({ name, collectedBy, revealWhen }) => [name, ...[collectedBy, revealWhen].map(when => state && when && evaluate(when, state) === 'met')]);
        expect(shown).toEqual([['Aura', false, false], ['Kaiser', false, false], ['Wyvern, once grown Weyr', true, true], ['Myrmidon, once grown Knight', false, false], ['Behemoth, once grown Mammoth', false, false], ['Mutant, once grown Punk', true, true]]);
    });

    it.each([['there is no level after it', 99, 7001], ['more is had than it would take', 11, 9_999_999]])('says nothing of the next level where %s', (_, level, experience) => {
        const psx = seedBof4Console();
        const record = BOF4_RAM.save + BOF4_SAVE.recordBytes;
        psx.write(record + BOF4_RECORD.level, 2, level);
        psx.writeU32(record + BOF4_RECORD.experience, experience);
        const { counters } = stateOf(psx) ?? {};
        expect(counters).toMatchObject({ member1_level: level, member2_toNext: 1910 });
        expect(counters).not.toHaveProperty('member1_toNext');
    });

    it('reads the party in its order, the zenny, the time, what is held and the marks', () => {
        const state = stateOf(seedBof4Console());
        expect(state?.counters).toEqual({
            zenny: 123_456, playtimeMs: 205 * 60_000,
            member1_who: 1, member1_level: 11, member1_toNext: 2755, member1_hp: 301, member1_maxHp: 401, member1_ap: 51, member1_maxAp: 61, member1_weapon: 71, member1_armor: 81, member1_other: 91,
            member2_who: 0, member2_level: 10, member2_toNext: 1910, member2_hp: 300, member2_maxHp: 400, member2_ap: 50, member2_maxAp: 60, member2_weapon: 70, member2_armor: 80, member2_other: 90,
            member3_who: 4, member3_level: 14, member3_toNext: 5326, member3_hp: 304, member3_maxHp: 404, member3_ap: 54, member3_maxAp: 64, member3_weapon: 74, member3_armor: 84, member3_other: 94,
            item_5: 2, weapon_9: 1, other_6: 4, key_3: 1,
            feat_hits: 17, feat_hours: 3, feat_kinds: 3, feat_faeries: 2, feat_fishing: 341, feat_bag: 3, feat_combo: 70_001, feat_blow: 5002, feat_level: 10, feat_fights: 298,
            gave_1: 2, gave_2: 0, gave_3: 0, gave_4: 0, gave_5: 0, gave_6: 0, gave_7: 0, gave_8: 0, gave_9: 0, gave_10: 0, gave_11: 4,
            shapes: 2,
            /* three the game has marked, two more that are held, one in the other party's bag, and three weapons that are worn: the other numbers worn here have no name */
            thingsHad: 9, magicKnown: 6,
        });
        expect(state?.flags).toEqual({ inBattle: false, next_step_wreck: true, shape_1: false, shape_2: false, shape_3: true, shape_4: false, shape_5: false, shape_6: true });
        expect(state?.inventory).toEqual(['item_5', 'weapon_9', 'other_6', 'key_3']);
        expect(state?.flagSets?.[BOF4_MARKS_SET]?.[9]).toBe(0x20);
        expect(state?.flagSets?.[BOF4_CHESTS_SET]).toEqual([...Array<number>(21).fill(0), 8]);
        expect(state?.flagSets?.[BOF4_FINDS_SET]).toEqual([0, 0, 0, 0, 0, 2]);
        expect(readBof4Raw(seedBof4Console().memory)).toHaveProperty('had', [0x25, ...Array<number>(62).fill(0), 0x80].map((byte, i) => (i === 16 ? 2 : byte)));
        expect(readBof4Raw(seedBof4Console().memory)).toMatchObject({ party: [{ experience: 7001 }, {}, {}] });
    });

    it('BOF4-12: says a scene and a battle apart, stays as it is with the menu open, and has no spot while a map is on its way or isn’t on the Map', () => {
        expect(stateOf(seedBof4Console(BOF4_MODE.event))?.phase).toBe('cutscene');
        /* a run showed 3 with the menu open; until then nothing at all was given */
        expect(stateOf(seedBof4Console(3))).toMatchObject({ phase: 'in_stage', locationId: 'sarai', position: { x: 11.75 } });
        expect(stateOf(seedBof4Console(BOF4_MODE.battle))?.flags.inBattle).toBe(true);
        const changing = seedBof4Console();
        changing.write(BOF4_RAM.map, 2, 0x201);
        expect(stateOf(changing)).toMatchObject({ locationId: 'sarai', position: null });
        const elsewhere = seedBof4Console();
        for (const [map, locationId] of [[0x805, BOF4_WORLD.id], [bof4IdOf('M019'), BOF4_ELSEWHERE_ID]] as const) {
            for (const at of [BOF4_RAM.map, BOF4_RAM.loaded]) elsewhere.write(at, 2, map);
            expect(stateOf(elsewhere)).toMatchObject({ locationId, position: null });
        }
        const lost = seedBof4Console();
        lost.write(BOF4_RAM.walkers + BOF4_WALKER.bytes + BOF4_WALKER.facing, 1, 8);
        expect(stateOf(lost)).toMatchObject({ locationId: 'sarai', position: null });
    });

    it('BOF4-13: gives the HP and AP of the fight while it goes on, a fallen one’s too, and the records’ before and after', () => {
        const [fight, records] = [stateOf(seedBof4Fight())?.counters, stateOf(seedBof4Fight({ goesOn: false }))?.counters];
        expect(fight).toMatchObject({ member1_who: 1, member1_hp: 201, member1_maxHp: 411, member1_ap: 31, member1_maxAp: 66, member2_who: 0, member2_hp: 0, member2_maxHp: 410, member3_who: 4, member3_hp: 204, member1_level: 11, member1_weapon: 71 });
        expect(records).toMatchObject({ member1_hp: 301, member1_maxHp: 401, member1_ap: 51, member1_maxAp: 61, member2_hp: 300, member3_hp: 304 });
        const field = seedBof4Fight();
        field.write(BOF4_RAM.mode, 2, BOF4_MODE.field);
        expect(stateOf(field)?.counters).toMatchObject({ member1_hp: 301 });
    });

    it('BOF4-27: has those still up in a fight round the player, by name, with their health and the card of their kind', () => {
        const state = stateOf(seedBof4Fight());
        const { position, enemies = [] } = state ?? {};
        expect(enemies).toMatchObject([
            { id: 'foe_0', label: 'Moth', notes: 'moth-68', health: { left: 41, full: 61 } },
            { id: 'foe_2', label: 'Molehill', notes: 'molehill-80000', health: { left: 70_000, full: 80_000 } },
            { id: 'foe_4', label: 'Enemy' },
        ]);
        expect(enemies[2]).not.toHaveProperty('health');
        for (const { x = NaN, y, z = NaN, roomId } of enemies) {
            expect(Math.hypot(x - (position?.x ?? 0), z - (position?.z ?? 0))).toBeCloseTo(2);
            expect([y, roomId]).toEqual([position?.y, position?.roomId]);
        }
        expect(new Set(enemies.map(e => `${e.x} ${e.z}`)).size).toBe(3);
    });

    it('BOF4-27: has nobody there once none of the party fights, whatever is left of the others', () => {
        expect(stateOf(seedBof4Fight({ goesOn: false }))?.enemies).toEqual([]);
        const field = seedBof4Fight();
        field.write(BOF4_RAM.mode, 2, BOF4_MODE.field);
        expect(stateOf(field)).not.toHaveProperty('enemies');
        expect(stateOf(seedBof4Fight(), without('foes'))).not.toHaveProperty('enemies');
        /* where the player has no spot nobody else has one */
        const lost = seedBof4Fight();
        lost.write(BOF4_RAM.map, 2, 0x805);
        expect(stateOf(lost)).toMatchObject({ position: null, enemies: [] });
    });

    it('BOF4-12: has no spot while nobody’s place is filled in, and has the corner of a map', () => {
        const LEADER = BOF4_RAM.walkers + BOF4_WALKER.bytes;
        const psx = seedBof4Console();
        psx.write(LEADER + BOF4_WALKER.x, 4, 0);
        expect(stateOf(psx)?.position).toMatchObject({ x: 0.5, z: 21.5 });
        psx.write(LEADER + BOF4_WALKER.z, 4, 0);
        expect(stateOf(psx)?.position).toMatchObject({ x: 0.5, z: 0.5 });
        for (let at = 0; at < BOF4_WALKER.bytes; at++) psx.write(LEADER + at, 1, 0);
        expect(stateOf(psx)).toMatchObject({ locationId: 'sarai', position: null });
    });

    it('BOF4-13: stays where the fight was while its winnings are shown', () => {
        const winnings = seedBof4Fight();
        winnings.write(BOF4_RAM.map, 2, 0xffff);
        expect(stateOf(winnings)).toMatchObject({ locationId: 'sarai', flags: { inBattle: true }, position: { x: 11.75, z: 21.5, roomId: bof4Room(0x1000, 3) } });
    });

    it.each<[string, (psx: Console) => void]>([
        ['a mode nobody knows', psx => psx.write(BOF4_RAM.mode, 2, 9)],
        ['loading', psx => psx.write(BOF4_RAM.mode, 2, BOF4_MODE.loading)],
        ['an empty party', psx => [0, 1, 2].forEach(i => psx.write(BOF4_RAM.save + BOF4_SAVE.party + i, 1, BOF4_NOBODY))],
        ['the same one twice', psx => psx.write(BOF4_RAM.save + BOF4_SAVE.party + 1, 1, 1)],
        ['somebody there is no record of', psx => psx.write(BOF4_RAM.save + BOF4_SAVE.party, 1, 7)],
    ])('reads nothing from %s', (_, change) => {
        const psx = seedBof4Console();
        expect(stateOf(psx)).not.toBeNull();
        change(psx);
        expect(stateOf(psx)).toBeNull();
    });

    it('BOF4-08: says it is the title, and nothing of the last game, while none is played', () => {
        expect(stateOf(seedBof4Console(BOF4_MODE.title))).toEqual({ phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: 'menus', position: null, inventory: [], objectives: {}, flags: {} });
    });

    it.each([[0, 7], [6, 8]])('BOF4-13: gives %i the HP and AP of the dragon they have changed into', (who, dragon) => {
        const psx = seedBof4Fight();
        const [HERO_SLOT, HP, AP] = [PARTY.indexOf(0), 1813, 79];
        psx.write(BOF4_RAM.save + BOF4_SAVE.party + HERO_SLOT, 1, who);
        const record = BOF4_RAM.fighters + HERO_SLOT * BOF4_FIGHTER.bytes + BOF4_FIGHTER.record;
        psx.write(record + BOF4_FIGHTER.who, 1, dragon);
        for (const [at, value] of [[BOF4_RECORD.hp, HP], [BOF4_RECORD.maxHp, HP + 4], [BOF4_RECORD.ap, AP]] as const) psx.writeU32(record + at, value);
        const raw = readBof4Raw(psx.memory);
        expect(raw).toMatchObject({ party: { [HERO_SLOT]: { who, hp: HP, maxHp: HP + 4, ap: AP } } });
    });

    it.each([0x21e, 0x101a, 0x102e])('BOF4-08: in the tent of map %i all who camp are the party, where the leader alone walks about', map => {
        const psx = seedBof4Console();
        [PARTY[0], 5, 3].forEach((who, slot) => psx.write(BOF4_RAM.save + BOF4_SAVE.camping + slot, 1, who));
        [3, 4, 5].forEach(slot => psx.write(BOF4_RAM.save + BOF4_SAVE.camping + slot, 1, BOF4_NOBODY));
        const who = (): readonly number[] => {
            const raw = readBof4Raw(psx.memory);
            return raw === null || raw === 'title' ? [] : raw.party.map(p => p.who);
        };
        expect(who()).toEqual([...PARTY]);
        psx.write(BOF4_RAM.map, 2, map);
        expect(who()).toEqual([PARTY[0], 5, 3]);
    });

    it('gives nothing when any one read fails', () => {
        const { reads, survivors } = readsThatDontAbort(seedBof4Console().memory, readBof4Raw);
        expect(reads).toEqual(expect.arrayContaining([BOF4_RAM.mode, BOF4_RAM.frames, BOF4_RAM.map, BOF4_RAM.loaded, BOF4_RAM.walkers, BOF4_RAM.leader, BOF4_RAM.save, BOF4_RAM.levels]));
        expect(survivors).toEqual([]);
        const fight = readsThatDontAbort(seedBof4Fight().memory, readBof4Raw);
        expect(fight.reads).toEqual(expect.arrayContaining([BOF4_RAM.fighters, BOF4_RAM.foes]));
        expect(fight.survivors).toEqual([]);
    });
});
