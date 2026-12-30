import type { Bytes, EnemyActor, GameState, NpcActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    CT_BATTLE,
    CT_CHAR_OFF,
    CT_DEFAULT_PC_NAMES,
    CT_FIELD_KIND,
    CT_GAME_ID,
    CT_LEVEL_EXP_BY_OVERLAY,
    CT_LEVEL_EXP_COUNT,
    CT_OVERLAY,
    CT_OVERWORLD_OBJECT,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_SCRIPT,
    CT_US_BUILD,
    decodeCtWramName,
} from './addresses.js';
import {
    CT_CHARACTERS,
    CT_ELEMENTAL_ROCKS,
    CT_ENDGAME_QUESTS,
    CT_KEY_ITEMS,
    CT_TRACKED_ITEM_BY_RAW_ID,
    ctChapterForStoryline,
    ctItemIdsOf,
    type CtKeyItemSpec,
} from './items.js';
import { ctFoes, readCtBattle, type CtRawFighter } from './battle.js';
import {
    ctFacingToHeadingDeg,
    ctFieldPixelToWorld,
    ctOverworldPixelToWorld,
} from './map.js';
import { CT_CHESTS_SET, CT_DUAL_PAIRS, CT_TECHS_SET, CT_TRIPLE_TRIOS } from './checklists.js';
import { CT_TRACKED, type CtEvidenceGroup } from './evidence.js';
import { CT_SCRIPT_FLAGS_SET } from './pickups.js';
import { getCtPlaceForMapId } from './places.js';
import { findCtPickups } from './scripts.js';

export { CT_GAME_ID } from './addresses.js';

/* A field object's byte offset is `slot * 2` over 64 slots */
const CT_FIELD_SLOT_OFFSET_MASK = 0x7e;
/* a slot byte's top bit: nobody holds the slot */
const CT_NO_SLOT = 0x80;
/** The field slot a party member's byte names, or null for none: the mask alone would make it slot 0. */
const ctFieldSlotOf = (slotByte: number): number | null =>
    (slotByte & CT_NO_SLOT) === 0 ? slotByte & CT_FIELD_SLOT_OFFSET_MASK : null;
/* The storyline byte from which the endgame side quests open */
const CT_ENDGAME_STORYLINE = 0xd3;

export interface CtRawCharStats {
    readonly charIndex: number;
    readonly name: string;
    readonly recruited: boolean;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly exp: number;
    readonly nextLevelExp: number;
    readonly nextTechTp: number;
    readonly pow: number;
    readonly sta: number;
    readonly spd: number;
    readonly mag: number;
    readonly hit: number;
    readonly eva: number;
    readonly mdef: number;
    readonly attack: number;
    readonly weaponId: number;
    readonly helmId: number;
    readonly armorId: number;
    readonly accessoryId: number;
    readonly singleTechMask: number;
}

export interface CtRawFieldEntity {
    readonly slotOffset: number; // 0x00..0x7E (`slot * 2`, 64 slots)
    readonly pixelX: number;
    readonly pixelY: number;
    readonly facing: number;
    /** `CT_FIELD_KIND` */
    readonly kind: number;
    /** For one of your characters, which (0..6). */
    readonly charIndex: number;
}

export interface CtRaw {
    readonly residentValid: boolean;
    readonly overlayId: number;
    readonly masterMode: number;
    readonly mode7SubMode: number;
    readonly battleActive: number;
    readonly mapId: number;
    readonly prevFieldMapId: number;
    readonly spawnTileX: number;
    readonly spawnTileY: number;
    readonly spawnFacing: number;
    readonly leadPcSlotOffset: number;
    readonly pc2SlotOffset: number;
    readonly pc3SlotOffset: number;
    readonly overworldPixelX: number;
    readonly overworldPixelY: number;
    /** The leader's facing on an Overworld (the Epoch's, aboard it), or null when it isn't drawn. */
    readonly overworldFacing: number | null;
    readonly epochUnlocked: boolean;
    readonly epochFlying: boolean;
    readonly epochMapId: number;
    readonly epochPixelX: number;
    readonly epochPixelY: number;
    readonly epochName: string;
    readonly storyline: number;
    readonly silverPoints: number;
    readonly gold: number;
    readonly playtimeMs: number;
    readonly chestBytes: readonly number[];
    readonly chestsOpenedCount: number;
    /** every flag the rooms' scripts keep, `CT_SCRIPT_FLAGS_SET`'s bytes */
    readonly scriptFlagBytes: readonly number[];
    readonly questFlags: Readonly<Record<string, boolean>>;
    readonly partySlots: readonly [number, number, number];
    readonly chars: readonly CtRawCharStats[];
    /** what each level takes, from level 1; null where the overlay holds no copy */
    readonly levelExp: readonly number[] | null;
    /** Single, Dual and Triple Techs' bits, `CT_TECHS_SET`'s bytes. */
    readonly techBytes: readonly number[];
    readonly totalTechsLearned: number;
    readonly ownedRawItemCounts: ReadonlyMap<number, number>;
    readonly fieldEntities: readonly CtRawFieldEntity[];
    /** the slots of those the Map has a pin for: a sealed chest, a thing on the ground */
    readonly pinnedSlots: readonly number[];
    /** Everyone in the battle that's on; empty outside one. */
    readonly fighters: readonly CtRawFighter[];
}

