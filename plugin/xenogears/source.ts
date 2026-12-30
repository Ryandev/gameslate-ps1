/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { Bytes, GameState, NpcActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    XG_CHAR_OFF,
    XG_CHESTS_SET,
    XG_CHEST_FLAGS_START,
    XG_FIELD_ENTITY,
    XG_GAME_ID,
    XG_GEAR_OFF,
    XG_OVERLAY,
    XG_RAM,
    XG_SIG,
    XG_TITLE_FIELD_ID,
    XG_US_CD1_BUILD,
    XG_US_CD2_BUILD,
    decodeXgText,
} from './addresses.js';
import {
    XG_GEARS,
    XG_HEROES,
    XG_KEY_ITEMS,
    XG_RARE_EQUIP,
    xgChapterIndexForProgress,
} from './items.js';
import {
    xgFieldRotationToHeadingDeg,
    xgWorldmapToWorld,
    xgWorldmapYawToHeadingDeg,
} from './map.js';
import { XG_DEATHBLOWS_SET, XG_FIGHTERS, xgLearnedMask } from './checklists.js';
import { XG_TRACKED, type XgEvidenceGroup } from './evidence.js';
import { XG_PERSON_CHAPTER } from './manual.js';
import { XG_MENUS_ID, XG_WORLD_MAP_ID, getXgLocationForField } from './places.js';
import { xgTalkReader, type XgTalkReader, type XgTalks } from './talk.js';

export { XG_GAME_ID } from './addresses.js';

/* The field number's low bits; a loaded save sets the ones above (0xC000 in a Gear, 0x400 on the
 * World Map, where the rest is 0) */
const XG_FIELD_ID_MASK = 0x3ff;
/* Field ids run 0..729 (490 is the title screen) */
const XG_FIELD_COUNT = 730;
/* The NTSC frame counter's rate, as the Main Menu's clock counts it */
const VSYNCS_PER_SECOND = 60;

const DEFAULT_CHAR_NAMES: readonly string[] = [
    'Fei',
    'Elly',
    'Citan',
    'Bart',
    'Billy',
    'Rico',
    'Emeralda',
    'Chu-Chu',
    'Maria',
    'Citan',
    'Emeralda',
];

const DEFAULT_GEAR_NAMES: readonly string[] = [
    'Weltall',
    'Weltall-2',
    'Vierge',
    'Heimdal',
    'Brigandier',
    'Renmazuo',
    'Stier',
    'Chu-Chu',
    'Seibzehn',
    'Crescens',
    'Regurus',
    'Fenrir',
    'Andvari',
    'El-Renmazuo',
    'El-Stier',
    'Xenogears',
    'Heimdal',
    'Barthos',
    'Yggdra',
    'Gear',
];

export interface XgRawCharacter {
    readonly slot: number;
    readonly name: string;
    readonly level: number;
    readonly nextLevelExp: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly ep: number;
    readonly maxEp: number;
    readonly atk: number;
    readonly def: number;
    readonly agi: number;
    readonly eth: number;
    readonly ethDef: number;
    readonly weaponId: number;
    readonly accIds: readonly [number, number, number];
    readonly gearNum: number;
    readonly deathblowMask: number;
}

export interface XgRawGear {
    readonly slot: number;
    readonly name: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly fuel: number;
    readonly maxFuel: number;
    readonly partIds: readonly [number, number, number];
}

export interface XgRawFieldActor {
    readonly actorIndex: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rot4096: number;
    readonly pcCharId: number; // `0..10` for playable characters, `0xFF` for NPCs
    readonly visibleSprite: boolean;
}

export interface XgRaw {
    readonly residentValid: boolean;
    readonly discNumber: number;
    readonly activeOverlay: number;
    readonly fieldMapNumber: number;
    readonly savedFieldId: number;
    readonly isWorldMapLoaded: boolean;
    readonly inMenu: boolean;
    readonly menuToEnter: number;
    readonly fieldTransitionDone: number;
    readonly fieldMenuDisabled: number;
    readonly fieldCompassDisabled: number;
    readonly battlePartyWipeFlag: number;
    /** The save's play time, the clock the Main Menu shows. */
    readonly playtimeMs: number;
    /** The clock since power-on, which a loaded save doesn't move: for the boot movies' phase test only. */
    readonly sinceBootMs: number;
    /** Its seconds, minutes and frames each under 60. */
    readonly sinceBootInRange: boolean;
    readonly gold: number;
    readonly storyProgress: number;
    readonly partyMemberBits: number;
    readonly partyFrameMask: number;
    readonly currentParty: readonly [number, number, number];
    readonly isOnGear: readonly [number, number, number];
    readonly characters: readonly XgRawCharacter[];
    readonly gears: readonly XgRawGear[];
    readonly itemCounts: ReadonlyMap<number, number>;
    readonly charAccCounts: ReadonlyMap<number, number>;
    readonly gearPartCounts: ReadonlyMap<number, number>;
    /** The save's field variables from `XG_CHEST_FLAGS_START` on. */
    readonly chestFlagBytes: readonly number[];
    readonly fieldPlayerActorIdx: number;
    readonly fieldActors: readonly XgRawFieldActor[];
    /** Who the people among them are, by actor. */
    readonly fieldTalks: XgTalks;
    readonly worldmapGearMode: number;
    readonly worldmapWx: number;
    readonly worldmapWz: number;
    readonly worldmapYaw: number;
}

