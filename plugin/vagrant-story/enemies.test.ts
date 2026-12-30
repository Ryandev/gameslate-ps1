import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameStateSchema, type EnemyActor, type GameState } from '@mabelguide/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    VS_ACTOR,
    VS_ADDR,
    VS_BATTLE_MODE,
    VS_EXE_ZONE_MAP_FILE_OFFSET,
    VS_STATS,
    VS_US_BUILD,
} from './addresses.js';
import { VS_COUNTED_ROOM_IDS } from './checklists.js';
import { VS_BOSS_SUBTYPES } from './enemies.js';
import { decodeVsString, VS_BOSS_MISSIONS } from './items.js';
import { parseVsMpdRoom, readVsZoneMapLookup } from './mpd.js';
import { vsLocationForScene } from './places.js';
import { seedWineCellarConsole } from './source.fixtures.js';
import { vsSource } from './source.js';

const FOE = 0x80123000;
const FOE_STATS = 0x80127000;
const MINOTAUR = 115;
const ZOMBIE = 3;
const SYDNEY = 197;
/* Ordinary foes with a boss's name and a kind of their own: weaker, but for the Harpies and Deaths,
   which stand about in pairs and threes. 147 and 176 are the opening's Wyvern and Guildenstern. */
const ORDINARY_KINDS = [48, 79, 80, 88, 96, 100, 110, 112, 122, 147, 176];
/* the bit `setActorAwake` adds to a role */
const DORMANT = 0x8000;

interface Foe {
    readonly subType?: number;
    readonly role?: number;
    readonly hp?: number;
    readonly maxHp?: number;
    readonly mode?: number;
    readonly defeated?: boolean;
    readonly stats?: number;
}

/** The Wine Cellar's one foe, a zombie on 48 of 120 but for what a row changes. */
function consoleWith(foe: Foe) {
    const psx = seedWineCellarConsole();
    psx.writeU32(FOE + VS_ACTOR.STATS_PTR, foe.stats ?? FOE_STATS);
    psx.write(FOE + VS_ACTOR.SUB_TYPE, 2, foe.subType ?? ZOMBIE);
    psx.write(FOE + VS_ACTOR.ROLE, 2, foe.role ?? VS_ACTOR.ROLE_ENGAGED);
    psx.write(FOE + VS_ACTOR.DEFEATED, 1, foe.defeated ? 1 : 0);
    psx.write(FOE_STATS + VS_STATS.CURRENT_HP, 2, foe.hp ?? 48);
    psx.write(FOE_STATS + VS_STATS.MAX_HP, 2, foe.maxHp ?? 120);
    psx.writeU32(VS_ADDR.BATTLE_MODE, foe.mode ?? VS_BATTLE_MODE.FREE_ROAM);
    return psx.memory;
}

function pollWith(foe: Foe): GameState {
    const state = vsSource.createSession(consoleWith(foe))?.poll();
    if (!state) throw new Error('expected a state');
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    return state;
}

const onlyFoe = (foe: Foe): EnemyActor => {
    const { enemies } = pollWith(foe);
    expect(enemies).toHaveLength(1);
    const [only] = enemies ?? [];
    if (!only) throw new Error('expected one foe');
    return only;
};

function openRom(file: string) {
    const fd = fs.openSync(file, 'r');
    const { size } = fs.fstatSync(fd);
    const disc = openPsxDisc({
        name: 'disc.bin',
        size,
        read: (offset, length) => {
            const buf = new Uint8Array(length);
            return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
        },
    });
    if (!disc) throw new Error('VS_ROM is no disc image');
    return disc;
}

/* `vs_CharInitData` in a zone's third section, `MpdEnemy` in a room's fifth: `BATTLE.PRG` `146C.c` */
const ZONE_KIND_BYTES = 0x464;
const ZONE_FILE_BYTES = 8;
const ROOM_FOE_BYTES = 0x28;
/** `MpdEnemy.disposition`: 1 makes an actor friendly (`actorRoleFriendly`) */
const ROOM_FOE_DISPOSITION = 0x23;
const FRIENDLY = 1;

interface PlacedKind {
    readonly name: string;
    readonly rooms: Set<number>;
    readonly areas: Set<string>;
    friendly: boolean;
}