function popcount8(v: number): number {
    let x = v & 0xff;
    let c = 0;
    while (x !== 0) {
        x &= x - 1;
        c++;
    }
    return c;
}

export function classifyCtPhase(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup> = CT_TRACKED,
): {
    phase: GameState['phase'];
    gameOver: boolean;
} {
    if (!raw.residentValid) {
        return { phase: 'loading', gameOver: false };
    }
    const ovl = raw.overlayId;
    const master = raw.masterMode;
    const mode7 = raw.mode7SubMode & 0x0f;

    /* 1. BIOS / Square-TOSE boot / boot memory card check / pre-overlay load */
    if (ovl === CT_OVERLAY.NONE || ovl === CT_OVERLAY.MC_SYSTM || ovl > CT_OVERLAY.STAFF_CREDITS) {
        return { phase: 'loading', gameOver: false };
    }

    /* 2. Party Wipe (`mode7 == 7`) or 1999 A.D. Lavos Apocalypse (`mode7 == 8`) Game Over. Untracked,
       the screen is still a cutscene (not play); only the game-over flag waits on a run. */
    if (ovl === CT_OVERLAY.MINIGAME_MODE7 && (mode7 === 7 || mode7 === 8)) {
        return { phase: 'cutscene', gameOver: tracked.has('gameOver') };
    }

    /* 3. Pendulum Title, File Select, New Game Setup (`mapId == 0`), Omake, MC Load, Opening FMV */
    if (
        master >= 0xfc ||
        (raw.chars[0]?.maxHp ?? 0) === 0 ||
        (ovl === CT_OVERLAY.MINIGAME_MODE7 && mode7 === 2) ||
        ((ovl === CT_OVERLAY.MENU || ovl === CT_OVERLAY.FIELD_KOK) && (raw.mapId & 0x01ff) === 0) ||
        ovl === CT_OVERLAY.OMAKE_EXTRAS ||
        ovl === CT_OVERLAY.MC_READ ||
        (ovl === CT_OVERLAY.MOVIE_FMV && master === 0x0b)
    ) {
        return { phase: 'title', gameOver: false };
    }

    /* 4. In-story Anime FMV Cutscenes & Ending Staff Roll */
    if (ovl === CT_OVERLAY.MOVIE_FMV || ovl === CT_OVERLAY.STAFF_CREDITS) {
        return { phase: 'cutscene', gameOver: false };
    }

    /* 5. In-game Party/Equip/Tech/Item/Save/Shop Menu & Memory Card Save */
    if (
        (ovl === CT_OVERLAY.MENU && (master === 0 || master === 1)) ||
        ovl === CT_OVERLAY.MC_WRITE
    ) {
        return { phase: 'paused', gameOver: false };
    }

    /* 6. Active Field (`KOK`), Overworld (`KAZ`), Battle (`BTL`), Time Warp, or Mode-7 Flight/Race */
    return { phase: 'in_stage', gameOver: false };
}

const ctMenusState = (phase: 'loading' | 'title', asOf: number): GameState => ({
    phase,
    provenance: { source: 'ram', asOf },
    locationId: 'menus',
    position: null,
    objectives: {},
    flags: {},
    counters: {},
});

type CtPlace = ReturnType<typeof getCtPlaceForMapId>;

/**
 * The place the game has set up, or null while it still loads the room it has already named: the
 * Overworld's program is still in, or the room has no leader and nobody in it yet.
 */
export function ctSetUpPlace(raw: CtRaw): CtPlace | null {
    const place = getCtPlaceForMapId(raw.mapId & 0x01ff);
    if (place.isOverworld) return place;
    const isEmptyRoom =
        raw.overlayId === CT_OVERLAY.FIELD_KOK &&
        ctFieldSlotOf(raw.leadPcSlotOffset) === null &&
        raw.fieldEntities.length === 0;
    return raw.overlayId === CT_OVERLAY.OVERWORLD_KAZ || isEmptyRoom ? null : place;
}

/**
 * `before` is the last place that was set up: through a door the party stays there until the next
 * room is, and after a save's load there is none. With no position to go by, the app would open
 * the next place at its first room (CT-33).
 */
export function ctState(
    raw: CtRaw,
    asOf: number,
    tracked: ReadonlySet<CtEvidenceGroup> = CT_TRACKED,
    before: CtPlace | null = null,
): GameState {
    const { phase, gameOver } = classifyCtPhase(raw, tracked);
    if (phase === 'loading' || phase === 'title') return ctMenusState(phase, asOf);

    const effectiveMapId = raw.mapId & 0x01ff;
    const place = ctSetUpPlace(raw) ?? before;
    if (place === null) return ctMenusState('loading', asOf);
    const owned = ctOwned(raw);

    /* The active party's lead slot, or null when it is empty: never Crono by default */
    const leaderIdx = raw.partySlots[0] < CT_RAM.charCount ? raw.partySlots[0] : null;
    const leader =
        tracked.has('party') && leaderIdx !== null ? raw.chars[leaderIdx] : undefined;

    const flags: Record<string, boolean> = { onOverworld: place.isOverworld };
    if (tracked.has('gameOver')) flags['gameOver'] = gameOver;
    if (tracked.has('battle')) {
        flags['inBattle'] = raw.overlayId === CT_OVERLAY.BATTLE_BTL || raw.battleActive !== 0;
    }
    if (tracked.has('warp')) flags['inTimeWarp'] = raw.overlayId === CT_OVERLAY.WARP;
    if (tracked.has('epoch')) {
        flags['epochUnlocked'] = raw.epochUnlocked;
        flags['epochFlying'] = raw.epochFlying;
    }
    if (tracked.has('story')) flags['endgameUnlocked'] = raw.storyline >= CT_ENDGAME_STORYLINE;
    if (tracked.has('quests')) Object.assign(flags, raw.questFlags);

    const isFighting = tracked.has('battle') && raw.fighters.length > 0;
    const { position, npcs, enemies } = place.isOverworld
        ? { ...ctOverworldActors(raw, tracked, effectiveMapId), enemies: undefined }
        : isFighting
          ? ctBattleActors(raw, tracked, effectiveMapId)
          : { ...ctFieldActors(raw, tracked, effectiveMapId), enemies: undefined };

    /* The inventory is one list: it ships only when all of it is tracked, because an item left
       off it reads as "not held" (unmet), not unknown. */
    const inventoryTracked = tracked.has('party') && tracked.has('items');

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId: place.id,
        position,
        ...(npcs ? { npcs } : {}),
        ...(enemies ? { enemies } : {}),
        ...(inventoryTracked ? { inventory: owned.inventory } : {}),
        objectives: {},
        flags,
        ...ctFlagSets(raw, tracked),
        counters: ctCounters(raw, tracked, owned, leader),
    };
}

