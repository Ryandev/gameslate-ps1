import fs from 'node:fs';
import { GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readsThatDontAbort } from '../fake-psx.js';
import plugin from '../live.js';
import { FF7_ALL_BANKS, FF7_BATTLE, FF7_BUILDS, FF7_CHARACTER, FF7_ENEMY_SKILL, FF7_ENTITY, FF7_FIELD_STATE, FF7_FIGHTER, FF7_GAME_ID, FF7_GROUND, FF7_MARKS, FF7_RAM, FF7_SAVE } from './addresses.js';
import { clearPlayer, LEADER_HP, PLAYER, WORLD_ACTOR, seedFf7Battle, seedFf7Console, writeKind } from './console.fixtures.js';
import { FF7_ENEMY_NAMES } from './enemy-names.js';
import { FF7_LEARNED_SET } from './places.js';
import { FF7_ALL_GROUPS, FF7_EVIDENCE_GROUPS, FF7_TRACKED, type Ff7EvidenceGroup } from './evidence.js';
import { readFf7Raw } from './raw.js';
import { ff7Phase, ff7Source, ff7SourceFor, ff7State } from './source.js';
import { readFf7Name } from './text.js';

type Console = ReturnType<typeof seedFf7Console>;

const stateOf = (psx: Console, tracked: ReadonlySet<Ff7EvidenceGroup> = FF7_ALL_GROUPS) => {
    const raw = readFf7Raw(psx.memory);
    const state = raw && ff7State(raw, 1, tracked);
    if (state) GameStateSchema.parse(state);
    return state;
};
/** The state, which must be there: a row on a field of a null state would pass for the wrong reason. */
const wholeState = (psx: Console, tracked?: ReadonlySet<Ff7EvidenceGroup>) => {
    const state = stateOf(psx, tracked);
    if (!state) throw new Error('no state');
    return state;
};
const without = (group: Ff7EvidenceGroup) => new Set(FF7_EVIDENCE_GROUPS.filter(g => g !== group));

describe('Final Fantasy VII: refusing to attach', () => {
    const manifest = fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8');
    const shipped = {
        manifest: manifest.includes(`"${FF7_GAME_ID}"`),
        source: plugin.sources.some(s => s.gameId === FF7_GAME_ID),
        pack: plugin.packs.some(p => p.id === FF7_GAME_ID),
    };

    it('FF7-01: supports no build, and is not in the plugin, until a disc has been read; and is once one has', () => {
        const pinned = FF7_BUILDS.length > 0;
        expect([...ff7Source.supportedBuildIds.keys()]).toEqual(FF7_BUILDS.map(b => b.id));
        expect(shipped).toEqual({ manifest: pinned, source: pinned, pack: pinned });
    });

    it('FF7-01: names a build by a disc that was read: its serial, its program and its sha1', () => {
        for (const build of FF7_BUILDS) {
            expect(build.id).toMatch(/^SCUS-9416[345]\.[0-9a-f]{8}$/);
            expect(build.sha1s.length).toBeGreaterThan(0);
            for (const sha1 of build.sha1s) expect(sha1).toMatch(/^[0-9a-f]{40}$/);
        }
        const made = ff7SourceFor([{ id: 'SCUS-94163.00000000', disc: 1, sha1s: ['0'.repeat(40)] }]);
        expect([...made.supportedBuildIds.keys()]).toEqual(['SCUS-94163.00000000']);
    });

    it('FF7-01: takes the published copies of Discs 1 and 3 beside ours, the same ones in the manifest as here', () => {
        const Pins = z.object({ games: z.array(z.object({ id: z.string(), builds: z.array(z.object({ id: z.string(), sha1: z.string().optional(), sha1s: z.array(z.string()).optional() })) })) });
        const game = Pins.parse(JSON.parse(manifest)).games.find(g => g.id === FF7_GAME_ID);
        const pinned = game?.builds.map(b => [b.id, b.sha1s ?? [b.sha1]]);
        expect(pinned).toEqual(FF7_BUILDS.map(b => [b.id, b.sha1s]));
        expect(FF7_BUILDS.map(b => b.sha1s.length)).toEqual([2, 1, 2]);
    });

    it('FF7-02: ships no value that no run has shown', () => {
        const field = stateOf(seedFf7Console(), FF7_TRACKED);
        expect(field).toMatchObject({ locationId: 'field-123', position: { x: -40 }, counters: { level: 10, gil: 4321, disc: 1, storyProgress: 341, materiaHeld: 2 }, flags: { bagRead: true } });
        expect(field?.flags).not.toHaveProperty('gameOver');
        const fight = stateOf(seedFf7Battle(), FF7_TRACKED);
        expect(fight).toMatchObject({ flags: { inBattle: true }, counters: { level: 10, leader0_hp: LEADER_HP.battle, enemiesLeft: 1, enemy1Hp: 90 } });
        const title = seedFf7Console();
        title.write(FF7_RAM.save + FF7_SAVE.disc, 1, 0);
        expect(wholeState(title)).toMatchObject({ phase: 'title', locationId: 'menus', position: null });
        expect(stateOf(title, without('place'))).toBeNull();
    });
});

