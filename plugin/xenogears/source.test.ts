import fs from 'node:fs';
import path from 'node:path';
import { checkCatalogue, evaluate, GameStateSchema, packViewsFor } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import {
    XG_CHAR_OFF,
    XG_FIELD_ENTITY,
    XG_GEAR_OFF,
    XG_OVERLAY,
    XG_RAM,
    XG_SIG,
    XG_TITLE_FIELD_ID,
    XG_US_CD1_BUILD,
    encodeXgCustomName,
} from './addresses.js';
import { xenogearsPack } from './pack.js';
import { XG_LOCATION_BY_ID, XG_MENUS_ID, XG_WORLD_MAP_ID } from './places.js';
import { XG_ALL_GROUPS, XG_EVIDENCE_GROUPS, XG_TRACKED } from './evidence.js';
import { findXgLocationForField, getXgLocationForField } from './places.js';
import { classifyXgPhase, readXgRaw, xenogearsSource, xgState } from './source.js';

/* The decoder with every evidence group on: what the evidence runs will turn on */
function decodeAll(memory: Parameters<typeof readXgRaw>[0]) {
    const raw = readXgRaw(memory);
    if (!raw) throw new Error('expected raw');
    return xgState(raw, 0, XG_ALL_GROUPS);
}

const ACTOR_ARRAY_ADDR = 0x80110000;
const SCRIPT_ARRAY_ADDR = 0x80114000;

function writeBytes(psx: ReturnType<typeof consolePsx>, baseAddr: number, bytes: Uint8Array): void {
    for (let i = 0; i < bytes.byteLength; i++) {
        psx.write(baseAddr + i, 1, bytes[i] ?? 0);
    }
}

