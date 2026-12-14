/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { Bytes, EnemyActor, GameState, NpcActor } from '@gameslate/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@gameslate/sdk/plugin';
import {
    XG_CHAR_OFF,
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
    XG_CHAPTER_MISSIONS,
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
import { XG_MENUS_ID, XG_WORLD_MAP_ID, xgLocationForField } from './places.js';

export { XG_GAME_ID } from './addresses.js';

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
    readonly exp: number;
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
    readonly discNumber: 1 | 2;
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
    readonly playtimeMs: number;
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
    readonly fieldVarBytes: readonly number[];
    readonly fieldPlayerActorIdx: number;
    readonly fieldActors: readonly XgRawFieldActor[];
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

export function classifyXgPhase(raw: XgRaw): {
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
        raw.playtimeMs < 5000
    ) {
        return { phase: 'title', gameOver: false };
    }

    /* 3. Party Wipe in Battle (`*(u8*)0x800C48EA === 0x81`) */
    if (raw.activeOverlay === XG_OVERLAY.battle && raw.battlePartyWipeFlag === 0x81) {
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

export function xgState(raw: XgRaw, asOf: number): GameState | null {
    const { phase, gameOver } = classifyXgPhase(raw);

    if (phase === 'loading' || phase === 'title') {
        return {
            phase,
            provenance: { source: 'ram', asOf },
            locationId: XG_MENUS_ID,
            position: null,
            inventory: [],
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    const onWorldMap =
        raw.activeOverlay === XG_OVERLAY.worldmap ||
        (raw.activeOverlay !== XG_OVERLAY.field &&
            raw.isWorldMapLoaded &&
            raw.savedFieldId === 0);

    const activeFieldId: number | null =
        raw.fieldMapNumber >= 0 &&
        raw.fieldMapNumber < 730 &&
        raw.fieldMapNumber !== XG_TITLE_FIELD_ID
            ? raw.fieldMapNumber
            : raw.savedFieldId > 0 &&
                raw.savedFieldId < 730 &&
                raw.savedFieldId !== XG_TITLE_FIELD_ID
              ? raw.savedFieldId
              : null;

    if (!onWorldMap && activeFieldId === null && raw.activeOverlay !== XG_OVERLAY.movie) {
        return null;
    }

    const locationId = onWorldMap
        ? XG_WORLD_MAP_ID
        : activeFieldId !== null
          ? xgLocationForField(activeFieldId)
          : XG_MENUS_ID;

    /* Unlocked character slots (`0..10`) */
    let effectivePartyBits = raw.partyMemberBits;
    for (const slot of raw.currentParty) {
        if (slot < XG_RAM.characterCount) {
            effectivePartyBits |= 1 << slot;
        }
    }
    if (effectivePartyBits === 0) effectivePartyBits = 1; // Fei slot 0 fallback

    const inventory: string[] = [];
    let heroesRecruited = 0;
    for (const hero of XG_HEROES) {
        if (hero.slots.some(s => (effectivePartyBits & (1 << s)) !== 0)) {
            inventory.push(hero.id);
            heroesRecruited++;
        }
    }

    /* Unlocked Gears & Omnigears in the party hangar */
    const activeGearSlots = new Set<number>();
    for (let c = 0; c < XG_RAM.characterCount; c++) {
        if ((effectivePartyBits & (1 << c)) === 0) continue;
        const ch = raw.characters[c];
        if (!ch || ch.gearNum < 0 || ch.gearNum >= XG_RAM.gearCount) continue;
        const mounted =
            (raw.currentParty[0] === c && raw.isOnGear[0] !== 0) ||
            (raw.currentParty[1] === c && raw.isOnGear[1] !== 0) ||
            (raw.currentParty[2] === c && raw.isOnGear[2] !== 0);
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
    let keyItemsHeld = 0;
    for (const k of XG_KEY_ITEMS) {
        if ((raw.itemCounts.get(k.itemCode) ?? 0) > 0) {
            inventory.push(k.id);
            heldKeyCodes.add(k.itemCode);
            keyItemsHeld++;
        }
    }

    /* Rare Character Accessories & Ultimate Gear Parts (bag + equipped on unlocked units) */
    const equippedAccIds = new Set<number>();
    let deathblowsLearned = 0;
    for (let c = 0; c < XG_RAM.characterCount; c++) {
        if ((effectivePartyBits & (1 << c)) === 0) continue;
        const ch = raw.characters[c];
        if (!ch) continue;
        deathblowsLearned += popcount16(ch.deathblowMask);
        for (const acc of ch.accIds) {
            if (acc > 0) equippedAccIds.add(acc);
        }
    }

    const equippedGearParts = new Set<number>();
    for (const gSlot of activeGearSlots) {
        const g = raw.gears[gSlot];
        if (!g) continue;
        for (const p of g.partIds) {
            if (p > 0) equippedGearParts.add(p);
        }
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

    /* Active party leader & assigned Gear */
    const leaderSlot =
        raw.currentParty[0] < XG_RAM.characterCount ? raw.currentParty[0] : 0;
    const leader = raw.characters[leaderSlot] ?? raw.characters[0];
    const leaderGear =
        leader && leader.gearNum >= 0 && leader.gearNum < XG_RAM.gearCount
            ? raw.gears[leader.gearNum]
            : undefined;

    const leaderOnGear =
        raw.isOnGear[0] !== 0 ||
        (onWorldMap && raw.worldmapGearMode === 2);

    const chapterIndex = Math.min(
        XG_CHAPTER_MISSIONS.length - 1,
        xgChapterIndexForProgress(raw.storyProgress),
    );

    const counters: Record<string, number> = {
        gold: raw.gold,
        disc: raw.discNumber,
        storyProgress: raw.storyProgress,
        chapter: chapterIndex,
        heroesRecruited,
        gearsUnlocked,
        keyItemsHeld,
        rareEquipHeld,
        deathblowsLearned,
        playtimeMs: raw.playtimeMs,
    };
    if (leader && leader.maxHp > 0) {
        counters.hp = leader.hp;
        counters.maxHp = leader.maxHp;
        counters.ep = leader.ep;
        counters.maxEp = Math.max(0, leader.maxEp);
        counters.level = Math.max(1, leader.level);
        counters.atk = leader.atk;
        counters.def = leader.def;
        counters.agi = leader.agi;
        counters.eth = leader.eth;
        counters.ethDef = leader.ethDef;
    }
    if (leaderGear && leaderGear.maxHp > 0) {
        counters.gearHp = leaderGear.hp;
        counters.gearMaxHp = leaderGear.maxHp;
        counters.gearFuel = leaderGear.fuel;
        counters.gearMaxFuel = leaderGear.maxFuel;
    }

    const flags: Record<string, boolean> = {
        gameOver,
        onWorldMap,
        inBattle: raw.activeOverlay === XG_OVERLAY.battle,
        inBattlingArena: raw.activeOverlay === XG_OVERLAY.battling,
        onGear: leaderOnGear,
        onYggdrasil: onWorldMap && raw.worldmapGearMode >= 4,
        yggdrasilFlying: onWorldMap && raw.worldmapGearMode === 7,
        citanSwordUnlocked: (effectivePartyBits & (1 << 9)) !== 0,
        emeraldaAdultUnlocked: (effectivePartyBits & (1 << 10)) !== 0,
        hasAllBadges:
            heldKeyCodes.has(0x4c) && heldKeyCodes.has(0x4d) && heldKeyCodes.has(0x4e),
        hasSteppingStones:
            heldKeyCodes.has(0x65) && heldKeyCodes.has(0x66) && heldKeyCodes.has(0x67),
        hasThreeBooks:
            heldKeyCodes.has(0x54) && heldKeyCodes.has(0x55) && heldKeyCodes.has(0x56),
    };

    let position: GameState['position'] = null;
    const npcs: NpcActor[] = [];
    const enemies: EnemyActor[] = [];

    if (onWorldMap) {
        const [wx, wy, wz] = xgWorldmapToWorld(raw.worldmapWx, raw.worldmapWz);
        position = {
            x: wx,
            y: wy,
            z: wz,
            headingDeg: xgWorldmapYawToHeadingDeg(raw.worldmapYaw),
        };
    } else if (raw.activeOverlay === XG_OVERLAY.field && activeFieldId !== null) {
        const playerEnt =
            raw.fieldActors.find(a => a.actorIndex === raw.fieldPlayerActorIdx) ??
            raw.fieldActors.find(a => a.pcCharId === leaderSlot);
        if (playerEnt) {
            position = {
                x: playerEnt.x,
                y: playerEnt.y,
                z: playerEnt.z,
                headingDeg: xgFieldRotationToHeadingDeg(playerEnt.rot4096),
                roomId: activeFieldId,
            };
        }

        for (const ent of raw.fieldActors) {
            if (playerEnt && ent.actorIndex === playerEnt.actorIndex) continue;
            if (!ent.visibleSprite) continue;
            const headingDeg = xgFieldRotationToHeadingDeg(ent.rot4096);
            if (ent.pcCharId >= 0 && ent.pcCharId < XG_RAM.characterCount) {
                const comp = raw.characters[ent.pcCharId];
                npcs.push({
                    id: `pc_${ent.pcCharId}_${ent.actorIndex}`,
                    label: comp
                        ? `${comp.name} (HP ${comp.hp}/${comp.maxHp})`
                        : `Companion #${ent.pcCharId}`,
                    x: ent.x,
                    y: ent.y,
                    z: ent.z,
                    headingDeg,
                    roomId: activeFieldId,
                });
            } else {
                npcs.push({
                    id: `npc_${ent.actorIndex}`,
                    label: `NPC #${ent.actorIndex}`,
                    x: ent.x,
                    y: ent.y,
                    z: ent.z,
                    headingDeg,
                    roomId: activeFieldId,
                });
            }
        }
    }

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        enemies,
        npcs,
        inventory,
        objectives: {},
        flags,
        flagSets: {
            fieldVars: [...raw.fieldVarBytes],
        },
        counters,
    };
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

export function readXgRaw(memory: GameMemory): XgRaw | null {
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

        const rawDisc = discBuf.readUInt16LE(0);
        const discNumber: 1 | 2 = rawDisc === 2 ? 2 : 1;
        const overlayPtr = discBuf.readUInt32LE(XG_SIG.overlayLoadPtrAddr - XG_SIG.discNumberAddr);
        const pc0Word0 = pc0Buf.readUInt32LE(0);
        const pc0Word1 = pc0Buf.readUInt32LE(4);
        const residentValid =
            overlayPtr === XG_SIG.overlayLoadExpected &&
            pc0Word0 === XG_SIG.pc0Word0Expected &&
            pc0Word1 === XG_SIG.pc0Word1Expected;

        const activeOverlay = ovlBuf.readUInt32LE(0);
        const fieldMapNumber = fieldNumBuf.readInt32LE(0);

        const sOff = (va: number): number => va - XG_RAM.inMenuCleared;
        const inMenuCleared = sysBuf.readUInt8(0);
        const isWorldMapLoaded = sysBuf.readUInt8(sOff(XG_RAM.isWorldMapLoaded)) !== 0;
        const frames = Math.min(59, sysBuf.readUInt8(sOff(XG_RAM.timeVsyncMod60)));
        const secs = Math.min(59, sysBuf.readUInt8(sOff(XG_RAM.playTimeSeconds)));
        const mins = Math.min(59, sysBuf.readUInt8(sOff(XG_RAM.playTimeMinutes)));
        const menuToEnter = sysBuf.readUInt8(sOff(XG_RAM.menuToEnter));
        const hrs = sysBuf.readUInt8(sOff(XG_RAM.playTimeHours));
        const playtimeMs =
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
                level: Math.max(1, gsBuf.readUInt8(cb + XG_CHAR_OFF.level)),
                exp: gsBuf.readUInt32LE(cb + XG_CHAR_OFF.exp),
                hp: Math.max(0, gsBuf.readInt16LE(cb + XG_CHAR_OFF.hp)),
                maxHp: Math.max(0, gsBuf.readInt16LE(cb + XG_CHAR_OFF.maxHp)),
                ep: Math.max(0, gsBuf.readInt16LE(cb + XG_CHAR_OFF.ep)),
                maxEp: Math.max(0, gsBuf.readInt16LE(cb + XG_CHAR_OFF.maxEp)),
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
                hp: Math.max(0, gsBuf.readInt32LE(gb + XG_GEAR_OFF.hp)),
                maxHp: Math.max(0, gsBuf.readInt32LE(gb + XG_GEAR_OFF.maxHp)),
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
        const savedFieldId = gsBuf.readUInt16LE(gOff(XG_RAM.savedFieldId));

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
        let liveVarsBuf: Bytes | null = null;
        let storyProgress = gsBuf.readUInt16LE(backupVarsOff);

        let fieldTransitionDone = 1;
        let fieldMenuDisabled = 0;
        let fieldCompassDisabled = 0;
        let fieldPlayerActorIdx = 0;
        const fieldActors: XgRawFieldActor[] = [];

        if (activeOverlay === XG_OVERLAY.field) {
            const liveVars = memory.read(addr(XG_RAM.fieldVarsLive), XG_RAM.fieldVarsBytes);
            const trBuf = memory.read(addr(XG_RAM.fieldTransitionDone), 1);
            const actHdrBuf = memory.read(addr(XG_RAM.fieldTotalActors), 8);
            const ctrlBuf = memory.read(addr(XG_RAM.fieldMenuDisabled), 0x100);
            if (!liveVars || !trBuf || !actHdrBuf || !ctrlBuf) return null;

            liveVarsBuf = liveVars;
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

        const fieldVarBytes = new Array<number>(XG_RAM.fieldVarsBytes);
        for (let i = 0; i < XG_RAM.fieldVarsBytes; i++) {
            fieldVarBytes[i] = liveVarsBuf
                ? liveVarsBuf.readUInt8(i)
                : gsBuf.readUInt8(backupVarsOff + i);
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
            fieldVarBytes,
            fieldPlayerActorIdx,
            fieldActors,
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
    createSession: memory => ({
        poll: () => {
            const raw = readXgRaw(memory);
            return raw ? xgState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