function ctFlagSets(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup>,
): Pick<GameState, 'flagSets'> {
    const flagSets: Record<string, number[]> = {};
    if (tracked.has('chests')) flagSets[CT_CHESTS_SET] = [...raw.chestBytes];
    if (tracked.has('scriptFlags')) flagSets[CT_SCRIPT_FLAGS_SET] = [...raw.scriptFlagBytes];
    if (tracked.has('techs')) flagSets[CT_TECHS_SET] = [...raw.techBytes];
    return Object.keys(flagSets).length > 0 ? { flagSets } : {};
}

interface CtOwned {
    readonly inventory: string[];
    readonly recruitedCount: number;
    readonly keyItemsHeld: number;
    readonly rocksHeld: number;
}

function ctOwned(raw: CtRaw): CtOwned {
    const inventory: string[] = [];

    /* Playable characters with the party (`ctRoster`) + equipped gear */
    const equippedRawIds = new Set<number>();
    let recruitedCount = 0;
    for (const chSpec of CT_CHARACTERS) {
        const st = raw.chars[chSpec.charIndex];
        if (!st) continue;
        if (st.recruited) {
            inventory.push(chSpec.id);
            recruitedCount++;
        }
        for (const id of [st.weaponId, st.helmId, st.armorId, st.accessoryId]) {
            if (id > 0) equippedRawIds.add(id);
        }
    }

    /* Key Items & Elemental Rocks across 256-slot bag (`0x80020400`) + equipped weapons/accessories */
    const held = (itemId: number): boolean =>
        (raw.ownedRawItemCounts.get(itemId) ?? 0) > 0 || equippedRawIds.has(itemId);
    const found = (k: CtKeyItemSpec): boolean =>
        ctItemIdsOf(k).some(held) || (k.usedUp !== undefined && usedUp(k.usedUp));
    const usedUp = (why: NonNullable<CtKeyItemSpec['usedUp']>): boolean => {
        if ('quest' in why) return raw.questFlags[why.quest] === true;
        if ('chapter' in why) return ctChapterForStoryline(raw.storyline) >= why.chapter;
        if ('scriptByte' in why) return ((raw.scriptFlagBytes[why.scriptByte] ?? 0) & why.mask) !== 0;
        return CT_KEY_ITEMS.some(k => k.id === why.madeInto && found(k));
    };
    let keyItemsHeld = 0;
    for (const k of CT_KEY_ITEMS) {
        if (found(k)) {
            inventory.push(k.id);
            keyItemsHeld++;
        }
    }
    let rocksHeld = 0;
    for (const r of CT_ELEMENTAL_ROCKS) {
        if (held(r.itemId)) {
            inventory.push(r.id);
            rocksHeld++;
        }
    }
    return { inventory, recruitedCount, keyItemsHeld, rocksHeld };
}

function ctCounters(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup>,
    owned: CtOwned,
    leader: CtRawCharStats | undefined,
): Record<string, number> {
    const counters: Record<string, number> = {};
    if (tracked.has('gold')) counters['gold'] = raw.gold;
    if (tracked.has('silverPoints')) counters['silverPoints'] = raw.silverPoints;
    if (tracked.has('story')) {
        counters['storyline'] = raw.storyline;
        counters['chapter'] = ctChapterForStoryline(raw.storyline);
    }
    if (tracked.has('party')) counters['recruitedCount'] = owned.recruitedCount;
    if (tracked.has('items') && tracked.has('party')) {
        counters['keyItemsHeld'] = owned.keyItemsHeld;
        counters['rocksHeld'] = owned.rocksHeld;
    }
    if (tracked.has('techs')) counters['techsLearned'] = raw.totalTechsLearned;
    if (tracked.has('chests')) counters['chestsOpened'] = raw.chestsOpenedCount;
    if (tracked.has('quests')) {
        counters['endgameQuestsDone'] = CT_ENDGAME_QUESTS.filter(
            q => raw.questFlags[q.flagKey] === true,
        ).length;
    }
    if (tracked.has('playtime')) {
        counters['playtimeMs'] = raw.playtimeMs;
    }
    /* every value as the game holds it, a hacked save's included (fail-loud.md, "The game's own
     * value", decided 2026-12-17) */
    if (tracked.has('vitals') && leader && leader.maxHp > 0) {
        counters['hp'] = leader.hp;
        counters['maxHp'] = leader.maxHp;
        counters['maxMp'] = leader.maxMp;
        counters['mp'] = leader.mp;
        counters['level'] = leader.level;
        /* 0 below the last level is one about to come: sent, it would say there's none left to gain */
        if (leader.nextLevelExp > 0 || leader.level > CT_LEVEL_EXP_COUNT)
            counters['expToNext'] = leader.nextLevelExp;
        /* the last level has no step, and a hacked save's level may have none */
        const step = raw.levelExp?.[leader.level - 1];
        if (step !== undefined) counters['expStep'] = step;
        /* The effective stats only: 0 means the game hasn't computed them, so they stay out */
        const stats = { pow: leader.pow, sta: leader.sta, spd: leader.spd, mag: leader.mag, mdef: leader.mdef };
        for (const [id, value] of Object.entries(stats)) {
            if (value > 0) counters[id] = value;
        }
    }
    return counters;
}