function popcount16(v: number): number {
    let x = v & 0xffff;
    let count = 0;
    while (x !== 0) {
        x &= x - 1;
        count++;
    }
    return count;
}

export function classifyXgPhase(
    raw: XgRaw,
    tracked: ReadonlySet<XgEvidenceGroup> = XG_TRACKED,
): {
    phase: GameState['phase'];
    gameOver: boolean;
} {
    if (
        !raw.residentValid ||
        raw.activeOverlay < XG_OVERLAY.field ||
        raw.activeOverlay > XG_OVERLAY.movie
    ) {
        return { phase: 'loading', gameOver: false };
    }

    /* 1. Title Screen (`fieldMapNumber === 490`), checked BEFORE `inMenu` so Continue/Load stays `title` */
    if (raw.activeOverlay === XG_OVERLAY.field && raw.fieldMapNumber === XG_TITLE_FIELD_ID) {
        return { phase: 'title', gameOver: false };
    }

    /* 2. Boot/Attract FMV before New Game or Loaded Save (`storyProgress === 0` & `< 5s` playtime) */
    if (
        raw.activeOverlay === XG_OVERLAY.movie &&
        raw.storyProgress === 0 &&
        /* A clock out of range is no evidence of a loaded save: still the boot movies. This range
         * only tells the boot movies from a loaded save (beside the overlay and story bytes); in
         * play the clock is shown as held */
        (!raw.sinceBootInRange || raw.sinceBootMs < 5000)
    ) {
        return { phase: 'title', gameOver: false };
    }

    /* 3. Party Wipe in Battle (`*(u8*)0x800C48EA === 0x81`) */
    if (
        tracked.has('partyWipe') &&
        raw.activeOverlay === XG_OVERLAY.battle &&
        raw.battlePartyWipeFlag === 0x81
    ) {
        return { phase: 'cutscene', gameOver: true };
    }

    /* 4. Field room asset streaming transition */
    if (raw.activeOverlay === XG_OVERLAY.field && raw.fieldTransitionDone === 0) {
        return { phase: 'loading', gameOver: false };
    }

    /* 5. Secondary Menu Overlay (`0x801C5000`: Main Triangle Menu, Party, Save/Load, Shop, Gear Hangar) */
    if (raw.inMenu) {
        return { phase: 'paused', gameOver: false };
    }

    /* 6. STR FMV Cutscene (`movie.ovl`) or Scripted Field Cinematic/Dialog (`menuDisabled` / `compassDisabled`) */
    if (
        raw.activeOverlay === XG_OVERLAY.movie ||
        (raw.activeOverlay === XG_OVERLAY.field &&
            (raw.fieldMenuDisabled !== 0 || raw.fieldCompassDisabled !== 0))
    ) {
        return { phase: 'cutscene', gameOver: false };
    }

    /* 7. Active 3D Field, World Map, Turn-Based Battle, or Nortune 3D Battling Arena */
    return { phase: 'in_stage', gameOver: false };
}