describe('Final Fantasy VII: a sample', () => {
    it.each([
        ['a field', () => seedFf7Console(1), 7],
        ['the World Map', () => seedFf7Console(3), 10],
        ['a battle', () => seedFf7Battle(), 9],
        ['a battle met on the World Map', () => seedFf7Battle(3), 8],
        ['a menu', () => seedFf7Console(5), 6],
    ])('FF7-03: a failed read gives no state at all: %s', (_, seed, count) => {
        const { reads, survivors } = readsThatDontAbort(seed().memory, memory => {
            const raw = readFf7Raw(memory);
            return raw && ff7State(raw, 1, FF7_ALL_GROUPS);
        });
        expect(reads).toHaveLength(count);
        expect(survivors).toEqual([]);
    });

    it('gives none when the game moved on while it was taken', () => {
        const psx = seedFf7Console();
        let frame = 0;
        const moving = {
            ...psx.memory,
            read: (address: bigint, n: number) => {
                if (Number(address) === FF7_RAM.frameTick) psx.writeU32(FF7_RAM.frameTick, frame++);
                return psx.memory.read(address, n);
            },
        };
        expect(readFf7Raw(moving)).toBeNull();
        expect(readFf7Raw(psx.memory)).not.toBeNull();
    });
});

describe('Final Fantasy VII: what is going on', () => {
    it.each([
        ['no game loaded', { disc: 0, mode: 1, asked: 0 }, 'title'],
        ['walking', { disc: 1, mode: 1, asked: 0 }, 'in_stage'],
        ['another field asked for', { disc: 1, mode: 1, asked: 1 }, 'loading'],
        ['a movie loading', { disc: 1, mode: 1, asked: 3 }, 'cutscene'],
        ['a movie', { disc: 1, mode: 1, asked: 4 }, 'cutscene'],
        ['the ending', { disc: 1, mode: 1, asked: 5 }, 'cutscene'],
        ['back to the title', { disc: 1, mode: 1, asked: 10 }, 'title'],
        ['Game Over', { disc: 1, mode: 1, asked: 26 }, 'cutscene'],
        ['a battle, whatever the field asked for before it', { disc: 1, mode: 2, asked: 1 }, 'in_stage'],
        ['the World Map', { disc: 2, mode: 3, asked: 0 }, 'in_stage'],
        ['the menu', { disc: 1, mode: 5, asked: 9 }, 'paused'],
        ['the first minigame', { disc: 1, mode: 6, asked: 12 }, 'in_stage'],
        ['the last minigame', { disc: 1, mode: 14, asked: 12 }, 'in_stage'],
        ['change the disc', { disc: 2, mode: 12, asked: 13 }, 'loading'],
        ['a field’s own menu order', { disc: 1, mode: 13, asked: 15 }, 'paused'],
        ['loading sounds', { disc: 3, mode: 16, asked: 25 }, 'loading'],
        ['no program yet', { disc: 1, mode: 0, asked: 0 }, 'loading'],
        ['a program the game has not got', { disc: 1, mode: 15, asked: 0 }, null],
        ['rubbish', { disc: 1, mode: -3, asked: 0 }, null],
    ])('%s', (_, raw, phase) => {
        expect(ff7Phase(raw)).toBe(phase);
    });

    it('says Game Over only when the field asks for it', () => {
        const psx = seedFf7Console();
        expect(wholeState(psx).flags.gameOver).toBe(false);
        psx.write(FF7_RAM.fieldState + FF7_FIELD_STATE.asked, 1, 26);
        expect(wholeState(psx).flags.gameOver).toBe(true);
        expect(wholeState(psx, without('gameOver')).flags).not.toHaveProperty('gameOver');
    });

    it('knows a battle met on the World Map from one in a field, whose number is still the old one', () => {
        expect(wholeState(seedFf7Battle(1))).toMatchObject({ locationId: 'field-123', flags: { inBattle: true, onWorldMap: false } });
        const fight = seedFf7Battle(3);
        /* the ground a fight was met on is the save's: another program lies over the World Map's own words */
        fight.write(FF7_RAM.save + FF7_SAVE.ground, 1, FF7_GROUND.overworld);
        fight.writeU32(FF7_RAM.worldGround, FF7_GROUND.seabed);
        expect(wholeState(fight)).toMatchObject({ locationId: 'world-map', flags: { inBattle: true, onWorldMap: true } });
        expect(wholeState(seedFf7Battle(3))).toMatchObject({ locationId: 'world-snowfield', flags: { inBattle: true, onWorldMap: true } });
        /* the menu keeps the field it was opened over */
        expect(wholeState(seedFf7Console(5))).toMatchObject({ locationId: 'field-123', flags: { inBattle: false, onWorldMap: false } });
    });
});

