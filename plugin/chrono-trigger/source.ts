import type { EnemyActor, GameState, NpcActor } from '@gameslate/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@gameslate/sdk/plugin';
import {
    CT_CHAR_OFF,
    CT_DEFAULT_PC_NAMES,
    CT_GAME_ID,
    CT_OVERLAY,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_US_BUILD,
    decodeCtWramName,
} from './addresses.js';
import {
    CT_CHARACTERS,
    CT_ELEMENTAL_ROCKS,
    CT_ENDGAME_QUESTS,
    CT_KEY_ITEMS,
    CT_TRACKED_ITEM_BY_RAW_ID,
} from './items.js';
import {
    ctFacingToHeadingDeg,
    ctFieldPixelToWorld,
    ctFieldTileToWorld,
    ctOverworldPixelToWorld,
} from './map.js';
import { ctPlaceForMapId } from './places.js';

export { CT_GAME_ID } from './addresses.js';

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
    readonly slotOffset: number; // 0x00..0x7E (`slot * 2`)
    readonly pixelX: number;
    readonly pixelY: number;
    readonly facing: number;
    readonly spriteType: number;
    readonly visFlags: number;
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
    readonly epochUnlocked: boolean;
    readonly epochFlying: boolean;
    readonly epochMapId: number;
    readonly epochPixelX: number;
    readonly epochPixelY: number;
    readonly epochName: string;
    readonly storyline: number;
    readonly chapterIndex: number;
    readonly silverPoints: number;
    readonly gold: number;
    readonly playtimeMs: number;
    readonly chestBytes: readonly number[];
    readonly chestsOpenedCount: number;
    readonly questFlags: Readonly<Record<string, boolean>>;
    readonly partySlots: readonly [number, number, number];
    readonly recruitedMask: number;
    readonly chars: readonly CtRawCharStats[];
    readonly totalTechsLearned: number;
    readonly ownedRawItemCounts: ReadonlyMap<number, number>;
    readonly fieldEntities: readonly CtRawFieldEntity[];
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

