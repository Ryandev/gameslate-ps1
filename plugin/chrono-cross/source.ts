import type { GameState, NpcActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    ADDR,
    BATTLE_COMBATANT,
    CC_CHEST_FLAGS,
    CC_CHESTS_SET,
    FIELD_ENTITY,
    GRID_WORD,
    INVENTORY_LIMITS,
    OVERLAY,
    SCRIPT_ROOM,
    SCRIPT_VARS_BYTES,
    STAT_REC,
    SUBMODE,
} from './addresses.js';
import { CC_US_CD1_BUILD, CC_US_CD2_BUILD } from './assets.js';
import {
    CC_CHARACTERS,
    characterNameForSlot,
    EMPTY_PARTY_SLOT,
    LYNX_MODEL_ID,
    LYNX_SPEC,
} from './characters.js';
import { CC_TRACKED, type CcEvidenceGroup } from './evidence.js';
import { CC_CONSUMABLES, CC_GEAR_NAMES, CC_KEY_ITEMS, CC_MATERIALS } from './items.js';
import { isSomebody, readRoomAnswers, type Answer } from './people.js';
import { isAttractDemoRoom, isWorldMapRoom, locationIdForRoom } from './places.js';

export const GAME_ID = 'chrono-cross';

const ANGLE_UNITS = 4096;
const ANGLE_MASK = 0x0fff;
const INPUT_LOCK_BIT = 0x0002;

export interface RawCharStat {
    readonly slot: number;
    readonly modelId: number;
    readonly innateBit: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly str: number;
    readonly res: number;
    readonly dex: number;
    readonly agl: number;
    readonly mag: number;
    readonly mres: number;
    readonly weaponId: number;
    readonly armorId: number;
    readonly accessories: readonly [number, number, number];
    /** Total equipped consumable counts on this character's 48-cell Element Grid (elementId -> qty). */
    readonly gridConsumables: Readonly<Record<number, number>>;
}

export interface RawFieldActor {
    readonly index: number;
    readonly actorId: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
    readonly playerMoves: boolean;
    readonly visibleActor: boolean;
    /** Bones in its body; 0 without one. */
    readonly bones: number;
    readonly answer: Answer;
}

export interface RawBattleCombatant {
    readonly slot: number;
    /** Its bit in the battle's slot mask: a beaten enemy loses it. */
    readonly present: boolean;
    readonly hp: number;
    readonly maxHp: number;
    readonly stamina: number;
}

export interface CcRaw {
    readonly masterMode: number;
    readonly overlayTag: number;
    readonly screenSubmode: number;
    readonly menuOverlayTag: number;
    readonly discNumber: 1 | 2;
    readonly playtimeFrames: number;
    readonly loadedRoomId: number;
    readonly targetRoomId: number;
    readonly roomFilesReady: number;
    readonly fieldExitCode: number;
    readonly fieldGflags: number;
    readonly fieldSubmenuOpen?: boolean;
    readonly dialogOpen: boolean;
    readonly scenario: number;
    readonly newGamePlusMode: number;
    readonly gold: number;
    readonly starsTotal: number;
    readonly starsAvailable: number;
    readonly activeParty: readonly [number, number, number];
    readonly recruitedLo: number;
    readonly recruitedHi: number;
    readonly keyItemsLo: number;
    readonly keyItemsHi: number;
    readonly chars: readonly RawCharStat[];
    /** Material & equipment item ID -> total unequipped inventory quantity. */
    readonly itemQuantities: Readonly<Record<number, number>>;
    /** Element ID -> unallocated stock quantity. */
    readonly elemStockQuantities: Readonly<Record<number, number>>;
    /** 1,024-byte (`0x400`) persistent Field VM `g_script_vars` bit/variable array. */
    readonly scriptVars: readonly number[];
    /** `CC_CHEST_FLAGS` of the save's copy, which a battle and a room loading leave alone. */
    readonly chestFlagBytes: readonly number[];
    /** Present only when `field.prg` is loaded and room files are ready (`FIELD_EXIT_CODE == 0`). */
    readonly field: {
        readonly controlledEntity: number;
        readonly partyEntityIdx: readonly [number, number, number];
        readonly entities: readonly RawFieldActor[];
    } | null;
    /** Present only when `battle.prg` is active (`OVERLAY_TAG == 8`). */
    readonly battle: {
        readonly groupId: number;
        readonly combatants: readonly RawBattleCombatant[];
    } | null;
}

type ClassifiedMode =
    | { phase: 'loading'; inGame: false }
    | { phase: 'title'; inGame: false }
    | { phase: 'loading'; inGame: true; inBattle: false }
    | { phase: 'paused'; inGame: true; inBattle: false }
    | { phase: 'in_stage'; inGame: true; inBattle: boolean };

/** The room whose people and camera are in memory: through a door, the old one until the new one's set-up is done
 * (0 for an instant in it), so until then the people in memory are placed nowhere. */
const setUpRoomOf = (raw: CcRaw): number =>
    (raw.scriptVars[SCRIPT_ROOM] ?? 0) | ((raw.scriptVars[SCRIPT_ROOM + 1] ?? 0) << 8);

function activeFieldRoomOf(raw: CcRaw): number {
    if (raw.loadedRoomId > 0 && raw.loadedRoomId !== 0xffff) {
        return raw.loadedRoomId;
    }
    const scriptRoom = setUpRoomOf(raw);
    if (scriptRoom > 0 && scriptRoom !== 0xffff) {
        return scriptRoom;
    }
    return raw.targetRoomId;
}