export function xgState(
    raw: XgRaw,
    asOf: number,
    tracked: ReadonlySet<XgEvidenceGroup> = XG_TRACKED,
): GameState | null {
    const { phase, gameOver } = classifyXgPhase(raw, tracked);

    if (phase === 'loading' || phase === 'title') {
        return {
            phase,
            provenance: { source: 'ram', asOf },
            locationId: XG_MENUS_ID,
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    /* The saved slot says "on the World Map" (a battle or menu over it): only the worldMap
       group may believe it. Untracked, the field number is stale there, so neither it nor
       onWorldMap is reported. */
    const savedSlotSaysWorldMap =
        raw.activeOverlay !== XG_OVERLAY.field && raw.savedFieldId === 0;
    const worldMapUnknown =
        !tracked.has('worldMap') && raw.activeOverlay !== XG_OVERLAY.worldmap && savedSlotSaysWorldMap;
    const onWorldMap =
        raw.activeOverlay === XG_OVERLAY.worldmap ||
        (tracked.has('worldMap') && savedSlotSaysWorldMap);
    const activeFieldId = worldMapUnknown ? null : xgActiveFieldId(raw, tracked);

    if (
        !worldMapUnknown &&
        !onWorldMap &&
        activeFieldId === null &&
        raw.activeOverlay !== XG_OVERLAY.movie
    ) {
        return null;
    }

    const locationId = onWorldMap
        ? XG_WORLD_MAP_ID
        : activeFieldId !== null
          ? getXgLocationForField(activeFieldId)
          : XG_MENUS_ID;

    const party = xgParty(raw);
    const owned = xgOwned(raw, party);
    const counters = xgCounters(raw, tracked, party, owned);

    const flags: Record<string, boolean> = { inBattle: raw.activeOverlay === XG_OVERLAY.battle };
    if (!worldMapUnknown) flags['onWorldMap'] = onWorldMap;
    if (tracked.has('partyWipe')) flags['gameOver'] = gameOver;
    if (tracked.has('arena')) flags['inBattlingArena'] = raw.activeOverlay === XG_OVERLAY.battling;
    if (tracked.has('gears') && tracked.has('worldMap') && tracked.has('party')) {
        flags['onGear'] =
            raw.isOnGear[0] !== 0 || (onWorldMap && raw.worldmapGearMode === 2);
    }
    if (tracked.has('worldMap') && tracked.has('yggdrasil')) {
        flags['onYggdrasil'] = onWorldMap && raw.worldmapGearMode >= 4;
        flags['yggdrasilFlying'] = onWorldMap && raw.worldmapGearMode === 7;
    }
    if (tracked.has('party')) {
        flags['citanSwordUnlocked'] = (party.bits & (1 << 9)) !== 0;
        flags['emeraldaAdultUnlocked'] = (party.bits & (1 << 10)) !== 0;
    }

    const { position, npcs } = xgActors(raw, tracked, onWorldMap, activeFieldId);

    /* The inventory is one list: it ships only when every part of it is tracked, because an
       item left off it reads as "not held" (unmet), not unknown. */
    const inventoryTracked = (['party', 'gears', 'keyItems', 'rareEquip'] as const).every(g =>
        tracked.has(g),
    );

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        npcs,
        ...(inventoryTracked ? { inventory: [...owned.inventory] } : {}),
        objectives: {},
        flags,
        ...xgFlagSets(raw, tracked, party),
        counters,
    };
}

function xgFlagSets(
    raw: XgRaw,
    tracked: ReadonlySet<XgEvidenceGroup>,
    party: XgParty,
): Pick<GameState, 'flagSets'> {
    const flagSets: Record<string, number[]> = {};
    if (tracked.has('chests')) flagSets[XG_CHESTS_SET] = [...raw.chestFlagBytes];
    if (tracked.has('deathblows') && tracked.has('party')) {
        flagSets[XG_DEATHBLOWS_SET] = xgDeathblowMasks(raw, party).flatMap(m => [m >> 8, m & 0xff]);
    }
    return Object.keys(flagSets).length > 0 ? { flagSets } : {};
}

/** Each fighter's learned Deathblows, from the character record of theirs that has joined. */
function xgDeathblowMasks(raw: XgRaw, party: XgParty): number[] {
    return XG_FIGHTERS.map(fighter => {
        const slot = fighter.slots.filter(s => (party.bits & (1 << s)) !== 0).at(-1);
        const learned = slot === undefined ? 0 : (raw.characters[slot]?.deathblowMask ?? 0);
        return xgLearnedMask(fighter, learned);
    });
}

/** The live field number, or (with the World Map's saved slot tracked) the saved one. */
function xgActiveFieldId(raw: XgRaw, tracked: ReadonlySet<XgEvidenceGroup>): number | null {
    const isField = (id: number): boolean =>
        id >= 0 && id < XG_FIELD_COUNT && id !== XG_TITLE_FIELD_ID;
    if (isField(raw.fieldMapNumber)) return raw.fieldMapNumber;
    if (tracked.has('worldMap') && raw.savedFieldId > 0 && isField(raw.savedFieldId)) {
        return raw.savedFieldId;
    }
    return null;
}

interface XgParty {
    /** Unlocked roster bits, with the active party's slots added. */
    readonly bits: number;
    /** The active party's first slot, or null when it is empty (`0xFF`). */
    readonly leaderSlot: number | null;
}

function xgParty(raw: XgRaw): XgParty {
    let bits = raw.partyMemberBits;
    for (const slot of raw.currentParty) {
        if (slot < XG_RAM.characterCount) bits |= 1 << slot;
    }
    const lead = raw.currentParty[0];
    return { bits, leaderSlot: lead < XG_RAM.characterCount ? lead : null };
}

interface XgOwned {
    readonly inventory: readonly string[];
    readonly heroesRecruited: number;
    readonly gearsUnlocked: number;
    readonly keyItemsHeld: number;
    readonly rareEquipHeld: number;
    readonly deathblowsLearned: number;
    readonly heldKeyCodes: ReadonlySet<number>;
    readonly activeGearSlots: ReadonlySet<number>;
}

function xgOwned(raw: XgRaw, party: XgParty): XgOwned {
    const inventory: string[] = [];
    const unlocked = (c: number): boolean => (party.bits & (1 << c)) !== 0;

    let heroesRecruited = 0;
    for (const hero of XG_HEROES) {
        if (hero.slots.some(unlocked)) {
            inventory.push(hero.id);
            heroesRecruited++;
        }
    }

    /* Unlocked Gears & Omnigears in the party hangar */
    const activeGearSlots = new Set<number>();
    for (let c = 0; c < XG_RAM.characterCount; c++) {
        if (!unlocked(c)) continue;
        const ch = raw.characters[c];
        if (!ch || ch.gearNum < 0 || ch.gearNum >= XG_RAM.gearCount) continue;
        const mounted = raw.currentParty.some((slot, i) => slot === c && raw.isOnGear[i] !== 0);
        const frameUnlocked = c === 0 || (raw.partyFrameMask & (1 << c)) !== 0 || mounted;
        if (frameUnlocked) activeGearSlots.add(ch.gearNum);
    }
    let gearsUnlocked = 0;
    for (const gSpec of XG_GEARS) {
        const direct = gSpec.gearSlots.some(s => activeGearSlots.has(s));
        const implied = (gSpec.impliedByGearSlots ?? []).some(s => activeGearSlots.has(s));
        if (direct || implied) {
            inventory.push(gSpec.id);
            gearsUnlocked++;
        }
    }

    /* Key Items (`0x4C..0x6C`) */
    const heldKeyCodes = new Set<number>();
    for (const k of XG_KEY_ITEMS) {
        if ((raw.itemCounts.get(k.itemCode) ?? 0) > 0) {
            inventory.push(k.id);
            heldKeyCodes.add(k.itemCode);
        }
    }

    /* Rare Character Accessories & Ultimate Gear Parts (bag + equipped on unlocked units) */
    const equippedAccIds = new Set<number>();
    const deathblowsLearned = xgDeathblowMasks(raw, party).reduce((n, m) => n + popcount16(m), 0);
    for (let c = 0; c < XG_RAM.characterCount; c++) {
        const ch = raw.characters[c];
        if (!unlocked(c) || !ch) continue;
        for (const acc of ch.accIds) if (acc > 0) equippedAccIds.add(acc);
    }
    const equippedGearParts = new Set<number>();
    for (const gSlot of activeGearSlots) {
        for (const p of raw.gears[gSlot]?.partIds ?? []) if (p > 0) equippedGearParts.add(p);
    }
    let rareEquipHeld = 0;
    for (const eq of XG_RARE_EQUIP) {
        const owned =
            eq.kind === 'char_acc'
                ? (raw.charAccCounts.get(eq.code) ?? 0) > 0 || equippedAccIds.has(eq.code)
                : (raw.gearPartCounts.get(eq.code) ?? 0) > 0 || equippedGearParts.has(eq.code);
        if (owned) {
            inventory.push(eq.id);
            rareEquipHeld++;
        }
    }

    return {
        inventory,
        heroesRecruited,
        gearsUnlocked,
        keyItemsHeld: heldKeyCodes.size,
        rareEquipHeld,
        deathblowsLearned,
        heldKeyCodes,
        activeGearSlots,
    };
}

function xgCounters(
    raw: XgRaw,
    tracked: ReadonlySet<XgEvidenceGroup>,
    party: XgParty,
    owned: XgOwned,
): Record<string, number> {
    const counters: Record<string, number> = {};
    if (tracked.has('gold')) counters['gold'] = raw.gold;
    /* every value as the game holds it, a hacked save's included (fail-loud.md, "The game's own
     * value", decided 2026-12-17) */
    if (tracked.has('disc')) counters['disc'] = raw.discNumber;
    if (tracked.has('playtime')) {
        counters['playtimeMs'] = raw.playtimeMs;
    }
    if (tracked.has('story')) {
        counters['storyProgress'] = raw.storyProgress;
        counters['chapter'] = xgChapterIndexForProgress(raw.storyProgress);
    }
    if (tracked.has('party')) counters['heroesRecruited'] = owned.heroesRecruited;
    if (tracked.has('gears') && tracked.has('party')) {
        counters['gearsUnlocked'] = owned.gearsUnlocked;
    }
    if (tracked.has('keyItems')) counters['keyItemsHeld'] = owned.keyItemsHeld;
    if (tracked.has('rareEquip') && tracked.has('party')) {
        counters['rareEquipHeld'] = owned.rareEquipHeld;
    }
    if (tracked.has('deathblows') && tracked.has('party')) {
        counters['deathblowsLearned'] = owned.deathblowsLearned;
    }

    /* The leader's vitals need the active party read too: an empty lead slot has none */
    const leader =
        tracked.has('party') && party.leaderSlot !== null
            ? raw.characters[party.leaderSlot]
            : undefined;
    /* A zeroed record is one the game hasn't computed yet (as in Chrono Trigger): no vitals */
    if (tracked.has('vitals') && leader && leader.maxHp > 0) {
        counters['hp'] = leader.hp;
        counters['maxHp'] = leader.maxHp;
        counters['ep'] = leader.ep;
        counters['maxEp'] = leader.maxEp;
        counters['level'] = leader.level;
        counters['expToNext'] = leader.nextLevelExp;
    }
    if (tracked.has('attributes') && leader && leader.maxHp > 0) {
        counters['atk'] = leader.atk;
        counters['def'] = leader.def;
        counters['agi'] = leader.agi;
        counters['eth'] = leader.eth;
        counters['ethDef'] = leader.ethDef;
    }
    const leaderGear =
        leader && leader.gearNum >= 0 && leader.gearNum < XG_RAM.gearCount
            ? raw.gears[leader.gearNum]
            : undefined;
    if (tracked.has('gears') && leaderGear && leaderGear.maxHp > 0) {
        counters['gearHp'] = leaderGear.hp;
        counters['gearMaxHp'] = leaderGear.maxHp;
        counters['gearFuel'] = leaderGear.fuel;
        counters['gearMaxFuel'] = leaderGear.maxFuel;
    }
    return counters;
}

/** Who the game first names late: their name waits for the chapter their Ref entry does (XG-28). */
const LATE_NAMES: ReadonlyMap<string, number> = new Map(Object.entries(XG_PERSON_CHAPTER));
const SOMEONE = 'Someone to talk to';

/** What to call someone in the field; null for one with nothing to say. */
function xgActorName(actorIndex: number, raw: XgRaw): string | null {
    const talk = raw.fieldTalks.get(actorIndex);
    /* not read yet: a poll or two after the room opens */
    if (!talk) return null;
    switch (talk.kind) {
        case 'nobody':
            return null;
        case 'someone':
            return SOMEONE;
        case 'shop':
            return 'Shopkeeper';
        case 'renamed':
            return raw.characters[talk.customName]?.name ?? SOMEONE;
        case 'named': {
            const chapter = LATE_NAMES.get(talk.name.toLowerCase()) ?? 0;
            return xgChapterIndexForProgress(raw.storyProgress) >= chapter ? talk.name : SOMEONE;
        }
    }
}

function xgActors(
    raw: XgRaw,
    tracked: ReadonlySet<XgEvidenceGroup>,
    onWorldMap: boolean,
    activeFieldId: number | null,
): { position: GameState['position']; npcs: NpcActor[] } {
    const npcs: NpcActor[] = [];
    if (onWorldMap) {
        if (!tracked.has('worldMap')) return { position: null, npcs };
        const [wx, wy, wz] = xgWorldmapToWorld(raw.worldmapWx, raw.worldmapWz);
        const headingDeg = xgWorldmapYawToHeadingDeg(raw.worldmapYaw);
        return { position: { x: wx, y: wy, z: wz, headingDeg }, npcs };
    }
    if (raw.activeOverlay !== XG_OVERLAY.field || activeFieldId === null) {
        return { position: null, npcs };
    }

    /* Only the actor the field names as the player's: no guess from party ids */
    const playerEnt = raw.fieldActors.find(a => a.actorIndex === raw.fieldPlayerActorIdx);
    const position: GameState['position'] = playerEnt
        ? {
              x: playerEnt.x,
              y: 0 - playerEnt.y, /* the game's runs down */
              z: playerEnt.z,
              headingDeg: xgFieldRotationToHeadingDeg(playerEnt.rot4096),
              roomId: activeFieldId,
          }
        : null;

    for (const ent of raw.fieldActors) {
        if (ent === playerEnt || !ent.visibleSprite) continue;
        const companion =
            tracked.has('party') && ent.pcCharId < XG_RAM.characterCount
                ? raw.characters[ent.pcCharId]
                : undefined;
        const label: string | null = !companion
            ? xgActorName(ent.actorIndex, raw)
            : tracked.has('vitals')
              ? `${companion.name} (HP ${companion.hp}/${companion.maxHp})`
              : `Party member #${ent.pcCharId}`;
        if (label === null) continue;
        npcs.push({
            id: companion ? `pc_${ent.pcCharId}_${ent.actorIndex}` : `npc_${ent.actorIndex}`,
            label,
            x: ent.x,
            y: 0 - ent.y,
            z: ent.z,
            headingDeg: xgFieldRotationToHeadingDeg(ent.rot4096),
            roomId: activeFieldId,
        });
    }
    return { position, npcs };
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

function readSlotItemMap(
    buf: Bytes,
    qtysOff: number,
    idsOff: number,
    slots: number,
): Map<number, number> {
    const out = new Map<number, number>();
    for (let i = 0; i < slots; i++) {
        const id = buf.readUInt8(idsOff + i);
        const qty = buf.readUInt8(qtysOff + i);
        if (id > 0 && qty > 0) {
            out.set(id, (out.get(id) ?? 0) + qty);
        }
    }
    return out;
}

export function readXgRaw(memory: GameMemory, readTalks: XgTalkReader = xgTalkReader()): XgRaw | null {
    const readTick = (): number | null => {
        const b = memory.read(addr(XG_RAM.playTimeInVsync), 4);
        return b ? b.readInt32LE(0) : null;
    };

    const sampled = seqlockSample(readTick, () => {
        const discBuf = memory.read(addr(XG_SIG.discNumberAddr), 12);
        const pc0Buf = memory.read(addr(XG_SIG.pc0Addr), 8);
        const fieldNumBuf = memory.read(addr(XG_RAM.fieldMapNumber), 4);
        const sysBuf = memory.read(addr(XG_RAM.inMenuCleared), 0x320); // 0x80059178..0x80059497
        const menuGuardBuf = memory.read(addr(XG_RAM.menuOverlayGuard), 4);
        const gsBuf = memory.read(addr(XG_RAM.gameStateBase), 0x2358); // 0x8006D634..0x8006F98B
        const ovlBuf = memory.read(addr(XG_RAM.activeOverlay), 4);

        if (
            !discBuf ||
            !pc0Buf ||
            !fieldNumBuf ||
            !sysBuf ||
            !menuGuardBuf ||
            !gsBuf ||
            !ovlBuf
        ) {
            return null;
        }

        const discNumber = discBuf.readUInt16LE(0);
        const overlayPtr = discBuf.readUInt32LE(XG_SIG.overlayLoadPtrAddr - XG_SIG.discNumberAddr);
        const pc0Word0 = pc0Buf.readUInt32LE(0);
        const pc0Word1 = pc0Buf.readUInt32LE(4);
        const residentValid =
            overlayPtr === XG_SIG.overlayLoadExpected &&
            pc0Word0 === XG_SIG.pc0Word0Expected &&
            pc0Word1 === XG_SIG.pc0Word1Expected;

        const activeOverlay = ovlBuf.readUInt32LE(0);
        const fieldMapNumber = fieldNumBuf.readInt32LE(0) & XG_FIELD_ID_MASK;

        const sOff = (va: number): number => va - XG_RAM.inMenuCleared;
        const inMenuCleared = sysBuf.readUInt8(0);
        const isWorldMapLoaded = sysBuf.readUInt8(sOff(XG_RAM.isWorldMapLoaded)) !== 0;
        const frames = sysBuf.readUInt8(sOff(XG_RAM.timeVsyncMod60));
        const secs = sysBuf.readUInt8(sOff(XG_RAM.sinceBootSeconds));
        const mins = sysBuf.readUInt8(sOff(XG_RAM.sinceBootMinutes));
        const menuToEnter = sysBuf.readUInt8(sOff(XG_RAM.menuToEnter));
        const hrs = sysBuf.readUInt8(sOff(XG_RAM.sinceBootHours));
        const sinceBootInRange = frames < 60 && secs < 60 && mins < 60;
        const playtimeMs = Math.floor(
            (sysBuf.readUInt32LE(sOff(XG_RAM.playTimeInVsync)) * 1000) / VSYNCS_PER_SECOND,
        );
        const sinceBootMs =
            (hrs * 3600 + mins * 60 + secs) * 1000 + Math.round((frames * 1000) / 60);
        const menuOverlayGuard = menuGuardBuf.readUInt32LE(0);
        const inMenu = inMenuCleared === 0 && menuOverlayGuard !== 0;

        const gOff = (va: number): number => va - XG_RAM.gameStateBase;

        const customNames: string[] = [];
        for (let i = 0; i < 31; i++) {
            const nameBytes = new Uint8Array(10);
            const base = i * XG_RAM.customNameStride;
            for (let k = 0; k < 10; k++) {
                nameBytes[k] = gsBuf.readUInt8(base + k);
            }
            customNames.push(decodeXgText(nameBytes, 0, 10));
        }

        const characters: XgRawCharacter[] = [];
        const charBase = gOff(XG_RAM.charactersBase);
        const dbBase = gOff(XG_RAM.deathblowsBase);
        for (let c = 0; c < XG_RAM.characterCount; c++) {
            const cb = charBase + c * XG_RAM.characterStride;
            const db = dbBase + c * XG_RAM.deathblowStride;
            characters.push({
                slot: c,
                name: customNames[c] || DEFAULT_CHAR_NAMES[c] || `Hero ${c}`,
                level: gsBuf.readUInt8(cb + XG_CHAR_OFF.level),
                nextLevelExp: gsBuf.readUInt32LE(cb + XG_CHAR_OFF.nextLevelExp),
                hp: gsBuf.readInt16LE(cb + XG_CHAR_OFF.hp),
                maxHp: gsBuf.readInt16LE(cb + XG_CHAR_OFF.maxHp),
                ep: gsBuf.readInt16LE(cb + XG_CHAR_OFF.ep),
                maxEp: gsBuf.readInt16LE(cb + XG_CHAR_OFF.maxEp),
                atk: gsBuf.readUInt8(cb + XG_CHAR_OFF.atk),
                def: gsBuf.readUInt8(cb + XG_CHAR_OFF.def),
                agi: gsBuf.readUInt8(cb + XG_CHAR_OFF.agi),
                eth: gsBuf.readUInt8(cb + XG_CHAR_OFF.eth),
                ethDef: gsBuf.readUInt8(cb + XG_CHAR_OFF.ethDef),
                weaponId: gsBuf.readUInt8(cb + XG_CHAR_OFF.weaponId),
                accIds: [
                    gsBuf.readUInt8(cb + XG_CHAR_OFF.accIds),
                    gsBuf.readUInt8(cb + XG_CHAR_OFF.accIds + 1),
                    gsBuf.readUInt8(cb + XG_CHAR_OFF.accIds + 2),
                ],
                gearNum: gsBuf.readInt8(cb + XG_CHAR_OFF.gearNum),
                deathblowMask: gsBuf.readUInt16LE(db),
            });
        }

        const gears: XgRawGear[] = [];
        const gearBase = gOff(XG_RAM.gearsBase);
        for (let g = 0; g < XG_RAM.gearCount; g++) {
            const gb = gearBase + g * XG_RAM.gearStride;
            gears.push({
                slot: g,
                name: customNames[11 + g] || DEFAULT_GEAR_NAMES[g] || `Gear ${g}`,
                hp: gsBuf.readInt32LE(gb + XG_GEAR_OFF.hp),
                maxHp: gsBuf.readInt32LE(gb + XG_GEAR_OFF.maxHp),
                fuel: gsBuf.readUInt16LE(gb + XG_GEAR_OFF.fuel),
                maxFuel: gsBuf.readUInt16LE(gb + XG_GEAR_OFF.maxFuel),
                partIds: [
                    gsBuf.readUInt8(gb + XG_GEAR_OFF.partIds),
                    gsBuf.readUInt8(gb + XG_GEAR_OFF.partIds + 1),
                    gsBuf.readUInt8(gb + XG_GEAR_OFF.partIds + 2),
                ],
            });
        }

        const worldmapYaw = gsBuf.readUInt16LE(gOff(XG_RAM.worldmapSavedPos) + 4) & 0x0fff;
        const gold = gsBuf.readUInt32LE(gOff(XG_RAM.gold));
        const partyMemberBits = gsBuf.readUInt16LE(gOff(XG_RAM.partyMemberBits));
        const partyFrameMask = gsBuf.readUInt16LE(gOff(XG_RAM.partyFrameMask));
        const cpOff = gOff(XG_RAM.currentParty);
        const currentParty: readonly [number, number, number] = [
            gsBuf.readUInt8(cpOff),
            gsBuf.readUInt8(cpOff + 1),
            gsBuf.readUInt8(cpOff + 2),
        ];
        const ogOff = gOff(XG_RAM.isOnGear);
        const isOnGear: readonly [number, number, number] = [
            gsBuf.readUInt8(ogOff),
            gsBuf.readUInt8(ogOff + 1),
            gsBuf.readUInt8(ogOff + 2),
        ];
        const savedFieldId =
            gsBuf.readUInt16LE(gOff(XG_RAM.savedFieldId)) & XG_FIELD_ID_MASK;

        const itemCounts = readSlotItemMap(
            gsBuf,
            gOff(XG_RAM.itemQtys),
            gOff(XG_RAM.itemIds),
            XG_RAM.itemSlots,
        );
        const charAccCounts = readSlotItemMap(
            gsBuf,
            gOff(XG_RAM.charAccQtys),
            gOff(XG_RAM.charAccIds),
            XG_RAM.charAccSlots,
        );
        const gearPartCounts = readSlotItemMap(
            gsBuf,
            gOff(XG_RAM.gearPartQtys),
            gOff(XG_RAM.gearPartIds),
            XG_RAM.gearPartSlots,
        );

        const backupVarsOff = gOff(XG_RAM.fieldVarsBackup);
        let storyProgress = gsBuf.readUInt16LE(backupVarsOff);

        let fieldTransitionDone = 1;
        let fieldMenuDisabled = 0;
        let fieldCompassDisabled = 0;
        let fieldPlayerActorIdx = 0;
        const fieldActors: XgRawFieldActor[] = [];

        if (activeOverlay === XG_OVERLAY.field) {
            const liveVars = memory.read(addr(XG_RAM.fieldVarsLive), 2);
            const trBuf = memory.read(addr(XG_RAM.fieldTransitionDone), 1);
            const actHdrBuf = memory.read(addr(XG_RAM.fieldTotalActors), 8);
            const ctrlBuf = memory.read(addr(XG_RAM.fieldMenuDisabled), 0x100);
            if (!liveVars || !trBuf || !actHdrBuf || !ctrlBuf) return null;

            storyProgress = liveVars.readUInt16LE(0);
            fieldTransitionDone = trBuf.readUInt8(0);
            fieldMenuDisabled = ctrlBuf.readUInt8(0);
            fieldCompassDisabled = ctrlBuf.readUInt8(1);
            fieldPlayerActorIdx = ctrlBuf.readInt32LE(
                XG_RAM.fieldPlayerActorIdx - XG_RAM.fieldMenuDisabled,
            );

            if (fieldMapNumber !== XG_TITLE_FIELD_ID) {
                const totalActors = Math.max(0, Math.min(64, actHdrBuf.readInt32LE(0)));
                const actorArrPtr = actHdrBuf.readUInt32LE(4);
                if (
                    totalActors > 0 &&
                    actorArrPtr >= 0x80010000 &&
                    actorArrPtr + totalActors * XG_FIELD_ENTITY.stride <= 0x80200000
                ) {
                    const arrBuf = memory.read(
                        addr(actorArrPtr),
                        totalActors * XG_FIELD_ENTITY.stride,
                    );
                    if (!arrBuf) return null;
                    for (let i = 0; i < totalActors; i++) {
                        const eo = i * XG_FIELD_ENTITY.stride;
                        const scriptPtr = arrBuf.readUInt32LE(
                            eo + XG_FIELD_ENTITY.scriptPtrOff,
                        );
                        const eFlags = arrBuf.readUInt16LE(eo + XG_FIELD_ENTITY.flagsOff);
                        if (
                            scriptPtr < 0x80010000 ||
                            scriptPtr + XG_FIELD_ENTITY.scriptSize > 0x80200000
                        ) {
                            continue;
                        }
                        const scBuf = memory.read(
                            addr(scriptPtr),
                            XG_FIELD_ENTITY.scriptSize,
                        );
                        if (!scBuf) return null;
                        const scriptFlags4 = scBuf.readUInt32LE(4);
                        const x = scBuf.readInt32LE(XG_FIELD_ENTITY.posVxOff) >> 16;
                        const y = scBuf.readInt32LE(XG_FIELD_ENTITY.posVyOff) >> 16;
                        const z = scBuf.readInt32LE(XG_FIELD_ENTITY.posVzOff) >> 16;
                        const is2dSprite = (eFlags & 0x60) === 0x40;
                        const rotOff = is2dSprite
                            ? XG_FIELD_ENTITY.rotSpriteOff
                            : XG_FIELD_ENTITY.rot3dOff;
                        const rot4096 = scBuf.readUInt16LE(rotOff) & 0x0fff;
                        const pcCharId = scBuf.readUInt8(XG_FIELD_ENTITY.pcCharIdOff);
                        const visibleSprite = is2dSprite && (scriptFlags4 & 0x800) === 0;
                        if (
                            i === fieldPlayerActorIdx ||
                            (visibleSprite && Math.abs(x) <= 16384 && Math.abs(z) <= 16384)
                        ) {
                            fieldActors.push({
                                actorIndex: i,
                                x,
                                y,
                                z,
                                rot4096,
                                pcCharId,
                                visibleSprite,
                            });
                        }
                    }
                }
            }
        }

        /* while a room loads, its script and its actors can be two rooms' */
        const people = fieldTransitionDone === 0 ? [] : fieldActors.filter(a => a.visibleSprite && a.actorIndex !== fieldPlayerActorIdx);
        const fieldTalks = readTalks(memory, people.map(a => a.actorIndex));
        if (!fieldTalks) return null;

        let worldmapGearMode = 1;
        let worldmapWx = gsBuf.readUInt16LE(gOff(XG_RAM.worldmapSavedPos)) & 0x7fff;
        let worldmapWz = gsBuf.readUInt16LE(gOff(XG_RAM.worldmapSavedPos) + 2) & 0x7fff;
        if (activeOverlay === XG_OVERLAY.worldmap) {
            const gmBuf = memory.read(addr(XG_RAM.worldmapGearMode), 4);
            const radarBuf = memory.read(addr(XG_RAM.worldmapRadarVx), 12);
            if (!gmBuf || !radarBuf) return null;
            worldmapGearMode = gmBuf.readInt32LE(0);
            worldmapWx = (radarBuf.readInt32LE(0) >> 12) & 0x7fff;
            worldmapWz = (radarBuf.readInt32LE(8) >> 12) & 0x7fff;
        }

        let battlePartyWipeFlag = 0;
        if (activeOverlay === XG_OVERLAY.battle) {
            const wipeBuf = memory.read(addr(XG_RAM.battlePartyWipeFlag), 1);
            if (!wipeBuf) return null;
            battlePartyWipeFlag = wipeBuf.readUInt8(0);
        }

        /* The save's copy, which follows the field's own as it plays: the field's is junk while a room loads */
        const chestFlagBytes: number[] = [];
        for (let i = XG_CHEST_FLAGS_START; i < XG_RAM.fieldVarsBytes; i++) {
            chestFlagBytes.push(gsBuf.readUInt8(backupVarsOff + i));
        }

        return {
            residentValid,
            discNumber,
            activeOverlay,
            fieldMapNumber,
            savedFieldId,
            isWorldMapLoaded,
            inMenu,
            menuToEnter,
            fieldTransitionDone,
            fieldMenuDisabled,
            fieldCompassDisabled,
            battlePartyWipeFlag,
            playtimeMs,
            sinceBootMs,
            sinceBootInRange,
            gold,
            storyProgress,
            partyMemberBits,
            partyFrameMask,
            currentParty,
            isOnGear,
            characters,
            gears,
            itemCounts,
            charAccCounts,
            gearPartCounts,
            chestFlagBytes,
            fieldPlayerActorIdx,
            fieldActors,
            fieldTalks,
            worldmapGearMode,
            worldmapWx,
            worldmapWz,
            worldmapYaw,
        };
    });

    return sampled?.value ?? null;
}

export const xenogearsSource: GamePlugin = {
    gameId: XG_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [XG_US_CD1_BUILD, { region: 'Xenogears (US Disc 1, SLUS-00664)' }],
        [XG_US_CD2_BUILD, { region: 'Xenogears (US Disc 2, SLUS-00669)' }],
    ]),
    executableHints: [],
    createSession: memory => {
        const readTalks = xgTalkReader();
        return {
            poll: () => {
                const raw = readXgRaw(memory, readTalks);
                return raw ? xgState(raw, Date.now()) : null;
            },
            close: () => undefined,
        };
    },
};