function seedXgFieldConsole() {
    const psx = consolePsx(XG_US_CD1_BUILD);

    /* Resident PS-X EXE signature + Disc 1 */
    psx.write(XG_SIG.discNumberAddr, 2, 1);
    psx.writeU32(XG_SIG.overlayLoadPtrAddr, XG_SIG.overlayLoadExpected);
    psx.writeU32(XG_SIG.pc0Addr, XG_SIG.pc0Word0Expected);
    psx.writeU32(XG_SIG.pc0Addr + 4, XG_SIG.pc0Word1Expected);

    /* Active `field.ovl` (4) in Sky City Shevat (`Field 423`), free player control */
    psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.field);
    psx.writeU32(XG_RAM.fieldMapNumber, 423);
    psx.write(XG_RAM.inMenuCleared, 1, 1);
    psx.writeU32(XG_RAM.menuOverlayGuard, 0);
    psx.write(XG_RAM.fieldTransitionDone, 1, 1);
    psx.write(XG_RAM.fieldMenuDisabled, 1, 0);
    psx.write(XG_RAM.fieldCompassDisabled, 1, 0);

    /* Playtime: 24h 15m 40s + 30 frames = 87,340,500 ms */
    psx.write(XG_RAM.timeVsyncMod60, 1, 30);
    psx.write(XG_RAM.playTimeSeconds, 1, 40);
    psx.write(XG_RAM.playTimeMinutes, 1, 15);
    psx.write(XG_RAM.playTimeHours, 1, 24);
    psx.writeU32(XG_RAM.playTimeInVsync, 24 * 216000);

    /* Custom names: Fei (slot 0), Elly (slot 1), Citan (slot 2), Weltall-2 (slot 11+1 = 12) */
    writeBytes(psx, XG_RAM.customNamesBase + 0 * XG_RAM.customNameStride, encodeXgCustomName('Fei'));
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 1 * XG_RAM.customNameStride,
        encodeXgCustomName('Elly'),
    );
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 2 * XG_RAM.customNameStride,
        encodeXgCustomName('Citan'),
    );
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 12 * XG_RAM.customNameStride,
        encodeXgCustomName('Weltall-2'),
    );

    /* Scenario progress `245` (Disc 2 "Broken Ties", Chapter index 54) + chest flag byte 448 mask 4 */
    psx.write(XG_RAM.fieldVarsBackup, 2, 245);
    psx.write(XG_RAM.fieldVarsLive, 2, 245);
    psx.write(XG_RAM.fieldVarsBackup + 448, 1, 0x04);
    psx.write(XG_RAM.fieldVarsLive + 448, 1, 0x04);

    /* Gold (`128,500 G`), Roster: Fei (0), Elly (1), Sword Citan (9), Adult Emeralda (10) */
    psx.writeU32(XG_RAM.gold, 128500);
    const partyBits = (1 << 0) | (1 << 1) | (1 << 9) | (1 << 10);
    psx.write(XG_RAM.partyMemberBits, 2, partyBits);
    psx.write(XG_RAM.partyFrameMask, 2, partyBits);
    psx.write(XG_RAM.currentParty, 1, 0);
    psx.write(XG_RAM.currentParty + 1, 1, 9);
    psx.write(XG_RAM.currentParty + 2, 1, 10);
    psx.write(XG_RAM.isOnGear, 1, 0);
    psx.write(XG_RAM.isOnGear + 1, 1, 0);
    psx.write(XG_RAM.isOnGear + 2, 1, 0);

    /* Fei (slot 0): Lv 58, HP 110/620 (<= 25% -> warning tone!), EP 38/50, Speed Shoes (124) equipped, Gear = Weltall-2 (1) */
    const feiBase = XG_RAM.charactersBase;
    psx.write(feiBase + XG_CHAR_OFF.hp, 2, 110);
    psx.write(feiBase + XG_CHAR_OFF.maxHp, 2, 620);
    psx.write(feiBase + XG_CHAR_OFF.ep, 2, 38);
    psx.write(feiBase + XG_CHAR_OFF.maxEp, 2, 50);
    psx.write(feiBase + XG_CHAR_OFF.level, 1, 58);
    psx.write(feiBase + XG_CHAR_OFF.atk, 1, 92);
    psx.write(feiBase + XG_CHAR_OFF.def, 1, 64);
    psx.write(feiBase + XG_CHAR_OFF.agi, 1, 13);
    psx.write(feiBase + XG_CHAR_OFF.eth, 1, 55);
    psx.write(feiBase + XG_CHAR_OFF.ethDef, 1, 51);
    psx.write(feiBase + XG_CHAR_OFF.accIds, 1, 124); // Speed Shoes equipped
    psx.write(feiBase + XG_CHAR_OFF.gearNum, 1, 1); // Weltall-2 (implies Weltall!)
    psx.write(XG_RAM.deathblowsBase, 2, 0x01ff); // 9 Deathblows

    /* Elly (slot 1 -> Vierge 2), Sword Citan (slot 9 -> Fenrir 11, implies Heimdal!), Adult Emeralda (slot 10 -> Crescens 9) */
    psx.write(XG_RAM.charactersBase + 1 * XG_RAM.characterStride + XG_CHAR_OFF.gearNum, 1, 2);
    const citan9 = XG_RAM.charactersBase + 9 * XG_RAM.characterStride;
    psx.write(citan9 + XG_CHAR_OFF.hp, 2, 580);
    psx.write(citan9 + XG_CHAR_OFF.maxHp, 2, 580);
    psx.write(citan9 + XG_CHAR_OFF.gearNum, 1, 11); // El-Fenrir
    psx.write(XG_RAM.deathblowsBase + 9 * XG_RAM.deathblowStride, 2, 0x003f); // 6 Deathblows
    psx.write(XG_RAM.charactersBase + 10 * XG_RAM.characterStride + XG_CHAR_OFF.gearNum, 1, 9);

    /* Weltall-2 (Gear slot 1): HP 15,200/17,700, Fuel 4,800/6,600, GNRS50 (100) equipped */
    const weltall2 = XG_RAM.gearsBase + 1 * XG_RAM.gearStride;
    psx.writeU32(weltall2 + XG_GEAR_OFF.hp, 15200);
    psx.writeU32(weltall2 + XG_GEAR_OFF.maxHp, 17700);
    psx.write(weltall2 + XG_GEAR_OFF.fuel, 2, 4800);
    psx.write(weltall2 + XG_GEAR_OFF.maxFuel, 2, 6600);
    psx.write(weltall2 + XG_GEAR_OFF.partIds, 1, 100); // GNRS50 equipped

    /* Bag Key Items (RPS + H&S + Tag Badges!), EtherDoubler (126), Frame HP90 (94) */
    const keyCodes = [0x4c, 0x4d, 0x4e, 0x63]; // RPS, H&S, Tag, Shevat Map
    keyCodes.forEach((code, idx) => {
        psx.write(XG_RAM.itemIds + idx, 1, code);
        psx.write(XG_RAM.itemQtys + idx, 1, 1);
    });
    psx.write(XG_RAM.charAccIds + 0, 1, 126); // EtherDoubler
    psx.write(XG_RAM.charAccQtys + 0, 1, 1);
    psx.write(XG_RAM.gearPartIds + 0, 1, 94); // Frame HP90
    psx.write(XG_RAM.gearPartQtys + 0, 1, 1);

    /* Live 3D Field Entities: actor 1 = Fei (player), actor 2 = Citan companion, actor 3 = hidden prop, actor 4 = Shevat NPC */
    psx.writeU32(XG_RAM.fieldTotalActors, 5);
    psx.writeU32(XG_RAM.fieldActorArrayPtr, ACTOR_ARRAY_ADDR);
    psx.writeU32(XG_RAM.fieldPlayerActorIdx, 1);

    const writeFieldActor = (
        idx: number,
        eFlags: number,
        f4Flags: number,
        x: number,
        y: number,
        z: number,
        rot: number,
        pcId: number,
    ) => {
        const eo = ACTOR_ARRAY_ADDR + idx * XG_FIELD_ENTITY.stride;
        const so = SCRIPT_ARRAY_ADDR + idx * 0x180;
        psx.writeU32(eo + XG_FIELD_ENTITY.scriptPtrOff, so);
        psx.write(eo + XG_FIELD_ENTITY.flagsOff, 2, eFlags);
        psx.writeU32(so + 4, f4Flags);
        psx.writeU32(so + XG_FIELD_ENTITY.posVxOff, (x << 16) >>> 0);
        psx.writeU32(so + XG_FIELD_ENTITY.posVyOff, (y << 16) >>> 0);
        psx.writeU32(so + XG_FIELD_ENTITY.posVzOff, (z << 16) >>> 0);
        psx.write(so + XG_FIELD_ENTITY.rotSpriteOff, 2, rot);
        psx.write(so + XG_FIELD_ENTITY.pcCharIdOff, 1, pcId);
    };

    writeFieldActor(1, 0x240, 0, 240, -12, -380, 0, 0); // Fei facing East (rot 0 -> 90 deg)
    writeFieldActor(2, 0x240, 0, 180, -12, -380, 0, 9); // Citan companion
    writeFieldActor(3, 0x260, 0x800, 0, 0, 0, 0, 2); // Hidden unused party slot -> excluded!
    writeFieldActor(4, 0x241, 0, -90, 0, 150, 3072, 0xff); // Visible NPC facing North (rot 3072 -> 0 deg)

    return psx;
}