export function classifyCtPhase(raw: CtRaw): {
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

    /* 2. Party Wipe (`mode7 == 7`) or 1999 A.D. Lavos Apocalypse (`mode7 == 8`) Game Over */
    if (ovl === CT_OVERLAY.MINIGAME_MODE7 && (mode7 === 7 || mode7 === 8)) {
        return { phase: 'cutscene', gameOver: true };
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

export function ctState(raw: CtRaw, asOf: number): GameState {
    const { phase, gameOver } = classifyCtPhase(raw);

    if (phase === 'loading' || phase === 'title') {
        return {
            phase,
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    const effectiveMapId = raw.mapId & 0x01ff;
    const place = ctPlaceForMapId(effectiveMapId);
    const inventory: string[] = [];

    /* Recruited playable characters (`0x800209AF`) + equipped gear */
    const equippedRawIds = new Set<number>();
    let recruitedCount = 0;
    for (const chSpec of CT_CHARACTERS) {
        const st = raw.chars[chSpec.charIndex];
        if (st?.recruited) {
            inventory.push(chSpec.id);
            recruitedCount++;
        }
        if (st) {
            if (st.weaponId > 0) equippedRawIds.add(st.weaponId);
            if (st.helmId > 0) equippedRawIds.add(st.helmId);
            if (st.armorId > 0) equippedRawIds.add(st.armorId);
            if (st.accessoryId > 0) equippedRawIds.add(st.accessoryId);
        }
    }

    /* Key Items & Elemental Rocks across 256-slot bag (`0x80020400`) + equipped weapons/accessories */
    let keyItemsHeld = 0;
    let rocksHeld = 0;
    for (const k of CT_KEY_ITEMS) {
        if ((raw.ownedRawItemCounts.get(k.itemId) ?? 0) > 0 || equippedRawIds.has(k.itemId)) {
            inventory.push(k.id);
            keyItemsHeld++;
        }
    }
    for (const r of CT_ELEMENTAL_ROCKS) {
        if ((raw.ownedRawItemCounts.get(r.itemId) ?? 0) > 0 || equippedRawIds.has(r.itemId)) {
            inventory.push(r.id);
            rocksHeld++;
        }
    }

    /* Active party leader (`0x80020980`, fallback to Crono slot 0) */
    const leaderIdx =
        raw.partySlots[0] < CT_RAM.charCount ? raw.partySlots[0] : 0;
    const leader = raw.chars[leaderIdx] ?? raw.chars[0];

        counters['endgameQuestsDone'] = CT_ENDGAME_QUESTS.filter(
        q => raw.questFlags[q.flagKey] === true,
    ).length;

    const counters: Record<string, number> = {
        gold: raw.gold,
        silverPoints: raw.silverPoints,
        storyline: raw.storyline,
        chapter: Math.min(25, Math.max(0, raw.chapterIndex)),
        recruitedCount,
        keyItemsHeld,
        rocksHeld,
        techsLearned: raw.totalTechsLearned,
        chestsOpened: raw.chestsOpenedCount,
        endgameQuestsDone,
        playtimeMs: raw.playtimeMs,
    };
    if (leader && leader.maxHp > 0) {
        counters.hp = leader.hp;
        counters.maxHp = leader.maxHp;
        counters.mp = leader.mp;
        counters.maxMp = Math.max(1, leader.maxMp);
        counters.level = Math.max(1, leader.level);
        counters.pow = leader.pow;
        counters.sta = leader.sta;
        counters.spd = leader.spd;
        counters.mag = leader.mag;
        counters.mdef = leader.mdef;
    }

    const flags: Record<string, boolean> = {
        gameOver,
        onOverworld: place.isOverworld,
        inBattle: raw.overlayId === CT_OVERLAY.BATTLE_BTL || raw.battleActive !== 0,
        inTimeWarp: raw.overlayId === CT_OVERLAY.WARP,
        epochUnlocked: raw.epochUnlocked,
        epochFlying: raw.epochFlying,
        endgameUnlocked: raw.storyline >= 0xd2,
        ...raw.questFlags,
    };

    /* Live player position & companion / NPC / monster / parked Epoch actor dots */
    let position: GameState['position'] = null;
    const npcs: NpcActor[] = [];
    const enemies: EnemyActor[] = [];

    if (place.isOverworld) {
        const px =
            raw.overworldPixelX > 0 || raw.overworldPixelY > 0
                ? raw.overworldPixelX
                : raw.spawnTileX * 8 + 4;
        const py =
            raw.overworldPixelX > 0 || raw.overworldPixelY > 0
                ? raw.overworldPixelY
                : raw.spawnTileY * 8 + 4;
        const [wx, wy, wz] = ctOverworldPixelToWorld(px, py);
        position = {
            x: wx,
            y: wy,
            z: wz,
            headingDeg: ctFacingToHeadingDeg(raw.spawnFacing),
        };

        if (
            raw.epochUnlocked &&
            raw.epochMapId === effectiveMapId &&
            (raw.epochPixelX > 0 || raw.epochPixelY > 0)
        ) {
            const [ex, ey, ez] = ctOverworldPixelToWorld(raw.epochPixelX, raw.epochPixelY);
            npcs.push({
                id: 'epoch_wings_of_time',
                label: raw.epochFlying
                    ? `${raw.epochName} (Wings of Time)`
                    : `${raw.epochName} (Time Machine)`,
                x: ex,
                y: ey,
                z: ez,
            });
        }
    } else {
        const leadOff = raw.leadPcSlotOffset & 0x3e;
        const leadEntity = raw.fieldEntities.find(e => e.slotOffset === leadOff);
        if (leadEntity) {
            const [wx, wy, wz] = ctFieldPixelToWorld(leadEntity.pixelX, leadEntity.pixelY);
            position = {
                x: wx,
                y: wy,
                z: wz,
                headingDeg: ctFacingToHeadingDeg(leadEntity.facing),
                roomId: effectiveMapId,
            };
        } else {
            const [wx, wy, wz] = ctFieldTileToWorld(raw.spawnTileX, raw.spawnTileY);
            position = {
                x: wx,
                y: wy,
                z: wz,
                headingDeg: ctFacingToHeadingDeg(raw.spawnFacing),
                roomId: effectiveMapId,
            };
        }

        const pc2Off = raw.partySlots[1] < CT_RAM.charCount ? raw.pc2SlotOffset & 0x3e : -1;
        const pc3Off = raw.partySlots[2] < CT_RAM.charCount ? raw.pc3SlotOffset & 0x3e : -1;

        for (const ent of raw.fieldEntities) {
            if (ent.slotOffset === leadOff) continue;
            const [ex, ey, ez] = ctFieldPixelToWorld(ent.pixelX, ent.pixelY);
            const headingDeg = ctFacingToHeadingDeg(ent.facing);
            if (ent.slotOffset === pc2Off) {
                const c2 = raw.chars[raw.partySlots[1]];
                npcs.push({
                    id: `pc2_${ent.slotOffset}`,
                    label: c2 ? `${c2.name} (HP ${c2.hp}/${c2.maxHp})` : 'Party Member 2',
                    x: ex,
                    y: ey,
                    z: ez,
                    headingDeg,
                    roomId: effectiveMapId,
                });
            } else if (ent.slotOffset === pc3Off) {
                const c3 = raw.chars[raw.partySlots[2]];
                npcs.push({
                    id: `pc3_${ent.slotOffset}`,
                    label: c3 ? `${c3.name} (HP ${c3.hp}/${c3.maxHp})` : 'Party Member 3',
                    x: ex,
                    y: ey,
                    z: ez,
                    headingDeg,
                    roomId: effectiveMapId,
                });
            } else {
                npcs.push({
                    id: `ent_${ent.slotOffset >>> 1}`,
                    label: `Field Actor #${ent.slotOffset >>> 1}`,
                    x: ex,
                    y: ey,
                    z: ez,
                    headingDeg,
                    roomId: effectiveMapId,
                });
            }
        }
    }

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId: place.id,
        position,
        enemies,
        npcs,
        inventory,
        objectives: {},
        flags,
        flagSets: {
            chests: [...raw.chestBytes],
        },
        counters,
    };
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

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
        const soaBuf = memory.read(addr(0x8002ef00), 0xa00);

        if (
            !sigBuf ||
            !sysBuf ||
            !ovlBuf ||
            !seg7fBuf ||
            !invBuf ||
            !nameGoldBuf ||
            !dpBuf ||
            !soaBuf
        ) {
            return null;
        }

        const residentValid =
            sigBuf.readUInt32LE(0) === CT_RESIDENT_SIG_WORD0 &&
            sigBuf.readUInt32LE(4) === CT_RESIDENT_SIG_WORD1;

        const overlayId = ovlBuf.readUInt32LE(0);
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
            chestsOpenedCount += popcount8(b);
        }
        const silverPoints = seg7fBuf.readUInt8(CT_RAM.silverPoints - CT_RAM.storyline);
        const chapterIndex = seg7fBuf.readUInt8(CT_RAM.chapterIndex - CT_RAM.storyline);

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
        let recruitedMask = invBuf.readUInt8(CT_RAM.recruitedMask - CT_RAM.inventoryIdsBase);
        for (const p of partySlots) {
            if (p < 7) recruitedMask |= 0x80 >>> p;
        }
        if (questFlags.questCronoRevived && storyline >= 0xd6) {
            recruitedMask |= 0x80;
        }

        const singleMaskOff = CT_RAM.singleTechMaskBase - CT_RAM.inventoryIdsBase;
        const doubleMaskOff = CT_RAM.doubleTechMaskBase - CT_RAM.inventoryIdsBase;
        const tripleMaskOff = CT_RAM.tripleTechMaskBase - CT_RAM.inventoryIdsBase;

        let totalTechsLearned = 0;
        for (let i = 0; i < 7; i++) totalTechsLearned += popcount8(invBuf.readUInt8(singleMaskOff + i));
        for (let i = 0; i < CT_RAM.doubleTechBytes; i++) {
            totalTechsLearned += popcount8(invBuf.readUInt8(doubleMaskOff + i));
        }
        for (let i = 0; i < CT_RAM.tripleTechBytes; i++) {
            totalTechsLearned += popcount8(invBuf.readUInt8(tripleMaskOff + i));
        }

        const chars: CtRawCharStats[] = [];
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
                recruited: (recruitedMask & (0x80 >>> c)) !== 0,
                level: Math.max(1, invBuf.readUInt8(b + CT_CHAR_OFF.level)),
                hp: invBuf.readUInt16LE(b + CT_CHAR_OFF.hp),
                maxHp: invBuf.readUInt16LE(b + CT_CHAR_OFF.maxHp),
                mp: invBuf.readUInt16LE(b + CT_CHAR_OFF.mp),
                maxMp: invBuf.readUInt16LE(b + CT_CHAR_OFF.maxMp),
                exp:
                    invBuf.readUInt8(b + CT_CHAR_OFF.expU24) |
                    (invBuf.readUInt8(b + CT_CHAR_OFF.expU24 + 1) << 8) |
                    (invBuf.readUInt8(b + CT_CHAR_OFF.expU24 + 2) << 16),
                nextLevelExp: invBuf.readUInt16LE(b + CT_CHAR_OFF.nextLevelExp),
                nextTechTp: invBuf.readUInt16LE(b + CT_CHAR_OFF.nextTechTp),
                pow: effPow || invBuf.readUInt8(b + CT_CHAR_OFF.basePow),
                sta: effSta || invBuf.readUInt8(b + CT_CHAR_OFF.baseSta),
                spd: effSpd || invBuf.readUInt8(b + CT_CHAR_OFF.baseSpd),
                mag: effMag || invBuf.readUInt8(b + CT_CHAR_OFF.baseMag),
                hit: effHit || invBuf.readUInt8(b + CT_CHAR_OFF.baseHit),
                eva: effEva || invBuf.readUInt8(b + CT_CHAR_OFF.baseEva),
                mdef: effMDef || invBuf.readUInt8(b + CT_CHAR_OFF.baseMDef),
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
        const overworldPixelX = dpBuf.readUInt16LE(dOff(CT_RAM.overworldPixelX));
        const overworldPixelY = dpBuf.readUInt16LE(dOff(CT_RAM.overworldPixelY));
        const epochMapId = dpBuf.readUInt16LE(dOff(CT_RAM.epochMapId)) & 0x01ff;
        const epochPixelX = dpBuf.readUInt16LE(dOff(CT_RAM.epochPixelX));
        const epochPixelY = dpBuf.readUInt16LE(dOff(CT_RAM.epochPixelY));
        const epochStatus = dpBuf.readUInt8(dOff(CT_RAM.epochStatus));
        const mode7SubMode = dpBuf.readUInt8(dOff(CT_RAM.mode7SubMode)) & 0x0f;

        const frames = Math.min(59, dpBuf.readUInt8(dOff(CT_RAM.playTimeFrames)));
        const secs = Math.min(59, dpBuf.readUInt8(dOff(CT_RAM.playTimeSecs)));
        const mins = Math.min(59, dpBuf.readUInt8(dOff(CT_RAM.playTimeMins)));
        const hrs = dpBuf.readUInt16LE(dOff(CT_RAM.playTimeHours));
        const playtimeMs =
            (hrs * 3600 + mins * 60 + secs) * 1000 + Math.round((frames * 1000) / 60);

        /* 32-slot Field Entity SoA (`0x8002EF00..0x8002F8FF`, `off = slot * 2` in `0x00..0x3E`) */
        const fieldEntities: CtRawFieldEntity[] = [];
        if (overlayId === CT_OVERLAY.FIELD_KOK) {
            const leadOff = leadPcSlotOffset & 0x3e;
            for (let slot = 0; slot < CT_RAM.fieldEntitySlots; slot++) {
                const off = slot * 2;
                const presence = soaBuf.readUInt8(off); // 0x8002EF00 + off (`0x80` = active sprite)
                const activeDraw = soaBuf.readUInt8(0x100 + off); // 0x8002F000 + off
                const visFlags = soaBuf.readUInt8(0x200 + off); // 0x8002F100 + off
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
                          (visFlags & 0x80) === 0 &&
                          (px > 0 || py > 0) &&
                          px <= 1024 &&
                          py <= 1024;
                if (!isVisible) continue;

                fieldEntities.push({
                    slotOffset: off,
                    pixelX: px,
                    pixelY: py,
                    facing: soaBuf.readUInt8(0x700 + off) & 0x03, // 0x8002F600 + off
                    spriteType: soaBuf.readUInt8(0x300 + off), // 0x8002F200 + off
                    visFlags,
                });
            }
        }

        return {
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
            epochUnlocked: (epochStatus & 0x80) !== 0,
            epochFlying: (epochFlags & 0x0002) !== 0,
            epochMapId,
            epochPixelX,
            epochPixelY,
            epochName: customNames[7] ?? 'Epoch',
            storyline,
            chapterIndex,
            silverPoints,
            gold,
            playtimeMs,
            chestBytes,
            chestsOpenedCount,
            questFlags,
            partySlots,
            recruitedMask,
            chars,
            totalTechsLearned,
            ownedRawItemCounts,
            fieldEntities,
        };
    });

    return sampled?.value ?? null;
}

export const ctSource: GamePlugin = {
    gameId: CT_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [CT_US_BUILD, { region: 'Chrono Trigger (US, SLUS-01363 / Final Fantasy Chronicles)' }],
    ]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readCtRaw(memory);
            return raw ? ctState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