function classifyMode(raw: CcRaw): ClassifiedMode | null {
    const masterHigh = (raw.masterMode >>> 4) & 0x0f;
    if (raw.overlayTag === OVERLAY.BOOT || raw.overlayTag === OVERLAY.MIYATEST || masterHigh === 0) {
        return { phase: 'loading', inGame: false };
    }
    if (
        raw.overlayTag === OVERLAY.TITLE ||
        raw.screenSubmode === SUBMODE.TITLE ||
        masterHigh === 5
    ) {
        return { phase: 'title', inGame: false };
    }
    /* Opening movie (room 8) and Title attract demos (rooms 10..21) run inside `field.prg` */
    if (
        raw.overlayTag === OVERLAY.FIELD &&
        (raw.targetRoomId === 8 || isAttractDemoRoom(raw.targetRoomId))
    ) {
        return { phase: 'title', inGame: false };
    }
    if (
        raw.overlayTag === OVERLAY.BATTLE ||
        raw.screenSubmode === SUBMODE.BATTLE ||
        masterHigh === 8 ||
        masterHigh === 9
    ) {
        return { phase: 'in_stage', inGame: true, inBattle: true };
    }
    if (
        raw.overlayTag === OVERLAY.FIELD &&
        (raw.screenSubmode === SUBMODE.MENU || raw.fieldSubmenuOpen === true)
    ) {
        return { phase: 'paused', inGame: true, inBattle: false };
    }
    if (raw.overlayTag === OVERLAY.FIELD) {
        /*
         * Per `SLUS_010.41` `0x8001ABFC..0x8001AC48` and `field.prg` `0x800A5590..0x800A5594`:
         * - `0x8007E6A8` (`loadedRoomId`) holds the streaming room ID while CD I/O is in flight
         *   and resets to `0xFFFF` once unpacked (unit-test fixtures may also set `loaded == target`
         *   with `roomFilesReady == 1`).
         * - `0x8007E7B8` (`roomFilesReady`) is `0` when idle/ready and non-zero while CD I/O runs
         *   (unless `loadedRoomId === targetRoomId` in legacy fixtures).
         */
        const legacyReady = raw.roomFilesReady === 1 && raw.loadedRoomId === raw.targetRoomId;
        const hwIdleReady =
            raw.roomFilesReady === 0 &&
            (raw.loadedRoomId === 0xffff || raw.loadedRoomId === raw.targetRoomId);
        if (raw.fieldExitCode !== 0 || (!legacyReady && !hwIdleReady)) {
            return { phase: 'loading', inGame: true, inBattle: false };
        }
        return { phase: 'in_stage', inGame: true, inBattle: false };
    }
    return null;
}

const isBitSet64 = (lo: number, hi: number, bitIndex: number): boolean =>
    bitIndex < 32 ? ((lo >>> bitIndex) & 1) !== 0 : ((hi >>> (bitIndex - 32)) & 1) !== 0;

const facingToDeg = (facing: number): number =>
    ((facing & ANGLE_MASK) * 360) / ANGLE_UNITS;

const isCharacter = ({ actorId }: RawFieldActor): boolean => actorId < CC_CHARACTERS.length || actorId === LYNX_MODEL_ID;

function resolveFieldActors(
    raw: CcRaw,
    activeRoom: number,
): {
    position: GameState['position'];
    npcs: NpcActor[] | undefined;
} {
    if (!raw.field) return { position: null, npcs: undefined };
    const { controlledEntity, partyEntityIdx, entities } = raw.field;
    /* On the World Map's sea the party is hidden where it boarded, and the boat moves */
    const leaderIdx =
        controlledEntity !== FIELD_ENTITY.NO_CONTROLLED && controlledEntity < entities.length
            ? controlledEntity
            : (entities.find(ent => ent.playerMoves)?.index ?? partyEntityIdx[0]);
    const playerEnt = leaderIdx < entities.length ? entities[leaderIdx] : undefined;
    const position: GameState['position'] = playerEnt
        ? {
              x: playerEnt.x,
              y: 0 - playerEnt.y, /* the game's runs down */
              z: playerEnt.z,
              headingDeg: facingToDeg(playerEnt.facing),
              roomId: activeRoom,
          }
        : null;

    const slot0Model = raw.chars[0]?.modelId ?? 0;
    const npcs: NpcActor[] = entities
        /* what else stands on the World Map is a ship, never someone to talk to */
        .filter(ent => ent.visibleActor && ent.index !== leaderIdx && !isWorldMapRoom(activeRoom))
        /* the party's others stand beside the leader, or apart in a scene (CC-33); a curtain or a statue is nobody (CC-32) */
        .filter(ent => isCharacter(ent) || isSomebody(ent))
        .map(ent => ({
            id: `npc-${ent.index}`,
            label:
                isCharacter(ent)
                    ? characterNameForSlot(
                          ent.actorId === LYNX_MODEL_ID ? 0 : ent.actorId,
                          ent.actorId === LYNX_MODEL_ID ? LYNX_MODEL_ID : slot0Model,
                      )
                    : 'Resident',
            x: ent.x,
            y: 0 - ent.y,
            z: ent.z,
            headingDeg: facingToDeg(ent.facing),
            roomId: activeRoom,
        }));
    return { position, npcs };
}