function ctOverworldActors(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup>,
    mapId: number,
): { position: GameState['position']; npcs: NpcActor[] | undefined } {
    /* (0, 0) is the unset pixel: no position from the spawn tile instead */
    const hasPixel = raw.overworldPixelX > 0 || raw.overworldPixelY > 0;
    let position: GameState['position'] = null;
    if (tracked.has('overworld') && hasPixel && raw.overworldFacing !== null) {
        const [wx, wy, wz] = ctOverworldPixelToWorld(raw.overworldPixelX, raw.overworldPixelY);
        position = {
            x: wx,
            y: wy,
            z: wz,
            headingDeg: ctFacingToHeadingDeg(raw.overworldFacing),
        };
    }

    /* The parked Epoch is the only Overworld dot: untracked, the list is left out */
    if (!tracked.has('epoch')) return { position, npcs: undefined };
    const npcs: NpcActor[] = [];
    if (
        raw.epochUnlocked &&
        /* aboard, the Epoch is where the party's own dot is */
        !raw.epochFlying &&
        raw.epochMapId === mapId &&
        (raw.epochPixelX > 0 || raw.epochPixelY > 0)
    ) {
        const [ex, ey, ez] = ctOverworldPixelToWorld(raw.epochPixelX, raw.epochPixelY);
        npcs.push({
            id: 'epoch_wings_of_time',
            label: raw.epochName,
            x: ex,
            y: ey,
            z: ez,
        });
    }
    return { position, npcs };
}

/** A field dot that isn't in the party: what it is, by the game's own kind. */
function ctActorLabel(ent: CtRawFieldEntity, raw: CtRaw): string {
    if (ent.kind === CT_FIELD_KIND.FOE) return 'Foe';
    if (ent.kind === CT_FIELD_KIND.RESERVE) return raw.chars[ent.charIndex]?.name ?? 'Ally';
    return 'Person or object';
}

function ctFieldActors(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup>,
    mapId: number,
): { position: GameState['position']; npcs: NpcActor[] | undefined } {
    const leadOff = ctFieldSlotOf(raw.leadPcSlotOffset);
    /* Only the lead's own object: no position from the room's spawn tile when it's missing */
    const leadEntity = raw.fieldEntities.find(e => e.slotOffset === leadOff);
    let position: GameState['position'] = null;
    if (leadEntity) {
        const [wx, wy, wz] = ctFieldPixelToWorld(leadEntity.pixelX, leadEntity.pixelY);
        position = {
            x: wx,
            y: wy,
            z: wz,
            headingDeg: ctFacingToHeadingDeg(leadEntity.facing),
            roomId: mapId,
        };
    }
    if (!tracked.has('fieldActors')) return { position, npcs: undefined };
    const npcs: NpcActor[] = [];

    const companions = tracked.has('party')
        ? [
              { slot: raw.partySlots[1], off: raw.pc2SlotOffset, n: 2 },
              { slot: raw.partySlots[2], off: raw.pc3SlotOffset, n: 3 },
          ].filter(c => c.slot < CT_RAM.charCount)
        : [];

    for (const ent of raw.fieldEntities) {
        if (ent.slotOffset === leadOff) continue;
        /* its pin is there already (CT-18) */
        if (tracked.has('scriptFlags') && raw.pinnedSlots.includes(ent.slotOffset >>> 1)) continue;
        const [ex, ey, ez] = ctFieldPixelToWorld(ent.pixelX, ent.pixelY);
        const companion = companions.find(
            c => ctFieldSlotOf(c.off) === ent.slotOffset,
        );
        const label = companion
            ? ctCompanionLabel(raw, tracked, companion.n)
            : ctActorLabel(ent, raw);
        npcs.push({
            id: companion ? `pc${companion.n}_${ent.slotOffset}` : `ent_${ent.slotOffset >>> 1}`,
            label,
            x: ex,
            y: ey,
            z: ez,
            headingDeg: ctFacingToHeadingDeg(ent.facing),
            roomId: mapId,
        });
    }
    return { position, npcs };
}