describe('Final Fantasy VII: where the player is', () => {
    it('takes the one the player moves out of the field’s people, height up', () => {
        expect(wholeState(seedFf7Console()).position).toEqual({ x: -40, y: 17, z: 250.5, headingDeg: 90, roomId: 123 });
        expect(wholeState(seedFf7Console(), without('position')).position).toBeNull();
    });

    it.each([
        ['nobody to move', -1, 4],
        ['past the people there are', 4, 4],
        ['past what the game has room for', 31, 40],
    ])('places nobody in a field with %s', (_, index, count) => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.fieldState + FF7_FIELD_STATE.playerIndex, 2, index);
        psx.write(FF7_RAM.fieldState + FF7_FIELD_STATE.entityCount, 2, count);
        expect(wholeState(psx).position).toBeNull();
    });

    it('follows the World Map’s own pointer, height up', () => {
        expect(wholeState(seedFf7Console(3)).position).toEqual({ x: 150_000, y: 300, z: -90_000, headingDeg: 90 });
        expect(wholeState(seedFf7Console(3), without('worldMap')).position).toBeNull();
    });

    it.each([
        ['under the sea', FF7_GROUND.seabed, 1, 'world-seabed'],
        ['in the snowfield', FF7_GROUND.snowfield, 2, 'world-snowfield'],
        ['while the game takes one ground away for another', FF7_GROUND.overworld, 6, 'world-map'],
        ['on a ground we don’t know', 1, 1, 'world-map'],
    ])('FF7-10: puts nobody on the overworld %s', (_, ground, stage, locationId) => {
        const psx = seedFf7Console(3);
        psx.writeU32(FF7_RAM.worldGround, ground);
        psx.writeU32(FF7_RAM.worldStage, stage);
        expect(wholeState(psx)).toMatchObject({ locationId, position: null, flags: { onWorldMap: true } });
    });

    it.each([
        ['cleared', 0],
        ['outside memory', 0x801fff80],
        ['uneven', WORLD_ACTOR + 1],
    ])('places nobody on the World Map while the pointer is %s', (_, pointer) => {
        const psx = seedFf7Console(3);
        psx.writeU32(FF7_RAM.worldPlayerPointer, pointer);
        expect(wholeState(psx).position).toBeNull();
    });

    it('places nobody while a place loads, before the game has put them down', () => {
        const psx = seedFf7Console();
        const { player } = readFf7Raw(psx.memory) ?? {};
        expect(player).toBeTruthy();
        clearPlayer(psx);
        expect(readFf7Raw(psx.memory)?.player).toMatchObject({ x: 0, y: 0, height: 0 });
        expect(wholeState(psx)).toMatchObject({ locationId: 'field-123', position: null });
    });

    it('places nobody in a menu', () => {
        expect(wholeState(seedFf7Console(5)).position).toBeNull();
    });

    it('FF7-25: keeps the player where a fight began: in the field, or where the World Map was left', () => {
        expect(wholeState(seedFf7Battle()).position).toEqual({ x: -40, y: 17, z: 250.5, headingDeg: 90, roomId: 123 });
        const met = seedFf7Battle(3);
        met.write(FF7_RAM.save + FF7_SAVE.ground, 1, FF7_GROUND.overworld);
        expect(wholeState(met)).toMatchObject({ locationId: 'world-map', position: { x: 160_000, z: -80_000, headingDeg: 90 } });
    });

    it('FF7-25: knows the player left west of the middle by the note the game cuts short, not rounds down', () => {
        const psx = seedFf7Battle();
        psx.write(FF7_RAM.fieldEntities + PLAYER * FF7_ENTITY.bytes + FF7_ENTITY.x, 4, -40.75 * FF7_ENTITY.fraction);
        expect(wholeState(psx).position).toMatchObject({ x: -40.75, z: 250.5 });
    });

    it('FF7-25: places nobody in a fight on a ground with no map, or when the field’s people aren’t those left there', () => {
        expect(wholeState(seedFf7Battle(3))).toMatchObject({ locationId: 'world-snowfield', position: null, enemies: [] });
        const psx = seedFf7Battle();
        psx.write(FF7_RAM.fieldState + FF7_FIELD_STATE.leftX, 2, -41);
        writeKind(psx, 0, 'Vice', 24);
        expect(wholeState(psx)).toMatchObject({ position: null, enemies: [], counters: { enemy1Hp: 90 } });
    });
});