/** Every kind of actor (`subType`) the disc's rooms place, with its name and its rooms. */
function placedKinds(file: string): Map<number, PlacedKind> {
    const disc = openRom(file);
    const read = (name: string): Buffer | null => {
        const entry = disc.findFile(name);
        return entry && Buffer.from(disc.readRange(entry.lba, entry.size));
    };
    const pad = (n: number) => String(n).padStart(3, '0');
    const exe = Buffer.from(disc.exe.bytes);
    const lookup = readVsZoneMapLookup(disc.exe.bytes);
    const kinds = new Map<number, PlacedKind>();
    const zones = new Map<number, Buffer | null>();
    for (let room = 0; room < 512; room++) {
        const zone = exe.readUInt8(VS_EXE_ZONE_MAP_FILE_OFFSET + 2 * room);
        const mpd = zone === 0 ? null : read(`MAP/MAP${pad(room)}.MPD`);
        if (!mpd) continue;
        if (!zones.has(zone)) zones.set(zone, read(`MAP/ZONE${pad(zone)}.ZND`));
        const znd = zones.get(zone);
        if (!znd) throw new Error(`no zone ${zone}`);
        const section = znd.subarray(znd.readUInt32LE(8), znd.readUInt32LE(8) + znd.readUInt32LE(12));
        const count = section.length > 4 ? section.readUInt32LE(0) : 0;
        const foes = mpd.readUInt32LE(0x20);
        for (let at = foes; at + ROOM_FOE_BYTES <= foes + mpd.readUInt32LE(0x24); at += ROOM_FOE_BYTES) {
            const kind = mpd.readUInt8(at + 4);
            if (mpd.readUInt8(at) !== 0 || kind >= count) continue;
            const from = 4 + count * ZONE_FILE_BYTES + kind * ZONE_KIND_BYTES;
            const subType = section.readUInt16LE(from);
            const seen = kinds.get(subType) ?? { name: decodeVsString(section, from + 4, 24), rooms: new Set(), areas: new Set(), friendly: false };
            seen.rooms.add(room);
            const area = vsLocationForScene(parseVsMpdRoom(room, mpd, lookup)?.sceneId ?? 0, room);
            if (area) seen.areas.add(area);
            seen.friendly ||= mpd.readUInt8(at + ROOM_FOE_DISPOSITION) === FRIENDLY;
            kinds.set(subType, seen);
        }
    }
    return kinds;
}