describe('xenogears PS1 live RAM source and pack views', () => {
    it('decodes 3D Field entities, pilot & Gear stats, Omnigear inheritance, Key Items, rare parts, and Contract 5 views', () => {
        expect(checkCatalogue(xenogearsPack.catalogue)).toEqual([]);

        const psx = seedXgFieldConsole();
        const session = xenogearsSource.createSession(psx.memory);
        if (!session) throw new Error('expected Xenogears session');
        const state = decodeAll(psx.memory);
        if (!state) throw new Error('expected decoded Xenogears GameState');
        expect(GameStateSchema.safeParse(state).success).toBe(true);

        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'shevat',
            position: {
                x: 240,
                y: -12,
                z: -380,
                headingDeg: 90,
                roomId: 423,
            },
            counters: {
                hp: 110,
                maxHp: 620,
                ep: 38,
                maxEp: 50,
                level: 58,
                atk: 92,
                def: 64,
                agi: 13,
                eth: 55,
                ethDef: 51,
                gearHp: 15200,
                gearMaxHp: 17700,
                gearFuel: 4800,
                gearMaxFuel: 6600,
                gold: 128500,
                disc: 1,
                storyProgress: 245,
                chapter: 54,
                heroesRecruited: 4,
                gearsUnlocked: 6, // Weltall, Weltall-2, Vierge, Heimdal, Crescens, El-Fenrir
                keyItemsHeld: 4,
                rareEquipHeld: 4, // Speed Shoes, EtherDoubler, Frame HP90, GNRS50
                deathblowsLearned: 15,
                playtimeMs: 87_340_500,
            },
            flags: {
                gameOver: false,
                onWorldMap: false,
                inBattle: false,
                onGear: false,
                citanSwordUnlocked: true,
                emeraldaAdultUnlocked: true,
                hasAllBadges: true,
            },
        });

        /* Hidden unused party slot (actor 3) is excluded; Citan companion & Shevat NPC are present */
        expect(state.npcs).toHaveLength(2);
        expect(state.npcs?.[0]).toMatchObject({
            label: 'Citan (HP 580/580)',
            x: 180,
            z: -380,
            headingDeg: 90,
            roomId: 423,
        });
        expect(state.npcs?.[1]).toMatchObject({
            label: 'NPC #4',
            x: -90,
            z: 150,
            headingDeg: 0,
            roomId: 423,
        });

        expect(state.inventory).toEqual(
            expect.arrayContaining([
                'char_fei',
                'char_elly',
                'char_citan',
                'char_emeralda',
                'gear_weltall',
                'gear_weltall_2',
                'gear_vierge',
                'gear_heimdal',
                'gear_crescens',
                'gear_fenrir',
                'key_rps_badge',
                'key_hs_badge',
                'key_tag_badge',
                'key_shevat_map',
                'acc_speed_shoes',
                'acc_ether_doubler',
                'part_frame_hp90',
                'part_gnrs50',
            ]),
        );

        expect(evaluate({ bit: { set: 'fieldVars', index: 448, mask: 4 } }, state)).toBe('met');

        /* Contract 5 pack views: low pilot HP warning strip, then Gear Fuel/HP strip when mounted */
        const views = packViewsFor(xenogearsPack, state);
        expect(views.statusStrip).toMatchObject({
            label: 'Sky City Shevat',
            right: 'Chapter 55',
            tone: 'warning',
        });
        expect(views.facts.join(' ')).toContain('Chapter 55/68');

        /* Fail-loud check: empty counters must never invent 0 HP, Lv 1, or 0 G */
        const emptyCounterViews = packViewsFor(xenogearsPack, {
            ...state,
            counters: {},
        });
        expect(emptyCounterViews.statusStrip).toEqual({
            label: 'Sky City Shevat',
            tone: 'normal',
        });
        expect(emptyCounterViews.facts).not.toEqual(
            expect.arrayContaining([expect.stringMatching(/HP 0|0 G|Lv 1/)]),
        );

        psx.write(XG_RAM.isOnGear, 1, 1);
        const gearState = decodeAll(psx.memory);
        if (!gearState) throw new Error('expected Gear state');
        const gearViews = packViewsFor(xenogearsPack, gearState);
        expect(gearViews.statusStrip?.detail).toContain('Gear HP 15200/17700');
        expect(gearViews.statusStrip?.detail).toContain('Fuel 4800/6600');

        /* Fail-loud check: failed overlay RAM read aborts sample (returns null) */
        const failingMemory = {
            ...psx.memory,
            read(address: bigint, length: number) {
                if (Number(address) === XG_RAM.fieldVarsLive) return null;
                return psx.memory.read(address, length);
            },
        };
        expect(readXgRaw(failingMemory)).toBeNull();
    });

    it('classifies Title (including Title Load Menu), World Map Yggdrasil flight, In-Game Menu, Cutscenes, and Battle Party Wipe Game Over', () => {
        const psx = seedXgFieldConsole();
        const poll = () => {
            const raw = readXgRaw(psx.memory);
            if (!raw) throw new Error('expected raw');
            const s = decodeAll(psx.memory);
            if (!s) throw new Error('expected state');
            return { raw, phase: classifyXgPhase(raw, XG_ALL_GROUPS), state: s };
        };

        /* 1. Title Screen (`Field 490`) stays `title` even when Load Game menu overlay is open! */
        psx.writeU32(XG_RAM.fieldMapNumber, XG_TITLE_FIELD_ID);
        psx.write(XG_RAM.inMenuCleared, 1, 0);
        psx.writeU32(XG_RAM.menuOverlayGuard, 1);
        expect(poll().state).toMatchObject({ phase: 'title', locationId: 'menus' });

        /* 2. In-game Menu (`Field 423`, `inMenuCleared == 0 && menuOverlayGuard != 0`) -> `paused` */
        psx.writeU32(XG_RAM.fieldMapNumber, 423);
        expect(poll().state).toMatchObject({ phase: 'paused', locationId: 'shevat' });

        /* 3. Field Cutscene (`g_menuDisabled == 1`) -> `cutscene` */
        psx.write(XG_RAM.inMenuCleared, 1, 1);
        psx.write(XG_RAM.fieldMenuDisabled, 1, 1);
        expect(poll().state.phase).toBe('cutscene');

        /* 4. World Map (`activeOverlay == 5`) aboard Yggdrasil in flight (`worldmapGearMode == 7`) */
        psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.worldmap);
        psx.write(XG_RAM.isWorldMapLoaded, 1, 1);
        psx.writeU32(XG_RAM.worldmapGearMode, 7);
        psx.writeU32(XG_RAM.worldmapRadarVx, 29800 << 12);
        psx.writeU32(XG_RAM.worldmapRadarVz, 10600 << 12);
        psx.write(XG_RAM.worldmapSavedPos + 4, 2, 1024); // North (0 deg)
        expect(poll().state).toMatchObject({
            phase: 'in_stage',
            locationId: XG_WORLD_MAP_ID,
            position: { x: 29800, y: 0, z: -10600, headingDeg: 0 },
            flags: {
                onWorldMap: true,
                onYggdrasil: true,
                yggdrasilFlying: true,
            },
        });

        /* 5. Turn-Based Battle (`activeOverlay == 6`) -> `in_stage`, then Party Wipe (`0x81`) -> `cutscene` + `gameOver` */
        psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.battle);
        psx.write(XG_RAM.battlePartyWipeFlag, 1, 0);
        expect(poll().state).toMatchObject({
            phase: 'in_stage',
            flags: { inBattle: true, gameOver: false },
        });
        psx.write(XG_RAM.battlePartyWipeFlag, 1, 0x81);
        expect(poll().state).toMatchObject({
            phase: 'cutscene',
            flags: { inBattle: true, gameOver: true },
        });
    });

    it('leaves inventory out while loading and on the title, so nothing reads as missing', () => {
        const psx = seedXgFieldConsole();

        /* A room transition (`fieldTransitionDone == 0`) is `loading`: the bag isn't read then */
        psx.write(XG_RAM.fieldTransitionDone, 1, 0);
        const loading = decodeAll(psx.memory);
        expect(loading?.phase).toBe('loading');
        expect(loading?.inventory).toBeUndefined();
        expect(loading && evaluate({ has: 'char_fei' }, loading)).toBe('unknown');

        psx.write(XG_RAM.fieldTransitionDone, 1, 1);
        psx.writeU32(XG_RAM.fieldMapNumber, XG_TITLE_FIELD_ID);
        const title = decodeAll(psx.memory);
        expect(title?.phase).toBe('title');
        expect(title?.inventory).toBeUndefined();
    });

    it('ships every value without its route evidence untracked: left out, never false or 0', () => {
        expect([...XG_TRACKED]).toEqual([]);
        const psx = seedXgFieldConsole();
        const state = xenogearsSource.createSession(psx.memory)?.poll() ?? null;
        if (!state) throw new Error('expected state');
        expect(GameStateSchema.safeParse(state).success).toBe(true);

        /* What the attract run backs: phase, location, the player's field position, NPC dots */
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'shevat',
            position: { x: 240, z: -380, headingDeg: 90, roomId: 423 },
            flags: { onWorldMap: false, inBattle: false },
        });
        expect(state.npcs?.map(n => n.label)).toEqual(['NPC #2', 'NPC #4']);

        /* Everything else is unknown */
        expect(state.counters).toEqual({});
        expect(state.inventory).toBeUndefined();
        expect(state.flagSets).toBeUndefined();
        for (const flag of ['gameOver', 'onGear', 'citanSwordUnlocked', 'hasAllBadges']) {
            expect(state.flags[flag], flag).toBeUndefined();
        }
        expect(evaluate({ has: 'char_fei' }, state)).toBe('unknown');
        expect(evaluate({ bit: { set: 'fieldVars', index: 448, mask: 4 } }, state)).toBe(
            'unknown',
        );
        expect(evaluate({ counter: 'chapter', gte: 1 }, state)).toBe('unknown');

        /* A party wipe isn't read either: the battle stays a battle */
        psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.battle);
        psx.write(XG_RAM.battlePartyWipeFlag, 1, 0x81);
        const battle = xenogearsSource.createSession(psx.memory)?.poll() ?? null;
        expect(battle?.phase).toBe('in_stage');
        expect(battle?.flags['gameOver']).toBeUndefined();

        /* On the World Map the heading is the saved slot's, so no position ships there */
        psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.worldmap);
        const world = xenogearsSource.createSession(psx.memory)?.poll() ?? null;
        expect(world).toMatchObject({ locationId: XG_WORLD_MAP_ID, position: null });
    });

    it('turns on one group at a time: only its counters, and no inventory until all its parts are', () => {
        const psx = seedXgFieldConsole();
        const raw = readXgRaw(psx.memory);
        if (!raw) throw new Error('expected raw');
        /* What each group alone adds. Vitals, Gear values, rare equipment and deathblows hang
           on the active party, so alone they add nothing. */
        const alone: Record<string, readonly string[]> = {
            vitals: [],
            gold: ['gold'],
            playtime: ['playtimeMs'],
            story: ['chapter', 'storyProgress'],
            party: ['heroesRecruited'],
            gears: [],
            keyItems: ['keyItemsHeld'],
            rareEquip: [],
            deathblows: [],
            fieldVars: [],
            worldMap: [],
            arena: [],
            partyWipe: [],
            disc: ['disc'],
        };
        expect(Object.keys(alone).sort()).toEqual([...XG_EVIDENCE_GROUPS].sort());
        for (const group of XG_EVIDENCE_GROUPS) {
            const state = xgState(raw, 0, new Set([group]));
            expect(Object.keys(state?.counters ?? {}).sort(), group).toEqual(alone[group]);
            expect(state?.inventory, group).toBeUndefined();
        }
        /* All four parts of the bag on: the inventory ships */
        const bag = xgState(raw, 0, new Set(['party', 'gears', 'keyItems', 'rareEquip'] as const));
        expect(bag?.inventory).toContain('char_fei');
    });

    it('leaves the World Map and the stale field out when only the saved slot says World Map', () => {
        const psx = seedXgFieldConsole();
        /* A battle over the World Map: the field number still names the last field */
        psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.battle);
        psx.write(XG_RAM.isWorldMapLoaded, 1, 1);
        psx.write(XG_RAM.savedFieldId, 2, 0);
        const shipped = xenogearsSource.createSession(psx.memory)?.poll() ?? null;
        if (!shipped) throw new Error('expected a state');
        expect(shipped.locationId).toBe('menus');
        expect(shipped.flags['onWorldMap']).toBeUndefined();
        expect(decodeAll(psx.memory)).toMatchObject({
            locationId: XG_WORLD_MAP_ID,
            flags: { onWorldMap: true },
        });
    });

    it('keeps the boot movies on the title while the clock is out of range', () => {
        const raw = readXgRaw(seedXgFieldConsole().memory);
        if (!raw) throw new Error('expected raw');
        const boot = { ...raw, activeOverlay: XG_OVERLAY.movie, storyProgress: 0 };
        expect(
            classifyXgPhase({ ...boot, playtimeMs: 60_000, playtimeClockInRange: false }, XG_ALL_GROUPS)
                .phase,
        ).toBe('title');
        expect(classifyXgPhase({ ...boot, playtimeMs: 1000 }, XG_ALL_GROUPS).phase).toBe('title');
        expect(classifyXgPhase({ ...boot, playtimeMs: 60_000 }, XG_ALL_GROUPS).phase).toBe(
            'cutscene',
        );
    });

    it('leaves vitals out while the leader record is zeroed (not computed yet)', () => {
        const psx = seedXgFieldConsole();
        psx.write(XG_RAM.charactersBase + XG_CHAR_OFF.maxHp, 2, 0);
        psx.write(XG_RAM.charactersBase + XG_CHAR_OFF.hp, 2, 0);
        const state = decodeAll(psx.memory);
        expect(state?.counters?.['hp']).toBeUndefined();
        expect(state?.counters?.['maxHp']).toBeUndefined();
        expect(state?.counters?.['gold']).toBeDefined();
    });

    it("lists every untracked evidence group in the README's Untracked table", () => {
        const readme = fs.readFileSync(path.join(import.meta.dirname, 'README.md'), 'utf8');
        const table = readme.slice(readme.indexOf('### Untracked'));
        for (const group of XG_EVIDENCE_GROUPS) {
            if (XG_TRACKED.has(group)) continue;
            expect(table, group).toContain(`| \`${group}\` |`);
        }
    });

    it('invents no party member, leader, enemy list or location', () => {
        const psx = seedXgFieldConsole();

        /* No roster bits and an empty party: nobody is recruited (no Fei fallback) */
        psx.write(XG_RAM.partyMemberBits, 2, 0);
        psx.write(XG_RAM.partyFrameMask, 2, 0);
        for (let i = 0; i < 3; i++) psx.write(XG_RAM.currentParty + i, 1, 0xff);
        const empty = decodeAll(psx.memory);
        expect(empty?.inventory).not.toContain('char_fei');
        expect(empty?.counters?.['heroesRecruited']).toBe(0);
        /* No leader, so no vitals: not character 0's */
        expect(empty?.counters?.['hp']).toBeUndefined();
        expect(empty?.counters?.['level']).toBeUndefined();
        /* Xenogears shows no enemies on the field: the list is left out, not empty */
        expect(empty?.enemies).toBeUndefined();

        /* The player's actor unreadable: no position borrowed from a party-member actor */
        psx.writeU32(XG_RAM.fieldPlayerActorIdx, 9);
        expect(decodeAll(psx.memory)?.position).toBeNull();

        /* A field no location lists throws rather than showing the menus */
        expect(findXgLocationForField(730)).toBeUndefined();
        expect(() => getXgLocationForField(730)).toThrow(/field 730/);
        expect(getXgLocationForField(XG_TITLE_FIELD_ID)).toBe('menus');
    });

    it('shows a hacked save as the game holds it instead of blanking the state', () => {
        /* fail-loud.md, "The game's own value" (decided 2026-12-17) */
        const psx = seedXgFieldConsole();
        psx.write(XG_SIG.discNumberAddr, 2, 3);
        psx.write(XG_RAM.charactersBase + XG_CHAR_OFF.level, 1, 0);
        psx.write(XG_RAM.charactersBase + XG_CHAR_OFF.hp, 2, 0xfff0);
        psx.write(XG_RAM.playTimeSeconds, 1, 75);
        const hacked = decodeAll(psx.memory);
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({ disc: 3, level: 0, hp: -16 });
        /* the seed's 24:15, a clock's 75 s and 30 frames, summed as held */
        expect(hacked?.counters?.['playtimeMs']).toBe(((24 * 60 + 15) * 60 + 75) * 1000 + 500);
    });

    const snapshotsDir = process.env['XG_SNAPSHOTS'] ?? '';
    const cd1Path = process.env['XG_CD1_ROM'] ?? '';
    const hasSnapshots = snapshotsDir.length > 0 && fs.existsSync(snapshotsDir);
    it.runIf(hasSnapshots)(
        'decodes real BizHawk 2.10 Xenogears Disc 1 snapshots across boot, Title, FMV, battle, Field 14 walkmesh movement, and screen-verified Main Menu',
        async () => {
            const snapAt = (folder: string) => {
                const psx = consolePsx(XG_US_CD1_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir, folder, 'ram.bin')));
                const state = decodeAll(psx.memory);
                if (!state) throw new Error(`null state at snapshot ${folder}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${folder}`).toBe(true);
                return state;
            };

            /* Every snapshot of the run decodes to a valid state, not only the ones named below */
            const frames = fs
                .readdirSync(snapshotsDir)
                .filter(f => fs.existsSync(path.join(snapshotsDir, f, 'ram.bin')))
                .sort();
            expect(frames.length).toBeGreaterThanOrEqual(10);
            /* Each frame must also make sense on its own and against the run: a phase the run
               showed, a location the catalogue knows, a room that belongs to that location,
               vitals within their maxima, and a clock that never runs backwards */
            const runPhases = new Set(['loading', 'title', 'cutscene', 'in_stage', 'paused']);
            let lastPlaytimeMs = 0;
            for (const f of frames) {
                const st = snapAt(f);
                expect(runPhases.has(st.phase), `${f} phase ${st.phase}`).toBe(true);
                expect(
                    st.locationId === XG_MENUS_ID ||
                        st.locationId === XG_WORLD_MAP_ID ||
                        XG_LOCATION_BY_ID.has(st.locationId),
                    `${f} location ${st.locationId}`,
                ).toBe(true);
                const roomId = st.position?.roomId;
                if (typeof roomId === 'number') {
                    expect(findXgLocationForField(roomId), `${f} room ${roomId}`).toBe(st.locationId);
                }
                const c = st.counters ?? {};
                if (c['hp'] !== undefined) {
                    expect(c['hp'], `${f} hp`).toBeLessThanOrEqual(c['maxHp'] ?? -1);
                }
                if (c['ep'] !== undefined) {
                    expect(c['ep'], `${f} ep`).toBeLessThanOrEqual(c['maxEp'] ?? -1);
                }
                if (c['gold'] !== undefined) expect(c['gold'], `${f} gold`).toBeGreaterThanOrEqual(0);
                if (c['playtimeMs'] !== undefined) {
                    expect(c['playtimeMs'], `${f} clock`).toBeGreaterThanOrEqual(lastPlaytimeMs);
                    lastPlaytimeMs = c['playtimeMs'];
                }
            }

            /* 1. SCPH-5501 BIOS / pre-overlay boot (`000120`, `000600`) -> `loading` */
            expect(snapAt('000120')).toMatchObject({ phase: 'loading', locationId: 'menus' });
            expect(snapAt('000600')).toMatchObject({ phase: 'loading', locationId: 'menus' });

            /* 2. Title Screen (`003400`) & Title Menu (`003850`, Continue cursor on screen) -> `title` */
            expect(snapAt('003400')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(snapAt('003850')).toMatchObject({ phase: 'title', locationId: 'menus' });

            /* 3. Opening Eldridge STR FMV (`005743`, `movie.ovl == 8`) & Ignas prologue (`004800`, `025000`) -> `cutscene` */
            expect(snapAt('004800').phase).toBe('cutscene');
            expect(snapAt('005743').phase).toBe('cutscene');
            expect(snapAt('025000')).toMatchObject({
                phase: 'cutscene',
                locationId: 'lahan-village',
            });

            /* 4. Scripted Weltall prologue Gear battle (`018503`, `battle.ovl == 6`) -> `in_stage` + `inBattle` */
            expect(snapAt('018503')).toMatchObject({
                phase: 'in_stage',
                flags: { inBattle: true, gameOver: false },
            });

            /* 5. Free 3D walkmesh movement across Fei's Painting Studio (`Field 14`, `025450..025950`) */
            const s25450 = snapAt('025450');
            const s25580 = snapAt('025580');
            const s25680 = snapAt('025680');
            const s25950 = snapAt('025950');

            /* Room, facing and the direction of each step, never positions from the run */
            expect(s25450).toMatchObject({
                phase: 'in_stage',
                locationId: 'lahan-village',
                position: { y: 0, headingDeg: 225, roomId: 14 },
                counters: { level: 1, hp: 50, maxHp: 50, ep: 10, maxEp: 10, gold: 100 },
            });
            expect(s25450.inventory).toContain('char_fei');
            expect(s25450.inventory).not.toContain('gear_weltall');
            expect(s25450.npcs?.some(n => n.id === 'npc_10')).toBe(true);

            const p25450 = s25450.position;
            const p25580 = s25580.position;
            const p25680 = s25680.position;
            const p25950 = s25950.position;
            if (!p25450 || !p25580 || !p25680 || !p25950) throw new Error('expected Field 14 positions');
            expect(p25580).toMatchObject({ headingDeg: 135, roomId: 14 });
            expect(p25580.x).toBeGreaterThan(p25450.x);
            expect(p25680).toMatchObject({ headingDeg: 45, roomId: 14, x: p25580.x });
            expect(p25680.z).toBeGreaterThan(p25580.z);
            expect(p25950).toMatchObject({ headingDeg: 225, roomId: 14 });
            expect(p25950.x).toBeLessThan(p25680.x);

            /* 6. Verify all 4 live Fei `(x, z)` positions lie on Field 14's extracted walkmesh triangles */
            if (cd1Path.length > 0 && fs.existsSync(cd1Path)) {
                const { openPsxDisc } = await import('../psx-iso.js');
                const { XG_DISC_DIRS, openXgDiscFs } = await import('./addresses.js');
                const { parseXgFieldRoom } = await import('./walkmesh.js');
                const fd = fs.openSync(cd1Path, 'r');
                try {
                    const size = fs.fstatSync(fd).size;
                    const disc = openPsxDisc({
                        name: cd1Path,
                        size,
                        read(offset: number, length: number) {
                            const b = new Uint8Array(length);
                            const n = fs.readSync(fd, b, 0, length, offset);
                            return n === length ? b : b.subarray(0, n);
                        },
                    });
                    if (!disc) throw new Error('failed to open XG_CD1_ROM');
                    const xgFs = openXgDiscFs(disc);
                    const room14Bytes = xgFs.readFile(XG_DISC_DIRS.field, 184 + 14 * 2);
                    if (!room14Bytes) throw new Error('missing Field 14 archive');
                    const room14 = parseXgFieldRoom(14, room14Bytes);
                    if (!room14) throw new Error('failed to parse Field 14 walkmesh');
                    const pointInRoom14 = (px: number, pz: number): boolean =>
                        room14.triangles.some(tri => {
                            if (!tri.walkable) return false;
                            const a = room14.vertices[tri.v0];
                            const b = room14.vertices[tri.v1];
                            const c = room14.vertices[tri.v2];
                            if (!a || !b || !c) return false;
                            const cross = (
                                ax: number,
                                az: number,
                                bx: number,
                                bz: number,
                                qx: number,
                                qz: number,
                            ) => (bx - ax) * (qz - az) - (bz - az) * (qx - ax);
                            const d1 = cross(a[0], a[2], b[0], b[2], px, pz);
                            const d2 = cross(b[0], b[2], c[0], c[2], px, pz);
                            const d3 = cross(c[0], c[2], a[0], a[2], px, pz);
                            const eps = 250; // allow boundary-edge slide tolerance
                            const hasNeg = d1 < -eps || d2 < -eps || d3 < -eps;
                            const hasPos = d1 > eps || d2 > eps || d3 > eps;
                            return !(hasNeg && hasPos);
                        });
                    for (const st of [s25450, s25580, s25680, s25950]) {
                        if (!st.position) throw new Error('expected Field 14 position');
                        expect(
                            pointInRoom14(st.position.x, st.position.z),
                            `pos ${JSON.stringify(st.position)} on Field 14 walkmesh`,
                        ).toBe(true);
                    }
                } finally {
                    fs.closeSync(fd);
                }
            }

            /* 7. In-game PS1 Main Menu (`026750`, `026850`): `screen.png` visibly shows LV 1 Fei, HP 35/50, EP 10/10, 7777 G, 000:07:07 -> 000:07:09 */
            const s26750 = snapAt('026750');
            const s26850 = snapAt('026850');
            expect(s26750).toMatchObject({
                phase: 'paused',
                locationId: 'lahan-village',
                counters: {
                    level: 1,
                    hp: 35,
                    maxHp: 50,
                    ep: 10,
                    maxEp: 10,
                    gold: 7777,
                },
            });
            expect(Math.floor((s26750.counters?.['playtimeMs'] ?? 0) / 1000)).toBe(7 * 60 + 7);
            expect(Math.floor((s26850.counters?.['playtimeMs'] ?? 0) / 1000)).toBe(7 * 60 + 9);
            expect(s26750.inventory).toEqual(
                expect.arrayContaining(['char_fei', 'key_rps_badge', 'key_mermaid_tear']),
            );
            expect(
                evaluate({ bit: { set: 'fieldVars', index: 448, mask: 4 } }, s26750),
            ).toBe('met');
        },
        60_000,
    );
});