describe('Final Fantasy VII: the party', () => {
    it('reads each of the party from the record that holds their id, and leaves an empty slot out', () => {
        const { counters } = wholeState(seedFf7Console());
        expect(counters).toMatchObject({
            who: 0, level: 10, expToNext: 800,
            person0_level: 10, person0_limit: 100, person0_expToNext: 800, leader0_hp: LEADER_HP.save, leader0_maxHp: 400, leader0_mp: 50, leader0_maxMp: 60,
            member2Who: 4, person4_level: 14, person4_limit: 104, person4_hp: 318, person4_maxHp: 404, person4_mp: 54, person4_maxMp: 64, person4_expToNext: 804,
        });
        /* nobody else, the leader's HP as a bar only, and no other's as one */
        expect(Object.keys(counters ?? {}).filter(k => /^(member3|person[^04]|person0_(hp|mp)|leader[^0])/.test(k))).toEqual([]);
    });

    it('finds one of the story’s guests, who borrows another’s record', () => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.save + FF7_SAVE.characters + 6 * FF7_SAVE.characterBytes + FF7_CHARACTER.id, 1, 9);
        psx.write(FF7_RAM.save + FF7_SAVE.party, 1, 9);
        expect(wholeState(psx).counters).toMatchObject({ level: 16 });
        /* and shows nothing for an id no record holds */
        psx.write(FF7_RAM.save + FF7_SAVE.party, 1, 10);
        expect(wholeState(psx).counters).not.toHaveProperty('level');
    });

    it('shows a value as the game holds it, past its own limits too', () => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.save + FF7_SAVE.characters + FF7_CHARACTER.hp, 2, 0xffff);
        expect(wholeState(psx).counters).toMatchObject({ leader0_hp: 65535, leader0_maxHp: 400 });
    });

    it('takes the fight’s HP in a battle, and shows none when it can’t', () => {
        expect(wholeState(seedFf7Battle()).counters).toMatchObject({ leader0_hp: LEADER_HP.battle, leader0_maxHp: 500, leader0_mp: 30, leader0_maxMp: 40, person4_hp: 0, person4_maxHp: 501, level: 10 });
        const unread = wholeState(seedFf7Battle(), without('battle')).counters;
        expect(unread).toMatchObject({ level: 10 });
        for (const key of ['leader0_hp', 'leader0_maxHp', 'leader0_mp', 'leader0_maxMp', 'person4_hp', 'enemiesLeft', 'enemy1Hp']) expect(unread).not.toHaveProperty(key);
        /* a fight still being set up has someone else in the slot */
        const early = seedFf7Battle();
        early.write(FF7_RAM.battleState + FF7_BATTLE.fighters + FF7_FIGHTER.who, 1, 7);
        expect(wholeState(early).counters).not.toHaveProperty('leader0_hp');
    });
});

