/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { guardNotNull, type Bytes, type EnemyActor, type GameState, type NpcActor, type PlacedActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    VS_ACTIONS,
    VS_ACTOR,
    VS_ADDR,
    VS_ARTS_STATUS,
    VS_BATTLE_MODE,
    VS_ENTITY,
    VS_HEAP_MAX,
    VS_HEAP_MIN,
    VS_MAP_STATUS,
    VS_SLOT0,
    VS_START_STATE,
    VS_STATS,
    VS_STORY,
    VS_US_BUILD,
} from './addresses.js';
import {
    VS_ABILITY_IDS,
    VS_ACTIONS_SET,
    VS_AREAS_SET,
    VS_ART_IDS,
    VS_ART_WEAPONS,
    VS_COUNTED_ROOM_IDS,
    VS_ROOMS_SET,
    VS_SPELL_IDS,
    vsArtKills,
} from './checklists.js';
import {
    isVsBossFighting,
    isVsEnemy,
    isVsFriend,
    vsEnemyHealth,
    type VsFighter,
} from './enemies.js';
import { VS_TRACKED, type VsEvidenceGroup } from './evidence.js';
import { decodeVsString, VS_BOSS_MISSIONS, VS_KEYS, VS_SIGILS, VS_STORY_FLAGS, vsFoundFlag } from './items.js';
import { vsLocationForScene } from './places.js';

export const VS_GAME_ID = 'vagrant-story';

const ANGLE_UNITS = 4096;
const ANGLE_MASK = 0x0fff;
const KILL_WORDS = 9;
const CHEST_COUNT = 64;
const SIGIL_IN_HAND = 1;
/* a new game sets this one's byte to 2 before Ashley ever holds it */
const STOCK = 'sigil_stock';

export interface VsRawActor extends VsFighter {
    readonly slot: number;
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
}

export interface VsRaw {
    readonly slot0Sig: number;
    readonly inGame: number;
    readonly startState: number;
    readonly gameOverFlag: number;
    readonly battleMode: number;
    readonly roomLoaded: number;
    readonly zndId: number;
    readonly mapId: number;
    readonly sceneId: number;
    readonly mpdId: number | null;
    readonly playtimeMs: number;
    readonly maxChain: number;
    /** `vs_main_mapStatus.roomFlags` and `areaFlags`, a byte per 8 ids */
    readonly visitedRooms: readonly number[];
    readonly visitedAreas: readonly number[];
    /** each action's `unlocked` bit, a byte per 8 action ids */
    readonly actionsLearned: readonly number[];
    /** `vs_main_artsStatus.kills.weaponCategories` */
    readonly artKills: readonly number[];
    readonly keysHeld: readonly number[];
    /** 0 never found, 1 in hand, 2 used up */
    readonly sigilsHeld: readonly number[];
    /** `vs_Flags` from `VS_STORY.FIRST` */
    readonly storyFlags: readonly number[];
    readonly chestsOpened: readonly number[];
    readonly killFlags: readonly number[];
    readonly ashley: {
        readonly hp: number;
        readonly maxHp: number;
        readonly mp: number;
        readonly maxMp: number;
        readonly risk: number;
        readonly str: number;
        readonly int: number;
        readonly agl: number;
        readonly weaponDrawn: boolean;
        readonly weaponName: string;
        readonly weaponDp: number;
        readonly weaponMaxDp: number;
        readonly weaponPp: number;
        readonly weaponMaxPp: number;
        readonly position: { x: number; y: number; z: number; facing: number } | null;
    } | null;
    readonly actors: readonly VsRawActor[];
}

const facingToDeg = (facing: number): number =>
    ((facing & ANGLE_MASK) * 360) / ANGLE_UNITS;

function isKillBitSet(words: readonly number[], bit: number): boolean {
    const word = words[bit >>> 5] ?? 0;
    return ((word >>> (bit & 31)) & 1) !== 0;
}

const hasBit = (bytes: readonly number[], id: number): boolean =>
    (((bytes[id >> 3] ?? 0) >> (id & 7)) & 1) !== 0;