/** In a battle: the leader, the companions and the foes where they stand (CT-12). */
function ctBattleActors(
    raw: CtRaw,
    tracked: ReadonlySet<CtEvidenceGroup>,
    mapId: number,
): { position: GameState['position']; npcs: NpcActor[]; enemies: EnemyActor[] } {
    let position: GameState['position'] = null;
    const npcs: NpcActor[] = [];
    for (const fighter of raw.fighters) {
        if (fighter.slot >= raw.partySlots.length) continue;
        const [x, y, z] = ctFieldPixelToWorld(fighter.pixelX, fighter.pixelY);
        if (fighter.slot === 0) {
            /* the way they faced as it began */
            const began = ctFieldActors(raw, tracked, mapId).position;
            if (began) position = { ...began, x, y, z };
            continue;
        }
        if (!tracked.has('party')) continue;
        const n = fighter.slot + 1;
        const off = (n === 2 ? raw.pc2SlotOffset : raw.pc3SlotOffset) & CT_FIELD_SLOT_OFFSET_MASK;
        npcs.push({ id: `pc${n}_${off}`, label: ctCompanionLabel(raw, tracked, n), x, y, z, roomId: mapId });
    }
    return { position, npcs, enemies: ctFoes(raw.fighters, mapId) };
}

function ctCompanionLabel(raw: CtRaw, tracked: ReadonlySet<CtEvidenceGroup>, n: number): string {
    const member = raw.chars[raw.partySlots[n - 1] ?? CT_RAM.charCount];
    return member && tracked.has('vitals')
        ? `${member.name} (HP ${member.hp}/${member.maxHp})`
        : `Party Member ${n}`;
}

/**
 * Who is with the party: the heroes in its nine slots, three walking and six waiting. The mask
 * beside them (`recruitedMask`) also keeps those the story has taken away.
 */
function ctRoster(slots: readonly number[]): ReadonlySet<number> {
    return new Set(slots.filter(id => id < CT_RAM.charCount));
}

/**
 * The three Tech tables run on from each other; a Dual byte holds three bits, a Triple byte one.
 * A New Game already holds Robo's, Frog's and Magus's first Techs, so a byte counts only once
 * everyone it takes has joined.
 */
function ctTechBytes(inventory: Bytes, singleOff: number, roster: ReadonlySet<number>): number[] {
    const joined = (who: readonly number[]): boolean => who.every(c => roster.has(c));
    const duals = singleOff + CT_RAM.charCount;
    const triples = duals + CT_RAM.doubleTechBytes;
    const read = (off: number, count: number, mask: number): number[] =>
        Array.from({ length: count }, (_, i) => inventory.readUInt8(off + i) & mask);
    return [
        ...read(singleOff, CT_RAM.charCount, 0xff).map((b, c) => (joined([c]) ? b : 0)),
        ...read(duals, CT_RAM.doubleTechBytes, 0xe0).map((b, i) =>
            joined(CT_DUAL_PAIRS[i] ?? []) ? b : 0,
        ),
        ...read(triples, CT_RAM.tripleTechBytes, 0x80).map((b, i) =>
            joined(CT_TRIPLE_TRIOS[i]?.who ?? []) ? b : 0,
        ),
    ];
}

/** The way the leader, or the Epoch the party is aboard, faces on an Overworld: null while neither
 * is drawn (the Epoch's time gauge). */