describe('Final Fantasy VII: a battle', () => {
    const numberOf = (name: string): number => FF7_ENEMY_NAMES.indexOf(name);

    it('FF7-20: says who each enemy is and what it is weak to, by the kind the fight gives it', () => {
        const psx = seedFf7Battle();
        /* weak to Ice and Holy, half from Fire; 38 is a state, not an element */
        writeKind(psx, 0, 'Hedgehog Pie', 24, [[1, 2], [0, 4], [8, 2], [38, 2]]);
        writeKind(psx, 2, 'Vice', 26);
        const { counters = {}, enemies } = wholeState(psx);
        expect(counters).toMatchObject({ enemy1Who: numberOf('Hedgehog Pie'), enemy1Weak: 0b1_0000_0010, enemy3Who: numberOf('Vice') });
        expect(counters).not.toHaveProperty('enemy3Weak');
        expect(enemies).toHaveLength(1);
    });

    it.each([
        ['a name the game hasn’t got', 'Hedgehog Pi', 24],
        ['a list left from another fight, by its level', 'Hedgehog Pie', 23],
    ])('FF7-20: names nobody by %s', (_, name, level) => {
        const psx = seedFf7Battle();
        writeKind(psx, 0, name, level, [[1, 2]]);
        expect(wholeState(psx).counters).toMatchObject({ enemy1Hp: 90 });
        for (const key of ['enemy1Who', 'enemy1Weak']) expect(wholeState(psx).counters).not.toHaveProperty(key);
    });

    it('FF7-21: draws each enemy by the player with its name and bar, until it is beaten or the fight is over', () => {
        const psx = seedFf7Battle();
        writeKind(psx, 0, 'Guard Scorpion', 24);
        writeKind(psx, 2, 'Vice', 26);
        psx.writeU32(FF7_RAM.battleState + FF7_BATTLE.fighters + 6 * FF7_BATTLE.fighterBytes + FF7_FIGHTER.hp, 60);
        psx.write(FF7_RAM.battleState + FF7_BATTLE.presentMask, 2, 0b101_0011);
        const both = wholeState(psx).enemies ?? [];
        expect(both).toMatchObject([
            { id: 'enemy_4', label: 'Guard Scorpion', notes: 'guard_scorpion-level-24', boss: true, roomId: 123, y: 17, health: { left: 90, full: 504 } },
            { id: 'enemy_6', label: 'Vice', notes: 'vice-level-26', health: { left: 60, full: 506 } },
        ]);
        expect(both[1]).not.toHaveProperty('boss');
        /* each a few steps off, by the size of the field's people, and on a side of its own */
        const places = both.map(({ x = 0, z = 0 }) => [Math.round(x + 40), Math.round(z - 250.5)]);
        expect(places).toEqual([[0, 140], [-0, -140]]);
        psx.writeU32(FF7_RAM.battleState + FF7_BATTLE.fighters + 6 * FF7_BATTLE.fighterBytes + FF7_FIGHTER.hp, 0);
        expect(wholeState(psx).enemies).toEqual([both[0]]);
        expect(GameStateSchema.safeParse(wholeState(psx)).success).toBe(true);
        psx.write(FF7_RAM.gameState, 2, 1);
        expect(wholeState(psx)).not.toHaveProperty('enemies');
    });

    it('counts and lists the enemies that are there, by their places', () => {
        const { counters } = wholeState(seedFf7Battle());
        /* the second place holds one the battle has taken away */
        expect(Object.fromEntries(Object.entries(counters ?? {}).filter(([k]) => /^enem/.test(k)))).toEqual({
            enemiesLeft: 1,
            enemy1Hp: 90, enemy1MaxHp: 504, enemy1Level: 24,
            enemy3Hp: 0, enemy3MaxHp: 506, enemy3Level: 26,
        });
    });

    it('FF7-11: drops an enemy that ran away, which keeps its HP in memory', () => {
        const psx = seedFf7Battle();
        psx.write(FF7_RAM.battleState + FF7_BATTLE.presentMask, 2, 0b000_0011);
        const { counters } = wholeState(psx);
        expect(counters).toMatchObject({ enemiesLeft: 0, enemy3Hp: 0 });
        expect(counters).not.toHaveProperty('enemy1Hp');
    });

    it('FF7-11: doesn’t say none are left before any is there, nor outside a battle', () => {
        const early = seedFf7Battle();
        early.write(FF7_RAM.battleState + FF7_BATTLE.presentMask, 2, 0);
        expect(wholeState(early).counters).toMatchObject({ leader0_hp: LEADER_HP.battle });
        for (const key of ['enemiesLeft', 'enemy1Hp']) expect(wholeState(early).counters).not.toHaveProperty(key);
        const psx = seedFf7Battle();
        psx.write(FF7_RAM.battleState + FF7_BATTLE.enemyMask, 2, 0);
        expect(wholeState(psx).counters).not.toHaveProperty('enemiesLeft');
        psx.write(FF7_RAM.battleState + FF7_BATTLE.enemyMask, 2, 0b101_0000);
        psx.write(FF7_RAM.gameState, 2, 1);
        expect(wholeState(psx).counters).not.toHaveProperty('enemiesLeft');
    });
});