/* Which evidence group each part of the inventory rests on */
const INVENTORY_GROUPS = ['keyItems', 'roster', 'elements', 'materials'] as const;
type InventoryGroup = (typeof INVENTORY_GROUPS)[number];

function inventoryIdsOf(group: InventoryGroup): string[] {
    switch (group) {
        case 'keyItems':
            return CC_KEY_ITEMS.map(k => k.id);
        case 'roster':
            return [...CC_CHARACTERS.map(ch => ch.id), LYNX_SPEC.id];
        case 'elements':
            return CC_CONSUMABLES.map(c => c.id);
        case 'materials':
            return CC_MATERIALS.map(m => m.id);
    }
}

function buildInventoryAndCounts(
    raw: CcRaw,
    tracked: ReadonlySet<CcEvidenceGroup>,
): {
    /** absent when no part of the inventory is tracked */
    inventory: string[] | undefined;
    unread: string[];
    itemCounters: Record<string, number>;
    recruitedCount: number;
} {
    const held: Record<InventoryGroup, string[]> = {
        keyItems: [],
        roster: [],
        elements: [],
        materials: [],
    };
    const itemCounters: Record<string, number> = {};
    const slot0Model = raw.chars[0]?.modelId ?? 0;

    /* 1. Key items (64-bit bitmask at 0x800712D8) */
    for (const keyItem of CC_KEY_ITEMS) {
        if (isBitSet64(raw.keyItemsLo, raw.keyItemsHi, keyItem.code - 1)) {
            held.keyItems.push(keyItem.id);
        }
    }

    /* 2. Recruited characters (44-bit bitmask at 0x800719A0 + Active Party fallback) */
    const recruitedSlots = new Set<number>();
    for (let slot = 0; slot < CC_CHARACTERS.length; slot++) {
        if (isBitSet64(raw.recruitedLo, raw.recruitedHi, slot)) recruitedSlots.add(slot);
    }
    for (const partySlot of raw.activeParty) {
        if (partySlot < CC_CHARACTERS.length) recruitedSlots.add(partySlot);
    }
    for (const charSpec of CC_CHARACTERS) {
        if (!recruitedSlots.has(charSpec.slot)) continue;
        if (charSpec.slot === 0 && slot0Model === LYNX_MODEL_ID) {
            held.roster.push(LYNX_SPEC.id);
        } else {
            held.roster.push(charSpec.id);
        }
    }

    /* 3. Consumable elements (unallocated stock + recruited characters' Element Grids) */
    for (const cons of CC_CONSUMABLES) {
        let total = raw.elemStockQuantities[cons.elementId] ?? 0;
        for (const slot of recruitedSlots) {
            total += raw.chars[slot]?.gridConsumables[cons.elementId] ?? 0;
        }
        if (total > 0) {
            held.elements.push(cons.id);
            if (tracked.has('elements')) itemCounters[cons.countId] = total;
        }
    }

    /* 4. Smithing materials */
    for (const mat of CC_MATERIALS) {
        const qty = raw.itemQuantities[mat.itemId] ?? 0;
        if (qty > 0) {
            held.materials.push(mat.id);
            if (tracked.has('materials')) itemCounters[mat.countId] = qty;
        }
    }

    /* A part not tracked reads unknown (`inventoryUnread`), never not held */
    const on = INVENTORY_GROUPS.filter(g => tracked.has(g));
    const off = INVENTORY_GROUPS.filter(g => !tracked.has(g));
    return {
        inventory: on.length > 0 ? on.flatMap(g => held[g]) : undefined,
        unread: on.length > 0 ? off.flatMap(inventoryIdsOf) : [],
        itemCounters,
        recruitedCount: recruitedSlots.size,
    };
}

/**
 * The battle table, once it is one. While `battle.prg` loads or leaves, its memory is empty or
 * still the field's: a fight has its leader in, and no one's HP is negative or above its maximum.
 */
function fightOf(raw: CcRaw): readonly RawBattleCombatant[] | null {
    const table = raw.battle?.combatants;
    if (!table?.some(c => c.slot === 0 && c.present && c.maxHp > 0)) return null;
    return table.every(c => c.hp >= 0 && c.hp <= c.maxHp) ? table : null;
}

function partyStatsOf(
    raw: CcRaw,
    partyIndex: 0 | 1 | 2,
    inBattle: boolean,
    battleTracked: boolean,
): { charStat: RawCharStat; hp: number | null; maxHp: number | null } | null {
    const charSlot = raw.activeParty[partyIndex];
    if (charSlot === undefined || charSlot === EMPTY_PARTY_SLOT) return null;
    const charStat = raw.chars[charSlot];
    if (!charStat) return null;
    if (inBattle) {
        /* In battle the HP is the battle table's (untracked: left out, never the stale saved HP) */
        if (!battleTracked) return { charStat, hp: null, maxHp: null };
        const live = fightOf(raw)?.find(c => c.slot === partyIndex && c.present);
        if (live && live.maxHp > 0) {
            return { charStat, hp: live.hp, maxHp: live.maxHp };
        }
        /* In battle without a live combatant table, never present stale saved HP as live HP */
        return { charStat, hp: null, maxHp: null };
    }
    return { charStat, hp: charStat.hp, maxHp: charStat.maxHp };
}