function ctOverworldFacing(objects: Bytes, aboardEpoch: boolean): number | null {
    const handler = aboardEpoch
        ? CT_OVERWORLD_OBJECT.EPOCH_HANDLER
        : CT_OVERWORLD_OBJECT.LEADER_HANDLER;
    for (let i = 0; i < CT_RAM.overworldObjectCount; i++) {
        const at = i * CT_RAM.overworldObjectBytes;
        if (objects.readUInt16LE(at + CT_OVERWORLD_OBJECT.handler) === handler) {
            return objects.readUInt8(at + CT_OVERWORLD_OBJECT.facing) & 0x03;
        }
    }
    return null;
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

const isPinLook = (e: CtRawFieldEntity): boolean =>
    e.kind === CT_FIELD_KIND.PERSON &&
    (e.charIndex === CT_SCRIPT.sealedChestThing || e.charIndex === CT_SCRIPT.sparkleThing);

/**
 * Which of the room's things the Map pins, by the room's own script as the disc's rooms are read
 * (`scripts.ts`). An object's number there is its slot here.
 */
function findPinnedSlots(script: Bytes, entities: readonly CtRawFieldEntity[]): number[] {
    const bytes = Uint8Array.from({ length: script.length }, (_, i) => script.readUInt8(i));
    return findCtPickups(bytes, entities.filter(isPinLook).map(e => e.slotOffset >>> 1)).map(p => p.object);
}

/* The levels' EXP, or null while the overlay is still loading: a whole copy only ever rises */
function ctLevelExp(buf: Bytes): number[] | null {
    const steps = Array.from({ length: CT_LEVEL_EXP_COUNT }, (_, i) => buf.readUInt16LE(i * 2));
    return steps.every((step, i) => step > (steps[i - 1] ?? 0)) ? steps : null;
}

export function readCtRaw(memory: GameMemory): CtRaw | null {
    const readTick = (): number | null => {
        const b = memory.read(addr(CT_RAM.playTimeFrames), 4);
        return b ? b.readInt32LE(0) : null;
    };

    const sampled = seqlockSample(readTick, () => {
        const sigBuf = memory.read(addr(CT_RAM.residentSig0), 8);
        const sysBuf = memory.read(addr(CT_RAM.masterMode), 0x220);
        const ovlBuf = memory.read(addr(CT_RAM.overlayId), 4);
        const seg7fBuf = memory.read(addr(CT_RAM.storyline), 0x200);
        const invBuf = memory.read(addr(CT_RAM.inventoryIdsBase), 0x600);
        const nameGoldBuf = memory.read(addr(CT_RAM.customNamesBase), 0x38);
        const dpBuf = memory.read(addr(CT_RAM.mapId), 0x388);
        const liveSoaBuf = memory.read(addr(0x8002ef00), 0xa00);
        const worldBuf = memory.read(
            addr(CT_RAM.overworldObjectsBase),
            CT_RAM.overworldObjectCount * CT_RAM.overworldObjectBytes,
        );

        if (
            !sigBuf ||
            !sysBuf ||
            !ovlBuf ||
            !seg7fBuf ||
            !invBuf ||
            !nameGoldBuf ||
            !dpBuf ||
            !liveSoaBuf ||
            !worldBuf
        ) {
            return null;
        }

        const overlayId = ovlBuf.readUInt32LE(0);
        const levelExpAt = CT_LEVEL_EXP_BY_OVERLAY[overlayId];
        const levelExpBuf =
            levelExpAt === undefined ? undefined : memory.read(addr(levelExpAt), CT_LEVEL_EXP_COUNT * 2);
        if (levelExpBuf === null) return null;
        const inBattle = overlayId === CT_OVERLAY.BATTLE_BTL;
        const fighters = inBattle ? readCtBattle(memory) : [];
        if (!fighters) return null;

        const residentValid =
            sigBuf.readUInt32LE(0) === CT_RESIDENT_SIG_WORD0 &&
            sigBuf.readUInt32LE(4) === CT_RESIDENT_SIG_WORD1;

        const masterMode = sysBuf.readUInt32LE(0);
        const prevFieldMapId = sysBuf.readUInt16LE(CT_RAM.prevFieldMapId - CT_RAM.masterMode);
        const battleActive = sysBuf.readUInt16LE(CT_RAM.battleActive - CT_RAM.masterMode);

        /* Segment 1 ($7F:0000..$7F:01FF) */
        const storyline = seg7fBuf.readUInt8(0);
        const chestBytes: number[] = [];
        let chestsOpenedCount = 0;
        for (let i = 0; i < CT_RAM.chestFlagsBytes; i++) {
            const b = seg7fBuf.readUInt8(1 + i);
            chestBytes.push(b);
            /* Bit 0 is map 0's placeholder, bits 1..248 the chests, the last byte's top bits nothing */
            const chestBitsHere = Math.max(0, Math.min(8, CT_RAM.chestCount - i * 8));
            const placeholder = i === 0 ? 1 : 0;
            chestsOpenedCount += popcount8(b & ((1 << chestBitsHere) - 1) & ~placeholder);
        }
        const silverPoints = seg7fBuf.readUInt8(CT_RAM.silverPoints - CT_RAM.storyline);

        const questFlags: Record<string, boolean> = {};
        for (const q of CT_ENDGAME_QUESTS) {
            const val = seg7fBuf.readUInt8(q.ramVa - CT_RAM.storyline);
            questFlags[q.flagKey] = (val & q.bitMask) !== 0;
        }

        /* Custom names (`0x80020C23..0x80020C52`) & Gold (`0x80020C53..0x80020C55`) */
        const customNames: string[] = [];
        for (let i = 0; i < 8; i++) {
            const slice = new Uint8Array(5);
            for (let c = 0; c < 5; c++) {
                slice[c] = nameGoldBuf.readUInt8(i * CT_RAM.customNameStride + c);
            }
            const fallback = i < 7 ? (CT_DEFAULT_PC_NAMES[i] ?? `PC${i}`) : 'Epoch';
            customNames.push(decodeCtWramName(slice, fallback));
        }
        const gOff = CT_RAM.goldU24 - CT_RAM.customNamesBase;
        const gold =
            nameGoldBuf.readUInt8(gOff) |
            (nameGoldBuf.readUInt8(gOff + 1) << 8) |
            (nameGoldBuf.readUInt8(gOff + 2) << 16);

        /* Inventory (`0x80020400..0x800205FF`), Character Stats (`0x80020600..0x8002082F`), Techs, Party */
        const ownedRawItemCounts = new Map<number, number>();
        for (let s = 0; s < CT_RAM.inventorySlots; s++) {
            const itemId = invBuf.readUInt8(s);
            const qty = invBuf.readUInt8(0x100 + s);
            if (itemId > 0 && qty > 0 && CT_TRACKED_ITEM_BY_RAW_ID.has(itemId)) {
                ownedRawItemCounts.set(itemId, (ownedRawItemCounts.get(itemId) ?? 0) + qty);
            }
        }

        const pOff = CT_RAM.partySlot1 - CT_RAM.inventoryIdsBase;
        const partySlots: [number, number, number] = [
            invBuf.readUInt8(pOff),
            invBuf.readUInt8(pOff + 1),
            invBuf.readUInt8(pOff + 2),
        ];
        const roster = ctRoster(
            Array.from({ length: CT_RAM.partySlotCount }, (_, i) => invBuf.readUInt8(pOff + i)),
        );

        const singleMaskOff = CT_RAM.singleTechMaskBase - CT_RAM.inventoryIdsBase;
        const techBytes = ctTechBytes(invBuf, singleMaskOff, roster);
        const totalTechsLearned = techBytes.reduce((n, b) => n + popcount8(b), 0);

        const chars: CtRawCharStats[] = [];
        /* a battle keeps its heroes' HP and MP in its own records until it's over */
        const inFight = new Map(
            fighters.filter(f => f.slot < partySlots.length).map(f => [f.id, f] as const),
        );
        const charBaseOff = CT_RAM.charStatsBase - CT_RAM.inventoryIdsBase;
        for (let c = 0; c < CT_RAM.charCount; c++) {
            const b = charBaseOff + c * CT_RAM.charStatsStride;
            const effPow = invBuf.readUInt8(b + CT_CHAR_OFF.effPow);
            const effSta = invBuf.readUInt8(b + CT_CHAR_OFF.effSta);
            const effSpd = invBuf.readUInt8(b + CT_CHAR_OFF.effSpd);
            const effMag = invBuf.readUInt8(b + CT_CHAR_OFF.effMag);
            const effHit = invBuf.readUInt8(b + CT_CHAR_OFF.effHit);
            const effEva = invBuf.readUInt8(b + CT_CHAR_OFF.effEva);
            const effMDef = invBuf.readUInt8(b + CT_CHAR_OFF.effMDef);
            chars.push({
                charIndex: c,
                name: customNames[c] ?? CT_DEFAULT_PC_NAMES[c] ?? `PC${c}`,
                recruited: roster.has(c),
                level: invBuf.readUInt8(b + CT_CHAR_OFF.level),
                hp: inFight.get(c)?.hp ?? invBuf.readUInt16LE(b + CT_CHAR_OFF.hp),
                maxHp: invBuf.readUInt16LE(b + CT_CHAR_OFF.maxHp),
                mp: inFight.get(c)?.mp ?? invBuf.readUInt16LE(b + CT_CHAR_OFF.mp),
                maxMp: invBuf.readUInt16LE(b + CT_CHAR_OFF.maxMp),
                exp:
                    invBuf.readUInt8(b + CT_CHAR_OFF.expU24) |
                    (invBuf.readUInt8(b + CT_CHAR_OFF.expU24 + 1) << 8) |
                    (invBuf.readUInt8(b + CT_CHAR_OFF.expU24 + 2) << 16),
                nextLevelExp: invBuf.readUInt16LE(b + CT_CHAR_OFF.nextLevelExp),
                nextTechTp: invBuf.readUInt16LE(b + CT_CHAR_OFF.nextTechTp),
                pow: effPow,
                sta: effSta,
                spd: effSpd,
                mag: effMag,
                hit: effHit,
                eva: effEva,
                mdef: effMDef,
                attack: invBuf.readUInt16LE(b + CT_CHAR_OFF.attack),
                helmId: invBuf.readUInt8(b + CT_CHAR_OFF.helmId),
                armorId: invBuf.readUInt8(b + CT_CHAR_OFF.armorId),
                weaponId: invBuf.readUInt8(b + CT_CHAR_OFF.weaponId),
                accessoryId: invBuf.readUInt8(b + CT_CHAR_OFF.accessoryId),
                singleTechMask: invBuf.readUInt8(singleMaskOff + c),
            });
        }

        /* Segment 3 ($7E:0100..$7E:0404) */
        const dOff = (va: number): number => va - CT_RAM.mapId;
        const mapId = dpBuf.readUInt16LE(0) & 0x01ff;
        const spawnTileX = dpBuf.readUInt8(dOff(CT_RAM.spawnTileX));
        const spawnTileY = dpBuf.readUInt8(dOff(CT_RAM.spawnTileY));
        const spawnFacing = dpBuf.readUInt8(dOff(CT_RAM.spawnFacing)) & 0x03;
        const leadPcSlotOffset = dpBuf.readUInt8(dOff(CT_RAM.leadPcSlotOffset));
        const pc2SlotOffset = dpBuf.readUInt8(dOff(CT_RAM.pc2SlotOffset));
        const pc3SlotOffset = dpBuf.readUInt8(dOff(CT_RAM.pc3SlotOffset));

        const epochFlags = dpBuf.readUInt16LE(dOff(CT_RAM.epochFlags));
        const epochFlying = (epochFlags & 0x0002) !== 0;
        const overworldPixelX = dpBuf.readUInt16LE(dOff(CT_RAM.overworldPixelX));
        const overworldPixelY = dpBuf.readUInt16LE(dOff(CT_RAM.overworldPixelY));
        const epochMapId = dpBuf.readUInt16LE(dOff(CT_RAM.epochMapId)) & 0x01ff;
        const epochPixelX = dpBuf.readUInt16LE(dOff(CT_RAM.epochPixelX));
        const epochPixelY = dpBuf.readUInt16LE(dOff(CT_RAM.epochPixelY));
        const epochStatus = dpBuf.readUInt8(dOff(CT_RAM.epochStatus));
        const mode7SubMode = dpBuf.readUInt8(dOff(CT_RAM.mode7SubMode)) & 0x0f;

        const frames = dpBuf.readUInt8(dOff(CT_RAM.playTimeFrames));
        const secs = dpBuf.readUInt8(dOff(CT_RAM.playTimeSecs));
        const digit = (va: number): number => dpBuf.readUInt8(dOff(va));
        const mins = digit(CT_RAM.playTimeMinTens) * 10 + digit(CT_RAM.playTimeMinOnes);
        const hrs = digit(CT_RAM.playTimeHourTens) * 10 + digit(CT_RAM.playTimeHourOnes);
        const playtimeMs =
            (hrs * 3600 + mins * 60 + secs) * 1000 + Math.round((frames * 1000) / 60);

        /* 64-slot Field Entity SoA (`0x8002EF00..0x8002F9FF`, `off = slot * 2` in `0x00..0x7E`):
           the X and Y arrays sit 0x80 apart, so each holds 64 u16 slots */
        const fieldEntities: CtRawFieldEntity[] = [];
        const leadOff = ctFieldSlotOf(leadPcSlotOffset);
        /* a battle puts the table aside, and the field is back a moment before the table is */
        const isPutAside =
            inBattle ||
            (overlayId === CT_OVERLAY.FIELD_KOK &&
                battleActive !== 0 &&
                leadOff !== null &&
                liveSoaBuf.readUInt16LE(0x900 + leadOff) === 0 &&
                liveSoaBuf.readUInt16LE(0x980 + leadOff) === 0);
        const soaBuf = isPutAside
            ? memory.read(addr(0x8002ef00 - CT_BATTLE.fieldCopyOffset), 0xa00)
            : liveSoaBuf;
        if (!soaBuf) return null;
        if (inBattle || overlayId === CT_OVERLAY.FIELD_KOK) {
            for (let slot = 0; slot < CT_RAM.fieldEntitySlots; slot++) {
                const off = slot * 2;
                const presence = soaBuf.readUInt8(off); // 0x8002EF00 + off (`0x80` = active sprite)
                const activeDraw = soaBuf.readUInt8(0x100 + off); // 0x8002F000 + off
                const kind = soaBuf.readUInt8(CT_RAM.fieldEntityKindBase - 0x8002ef00 + off);
                const x88 = soaBuf.readUInt16LE(0x900 + off); // 0x8002F800 + off
                const y88 = soaBuf.readUInt16LE(0x980 + off); // 0x8002F880 + off
                const px = x88 >>> 4;
                const py = y88 >>> 4;

                const isLead = off === leadOff;
                const isVisible =
                    isLead
                        ? (px > 0 || py > 0) && px <= 1024 && py <= 1024
                        : (presence & 0x80) !== 0 &&
                          activeDraw !== 0 &&
                          kind <= CT_FIELD_KIND.FOE &&
                          (px > 0 || py > 0) &&
                          px <= 1024 &&
                          py <= 1024;
                if (!isVisible) continue;

                fieldEntities.push({
                    slotOffset: off,
                    pixelX: px,
                    pixelY: py,
                    facing: soaBuf.readUInt8(0x700 + off) & 0x03, // 0x8002F600 + off
                    kind,
                    charIndex: soaBuf.readUInt8(
                        CT_RAM.fieldEntityKindBase - 0x8002ef00 + off + 1,
                    ),
                });
            }
        }

        /* read with the rest, followed after: that takes longer than a sample may */
        const script = fieldEntities.some(isPinLook)
            ? memory.read(addr(CT_SCRIPT.ram), CT_SCRIPT.maxBytes)
            : undefined;
        if (script === null) return null;

        const raw = {
            residentValid,
            overlayId,
            masterMode,
            mode7SubMode,
            battleActive,
            mapId,
            prevFieldMapId,
            spawnTileX,
            spawnTileY,
            spawnFacing,
            leadPcSlotOffset,
            pc2SlotOffset,
            pc3SlotOffset,
            overworldPixelX,
            overworldPixelY,
            overworldFacing:
                overlayId === CT_OVERLAY.OVERWORLD_KAZ
                    ? ctOverworldFacing(worldBuf, epochFlying)
                    : null,
            /* the opening flight sets the status bit with the Epoch on no map */
            epochUnlocked: (epochStatus & 0x80) !== 0 && epochMapId !== 0,
            epochFlying,
            epochMapId,
            epochPixelX,
            epochPixelY,
            epochName: customNames[7] ?? 'Epoch',
            storyline,
            silverPoints,
            gold,
            playtimeMs,
            chestBytes,
            chestsOpenedCount,
            scriptFlagBytes: Array.from({ length: seg7fBuf.length }, (_, i) => seg7fBuf.readUInt8(i)),
            questFlags,
            partySlots,
            chars,
            levelExp: levelExpBuf ? ctLevelExp(levelExpBuf) : null,
            techBytes,
            totalTechsLearned,
            ownedRawItemCounts,
            fieldEntities,
            fighters,
        };
        return { raw, script };
    });

    if (!sampled?.value) return null;
    const { raw, script } = sampled.value;
    return { ...raw, pinnedSlots: script ? findPinnedSlots(script, raw.fieldEntities) : [] };
}

export const ctSource: GamePlugin = {
    gameId: CT_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [CT_US_BUILD, { region: 'Chrono Trigger (US, SLUS-01363 / Final Fantasy Chronicles)' }],
    ]),
    executableHints: [],
    createSession: memory => {
        /* the disc's own table, out of memory in the field: the last copy seen still holds there */
        let levelExp: CtRaw['levelExp'] = null;
        let place: CtPlace | null = null;
        return {
            poll: () => {
                const raw = readCtRaw(memory);
                if (!raw) return null;
                levelExp = raw.levelExp ?? levelExp;
                const state = ctState({ ...raw, levelExp }, Date.now(), CT_TRACKED, place);
                place = state.locationId === 'menus' ? null : (ctSetUpPlace(raw) ?? place);
                return state;
            },
            close: () => undefined,
        };
    },
};