describe('Vagrant Story: a foe’s health', () => {
    it('VS-12: a foe has its hit points left and full, and the total rather than a body part’s', () => {
        expect(onlyFoe({}).health).toEqual({ left: 48, full: 120 });
        expect(onlyFoe({ hp: 120 }).health).toEqual({ left: 120, full: 120 });
        /* fallen, its death still to play */
        expect(onlyFoe({ hp: 0 }).health).toEqual({ left: 0, full: 120 });
        expect(pollWith({ hp: 0, defeated: true }).enemies).toEqual([]);
    });

    it('VS-12: a foe whose hit points can’t be read stops the sample', () => {
        const reads = readsThatDontAbort(consoleWith({}), m => vsSource.createSession(m)?.poll() ?? null);
        expect(reads.reads).toContain(FOE_STATS);
        expect(reads.survivors).toEqual([]);
    });

    it.each<[string, Foe]>([
        ['one that stands by, not fighting', { role: 0x08, hp: 100, maxHp: 100 }],
        ['one its scene has put to sleep', { role: VS_ACTOR.ROLE_ENGAGED | DORMANT }],
        ['a prop the game gives 0 of 0', { hp: 0, maxHp: 0 }],
        ['an amount below 0', { hp: -1 }],
        ['no stats of its own', { stats: 0 }],
    ])('VS-12: %s has no health', (_, foe) => {
        const only = onlyFoe(foe);
        expect(only.id).toBe('actor-1');
        expect(only).not.toHaveProperty('health');
    });

    it.each<[string, Foe, number]>([
        ['a scene’s prop', { role: 0x08, mode: VS_BATTLE_MODE.CUTSCENE }, 0],
        ['a foe fighting on into a scene', { mode: VS_BATTLE_MODE.CUTSCENE }, 1],
        ['one that stands by in play', { role: 0x08 }, 1],
        ['one with no kind at all', { subType: 0 }, 0],
    ])('VS-21: the Map draws only a foe, for %s', (_, foe, shown) => {
        const state = pollWith(foe);
        expect(state.enemies).toHaveLength(shown);
        expect(state.counters?.enemiesInRoom).toBe(shown);
        expect(state.npcs).toEqual([]);
    });

    it('VS-12: Sydney, at Ashley’s side against Grissom, is a person on the Map, not a foe', () => {
        const state = pollWith({ subType: SYDNEY });
        expect(state.enemies).toEqual([]);
        expect(state.counters?.enemiesInRoom).toBe(0);
        expect(state.npcs).toHaveLength(1);
        expect(state.npcs?.[0]).not.toHaveProperty('health');
    });

    it.each<[string, Foe, boolean]>([
        ['its fight on', { subType: MINOTAUR }, true],
        ['its fight on, Ashley taking aim', { subType: MINOTAUR, mode: VS_BATTLE_MODE.COMBAT_TARGET }, true],
        ['the scene before it', { subType: MINOTAUR, mode: VS_BATTLE_MODE.CUTSCENE }, false],
        ['there but not fighting yet', { subType: MINOTAUR, role: 0x08 }, false],
        ['put to sleep by its scene', { subType: MINOTAUR, role: VS_ACTOR.ROLE_ENGAGED | DORMANT }, false],
        ['an ordinary foe', {}, false],
        /* the Dullahan and Guildenstern the game also has as an ordinary foe and in the opening */
        ['an ordinary Dullahan', { subType: 108 }, false],
        ['Guildenstern in the opening', { subType: 176 }, false],
    ])('VS-13: a boss is marked only in its fight: %s', (_, foe, boss) => {
        expect(onlyFoe(foe).boss).toBe(boss ? true : undefined);
    });

    const snapshots = process.env.VS_SNAPSHOTS ?? '';
    it.runIf(snapshots !== '')(
        'VS-12, VS-13: in a recorded run a hit takes a boss’s health down, and only bosses in their fights are marked',
        () => {
            const poll = (dir: string) => {
                const psx = consolePsx(VS_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
                return vsSource.createSession(psx.memory)?.poll() ?? null;
            };
            const runs = path.dirname(path.resolve(snapshots));
            const dirs = fs.readdirSync(runs).flatMap(run =>
                fs.readdirSync(path.join(runs, run))
                    .filter(f => fs.existsSync(path.join(runs, run, f, 'ram.bin')))
                    .map(f => ({ run, frame: f, dir: path.join(runs, run, f) })),
            );
            const marked = new Map<string, number>();
            let ordinary = 0;
            for (const { run, frame, dir } of dirs) {
                const state = poll(dir);
                if (!state) continue;
                expect(GameStateSchema.safeParse(state).success, `${run} ${frame}`).toBe(true);
                for (const e of state.enemies ?? []) {
                    if (e.health?.full !== undefined) {
                        expect(e.health.left, `${e.label} ${frame}`).toBeLessThanOrEqual(e.health.full);
                    }
                    if (e.boss) {
                        expect([...VS_BOSS_SUBTYPES.values()]).toContain(e.label);
                        expect(state.phase).toBe('in_stage');
                        marked.set(e.label, (marked.get(e.label) ?? 0) + 1);
                    } else if (e.health) ordinary += 1;
                }
            }
            /* the three fights the run stops in; the Dao and the last form are still in their scenes */
            expect([...marked.keys()].sort()).toEqual(['Dragon', 'Guildenstern', 'Snow Dragon']);
            expect(ordinary).toBeGreaterThan(5);

            /* two frames of one fight, half a second apart: the Dragon has lost health, not its full */
            const dragon = (frame: string) => {
                const at = dirs.find(d => d.frame === frame);
                return at && poll(at.dir)?.enemies?.find(e => e.label === 'Dragon')?.health;
            };
            const before = dragon('060010');
            const after = dragon('060040');
            if (!before || !after) throw new Error('expected the Dragon in both frames');
            expect(after.left).toBeLessThan(before.left);
            expect(after.full).toBe(before.full);
        },
    );

    const rom = process.env.VS_ROM ?? '';
    it.runIf(rom !== '')('VS-13: each boss’s kind has that name on the disc, stands in at most three rooms, and no kind of its name is left out unsaid', () => {
        const kinds = placedKinds(rom);
        const counted = (rooms: ReadonlySet<number>) => VS_COUNTED_ROOM_IDS.filter(id => rooms.has(id)).length;
        for (const [subType, name] of VS_BOSS_SUBTYPES) {
            const kind = kinds.get(subType);
            expect(kind?.name, `kind ${subType}`).toBe(name);
            expect(counted(kind?.rooms ?? new Set()), `${name}'s rooms`).toBeLessThanOrEqual(3);
        }
        const names = new Set(VS_BOSS_SUBTYPES.values());
        const others = [...kinds]
            .filter(([id, k]) => names.has(k.name) && !VS_BOSS_SUBTYPES.has(id))
            .filter(([, k]) => counted(k.rooms) <= 3)
            .map(([id]) => id);
        expect(others.sort((a, b) => a - b)).toEqual(ORDINARY_KINDS);

        /* VS-20: each boss mission's place is one the disc puts that boss in */
        for (const mission of VS_BOSS_MISSIONS) {
            const kind = mission.killBits.find(bit => VS_BOSS_SUBTYPES.has(bit)) ?? -1;
            expect([...(kinds.get(kind)?.areas ?? [])], mission.id).toContain(mission.location);
        }
        /* VS-21: the disc puts nobody friendly in any room */
        expect([...kinds.values()].filter(k => k.friendly).map(k => k.name)).toEqual([]);
    }, 60_000);
});