describe('Final Fantasy VII: what is held', () => {
    it('counts the bag and what everyone who has joined wears, and nobody else', () => {
        const { inventory, counters } = wholeState(seedFf7Console());
        expect([...(inventory ?? [])].sort()).toEqual(
            /* weapons 0, 1 and 4 and armour 0, 1 and 4: the records of those yet to join don't count */
            ['item_3', 'item_288', 'item_128', 'item_129', 'item_132', 'item_256', 'item_257', 'item_260', 'materia_49', 'materia_53', 'key_0', 'key_7', 'key_50', 'char_0', 'char_1', 'char_4'].sort(),
        );
        expect(counters).toMatchObject({ item_3: 12, item_288: 1, item_128: 1, materia_49: 2, materia_53: 1, itemsHeld: 8, materiaHeld: 2, keyItemsHeld: 3 });
    });

    it('adds up one item in two slots, and leaves a slot of none out', () => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.save + FF7_SAVE.items + 2, 2, (5 << 9) | 3);
        psx.write(FF7_RAM.save + FF7_SAVE.items + 8, 2, 9);
        const { inventory, counters } = wholeState(psx);
        expect(counters).toMatchObject({ item_3: 17 });
        expect(inventory).not.toContain('item_9');
    });

    it.each(['items', 'materia', 'keyItems', 'party'] as const)('gives no list while %s isn’t read: what is left off would read as not held', group => {
        const state = wholeState(seedFf7Console(), without(group));
        expect(state.inventory).toBeUndefined();
        expect(state.flags.bagRead).toBe(false);
        expect(state.counters).not.toHaveProperty('itemsHeld');
        expect(wholeState(seedFf7Console()).flags.bagRead).toBe(true);
    });

    it.each([0, 340, 700, 0xffff])('FF7-09: gives no story point for %i, which no scene sets', story => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.save + FF7_SAVE.story, 2, story);
        expect(wholeState(psx).counters).not.toHaveProperty('storyProgress');
        expect(wholeState(psx).counters).toMatchObject({ gil: 4321 });
    });

    it('FF7-33: reads the marks the story leaves in the save, each from its own bit', () => {
        const marksOf = (byte: number, value: number) => {
            const psx = seedFf7Console();
            psx.write(FF7_RAM.save + FF7_ALL_BANKS.from + byte, 1, value);
            const { flags } = wholeState(psx);
            return Object.keys(FF7_MARKS).filter(mark => flags[mark]);
        };
        expect([0, 0b10_0000, 0b100, 0b1101_1011].map(value => marksOf(232, value))).toEqual([[], ['nibelGuardBeaten'], ['planeGone'], []]);
        /* the second bank's */
        expect([0b1_0000, 0b1110_1111].map(value => marksOf(256 + 235, value))).toEqual([['paradeOver'], []]);
        expect([0b100_0000, 0b1011_1111].map(value => marksOf(256 + 130, value))).toEqual([['captainHeard'], []]);
    });

    it('FF7-43: reads the enemy skills of every such materia held, worn or not, and of nobody yet to join', () => {
        const learnedAt = (put: (psx: ReturnType<typeof seedFf7Console>) => void): readonly number[] => {
            const psx = seedFf7Console();
            put(psx);
            return wholeState(psx).flagSets?.[FF7_LEARNED_SET] ?? [];
        };
        const skills = (bits: number): number => ((bits << 8) | FF7_ENEMY_SKILL.materia) >>> 0;
        const wornBy = (slot: number): number => FF7_RAM.save + FF7_SAVE.characters + slot * FF7_SAVE.characterBytes + FF7_CHARACTER.armourMateria;
        expect(learnedAt(() => undefined)).toEqual([0, 0, 0, 0, 0]);
        /* an empty slot is all ones, and another materia's AP is no skill */
        expect(learnedAt(psx => psx.write(FF7_RAM.save + FF7_SAVE.materia + 40, 4, 0xffffff31))).toEqual([0, 0, 0, 0, 0]);
        expect(learnedAt(psx => {
            psx.write(FF7_RAM.save + FF7_SAVE.materia + 40, 4, skills(1));
            psx.write(wornBy(4), 4, skills(0x80_0200));
            psx.write(wornBy(5), 4, skills(0x7f_0000));
        })).toEqual([1, 2, 0x80, 0, 0]);
    });

    it('FF7-43: reads whose last limit break is learned, by the one bit of the fourth level', () => {
        const psx = seedFf7Console();
        const limits = (slot: number, bits: number): void => psx.write(FF7_RAM.save + FF7_SAVE.characters + slot * FF7_SAVE.characterBytes + FF7_CHARACTER.limitsLearned, 2, bits);
        limits(0, 1 << 9);
        limits(1, 0b1101_1111_1111);
        limits(8, 1 << 9);
        expect(wholeState(psx).flagSets?.[FF7_LEARNED_SET]).toEqual([0, 0, 0, 1, 1]);
    });

    it('reads the gil, the clock, the story and the disc', () => {
        expect(wholeState(seedFf7Console()).counters).toMatchObject({ gil: 4321, playtimeMs: 3_661_000, storyProgress: 341, disc: 1 });
    });
});