/** Pure decoder: turns one sampled `CcRaw` snapshot into a validated `GameState`, or `null` on invalid state. */
/* Disc 2 reuses room slots 458..530 for its own places. Untracked, only a room both discs' tables
 * agree on resolves; the others are no place (a null sample), never Disc 1's place for the slot. */
function locationOf(
    room: number,
    disc: 1 | 2,
    tracked: ReadonlySet<CcEvidenceGroup>,
): string | null {
    if (disc === 1 || tracked.has('disc2')) return locationIdForRoom(room, disc);
    const onDisc1 = locationIdForRoom(room, 1);
    return onDisc1 === locationIdForRoom(room, 2) ? onDisc1 : null;
}

export function ccState(
    raw: CcRaw,
    asOf: number,
    tracked: ReadonlySet<CcEvidenceGroup> = CC_TRACKED,
): GameState | null {
    const mode = classifyMode(raw);
    if (!mode) return null;
    if (!mode.inGame) {
        return {
            phase: mode.phase,
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    const nextRoom =
        mode.phase === 'loading' ? raw.targetRoomId : activeFieldRoomOf(raw);
    /* Through a door the place stays the one still set up: with no position to go by, the app would open the
     * next place at its first room (CC-20). For an instant in the set-up no room is named, and the door's is. */
    const setUpRoom = setUpRoomOf(raw);
    const isChanging = mode.phase === 'in_stage' && !mode.inBattle && setUpRoom !== nextRoom;
    const activeRoom = isChanging && locationIdForRoom(setUpRoom, raw.discNumber) !== null ? setUpRoom : nextRoom;
    const locationId = locationOf(activeRoom, raw.discNumber, tracked);
    if (locationId === null) return null;

    const { position, npcs } =
        mode.phase === 'in_stage' && !mode.inBattle && !isChanging
            ? resolveFieldActors(raw, activeRoom)
            : { position: null, npcs: undefined };

    const { inventory, unread, itemCounters, recruitedCount } = buildInventoryAndCounts(
        raw,
        tracked,
    );
    const battleTracked = tracked.has('battle');
    const p1 = partyStatsOf(raw, 0, mode.inBattle, battleTracked);
    const p2 = partyStatsOf(raw, 1, mode.inBattle, battleTracked);
    const p3 = partyStatsOf(raw, 2, mode.inBattle, battleTracked);
    /* stars, gold, the story and HP as the game holds them, a hacked save's included
     * (fail-loud.md, "The game's own value", decided 2026-12-17) */

    /* a beaten enemy leaves the mask but keeps its maximum: with none in the table, the count isn't known */
    const enemies = (mode.inBattle ? (fightOf(raw) ?? []) : []).filter(
        c => c.slot >= BATTLE_COMBATANT.PARTY_SLOTS && c.maxHp > 0,
    );
    const alive = enemies.filter(c => c.present && c.hp > 0);
    const leadEnemy = alive[0];
    const slot0Model = raw.chars[0]?.modelId ?? 0;

    const counters: Record<string, number> = {
        stars: raw.starsTotal,
        starsAvailable: raw.starsAvailable,
        gold: raw.gold,
        ...(tracked.has('roster') ? { recruitedCount } : {}),
        ...(tracked.has('story') ? { scenario: raw.scenario } : {}),
        ...(tracked.has('disc2') ? { disc: raw.discNumber } : {}),
        playtimeMs: Math.round((raw.playtimeFrames * 1000) / 60),
        ...itemCounters,
    };

    if (p1) {
        if (p1.hp !== null && p1.maxHp !== null) {
            counters.hp = p1.hp;
            counters.maxHp = p1.maxHp;
        }
        counters.str = p1.charStat.str;
        counters.res = p1.charStat.res;
        counters.dex = p1.charStat.dex;
        counters.agl = p1.charStat.agl;
        counters.mag = p1.charStat.mag;
        counters.mres = p1.charStat.mres;
        counters.party1Slot = p1.charStat.slot;
        counters.party1Weapon = p1.charStat.weaponId;
        counters.party1Armor = p1.charStat.armorId;
    }
    if (p2) {
        if (p2.hp !== null && p2.maxHp !== null) {
            counters.p2Hp = p2.hp;
            counters.p2MaxHp = p2.maxHp;
        }
        counters.p2Str = p2.charStat.str;
        counters.p2Mag = p2.charStat.mag;
        counters.party2Slot = p2.charStat.slot;
    }
    if (p3) {
        if (p3.hp !== null && p3.maxHp !== null) {
            counters.p3Hp = p3.hp;
            counters.p3MaxHp = p3.maxHp;
        }
        counters.p3Str = p3.charStat.str;
        counters.p3Mag = p3.charStat.mag;
        counters.party3Slot = p3.charStat.slot;
    }
    if (mode.inBattle && battleTracked) {
        if (enemies.length > 0) counters.battleEnemies = alive.length;
        if (raw.battle) counters.battleGroupId = raw.battle.groupId;
        if (leadEnemy) {
            counters.enemyHp = leadEnemy.hp;
            counters.enemyMaxHp = leadEnemy.maxHp;
        }
    }

    const cutsceneLock =
        !mode.inBattle &&
        mode.phase === 'in_stage' &&
        ((raw.fieldGflags & INPUT_LOCK_BIT) !== 0 || raw.dialogOpen);

    return {
        phase: mode.phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        ...(mode.phase === 'in_stage' && !mode.inBattle && npcs !== undefined ? { npcs } : {}),
        ...(inventory !== undefined ? { inventory } : {}),
        ...(unread.length > 0 ? { inventoryUnread: unread } : {}),
        objectives: {},
        flags: {
            ...(battleTracked ? { inBattle: mode.inBattle } : {}),
            ...(tracked.has('worldMap') ? { worldMap: isWorldMapRoom(activeRoom) } : {}),
            ...(tracked.has('roster') ? { lynxForm: slot0Model === LYNX_MODEL_ID } : {}),
            ...(tracked.has('newGamePlus') ? { newGamePlus: raw.newGamePlusMode === 2 } : {}),
            dialogOpen: raw.dialogOpen,
            cutsceneLock,
            ...(tracked.has('shop')
                ? { shopOpen: mode.phase === 'paused' && raw.menuOverlayTag === 0x0c }
                : {}),
        },
        ...(tracked.has('chests') ? { flagSets: { [CC_CHESTS_SET]: [...raw.chestFlagBytes] } } : {}),
        counters,
    };
}

const addr = (guest: number) => BigInt(guest >>> 0);

function readGridConsumables(
    statBytes: { readUInt16LE(o: number): number },
    statBase: number,
    nibbleBytes: { readUInt8(o: number): number },
    nibbleBase: number,
): Record<number, number> {
    const counts: Record<number, number> = {};
    for (let cell = 0; cell < STAT_REC.GRID_SLOTS; cell++) {
        const word = statBytes.readUInt16LE(statBase + STAT_REC.ELEMENT_GRID + 2 * cell);
        if ((word & GRID_WORD.CLOSED_BIT) !== 0) continue;
        const elemId = word & GRID_WORD.ELEMENT_ID_MASK;
        if (elemId < 97 || elemId > 107) continue;
        const packed = nibbleBytes.readUInt8(nibbleBase + (cell >>> 1));
        const qty = (cell & 1) === 0 ? packed & 0x0f : (packed >>> 4) & 0x0f;
        if (qty > 0) counts[elemId] = (counts[elemId] ?? 0) + qty;
    }
    return counts;
}

function readChars(memory: GameMemory): RawCharStat[] | null {
    const statBlock = memory.read(addr(ADDR.CHAR_STATS), STAT_REC.COUNT * STAT_REC.STRIDE);
    const gridQtyBlock = memory.read(
        addr(ADDR.GRID_CONSUMABLE_QTY),
        STAT_REC.COUNT * INVENTORY_LIMITS.GRID_NIBBLE_BYTES_PER_CHAR,
    );
    if (!statBlock || !gridQtyBlock) return null;
    return Array.from({ length: STAT_REC.COUNT }, (_, slot): RawCharStat => {
        const base = slot * STAT_REC.STRIDE;
        const nibBase = slot * INVENTORY_LIMITS.GRID_NIBBLE_BYTES_PER_CHAR;
        return {
            slot,
            modelId: statBlock.readUInt8(base + STAT_REC.MODEL_ID),
            innateBit: statBlock.readUInt8(base + STAT_REC.INNATE_COLOR),
            hp: statBlock.readUInt16LE(base + STAT_REC.CURRENT_HP),
            maxHp: statBlock.readUInt16LE(base + STAT_REC.MAX_HP),
            str: statBlock.readUInt8(base + STAT_REC.STRENGTH),
            res: statBlock.readUInt8(base + STAT_REC.RESILIENCE),
            dex: statBlock.readUInt8(base + STAT_REC.DEXTERITY),
            agl: statBlock.readUInt8(base + STAT_REC.AGILITY),
            mag: statBlock.readUInt8(base + STAT_REC.MAGIC),
            mres: statBlock.readUInt8(base + STAT_REC.MAGIC_RES),
            weaponId: statBlock.readUInt16LE(base + STAT_REC.WEAPON_ID),
            armorId: statBlock.readUInt16LE(base + STAT_REC.ARMOR_ID),
            accessories: [
                statBlock.readUInt16LE(base + STAT_REC.ACCESSORY_1),
                statBlock.readUInt16LE(base + STAT_REC.ACCESSORY_2),
                statBlock.readUInt16LE(base + STAT_REC.ACCESSORY_3),
            ],
            gridConsumables: readGridConsumables(statBlock, base, gridQtyBlock, nibBase),
        };
    });
}

function readIdQtyTable(
    memory: GameMemory,
    idsAddr: number,
    qtyAddr: number,
    slotCount: number,
): Record<number, number> | null {
    const ids = memory.read(addr(idsAddr), slotCount * 2);
    const qtys = memory.read(addr(qtyAddr), slotCount);
    if (!ids || !qtys) return null;
    const out: Record<number, number> = {};
    for (let i = 0; i < slotCount; i++) {
        const id = ids.readUInt16LE(2 * i);
        const qty = qtys.readUInt8(i);
        if (id > 0 && qty > 0) out[id] = (out[id] ?? 0) + qty;
    }
    return out;
}

/* the longest script on either disc is 22,152 bytes */
const SCRIPT_BYTES = 0x6000;
const RAM_END = 0x80200000;

/** Whether the bytes both start with are the same, four at a time: this runs every poll. */
function startsAlike(one: Uint8Array, other: Uint8Array, length: number): boolean {
    const [a, b] = [one, other].map(bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    if (!a || !b || a.byteLength < length || b.byteLength < length) return false;
    let at = 0;
    for (; at + 4 <= length; at += 4) if (a.getUint32(at) !== b.getUint32(at)) return false;
    for (; at < length; at++) if (a.getUint8(at) !== b.getUint8(at)) return false;
    return true;
}

/**
 * How a room's entities answer. The script is walked whole once, and again whenever a byte the answers came
 * from differs: a room's number, and where its script lies, can both be there before the script is unpacked.
 */
export type AnswerReader = (memory: GameMemory) => { ok: true; answers: readonly Answer[] } | { ok: false };

export function answerReader(): AnswerReader {
    let last: { readonly script: Uint8Array; readonly answers: readonly Answer[] } | null = null;
    return memory => {
        const script = memory.read(addr(ADDR.FIELD_SCRIPT_PTR), 4)?.readUInt32LE(0);
        if (script === undefined) return { ok: false };
        /* no script set up yet: nobody can be told apart, so nobody is marked */
        if (script < FIELD_ENTITY.MIN_HEAP_PTR || script >= FIELD_ENTITY.MAX_HEAP_PTR) return { ok: true, answers: [] };
        const bytes = memory.read(addr(script), Math.min(SCRIPT_BYTES, RAM_END - script));
        if (!bytes) return { ok: false };
        if (last && startsAlike(last.script, bytes.data, last.script.length)) return { ok: true, answers: last.answers };
        const read = readRoomAnswers(bytes.data);
        if (!read) return { ok: true, answers: [] };
        last = { script: bytes.data.slice(0, read.bytesRead), answers: read.answers };
        return { ok: true, answers: read.answers };
    };
}

function readFieldEntities(
    memory: GameMemory,
    readAnswers: AnswerReader,
): { ok: true; field: CcRaw['field'] } | { ok: false } {
    const count = memory.read(addr(ADDR.FIELD_ENTITY_COUNT), 4)?.readUInt32LE(0);
    const arrayPtr = memory.read(addr(ADDR.FIELD_ENTITY_ARRAY_PTR), 4)?.readUInt32LE(0);
    const controlled = memory.read(addr(ADDR.FIELD_CONTROLLED_ENTITY), 2)?.readUInt16LE(0);
    const partyIdxBuf = memory.read(addr(ADDR.PARTY_ENTITY_IDX), 12);
    if (
        count === undefined ||
        arrayPtr === undefined ||
        controlled === undefined ||
        !partyIdxBuf
    ) {
        return { ok: false };
    }
    if (
        count < 1 ||
        count > FIELD_ENTITY.MAX_COUNT ||
        arrayPtr < FIELD_ENTITY.MIN_HEAP_PTR ||
        arrayPtr + count * FIELD_ENTITY.STRIDE > FIELD_ENTITY.MAX_HEAP_PTR
    ) {
        return { ok: true, field: null };
    }
    const entityBuf = memory.read(addr(arrayPtr), count * FIELD_ENTITY.STRIDE);
    const read = readAnswers(memory);
    if (!entityBuf || !read.ok) return { ok: false };

    const bones = Array.from({ length: count }, (_, index) => {
        const body = entityBuf.readUInt32LE(index * FIELD_ENTITY.STRIDE + FIELD_ENTITY.BODY_PTR);
        if (body < FIELD_ENTITY.MIN_HEAP_PTR || body >= FIELD_ENTITY.MAX_HEAP_PTR) return 0;
        return memory.read(addr(body + FIELD_ENTITY.BODY_BONES), 2)?.readUInt16LE(0);
    });
    if (bones.includes(undefined)) return { ok: false };

    const entities: RawFieldActor[] = Array.from({ length: count }, (_, index) => {
        const base = index * FIELD_ENTITY.STRIDE;
        const flags38 = entityBuf.readUInt32LE(base + FIELD_ENTITY.FLAGS38);
        return {
            index,
            actorId: entityBuf.readUInt16LE(base + FIELD_ENTITY.ACTOR_ID),
            x: entityBuf.readInt16LE(base + FIELD_ENTITY.POS_X_S16),
            y: entityBuf.readInt16LE(base + FIELD_ENTITY.POS_Y_S16),
            z: entityBuf.readInt16LE(base + FIELD_ENTITY.POS_Z_S16),
            facing: entityBuf.readUInt16LE(base + FIELD_ENTITY.FACING_U16),
            playerMoves: (flags38 & FIELD_ENTITY.PLAYER_MOVES_BIT) !== 0,
            visibleActor: (flags38 & FIELD_ENTITY.HIDDEN_OR_CONTROLLER_MASK) === 0,
            bones: bones[index] ?? 0,
            /* a script that doesn't know this entity says nothing for it */
            answer: read.answers[index] ?? 'none',
        };
    });

    return {
        ok: true,
        field: {
            controlledEntity: controlled,
            partyEntityIdx: [
                partyIdxBuf.readUInt32LE(0),
                partyIdxBuf.readUInt32LE(4),
                partyIdxBuf.readUInt32LE(8),
            ],
            entities,
        },
    };
}

function readBattleState(memory: GameMemory): CcRaw['battle'] {
    const groupId = memory.read(addr(ADDR.BATTLE_GROUP_ID), 2)?.readUInt16LE(0);
    const slotMask = memory.read(addr(ADDR.BATTLE_SLOT_MASK), 2)?.readUInt16LE(0);
    const buf = memory.read(
        addr(ADDR.BATTLE_COMBATANTS),
        BATTLE_COMBATANT.SLOTS * BATTLE_COMBATANT.STRIDE,
    );
    if (groupId === undefined || slotMask === undefined || !buf) return null;
    const combatants: RawBattleCombatant[] = [];
    for (let slot = 0; slot < BATTLE_COMBATANT.SLOTS; slot++) {
        const base = slot * BATTLE_COMBATANT.STRIDE;
        combatants.push({
            slot,
            present: ((slotMask >>> slot) & 1) === 1,
            hp: buf.readInt16LE(base + BATTLE_COMBATANT.CURRENT_HP),
            maxHp: buf.readUInt16LE(base + BATTLE_COMBATANT.MAX_HP),
            stamina: buf.readInt16LE(base + BATTLE_COMBATANT.STAMINA),
        });
    }
    return { groupId, combatants };
}

export function readCcRaw(memory: GameMemory, readAnswers: AnswerReader = answerReader()): CcRaw | null {
    const readFrame = () =>
        memory.read(addr(ADDR.PLAYTIME_FRAMES), 4)?.readUInt32LE(0) ?? null;

    const sampled = seqlockSample(readFrame, () => {
        const subDisc = memory.read(addr(ADDR.SCREEN_SUBMODE), 2);
        const playtime = memory.read(addr(ADDR.PLAYTIME_FRAMES), 4)?.readUInt32LE(0);
        const masterMode = memory.read(addr(ADDR.MASTER_MODE), 1)?.readUInt8(0);
        const overlayTag = memory.read(addr(ADDR.OVERLAY_TAG), 4)?.readUInt32LE(0);
        const loadedRoom = memory.read(addr(ADDR.LOADED_ROOM_ID), 2)?.readUInt16LE(0);
        const targetRoom = memory.read(addr(ADDR.TARGET_ROOM_ID), 2)?.readUInt16LE(0);
        const roomReady = memory.read(addr(ADDR.ROOM_FILES_READY), 1)?.readUInt8(0);
        const fieldExit = memory.read(addr(ADDR.FIELD_EXIT_CODE), 4)?.readUInt32LE(0);
        const scenario = memory.read(addr(ADDR.SCENARIO), 2)?.readUInt16LE(0);
        const ngPlus = memory.read(addr(ADDR.NEW_GAME_PLUS_MODE), 2)?.readUInt16LE(0);
        const keyMask = memory.read(addr(ADDR.KEY_ITEMS_MASK), 8);
        const recMask = memory.read(addr(ADDR.RECRUITED_MASK), 8);
        const goldParty = memory.read(addr(ADDR.GOLD), 7);
        const stars = memory.read(addr(ADDR.STARS_TOTAL), 4);
        const chars = readChars(memory);
        const itemQuantities = readIdQtyTable(
            memory,
            ADDR.ITEM_INV_IDS,
            ADDR.ITEM_INV_QTY,
            INVENTORY_LIMITS.ITEM_SLOTS,
        );
        const elemStockQuantities = readIdQtyTable(
            memory,
            ADDR.ELEM_STOCK_IDS,
            ADDR.ELEM_STOCK_QTY,
            INVENTORY_LIMITS.ELEM_STOCK_SLOTS,
        );
        if (
            !subDisc ||
            playtime === undefined ||
            masterMode === undefined ||
            overlayTag === undefined ||
            loadedRoom === undefined ||
            targetRoom === undefined ||
            roomReady === undefined ||
            fieldExit === undefined ||
            scenario === undefined ||
            ngPlus === undefined ||
            !keyMask ||
            !recMask ||
            !goldParty ||
            !stars ||
            !chars ||
            !itemQuantities ||
            !elemStockQuantities
        ) {
            return null;
        }

        const screenSubmode = subDisc.readUInt8(0);
        const rawDisc = subDisc.readUInt8(1);
        const preGameMode =
            overlayTag === OVERLAY.BOOT ||
            overlayTag === OVERLAY.MIYATEST ||
            overlayTag === OVERLAY.TITLE ||
            screenSubmode === SUBMODE.TITLE ||
            ((masterMode >>> 4) & 0x0f) === 0 ||
            ((masterMode >>> 4) & 0x0f) === 5 ||
            (overlayTag === OVERLAY.FIELD &&
                (targetRoom === 8 || isAttractDemoRoom(targetRoom)));
        let discNumber: 1 | 2;
        if (rawDisc === 1 || rawDisc === 2) {
            discNumber = rawDisc;
        } else if (rawDisc === 0 && memory.buildId === CC_US_CD2_BUILD) {
            discNumber = 2;
        } else if (rawDisc === 0 && preGameMode) {
            discNumber = 1;
        } else {
            return null;
        }

        let fieldGflags = 0;
        let fieldSubmenuOpen = false;
        let dialogOpen = false;
        let field: CcRaw['field'] = null;
        let liveFieldParty: readonly [number, number, number] | null = null;
        if (overlayTag === OVERLAY.FIELD) {
            const rawGflags = memory.read(addr(ADDR.FIELD_GFLAGS), 4)?.readUInt32LE(0);
            const rawSubmenu = memory.read(addr(ADDR.FIELD_SUBMENU_OPEN), 1)?.readUInt8(0);
            const dlg = memory.read(addr(ADDR.FIELD_DIALOG_OPEN), 4)?.readUInt32LE(0);
            const fieldPartyBuf = memory.read(addr(ADDR.FIELD_ACTIVE_PARTY), 12);
            if (
                rawGflags === undefined ||
                rawSubmenu === undefined ||
                dlg === undefined ||
                !fieldPartyBuf
            ) {
                return null;
            }
            fieldGflags = rawGflags;
            fieldSubmenuOpen = rawSubmenu !== 0;
            dialogOpen = dlg !== 0;
            const fp0 = fieldPartyBuf.readUInt32LE(0);
            const fp1 = fieldPartyBuf.readUInt32LE(4);
            const fp2 = fieldPartyBuf.readUInt32LE(8);
            if (
                targetRoom !== 8 &&
                !isAttractDemoRoom(targetRoom) &&
                (fp0 < STAT_REC.COUNT || fp1 < STAT_REC.COUNT || fp2 < STAT_REC.COUNT)
            ) {
                liveFieldParty = [
                    fp0 < STAT_REC.COUNT ? fp0 : 0xff,
                    fp1 < STAT_REC.COUNT ? fp1 : 0xff,
                    fp2 < STAT_REC.COUNT ? fp2 : 0xff,
                ];
            }
            const readyInField =
                fieldExit === 0 &&
                targetRoom !== 8 &&
                !isAttractDemoRoom(targetRoom) &&
                ((roomReady === 1 && loadedRoom === targetRoom) ||
                    (roomReady === 0 && (loadedRoom === 0xffff || loadedRoom === targetRoom)));
            if (readyInField) {
                const fieldRead = readFieldEntities(memory, readAnswers);
                if (!fieldRead.ok) return null;
                field = fieldRead.field;
            }
        }

        let menuOverlayTag = 0;
        if (screenSubmode === SUBMODE.MENU || fieldSubmenuOpen) {
            const rawMenuTag = memory.read(addr(ADDR.MENU_OVERLAY_TAG), 4)?.readUInt32LE(0);
            if (rawMenuTag === undefined) return null;
            menuOverlayTag = rawMenuTag;
        }

        let battle: CcRaw['battle'] = null;
        if (overlayTag === OVERLAY.BATTLE) {
            battle = readBattleState(memory);
            if (!battle) return null;
        }
        const scriptVarsAddr =
            overlayTag === OVERLAY.FIELD &&
            targetRoom !== 8 &&
            !isAttractDemoRoom(targetRoom)
                ? ADDR.FIELD_SCRIPT_VARS
                : ADDR.SCENARIO;
        const scriptVarsBuf = memory.read(addr(scriptVarsAddr), SCRIPT_VARS_BYTES);
        if (!scriptVarsBuf) return null;
        const scriptVars = Array.from(scriptVarsBuf.data);
        const chestFlags = memory.read(
            addr(ADDR.SCENARIO + CC_CHEST_FLAGS.start),
            CC_CHEST_FLAGS.end - CC_CHEST_FLAGS.start,
        );
        if (!chestFlags) return null;

        return {
            masterMode,
            overlayTag,
            screenSubmode,
            menuOverlayTag,
            discNumber,
            playtimeFrames: playtime,
            loadedRoomId: loadedRoom,
            targetRoomId: targetRoom,
            roomFilesReady: roomReady,
            fieldExitCode: fieldExit,
            fieldGflags,
            fieldSubmenuOpen,
            dialogOpen,
            scenario,
            newGamePlusMode: ngPlus,
            gold: goldParty.readUInt32LE(0),
            starsTotal: stars.readUInt16LE(0),
            starsAvailable: stars.readUInt16LE(2),
            activeParty:
                liveFieldParty ??
                ([
                    goldParty.readUInt8(4),
                    goldParty.readUInt8(5),
                    goldParty.readUInt8(6),
                ] as const),
            recruitedLo: recMask.readUInt32LE(0),
            recruitedHi: recMask.readUInt32LE(4),
            keyItemsLo: keyMask.readUInt32LE(0),
            keyItemsHi: keyMask.readUInt32LE(4),
            chars,
            itemQuantities,
            elemStockQuantities,
            scriptVars,
            chestFlagBytes: Array.from(chestFlags.data),
            field,
            battle,
        };
    });

    return sampled?.value ?? null;
}

export function gearNameOf(itemId: number): string | null {
    if (itemId <= 0) return null;
    return CC_GEAR_NAMES[itemId] ?? null;
}

/** A session decoding `tracked` groups: the shipped set, or every group for tests and evidence runs. */
export function ccSession(memory: GameMemory, tracked: ReadonlySet<CcEvidenceGroup>) {
    const readAnswers = answerReader();
    return {
        poll: () => {
            const raw = readCcRaw(memory, readAnswers);
            return raw ? ccState(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    };
}

export const ccSource: GamePlugin = {
    gameId: GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [CC_US_CD1_BUILD, { region: 'Chrono Cross (US, Disc 1 SLUS-01041)' }],
        [CC_US_CD2_BUILD, { region: 'Chrono Cross (US, Disc 2 SLUS-01080)' }],
    ]),
    executableHints: [],
    createSession: memory => ccSession(memory, CC_TRACKED),
};