const countBits = (bytes: readonly number[], ids: readonly number[]): number =>
    ids.filter(id => hasBit(bytes, id)).length;

/** One byte of `vs_Flags`, by its offset there. */
function storyFlag(raw: VsRaw, offset: number): number {
    const value = raw.storyFlags[offset - VS_STORY.FIRST];
    guardNotNull(value, () => `vs_Flags + ${offset} is past what was read`);
    return value;
}

export function vsState(
    raw: VsRaw,
    asOf: number,
    tracked: ReadonlySet<VsEvidenceGroup> = VS_TRACKED,
): GameState | null {
    if (raw.slot0Sig === 0) {
        return {
            phase: 'loading',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    if (
        raw.slot0Sig === VS_SLOT0.TITLE_PRG ||
        (raw.inGame === 0 && raw.slot0Sig === VS_SLOT0.BATTLE_PRG) ||
        raw.startState === VS_START_STATE.ATTRACT_DEMO_1 ||
        raw.startState === VS_START_STATE.ATTRACT_DEMO_2
    ) {
        return {
            phase: 'title',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    if (raw.slot0Sig === VS_SLOT0.ENDING_PRG) {
        return {
            phase: 'cutscene',
            provenance: { source: 'ram', asOf },
            locationId: 'ending',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    if (raw.slot0Sig !== VS_SLOT0.BATTLE_PRG) {
        return null;
    }

    /* rooms, Risk, HP and MP as the game holds them, a hacked save's included (fail-loud.md,
     * "The game's own value", decided 2026-12-17) */

    const locationId = vsLocationForScene(raw.sceneId, raw.mpdId);
    if (locationId === null) return null;

    const isLoading =
        raw.roomLoaded === 0 ||
        !raw.ashley ||
        raw.mpdId === null ||
        raw.battleMode === VS_BATTLE_MODE.INIT;
    const isGameOver =
        raw.battleMode === VS_BATTLE_MODE.GAME_OVER || raw.gameOverFlag !== 0;
    const phase: GameState['phase'] = isLoading
        ? 'loading'
        : raw.battleMode === VS_BATTLE_MODE.MENU && tracked.has('pauseMenu')
          ? 'paused'
          : raw.battleMode === VS_BATTLE_MODE.CUTSCENE || isGameOver
            ? 'cutscene'
            : 'in_stage';

    const inventory: string[] = [
        ...VS_KEYS.filter(k => (raw.keysHeld[k.offset] ?? 0) !== 0).map(k => k.id),
        ...VS_SIGILS.filter(s => raw.sigilsHeld[s.offset] === SIGIL_IN_HAND).map(s => s.id),
    ];

    const position: GameState['position'] =
        !isLoading && raw.ashley?.position && raw.mpdId !== null
            ? {
                  x: raw.ashley.position.x,
                  y: 0 - raw.ashley.position.y, /* the game's runs down */
                  z: raw.ashley.position.z,
                  headingDeg: facingToDeg(raw.ashley.position.facing),
                  roomId: raw.mpdId,
              }
            : null;

    const enemies: EnemyActor[] = [];
    const npcs: NpcActor[] = [];
    if (!isLoading && raw.mpdId !== null) {
        for (const actor of raw.actors) {
            const entry: PlacedActor = {
                id: `actor-${actor.slot}`,
                label: actor.name || 'Foe',
                x: actor.x,
                y: 0 - actor.y,
                z: actor.z,
                headingDeg: facingToDeg(actor.facing),
                roomId: raw.mpdId,
            };
            if (isVsEnemy(actor, phase === 'cutscene')) {
                const health = vsEnemyHealth(actor);
                enemies.push({
                    ...entry,
                    ...(health ? { health } : {}),
                    /* a scene before or amid the fight isn't the fight */
                    ...(phase !== 'cutscene' && isVsBossFighting(actor) ? { boss: true } : {}),
                });
            } else if (isVsFriend(actor)) npcs.push(entry);
        }
    }

    const flags: Record<string, boolean> = {
        battleMode: Boolean(raw.ashley?.weaponDrawn),
        gameOver: isGameOver,
        combatSphere: raw.battleMode === VS_BATTLE_MODE.COMBAT_TARGET,
        ...Object.fromEntries(
            VS_STORY_FLAGS.map(f => [f.id, storyFlag(raw, f.offset) >= f.from]),
        ),
        ...Object.fromEntries(
            VS_SIGILS.filter(s => s.id !== STOCK).map(s => [
                vsFoundFlag(s.id),
                (raw.sigilsHeld[s.offset] ?? 0) >= SIGIL_IN_HAND,
            ]),
        ),
        ...Object.fromEntries(
            Array.from({ length: CHEST_COUNT }, (_, i) => [
                `chest_${i}`,
                (raw.chestsOpened[i] ?? 0) !== 0,
            ]),
        ),
        ...Object.fromEntries(
            VS_BOSS_MISSIONS.map(b => [
                b.flagId,
                b.killBits.some(bit => isKillBitSet(raw.killFlags, bit)),
            ]),
        ),
    };

    const counters: Record<string, number> = {
        playtimeMs: raw.playtimeMs,
        maxChain: raw.maxChain,
        roomsVisited: countBits(raw.visitedRooms, VS_COUNTED_ROOM_IDS),
        chestsOpened: raw.chestsOpened.filter(opened => opened !== 0).length,
        storyProgress: storyFlag(raw, VS_STORY.PROGRESS),
        routeProgress: storyFlag(raw, VS_STORY.ROUTE),
        spellsLearned: countBits(raw.actionsLearned, VS_SPELL_IDS),
        breakArtsLearned: countBits(raw.actionsLearned, VS_ART_IDS),
        battleAbilitiesLearned: countBits(raw.actionsLearned, VS_ABILITY_IDS),
        ...Object.fromEntries(
            VS_ART_WEAPONS.map(w => [vsArtKills(w.category), raw.artKills[w.category] ?? 0]),
        ),
        enemiesInRoom: enemies.length,
    };
    if (raw.ashley) {
        counters.hp = raw.ashley.hp;
        counters.maxHp = raw.ashley.maxHp;
        counters.mp = raw.ashley.mp;
        counters.maxMp = raw.ashley.maxMp;
        counters.risk = raw.ashley.risk;
        counters.str = raw.ashley.str;
        counters.int = raw.ashley.int;
        counters.agl = raw.ashley.agl;
        /* the game rounds both up */
        counters.weaponDp = Math.ceil(raw.ashley.weaponDp / 100);
        counters.weaponMaxDp = Math.ceil(raw.ashley.weaponMaxDp / 100);
        counters.weaponPp = raw.ashley.weaponPp;
        counters.weaponMaxPp = raw.ashley.weaponMaxPp;
    }

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        ...(!isLoading ? { enemies, npcs } : {}),
        inventory,
        objectives: {},
        flags,
        flagSets: {
            [VS_ACTIONS_SET]: [...raw.actionsLearned],
            [VS_ROOMS_SET]: [...raw.visitedRooms],
            [VS_AREAS_SET]: [...raw.visitedAreas],
        },
        counters,
    };
}

const addr = (guest: number) => BigInt(guest >>> 0);
const validPtr = (ptr: number, size: number): boolean =>
    ptr >= VS_HEAP_MIN && ptr + size <= VS_HEAP_MAX;

function resolveMpdFromRam(
    memory: GameMemory,
    zndId: number,
    mapId: number,
): { ok: true; mpdId: number | null } | { ok: false } {
    const tbl = memory.read(addr(VS_ADDR.LOCATION_ZONE_MAP_IDS), 1024);
    if (!tbl) return { ok: false };
    if (zndId <= 0) return { ok: true, mpdId: null };
    for (let locId = 0; locId < 512; locId++) {
        if (tbl.readUInt8(2 * locId) === zndId && tbl.readUInt8(2 * locId + 1) === mapId) {
            return { ok: true, mpdId: locId };
        }
    }
    return { ok: true, mpdId: null };
}

function readEntityPos(
    memory: GameMemory,
    entityPtr: number,
): { ok: true; pos: { x: number; y: number; z: number; facing: number } | null } | { ok: false } {
    if (!validPtr(entityPtr, VS_ENTITY.SIZE)) return { ok: true, pos: null };
    const ent = memory.read(addr(entityPtr), VS_ENTITY.SIZE);
    if (!ent) return { ok: false };
    return {
        ok: true,
        pos: {
            x: ent.readInt16LE(VS_ENTITY.POS_X),
            y: ent.readInt16LE(VS_ENTITY.POS_Y),
            z: ent.readInt16LE(VS_ENTITY.POS_Z),
            facing: ent.readUInt16LE(VS_ENTITY.FACING),
        },
    };
}

const byteList = (bytes: Bytes, at: number, length: number): number[] =>
    Array.from({ length }, (_, i) => bytes.readUInt8(at + i));

/** The `unlocked` bit of all 256 actions, packed 8 to a byte. */
function readLearnedActions(memory: GameMemory): number[] | null {
    const actions = memory.read(
        addr(VS_ADDR.MAIN_ACTIONS),
        VS_ACTIONS.COUNT * VS_ACTIONS.STRIDE,
    );
    if (!actions) return null;
    const learned = Array.from({ length: VS_ACTIONS.COUNT / 8 }, () => 0);
    for (let id = 0; id < VS_ACTIONS.COUNT; id++) {
        const flags = actions.readUInt8(id * VS_ACTIONS.STRIDE + VS_ACTIONS.UNLOCKED_BYTE);
        if ((flags & VS_ACTIONS.UNLOCKED_MASK) === 0) continue;
        learned[id >> 3] = (learned[id >> 3] ?? 0) | (1 << (id & 7));
    }
    return learned;
}

export function readVsRaw(memory: GameMemory): VsRaw | null {
    const readStamp = () => memory.read(addr(VS_ADDR.GAMETIME), 4)?.readUInt32LE(0) ?? null;

    const sampled = seqlockSample(readStamp, () => {
        const slot0Sig = memory.read(addr(VS_ADDR.SLOT0_SIGNATURE), 4)?.readUInt32LE(0);
        const inGame = memory.read(addr(VS_ADDR.IN_GAME), 4)?.readInt32LE(0);
        const startState = memory.read(addr(VS_ADDR.START_STATE), 4)?.readInt32LE(0);
        const gameOverFlag = memory.read(addr(VS_ADDR.GAME_OVER_FLAG), 1)?.readUInt8(0);
        const clock = memory.read(addr(VS_ADDR.GAMETIME), 4);
        const maxChain = memory.read(addr(VS_ADDR.MAX_CHAIN), 2)?.readUInt16LE(0);
        const mapStatus = memory.read(addr(VS_ADDR.MAP_STATUS), VS_MAP_STATUS.SIZE);
        const artsStatus = memory.read(addr(VS_ADDR.ARTS_STATUS), VS_ARTS_STATUS.SIZE);
        const storyBuf = memory.read(addr(VS_ADDR.STORY_FLAGS), VS_STORY.BYTES);
        const keysBuf = memory.read(addr(VS_ADDR.KEYS_OBTAINED), 8);
        const sigilsBuf = memory.read(addr(VS_ADDR.SIGILS_OBTAINED), 24);
        const chestsBuf = memory.read(addr(VS_ADDR.CHESTS_OPENED), CHEST_COUNT);
        const killBuf = memory.read(addr(VS_ADDR.ENEMY_KILL_FLAGS), KILL_WORDS * 4);
        const actionsLearned = readLearnedActions(memory);
        if (
            slot0Sig === undefined ||
            inGame === undefined ||
            startState === undefined ||
            gameOverFlag === undefined ||
            !clock ||
            maxChain === undefined ||
            !mapStatus ||
            !artsStatus ||
            !storyBuf ||
            !keysBuf ||
            !sigilsBuf ||
            !chestsBuf ||
            !killBuf ||
            !actionsLearned
        ) {
            return null;
        }

        const frames = clock.readUInt8(0);
        const secs = clock.readUInt8(1);
        const mins = clock.readUInt8(2);
        const hours = clock.readUInt8(3);
        const playtimeMs =
            (hours * 3600 + mins * 60 + secs) * 1000 + Math.round((frames * 1000) / 60);

        let battleMode = 0;
        let roomLoaded = 0;
        let zndId = 0;
        let mapId = 0;
        let sceneId = 0;
        let mpdId: number | null = null;
        let ashley: VsRaw['ashley'] = null;
        const actors: VsRawActor[] = [];

        if (slot0Sig === VS_SLOT0.BATTLE_PRG && inGame === 1) {
            const rawMode = memory.read(addr(VS_ADDR.BATTLE_MODE), 4)?.readUInt32LE(0);
            const rawLoaded = memory.read(addr(VS_ADDR.ROOM_LOADED), 1)?.readUInt8(0);
            const rawZnd = memory.read(addr(VS_ADDR.ZONE_ZND_ID), 4)?.readInt32LE(0);
            const rawMap = memory.read(addr(VS_ADDR.ZONE_MAP_ID), 4)?.readInt32LE(0);
            const rawSceneWord = memory.read(addr(VS_ADDR.ZONE_SCENE_ID), 2)?.readUInt16LE(0);
            if (
                rawMode === undefined ||
                rawLoaded === undefined ||
                rawZnd === undefined ||
                rawMap === undefined ||
                rawSceneWord === undefined
            ) {
                return null;
            }
            battleMode = rawMode;
            roomLoaded = rawLoaded;
            zndId = rawZnd;
            mapId = rawMap;
            sceneId = rawSceneWord & 0x03ff;
            const resolvedMpd = resolveMpdFromRam(memory, zndId, mapId);
            if (!resolvedMpd.ok) return null;
            mpdId = resolvedMpd.mpdId;

            const actorPtrs = memory.read(addr(VS_ADDR.BATTLE_ACTORS), 16 * 4);
            const entityPtrs = memory.read(addr(VS_ADDR.ENTITY_PTRS), 16 * 4);
            const ashleyPtr = memory.read(addr(VS_ADDR.ASHLEY_ACTOR_PTR), 4)?.readUInt32LE(0);
            if (!actorPtrs || !entityPtrs || ashleyPtr === undefined) return null;

            if (roomLoaded === 1 && validPtr(ashleyPtr, VS_ACTOR.SIZE)) {
                const ashActor = memory.read(addr(ashleyPtr), VS_ACTOR.SIZE);
                if (!ashActor) return null;
                const statsPtr = ashActor.readUInt32LE(VS_ACTOR.STATS_PTR);
                if (validPtr(statsPtr, VS_STATS.HEADER_READ_BYTES)) {
                    const st = memory.read(addr(statsPtr), VS_STATS.HEADER_READ_BYTES);
                    if (!st) return null;
                    const entPtr =
                        entityPtrs.readUInt32LE(0) || ashActor.readUInt32LE(VS_ACTOR.ENTITY_PTR);
                    const entRead = readEntityPos(memory, entPtr);
                    if (!entRead.ok) return null;
                    ashley = {
                        hp: st.readInt16LE(VS_STATS.CURRENT_HP),
                        maxHp: st.readInt16LE(VS_STATS.MAX_HP),
                        mp: st.readInt16LE(VS_STATS.CURRENT_MP),
                        maxMp: st.readInt16LE(VS_STATS.MAX_MP),
                        risk: st.readUInt16LE(VS_STATS.RISK),
                        str: st.readUInt16LE(VS_STATS.TOTAL_STR),
                        int: st.readUInt16LE(VS_STATS.TOTAL_INT),
                        agl: st.readUInt16LE(VS_STATS.TOTAL_AGL),
                        weaponDrawn: (ashActor.readInt32LE(VS_ACTOR.WEAPON_DRAWN) & 1) !== 0,
                        weaponName: decodeVsString(st.data, VS_STATS.WEAPON_NAME, 24),
                        weaponPp: st.readUInt16LE(VS_STATS.WEAPON_CUR_PP),
                        weaponMaxPp: st.readUInt16LE(VS_STATS.WEAPON_MAX_PP),
                        weaponDp: st.readUInt16LE(VS_STATS.WEAPON_CUR_DP),
                        weaponMaxDp: st.readUInt16LE(VS_STATS.WEAPON_MAX_DP),
                        position: entRead.pos,
                    };
                }
            }

            if (roomLoaded === 1) {
                for (let slot = 1; slot < 16; slot++) {
                    const aPtr = actorPtrs.readUInt32LE(slot * 4);
                    if (!validPtr(aPtr, VS_ACTOR.SIZE)) continue;
                    const aBuf = memory.read(addr(aPtr), VS_ACTOR.SIZE);
                    if (!aBuf) return null;
                    if (aBuf.readUInt8(VS_ACTOR.DEFEATED) !== 0) continue;
                    const role = aBuf.readUInt16LE(VS_ACTOR.ROLE);
                    const ePtr =
                        entityPtrs.readUInt32LE(slot * 4) || aBuf.readUInt32LE(VS_ACTOR.ENTITY_PTR);
                    const posRead = readEntityPos(memory, ePtr);
                    if (!posRead.ok) return null;
                    if (!posRead.pos) continue;
                    const stPtr = aBuf.readUInt32LE(VS_ACTOR.STATS_PTR);
                    let actorName = 'Enemy';
                    let hp: number | null = null;
                    let maxHp: number | null = null;
                    if (validPtr(stPtr, 0x24)) {
                        const stBuf = memory.read(addr(stPtr), 0x24);
                        if (!stBuf) return null;
                        actorName = decodeVsString(stBuf.data, 0, 24);
                        hp = stBuf.readInt16LE(VS_STATS.CURRENT_HP);
                        maxHp = stBuf.readInt16LE(VS_STATS.MAX_HP);
                    }
                    actors.push({
                        slot,
                        role,
                        subType: aBuf.readUInt16LE(VS_ACTOR.SUB_TYPE),
                        hp,
                        maxHp,
                        name: actorName,
                        x: posRead.pos.x,
                        y: posRead.pos.y,
                        z: posRead.pos.z,
                        facing: posRead.pos.facing,
                    });
                }
            }
        }

        return {
            slot0Sig,
            inGame,
            startState,
            gameOverFlag,
            battleMode,
            roomLoaded,
            zndId,
            mapId,
            sceneId,
            mpdId,
            playtimeMs,
            maxChain,
            visitedRooms: byteList(mapStatus, 0, VS_MAP_STATUS.ROOM_BYTES),
            visitedAreas: byteList(
                mapStatus,
                VS_MAP_STATUS.AREA_FLAGS,
                VS_MAP_STATUS.SIZE - VS_MAP_STATUS.AREA_FLAGS,
            ),
            actionsLearned,
            artKills: Array.from({ length: VS_ARTS_STATUS.CATEGORIES }, (_, i) =>
                artsStatus.readUInt16LE(VS_ARTS_STATUS.KILLS + 2 * i),
            ),
            keysHeld: Array.from({ length: 8 }, (_, i) => keysBuf.readUInt8(i)),
            sigilsHeld: Array.from({ length: 24 }, (_, i) => sigilsBuf.readUInt8(i)),
            storyFlags: byteList(storyBuf, 0, VS_STORY.BYTES),
            chestsOpened: Array.from({ length: CHEST_COUNT }, (_, i) => chestsBuf.readUInt8(i)),
            killFlags: Array.from({ length: KILL_WORDS }, (_, i) => killBuf.readUInt32LE(4 * i)),
            ashley,
            actors,
        };
    });

    return sampled?.value ?? null;
}

export const vsSource: GamePlugin = {
    gameId: VS_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [VS_US_BUILD, { region: 'Vagrant Story (US, SLUS-01040, rood-reverse matching)' }],
    ]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readVsRaw(memory);
            return raw ? vsState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