describe('Final Fantasy VII: every group', () => {
    it('has a row in the README while it is off, and none once it is on', () => {
        const readme = fs.readFileSync(new URL('README.md', import.meta.url), 'utf8');
        const rows = [...(readme.split('### Untracked')[1] ?? '').matchAll(/^\| `(\w+)` \|/gm)].map(m => m[1]);
        expect(rows).toEqual(FF7_EVIDENCE_GROUPS.filter(g => !FF7_TRACKED.has(g)));
    });


    const everything = [() => seedFf7Console(1), () => seedFf7Console(3), () => seedFf7Battle()];
    it.each(FF7_EVIDENCE_GROUPS)('takes its values out of the state when off: %s', group => {
        const states = (tracked: ReadonlySet<Ff7EvidenceGroup>) => JSON.stringify(everything.map(seed => stateOf(seed(), tracked)));
        expect(states(without(group))).not.toBe(states(FF7_ALL_GROUPS));
    });
});

describe('Final Fantasy VII: names', () => {
    it.each([
        ['ends at its end mark', [0x21, 0x42, 0xff, 0x21], 'Ab'],
        ['fills all its letters', [0x21, 0x42], 'Ab'],
        ['has an inner space', [0x21, 0x00, 0x42, 0xff], 'A b'],
        ['is empty', [0xff], null],
        ['has a letter of the game’s own', [0x21, 0x80, 0xff], null],
    ])('%s', (_, bytes, name) => {
        expect(readFf7Name(bytes)).toBe(name);
    });

    it('reads each character’s own', () => {
        expect(readFf7Raw(seedFf7Console().memory)?.characters[8]).toMatchObject({ id: 8, name: 'Ab', exp: 7008 });
    });
});
