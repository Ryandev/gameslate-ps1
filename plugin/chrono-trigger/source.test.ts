import fs from 'node:fs';
import path from 'node:path';
import { checkCatalogue, createEvaluationContext, evaluate, findNextStep, GameStateSchema, packViewsFor } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import {
    CT_CHAR_OFF,
    CT_FIELD_KIND,
    CT_LEVEL_EXP_BY_OVERLAY,
    CT_LEVEL_EXP_COUNT,
    CT_OVERWORLD_OBJECT,
    CT_OVERLAY,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_SCRIPT,
    CT_US_BUILD,
} from './addresses.js';
import { CT_ENDGAME_QUESTS } from './items.js';
import { writeCtRoster } from './roster.fixture.js';
import { ctPack } from './pack.js';
import { CT_ALL_GROUPS, CT_EVIDENCE_GROUPS, CT_TRACKED } from './evidence.js';
import { findCtPlaceForMapId, getCtPlaceForMapId } from './places.js';
import { CT_SCRIPT_FLAGS_SET } from './pickups.js';
import { does, flag, roomScript, type ScriptObject } from './script.fixture.js';
import { ctFlagBit } from './scripts.js';
import { classifyCtPhase, ctSource, ctState, readCtRaw } from './source.js';

/* The decoder with every evidence group on: what the evidence runs will turn on */
function decodeAll(memory: Parameters<typeof readCtRaw>[0]) {
    const raw = readCtRaw(memory);
    if (!raw) throw new Error('expected raw');
    return ctState(raw, 0, CT_ALL_GROUPS);
}

function encodeCtWramName(name: string): Uint8Array {
    const out = new Uint8Array(5);
    for (let i = 0; i < Math.min(5, name.length); i++) {
        const code = name.charCodeAt(i);
        if (code >= 65 && code <= 90) out[i] = 0x80 + (code - 65);
        else if (code >= 97 && code <= 122) out[i] = 0x9a + (code - 97);
        else out[i] = 0xff;
    }
    return out;
}

function writeOverworldObject(
    psx: ReturnType<typeof consolePsx>,
    record: number,
    handler: number,
    facing: number,
): void {
    const at = CT_RAM.overworldObjectsBase + record * CT_RAM.overworldObjectBytes;
    psx.write(at + CT_OVERWORLD_OBJECT.handler, 2, handler);
    psx.write(at + CT_OVERWORLD_OBJECT.facing, 1, facing);
}

/* the field's 64 objects: whether each is there, two bytes apiece */
const FIELD_PEOPLE = 0x8002ef00;

/* A made-up table: level n takes n * 500 */
function writeLevelExp(psx: ReturnType<typeof consolePsx>, overlay: number) {
    const place = CT_LEVEL_EXP_BY_OVERLAY[overlay];
    if (place === undefined) throw new Error(`overlay ${overlay} holds no table`);
    for (let i = 0; i < CT_LEVEL_EXP_COUNT; i++) psx.write(place + i * 2, 2, (i + 1) * 500);
}

function seedCtFieldConsole() {
    const psx = consolePsx(CT_US_BUILD);

    /* Resident `SLUS_013.63` signature + active `KOK.BIN` Field overlay */
    psx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);
    psx.writeU32(CT_RAM.residentSig1, CT_RESIDENT_SIG_WORD1);
    psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
    psx.writeU32(CT_RAM.masterMode, 1);
    psx.write(CT_RAM.battleActive, 2, 0);

    /* Storyline (`0xD8` = endgame + Crono revived, so the last chapter), Silver Points */
    psx.write(CT_RAM.storyline, 1, 0xd8);
    psx.write(CT_RAM.silverPoints, 1, 145);

    /* Open chests 1, 3 and 9 (`byte 0 = 0x0a`, `byte 1 = 0x02` -> 3 chests opened) */
    psx.write(CT_RAM.chestFlagsBase, 1, 0x0a);
    psx.write(CT_RAM.chestFlagsBase + 1, 1, 0x02);

    /* Complete 3 endgame quests: Sun Stone, Rainbow Shell, Crono Revival */
    psx.write(CT_RAM.questSunStoneAddr, 1, 0x40);
    psx.write(CT_RAM.questRainbowShellAddr, 1, 0x40);
    psx.write(CT_RAM.questCronoRevivalAddr, 1, 0x40);

    /* Gold (`54,321 G`) and custom names (`Crono`, `Marle`, `Lucca`, ..., `Epoch`) */
    const cronoBytes = encodeCtWramName('Crono');
    for (let i = 0; i < 5; i++) psx.write(CT_RAM.customNamesBase + i, 1, cronoBytes[i] ?? 0xff);
    const marleBytes = encodeCtWramName('Marle');
    for (let i = 0; i < 5; i++) psx.write(CT_RAM.customNamesBase + 6 + i, 1, marleBytes[i] ?? 0xff);
    const epochBytes = encodeCtWramName('Wings');
    for (let i = 0; i < 5; i++) {
        psx.write(CT_RAM.customNamesBase + 7 * 6 + i, 1, epochBytes[i] ?? 0xff);
    }
    psx.write(CT_RAM.goldU24, 2, 54321 & 0xffff);
    psx.write(CT_RAM.goldU24 + 2, 1, (54321 >>> 16) & 0xff);

    /* Bag items: Pendant (`0xD6`), Chrono Trigger (`0xD9`), Gold Rock (`0xB2`) */
    psx.write(CT_RAM.inventoryIdsBase + 0, 1, 0xd6);
    psx.write(CT_RAM.inventoryQtysBase + 0, 1, 1);
    psx.write(CT_RAM.inventoryIdsBase + 1, 1, 0xd9);
    psx.write(CT_RAM.inventoryQtysBase + 1, 1, 1);
    psx.write(CT_RAM.inventoryIdsBase + 2, 1, 0xb2);
    psx.write(CT_RAM.inventoryQtysBase + 2, 1, 1);

    /* Active party: Crono (0), Marle (1), Frog (4); Lucca and Robo wait */
    writeCtRoster(psx, [0, 1, 4], [2, 3]);

    /* Techs learned: Crono all 8 singles (`0xFF`), Marle 4 singles (`0x0F`), 3 doubles (`0x07`), 1 triple (`0x01`) = 16 */
    psx.write(CT_RAM.singleTechMaskBase + 0, 1, 0xff);
    psx.write(CT_RAM.singleTechMaskBase + 1, 1, 0x0f);
    psx.write(CT_RAM.doubleTechMaskBase + 0, 1, 0xe0);
    psx.write(CT_RAM.tripleTechMaskBase + 0, 1, 0x80);

    /* Crono stats (slot 0): Lv 42, HP 120/780 (low HP <= 25% -> warning strip!), MP 64/85, Rainbow (`0x33`) equipped */
    const cronoBase = CT_RAM.charStatsBase;
    psx.write(cronoBase + CT_CHAR_OFF.hp, 2, 120);
    psx.write(cronoBase + CT_CHAR_OFF.maxHp, 2, 780);
    psx.write(cronoBase + CT_CHAR_OFF.mp, 2, 64);
    psx.write(cronoBase + CT_CHAR_OFF.maxMp, 2, 85);
    psx.write(cronoBase + CT_CHAR_OFF.level, 1, 42);
    psx.write(cronoBase + CT_CHAR_OFF.nextLevelExp, 2, 40_321);
    psx.write(cronoBase + CT_CHAR_OFF.effPow, 1, 74);
    psx.write(cronoBase + CT_CHAR_OFF.effSta, 1, 68);
    psx.write(cronoBase + CT_CHAR_OFF.effSpd, 1, 16);
    psx.write(cronoBase + CT_CHAR_OFF.effMag, 1, 45);
    psx.write(cronoBase + CT_CHAR_OFF.effMDef, 1, 62);
    psx.write(cronoBase + CT_CHAR_OFF.weaponId, 1, 0x55); // Rainbow equipped
    psx.write(cronoBase + CT_CHAR_OFF.accessoryId, 1, 0xaf); // Blue Rock equipped

    /* Marle (slot 1) & Frog (slot 4) HP + Frog Masamune II (`0x42`) equipped */
    const marleBase = CT_RAM.charStatsBase + 1 * CT_RAM.charStatsStride;
    psx.write(marleBase + CT_CHAR_OFF.hp, 2, 510);
    psx.write(marleBase + CT_CHAR_OFF.maxHp, 2, 510);
    const frogBase = CT_RAM.charStatsBase + 4 * CT_RAM.charStatsStride;
    psx.write(frogBase + CT_CHAR_OFF.hp, 2, 640);
    psx.write(frogBase + CT_CHAR_OFF.maxHp, 2, 640);
    psx.write(frogBase + CT_CHAR_OFF.weaponId, 1, 0x42); // Masamune II

    /* Binary Playtime: 12h 34m 56s + 30 frames = 45,296,500 ms */
    psx.write(CT_RAM.playTimeFrames, 1, 30);
    psx.write(CT_RAM.playTimeSecs, 1, 56);
    /* 12:34, a decimal digit a byte, ones first */
    psx.write(CT_RAM.playTimeMinOnes, 1, 4);
    psx.write(CT_RAM.playTimeMinTens, 1, 3);
    psx.write(CT_RAM.playTimeHourOnes, 1, 2);
    psx.write(CT_RAM.playTimeHourTens, 1, 1);

    /* Field map `0x001` (`cronos-house`, Crono's House 1F) */
    psx.write(CT_RAM.mapId, 2, 0x001);
    psx.write(CT_RAM.spawnTileX, 1, 8);
    psx.write(CT_RAM.spawnTileY, 1, 10);
    psx.write(CT_RAM.spawnFacing, 1, 1); // South -> 180 deg
    psx.write(CT_RAM.leadPcSlotOffset, 1, 0x02); // slot 1 (`off = 2`)
    psx.write(CT_RAM.pc2SlotOffset, 1, 0x04); // slot 2 (`off = 4`)
    psx.write(CT_RAM.pc3SlotOffset, 1, 0x06); // slot 3 (`off = 6`)

    /* Seed 4 Field SoA entities: Crono (`off=2`), Marle (`off=4`), Frog (`off=6`), Mom NPC (`off=16`) */
    const writeEntity = (off: number, kind: number, px: number, py: number, facing: number) => {
        psx.write(0x8002ef00 + off, 1, 0x80);
        psx.write(CT_RAM.fieldEntityActiveBase + off, 1, 1);
        psx.write(CT_RAM.fieldEntityKindBase + off, 1, kind);
        psx.write(CT_RAM.fieldEntityFacingBase + off, 1, facing);
        psx.write(CT_RAM.fieldEntityX88Base + off, 2, px << 4);
        psx.write(CT_RAM.fieldEntityY88Base + off, 2, py << 4);
    };
    writeEntity(0x02, 0, 160, 192, 3); // Crono facing East (90 deg)
    writeEntity(0x04, 1, 144, 192, 3); // Marle
    writeEntity(0x06, 2, 128, 192, 0); // Frog facing North (0 deg)
    writeEntity(0x10, CT_FIELD_KIND.PERSON, 176, 144, 1); // Mom NPC facing South (180 deg)

    return psx;
}

describe('chrono-trigger PS1 live RAM source and pack views', () => {
    it('decodes Field entity SoA, stats, BCD playtime, equipped & bag relics, chests bitfield, endgame quests, and pack views', () => {
        const psx = seedCtFieldConsole();
        const state = decodeAll(psx.memory);
        expect(state).not.toBeNull();
        expect(GameStateSchema.safeParse(state).success).toBe(true);

        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'cronos-house',
            position: {
                x: 160,
                y: 0,
                z: -192,
                headingDeg: 90,
                roomId: 1,
            },
            flags: {
                gameOver: false,
                onOverworld: false,
                inBattle: false,
                inTimeWarp: false,
                endgameUnlocked: true,
                questSunStone: true,
                questRainbowShell: true,
                questCronoRevived: true,
                questOzziesFort: false,
            },
            counters: {
                hp: 120,
                maxHp: 780,
                mp: 64,
                maxMp: 85,
                level: 42,
                expToNext: 40_321,
                pow: 74,
                sta: 68,
                spd: 16,
                mag: 45,
                mdef: 62,
                gold: 54321,
                silverPoints: 145,
                storyline: 0xd8,
                chapter: 25,
                recruitedCount: 5,
                /* Pendant, C. Trigger, equipped Rainbow and Masamune II, and the six used up by now (CT-23):
                   Clone, Bent Sword, Bent Hilt, Dreamstone, Masamune, Ruby Knife */
                keyItemsHeld: 10,
                rocksHeld: 2, // Gold Rock in bag + equipped Blue Rock
                techsLearned: 16,
                chestsOpened: 3,
                endgameQuestsDone: 3,
                playtimeMs: 45_296_500,
            },
        });

        expect(state?.flagSets?.chests?.slice(0, 4)).toEqual([0x0a, 0x02, 0x00, 0x00]);
        expect(state?.inventory).toEqual(
            expect.arrayContaining([
                'char_crono',
                'char_marle',
                'char_lucca',
                'char_robo',
                'char_frog',
                'item_pendant',
                'item_c_trigger',
                'item_rainbow',
                'item_masamune_2',
                'rock_gold',
                'rock_blue',
            ]),
        );

        /* Companion & NPC Field dots */
        expect(state?.npcs).toHaveLength(3);
        expect(state?.npcs?.map(n => n.label)).toEqual([
            'Marle (HP 510/510)',
            'Frog (HP 640/640)',
            'Person or object',
        ]);

        /* Pack views & catalogue check: warning status strip (120/780 <= 25%), describeState, chest auto-hide */
        expect(checkCatalogue(ctPack.catalogue)).toEqual([]);
        if (!state) throw new Error('expected state');
        const views = packViewsFor(ctPack, state);
        expect(views.statusStrip).toMatchObject({
            label: "Crono's House",
            tone: 'warning',
            right: 'Quests 3/8 · Chests 3',
        });
        expect(views.statusStrip?.detail).toContain('54,321 G');
        expect(views.facts.join('\n')).toContain("exploring Crono's House");
        expect(views.facts.join('\n')).toContain('Rainbow');
        expect(views.facts.join('\n')).toContain('Blue Rock');
        expect(evaluate({ bit: { set: 'chests', index: 0, mask: 2 } }, state)).toBe('met');
        expect(evaluate({ bit: { set: 'chests', index: 0, mask: 4 } }, state)).toBe('unmet');

        /* Fail-loud check: empty counters must never invent 0 HP, Lv 1, or 0 G */
        const emptyViews = packViewsFor(ctPack, { ...state, counters: {} });
        expect(emptyViews.statusStrip).toEqual({
            label: "Crono's House",
            tone: 'normal',
        });
        expect(emptyViews.facts).not.toEqual(
            expect.arrayContaining([expect.stringMatching(/HP 0|0 G|Lv 1|Chests 0/)]),
        );
    });

    it('decodes Era Overworld coordinates, the party aboard the Epoch, and all 8 endgame quest flags', () => {
        const psx = seedCtFieldConsole();
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.OVERWORLD_KAZ);
        psx.writeU32(CT_RAM.masterMode, 0);
        psx.write(CT_RAM.mapId, 2, 0x1f2); // 2300 A.D. Overworld
        psx.write(CT_RAM.overworldPixelX, 2, 640);
        psx.write(CT_RAM.overworldPixelY, 2, 480);
        psx.write(CT_RAM.spawnFacing, 1, 1); // the way they came out of the last place, not live
        writeOverworldObject(psx, 9, CT_OVERWORLD_OBJECT.EPOCH_HANDLER, 2); // West -> 270 deg

        /* Aboard the Epoch over 2300 A.D. (`0x1F2`): it is the party's own dot, not a second one */
        psx.write(CT_RAM.epochStatus, 1, 0x80);
        psx.write(CT_RAM.epochFlags, 2, 0x0002);
        psx.write(CT_RAM.epochMapId, 2, 0x1f2);
        psx.write(CT_RAM.epochPixelX, 2, 700);
        psx.write(CT_RAM.epochPixelY, 2, 500);

        /* Turn on all 8 endgame quest bits */
        for (const q of CT_ENDGAME_QUESTS) {
            const cur = psx.ram[q.ramVa - 0x80000000] ?? 0;
            psx.write(q.ramVa, 1, cur | q.bitMask);
        }

        const state = decodeAll(psx.memory);
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: '2300-ad',
            position: {
                x: 640,
                y: 0,
                z: -480,
                headingDeg: 270,
            },
            flags: {
                onOverworld: true,
                epochUnlocked: true,
                epochFlying: true,
            },
            counters: {
                endgameQuestsDone: 8,
            },
        });
        expect(state.npcs).toEqual([]);
    });

    it('CT-08: on an Overworld, faces the way the leader’s own object does, with the Epoch parked beside them', () => {
        const psx = seedCtFieldConsole();
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.OVERWORLD_KAZ);
        psx.write(CT_RAM.mapId, 2, 0x1f0);
        psx.write(CT_RAM.overworldPixelX, 2, 640);
        psx.write(CT_RAM.overworldPixelY, 2, 480);
        psx.write(CT_RAM.spawnFacing, 1, 1);
        psx.write(CT_RAM.epochStatus, 1, 0xa0);
        psx.write(CT_RAM.epochMapId, 2, 0x1f0);
        psx.write(CT_RAM.epochPixelX, 2, 700);
        psx.write(CT_RAM.epochPixelY, 2, 500);
        /* the leader's object can sit in any record, the Epoch's too */
        writeOverworldObject(psx, 6, CT_OVERWORLD_OBJECT.LEADER_HANDLER, 3);
        writeOverworldObject(psx, 9, CT_OVERWORLD_OBJECT.EPOCH_HANDLER, 1);
        const state = decodeAll(psx.memory);
        expect(state.position).toEqual({ x: 640, y: 0, z: -480, headingDeg: 90 });
        expect(state.npcs).toEqual([
            { id: 'epoch_wings_of_time', label: 'Wings', x: 700, y: 0, z: -500 },
        ]);
        /* left in another era, it isn't drawn here */
        psx.write(CT_RAM.epochMapId, 2, 0x1f1);
        expect(decodeAll(psx.memory).npcs).toEqual([]);
        /* the time gauge draws neither: no dot rather than a guessed way */
        writeOverworldObject(psx, 6, 0, 0);
        expect(decodeAll(psx.memory).position).toBeNull();
    });

    it('CT-09: names a field dot by the game’s own kind, and draws no trigger or hidden object', () => {
        const psx = seedCtFieldConsole();
        const put = (off: number, kind: number, who: number) => {
            psx.write(0x8002ef00 + off, 1, 0x80);
            psx.write(CT_RAM.fieldEntityActiveBase + off, 1, 1);
            psx.write(CT_RAM.fieldEntityKindBase + off, 1, kind);
            psx.write(CT_RAM.fieldEntityKindBase + off + 1, 1, who);
            psx.write(CT_RAM.fieldEntityX88Base + off, 2, 100 << 4);
            psx.write(CT_RAM.fieldEntityY88Base + off, 2, 100 << 4);
        };
        put(0x12, CT_FIELD_KIND.FOE, 9);
        put(0x14, CT_FIELD_KIND.RESERVE, 3); // Robo
        put(0x16, 7, 0); // a trigger, nothing drawn
        put(0x18, 0x80 | CT_FIELD_KIND.PERSON, 0); // hidden
        const labels = new Map(decodeAll(psx.memory).npcs?.map(n => [n.id, n.label]));
        expect(labels.get('ent_9')).toBe('Foe');
        expect(labels.get('ent_10')).toBe('Robo');
        expect(labels.has('ent_11')).toBe(false);
        expect(labels.has('ent_12')).toBe(false);
    });

    /* the room's people gone and the party's slot empty: what a loading room looks like. Where the
     * one in the first slot last stood is left behind */
    const emptyRoom = (psx: ReturnType<typeof consolePsx>) => {
        psx.writeBytes(FIELD_PEOPLE, new Uint8Array(0x100));
        psx.write(CT_RAM.leadPcSlotOffset, 1, 0x80);
        psx.write(CT_RAM.fieldEntityX88Base, 2, 120 << 4);
        psx.write(CT_RAM.fieldEntityY88Base, 2, 88 << 4);
    };

    it('CT-33: names no place after a save loads, until its room is set up', () => {
        const psx = seedCtFieldConsole();
        const session = ctSource.createSession(psx.memory);
        const people = psx.ram.slice(FIELD_PEOPLE & 0x1fffff, (FIELD_PEOPLE & 0x1fffff) + 0x100);
        psx.write(CT_RAM.mapId, 2, 0x1d7);
        emptyRoom(psx);
        expect(session?.poll()).toMatchObject({ phase: 'loading', locationId: 'menus', position: null });

        psx.writeBytes(FIELD_PEOPLE, people);
        psx.write(CT_RAM.leadPcSlotOffset, 1, 0x02);
        expect(session?.poll()).toMatchObject({
            phase: 'in_stage',
            locationId: 'magus-castle',
            position: { roomId: 0x1d7 },
        });
    });

    it('CT-33: through a door the party stays in the place it left until the next room is set up', () => {
        const psx = seedCtFieldConsole();
        const session = ctSource.createSession(psx.memory);
        expect(session?.poll()?.locationId).toBe('cronos-house');
        const gold = session?.poll()?.counters?.['gold'];

        psx.write(CT_RAM.mapId, 2, 0x1d7);
        emptyRoom(psx);
        const between = session?.poll();
        expect(between).toMatchObject({ phase: 'in_stage', locationId: 'cronos-house', position: null });
        expect(between?.counters?.['gold']).toBe(gold);

        /* a scene the party isn't in is still that room's */
        psx.write(FIELD_PEOPLE + 0x10, 1, 0x80);
        expect(session?.poll()).toMatchObject({ locationId: 'magus-castle', position: null });

        /* back at the title nothing is left of it for the next save */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MC_READ);
        expect(session?.poll()?.phase).toBe('title');
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
        emptyRoom(psx);
        expect(session?.poll()).toMatchObject({ phase: 'loading', locationId: 'menus' });
    });

    it('CT-33: walking in from the Overworld, the party is there until the room’s own program is in', () => {
        const psx = seedCtFieldConsole();
        const session = ctSource.createSession(psx.memory);
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.OVERWORLD_KAZ);
        psx.writeU32(CT_RAM.masterMode, 0);
        psx.write(CT_RAM.mapId, 2, 0x1f1);
        const outside = session?.poll()?.locationId;
        expect(outside).toBe('600-ad');
        psx.write(CT_RAM.mapId, 2, 0x1d7);
        expect(session?.poll()?.locationId).toBe(outside);
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
        expect(session?.poll()?.locationId).toBe('magus-castle');
    });

    it('CT-18: draws no dot for a sealed chest or a thing on the ground that has a pin, and keeps the rest', () => {
        const own = flag(0x33, 2);
        const psx = seedCtFieldConsole();
        const taken = [...does.gives(3), ...does.sets(own), 0x00];
        const stands = (looks: readonly number[]) => [...looks, ...does.onTile(6, 6), ...does.ifSet(own, does.hides), ...does.ends];
        const objects = Array.from({ length: 13 }, (): ScriptObject => ({ setUp: does.ends }));
        objects[9] = { setUp: stands(does.loadsSealed), examine: taken };
        objects[10] = { setUp: stands(does.loadsSparkle), examine: taken };
        objects[11] = { setUp: stands(does.loadsSparkle) }; // holds nothing: no pin
        objects[12] = { setUp: stands(does.loadsPerson), examine: taken };
        roomScript(objects).forEach((byte, i) => psx.write(CT_SCRIPT.ram + i, 1, byte));
        const looks = { 9: CT_SCRIPT.sealedChestThing, 10: CT_SCRIPT.sparkleThing, 11: CT_SCRIPT.sparkleThing, 12: 0x11 };
        for (const [slot, who] of Object.entries(looks)) {
            const off = Number(slot) * 2;
            psx.write(0x8002ef00 + off, 1, 0x80);
            psx.write(CT_RAM.fieldEntityActiveBase + off, 1, 1);
            psx.write(CT_RAM.fieldEntityKindBase + off, 1, CT_FIELD_KIND.PERSON);
            psx.write(CT_RAM.fieldEntityKindBase + off + 1, 1, who);
            psx.write(CT_RAM.fieldEntityX88Base + off, 2, 100 << 4);
            psx.write(CT_RAM.fieldEntityY88Base + off, 2, 100 << 4);
        }
        const state = decodeAll(psx.memory);
        const dots = state.npcs?.map(n => n.id);
        expect(dots).toEqual(expect.arrayContaining(['ent_8', 'ent_11', 'ent_12']));
        expect(dots).not.toContain('ent_9');
        expect(dots).not.toContain('ent_10');
        /* the script it can't read stops the sample, never a guess at which have pins */
        const blocked: typeof psx.memory = {
            ...psx.memory,
            read: (at, size) => (at === BigInt(CT_SCRIPT.ram) ? null : psx.memory.read(at, size)),
        };
        expect(readCtRaw(blocked)).toBeNull();

        psx.write(CT_RAM.storyline + (own >>> 3), 1, 1 << (own & 7));
        const ticked = { bit: { set: CT_SCRIPT_FLAGS_SET, ...ctFlagBit(own) } };
        expect([evaluate(ticked, state), evaluate(ticked, decodeAll(psx.memory))]).toEqual(['unmet', 'met']);
    });

    it('CT-10: the leader’s own NEXT stands beside their Level, 0 at the last level', () => {
        const psx = seedCtFieldConsole();
        const stats = (slot: number) => CT_RAM.charStatsBase + slot * CT_RAM.charStatsStride;
        psx.write(stats(1) + CT_CHAR_OFF.nextLevelExp, 2, 777);
        expect(decodeAll(psx.memory)?.counters).toMatchObject({ level: 42, expToNext: 40_321 });
        psx.write(CT_RAM.partySlot1, 1, 1);
        expect(decodeAll(psx.memory)?.counters).toMatchObject({ expToNext: 777 });
        psx.write(stats(1) + CT_CHAR_OFF.nextLevelExp, 2, 0);
        /* the level about to come isn't the last */
        expect(decodeAll(psx.memory)?.counters).toMatchObject({ level: expect.any(Number) });
        expect(decodeAll(psx.memory)?.counters).not.toHaveProperty('expToNext');
        psx.write(stats(1) + CT_CHAR_OFF.level, 1, 99);
        expect(decodeAll(psx.memory)?.counters).toMatchObject({ level: 99, expToNext: 0 });

        const vitals = ctPack.catalogue.inventoryLayouts.find(l => l.id === 'leader_combat_vitals');
        expect(vitals?.kind === 'counters' && vitals.counters.slice(2, 4)).toEqual(['level', 'expToNext']);
    });

    it('CT-11: names the leader’s counters as the level bar’s', () => {
        expect(ctPack.catalogue.levelProgress).toEqual({ toNext: 'expToNext', step: 'expStep', level: 'level' });
    });

    it.each(Object.keys(CT_LEVEL_EXP_BY_OVERLAY).map(Number))(
        'CT-11: overlay %i gives the leader’s level its step, and the field keeps it',
        overlay => {
            const psx = seedCtFieldConsole();
            const session = ctSource.createSession(psx.memory);
            if (!session) throw new Error('expected a session');
            const poll = () => session.poll();
            expect(poll()?.counters).toMatchObject({ level: 42 });
            expect(poll()?.counters).not.toHaveProperty('expStep');

            /* half loaded: the rest of the table still holds what was there before */
            writeLevelExp(psx, overlay);
            const place = CT_LEVEL_EXP_BY_OVERLAY[overlay] ?? 0;
            psx.write(place + 60 * 2, 2, 0);
            psx.writeU32(CT_RAM.overlayId, overlay);
            expect(readCtRaw(psx.memory)).toMatchObject({ overlayId: overlay, levelExp: null });

            writeLevelExp(psx, overlay);
            poll();
            psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
            expect(poll()?.counters).toMatchObject({ level: 42, expStep: 21_000 });
            psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.level, 1, 98);
            expect(poll()?.counters).toMatchObject({ level: 98, expStep: 49_000 });
            for (const none of [99, 0]) {
                psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.level, 1, none);
                expect(poll()?.counters).toMatchObject({ level: none });
                expect(poll()?.counters).not.toHaveProperty('expStep');
            }
        },
    );

    it('CT-06: counts a Tech by its own bits: three to a pair, one to a trio, nothing past the last', () => {
        const psx = seedCtFieldConsole();
        writeCtRoster(psx, [0, 1, 2], [3, 4, 5, 6]);
        for (let i = 0; i < 7; i++) psx.write(CT_RAM.singleTechMaskBase + i, 1, 0xff);
        for (let i = 0; i < CT_RAM.doubleTechBytes; i++) psx.write(CT_RAM.doubleTechMaskBase + i, 1, 0xff);
        for (let i = 0; i < CT_RAM.tripleTechBytes; i++) psx.write(CT_RAM.tripleTechMaskBase + i, 1, 0xff);
        /* the bytes after the trios' are 0xff in every save seen */
        psx.write(CT_RAM.tripleTechMaskBase + CT_RAM.tripleTechBytes, 2, 0xffff);
        expect(decodeAll(psx.memory).counters?.['techsLearned']).toBe(56 + 45 + 15);
        /* a New Game holds later heroes' first Techs: nobody's until they join */
        writeCtRoster(psx, [0]);
        expect(decodeAll(psx.memory).counters?.['techsLearned']).toBe(8);
        writeCtRoster(psx, [0, 1]); // their eights and one pair
        expect(decodeAll(psx.memory).counters?.['techsLearned']).toBe(8 + 8 + 3);
        writeCtRoster(psx, [0, 1, 2], [3, 4, 5, 6]);
        for (let i = 0; i < 7; i++) psx.write(CT_RAM.singleTechMaskBase + i, 1, 0);
        for (let i = 0; i < CT_RAM.doubleTechBytes; i++) psx.write(CT_RAM.doubleTechMaskBase + i, 1, 0x1f);
        for (let i = 0; i < CT_RAM.tripleTechBytes; i++) psx.write(CT_RAM.tripleTechMaskBase + i, 1, 0x7f);
        expect(decodeAll(psx.memory).counters?.['techsLearned']).toBe(0);
    });

    it.each([
        [0x00, 0],
        [0xd2, 22],
        [0xd3, 23],
        [0xd4, 23],
        [0xd5, 24],
        [0xd6, 25],
        [0xff, 25],
    ])('CT-02: a save at storyline step %i is at chapter index %i', (storyline, chapter) => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.storyline, 1, storyline);
        const state = decodeAll(psx.memory);
        expect(state.counters?.['chapter']).toBe(chapter);
        /* the last chapters are the endgame */
        expect(state.flags['endgameUnlocked']).toBe(chapter >= 23);
    });

    it('classifies every resident overlay and sub-mode transition cleanly (loading, title, paused, cutscene, gameOver, in_stage)', () => {
        const psx = seedCtFieldConsole();
        const pollPhase = () => {
            const raw = readCtRaw(psx.memory);
            const state = decodeAll(psx.memory);
            if (!raw) throw new Error('expected raw');
            return {
                classified: classifyCtPhase(raw, CT_ALL_GROUPS),
                state,
            };
        };

        /* Pre-boot / invalid resident signature -> loading */
        psx.writeU32(CT_RAM.residentSig0, 0);
        expect(pollPhase().state).toMatchObject({ phase: 'loading', locationId: 'menus' });
        psx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);

        /* Boot MC_SYSTM (`0x0E`) -> loading */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MC_SYSTM);
        expect(pollPhase().state).toMatchObject({ phase: 'loading', locationId: 'menus' });

        /* Opening FMV (`MOVIE.BIN` `0x0A`, `master == 0xFF`) -> title */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MOVIE_FMV);
        psx.writeU32(CT_RAM.masterMode, 0xff);
        expect(pollPhase().state).toMatchObject({ phase: 'title', locationId: 'menus' });

        /* Pendulum Title (`MINIGAME.BIN` `0x09`, `mode7 == 2`) -> title */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MINIGAME_MODE7);
        psx.write(CT_RAM.mode7SubMode, 1, 2);
        expect(pollPhase().state).toMatchObject({ phase: 'title', locationId: 'menus' });

        /* File Select / Title Menu (`MENU.BIN` `0x08`, `master == 0xFD`) & New Game Setup (`mapId == 0`) -> title */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MENU);
        psx.writeU32(CT_RAM.masterMode, 0xfd);
        expect(pollPhase().state).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.writeU32(CT_RAM.masterMode, 1);
        psx.write(CT_RAM.mapId, 2, 0x000);
        expect(pollPhase().state).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
        expect(pollPhase().state).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.write(CT_RAM.mapId, 2, 0x001);

        /* Omake Extras (`0x0B`) & Memory Card Read (`0x0C`) -> title */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.OMAKE_EXTRAS);
        expect(pollPhase().state.phase).toBe('title');
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MC_READ);
        expect(pollPhase().state.phase).toBe('title');

        /* In-game Party Menu (`MENU.BIN` `0x08`, `master == 1`) & Memory Card Save (`0x0D`) -> paused */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MENU);
        psx.writeU32(CT_RAM.masterMode, 1);
        expect(pollPhase().state).toMatchObject({
            phase: 'paused',
            locationId: 'cronos-house',
        });
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MC_WRITE);
        expect(pollPhase().state.phase).toBe('paused');

        /* Active Battle (`BTL.BIN` `0x07`) & Time Gate Warp (`WARP.BIN` `0x05`) -> in_stage */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.BATTLE_BTL);
        expect(pollPhase().state).toMatchObject({
            phase: 'in_stage',
            flags: expect.objectContaining({ inBattle: true }),
        });
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.WARP);
        expect(pollPhase().state).toMatchObject({
            phase: 'in_stage',
            flags: expect.objectContaining({ inTimeWarp: true }),
        });

        /* Mid-story Anime FMV (`MOVIE.BIN` `0x0A`, `master == 1`) & Staff Roll (`0x10`) -> cutscene */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MOVIE_FMV);
        psx.writeU32(CT_RAM.masterMode, 1);
        expect(pollPhase().state).toMatchObject({
            phase: 'cutscene',
            flags: expect.objectContaining({ gameOver: false }),
        });
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.STAFF_CREDITS);
        expect(pollPhase().state.phase).toBe('cutscene');

        /* Party Wipe (`mode7 == 7`) & 1999 A.D. Lavos Apocalypse (`mode7 == 8`) -> cutscene + gameOver */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MINIGAME_MODE7);
        psx.write(CT_RAM.mode7SubMode, 1, 7);
        expect(pollPhase().state).toMatchObject({
            phase: 'cutscene',
            flags: expect.objectContaining({ gameOver: true }),
        });
        psx.write(CT_RAM.mode7SubMode, 1, 8);
        expect(pollPhase().state).toMatchObject({
            phase: 'cutscene',
            flags: expect.objectContaining({ gameOver: true }),
        });
    });

    it('ships what the runs back, and leaves the rest out: never false or 0', () => {
        const off = CT_EVIDENCE_GROUPS.filter(g => !CT_TRACKED.has(g));
        expect(off).toEqual(['silverPoints', 'warp', 'gameOver']);
        const psx = seedCtFieldConsole();
        const state = ctSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('expected state');
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'cronos-house',
            position: { x: 160, z: -192, headingDeg: 90, roomId: 1 },
            flags: { onOverworld: false, inBattle: false },
            counters: { hp: 120, gold: 54_321 },
        });
        expect(evaluate({ has: 'item_pendant' }, state)).toBe('met');
        expect(evaluate({ bit: { set: 'chests', index: 0, mask: 4 } }, state)).toBe('unmet');
        for (const flag of ['gameOver', 'inTimeWarp']) {
            expect(state.flags[flag], flag).toBeUndefined();
        }
        expect(state.flags['questSunStone']).toBe(true);
        expect(state.counters?.['endgameQuestsDone']).toBe(3);
        expect(state.counters?.['silverPoints']).toBeUndefined();

        /* The Mode-7 game-over screens are no play: a cutscene, with no game-over flag until a
           run backs it */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.MINIGAME_MODE7);
        for (const subMode of [7, 8]) {
            psx.write(CT_RAM.mode7SubMode, 1, subMode);
            const over = ctSource.createSession(psx.memory)?.poll();
            expect(over?.phase, `mode7 ${subMode}`).toBe('cutscene');
            expect(over?.flags['gameOver'], `mode7 ${subMode}`).toBeUndefined();
        }
    });

    it.each([
        ['as the reforged key item', 0x52],
        ['as Frog’s sword', 0x3d],
    ])('PICS-01: holds the one Masamune %s', (_, itemId) => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.inventoryIdsBase + 3, 1, itemId);
        psx.write(CT_RAM.inventoryQtysBase + 3, 1, 1);
        const state = decodeAll(psx.memory);
        expect(state?.inventory).toContain('item_masamune');
        expect(state?.inventory?.filter(i => i === 'item_masamune')).toHaveLength(1);
    });

    it('turns on one group at a time: only its counters, and no inventory until both its parts are', () => {
        const raw = readCtRaw(seedCtFieldConsole().memory);
        if (!raw) throw new Error('expected raw');
        /* Vitals and the held-item counts hang on the active party, so alone they add nothing */
        const alone: Record<string, readonly string[]> = {
            vitals: [],
            gold: ['gold'],
            playtime: ['playtimeMs'],
            items: [],
            party: ['recruitedCount'],
            story: ['chapter', 'storyline'],
            silverPoints: ['silverPoints'],
            quests: ['endgameQuestsDone'],
            chests: ['chestsOpened'],
            techs: ['techsLearned'],
            epoch: [],
            overworld: [],
            fieldActors: [],
            battle: [],
            warp: [],
            gameOver: [],
            scriptFlags: [],
        };
        expect(Object.keys(alone).sort()).toEqual([...CT_EVIDENCE_GROUPS].sort());
        for (const group of CT_EVIDENCE_GROUPS) {
            const state = ctState(raw, 0, new Set([group]));
            expect(Object.keys(state?.counters ?? {}).sort(), group).toEqual(alone[group]);
            expect(state?.inventory, group).toBeUndefined();
        }
        expect(ctState(raw, 0, new Set(['party', 'items'] as const))?.inventory).toBeDefined();
    });

    it("lists every untracked evidence group in the README's Untracked table", () => {
        const readme = fs.readFileSync(path.join(import.meta.dirname, 'README.md'), 'utf8');
        const table = readme.slice(readme.indexOf('### Untracked'));
        for (const group of CT_EVIDENCE_GROUPS) {
            if (CT_TRACKED.has(group)) continue;
            expect(table, group).toContain(`| \`${group}\` |`);
        }
    });

    it('invents no leader, position, enemy list or place', () => {
        const psx = seedCtFieldConsole();

        /* Empty lead slot: no vitals, not Crono's */
        psx.write(CT_RAM.partySlot1, 1, 0x80);
        const noLead = decodeAll(psx.memory);
        expect(noLead.counters?.['hp']).toBeUndefined();
        expect(noLead.counters?.['level']).toBeUndefined();
        /* Chrono Trigger shows no field enemies here: the list is left out, not empty */
        expect(noLead.enemies).toBeUndefined();
        psx.write(CT_RAM.partySlot1, 1, 0);

        /* The lead's object missing: no position from the spawn tile */
        psx.write(CT_RAM.leadPcSlotOffset, 1, 0x20);
        expect(decodeAll(psx.memory).position).toBeNull();
        psx.write(CT_RAM.leadPcSlotOffset, 1, 0x02);

        /* The Overworld pixel unset: no position from the spawn tile */
        psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.OVERWORLD_KAZ);
        psx.writeU32(CT_RAM.masterMode, 0);
        psx.write(CT_RAM.mapId, 2, 0x1f0);
        expect(decodeAll(psx.memory)).toMatchObject({ locationId: '1000-ad', position: null });

        /* A map id no place lists throws rather than reading as the End of Time */
        expect(findCtPlaceForMapId(0x1f8)).toBeUndefined();
        expect(() => getCtPlaceForMapId(0x1f8)).toThrow(/0x1f8/);
        psx.write(CT_RAM.mapId, 2, 0x1f8);
        expect(() => decodeAll(psx.memory)).toThrow(/is in no place/);
    });

    it('reads the 64-slot field object table: a lead at slot 32 or above', () => {
        const psx = seedCtFieldConsole();
        /* Slot 40 (`off = 0x50`): `& 0x3e` would fold it onto slot 8 (`0x10`, the Mom NPC) */
        psx.write(0x8002ef00 + 0x50, 1, 0x80);
        psx.write(CT_RAM.fieldEntityActiveBase + 0x50, 1, 1);
        psx.write(CT_RAM.fieldEntityFacingBase + 0x50, 1, 0);
        psx.write(CT_RAM.fieldEntityX88Base + 0x50, 2, 300 << 4);
        psx.write(CT_RAM.fieldEntityY88Base + 0x50, 2, 250 << 4);
        psx.write(CT_RAM.leadPcSlotOffset, 1, 0x50);
        const state = decodeAll(psx.memory);
        expect(state.position).toMatchObject({ x: 300, z: -250, headingDeg: 0 });
        /* The old lead (slot 1) and the Mom NPC (slot 8) are both still dots */
        expect(state.npcs?.map(n => n.id)).toContain('ent_8');
        expect(state.npcs?.map(n => n.id)).toContain('ent_1');
    });

    it('shows a hacked save as the game holds it, and counts only the 248 chests’ bits', () => {
        const psx = seedCtFieldConsole();
        /* fail-loud.md, "The game's own value" (decided 2026-12-17): level 0, HP and MP over their maximums and over 999, a clock's 61 seconds */
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.level, 1, 0);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.hp, 2, 5000);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.maxHp, 2, 4000);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.mp, 2, 1200);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.maxMp, 2, 0);
        psx.write(CT_RAM.playTimeSecs, 1, 61);
        const hacked = decodeAll(psx.memory);
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({
            level: 0,
            hp: 5000,
            maxHp: 4000,
            mp: 1200,
            maxMp: 0,
        });
        /* the seed's 12:34, 61 s and 30 frames, summed as held */
        expect(hacked?.counters?.['playtimeMs']).toBe(((12 * 60 + 34) * 60 + 61) * 1000 + 500);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.level, 1, 42);
        psx.write(CT_RAM.playTimeSecs, 1, 56);

        /* An effective stat not yet computed (0) stays out: no base stat in its place */
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.effPow, 1, 0);
        psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.basePow, 1, 33);
        expect(decodeAll(psx.memory).counters?.['pow']).toBeUndefined();

        /* Bits 249..255 of the last chest byte, and map 0's bit 0, are not chests */
        psx.write(CT_RAM.chestFlagsBase + 31, 1, 0xff);
        const before = decodeAll(psx.memory).counters?.['chestsOpened'];
        expect(before).toBe(3 + 1);
        psx.write(CT_RAM.chestFlagsBase, 1, 0x0b);
        expect(decodeAll(psx.memory).counters?.['chestsOpened']).toBe(before);
    });

    it('CT-08: the Epoch isn’t the party’s while it is on no map (the opening flight)', () => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.epochStatus, 1, 0x80);
        psx.write(CT_RAM.epochMapId, 2, 0);
        expect(decodeAll(psx.memory).flags['epochUnlocked']).toBe(false);
        psx.write(CT_RAM.epochMapId, 2, 0x1f0);
        expect(decodeAll(psx.memory).flags['epochUnlocked']).toBe(true);
    });

    it('CT-21: a hero the story took away leaves the heroes and their Techs, though the mask keeps them', () => {
        const psx = seedCtFieldConsole();
        for (let i = 0; i < 7; i++) psx.write(CT_RAM.singleTechMaskBase + i, 1, 0xff);
        for (let i = 0; i < CT_RAM.doubleTechBytes; i++) psx.write(CT_RAM.doubleTechMaskBase + i, 1, 0);
        psx.write(CT_RAM.tripleTechMaskBase, 1, 0);
        /* Marle and Frog walk and Lucca waits; one of the slots remembers Crono left it */
        psx.write(CT_RAM.recruitedMask, 1, 0xe8);
        writeCtRoster(psx, [1, 4], [0x80, 2]);
        const state = decodeAll(psx.memory);
        expect(state.inventory?.filter(i => i.startsWith('char_'))).toEqual(['char_marle', 'char_lucca', 'char_frog']);
        expect(state.counters).toMatchObject({ recruitedCount: 3, techsLearned: 24 });
        /* 0x80 | id: Lucca’s old slot */
        writeCtRoster(psx, [1, 4], [0x82]);
        expect(decodeAll(psx.memory).inventory).not.toContain('char_lucca');
    });

    const quests = () => CT_ENDGAME_QUESTS.map(q => q.flagKey);

    /* written out here, not read from the table under test: each bit is clear before its quest and set after it in the shared saves */
    const QUEST_BITS = [
        ['questCronoRevived', 0x80010057, 0x40, 'step_time_egg'],
        ['questOzziesFort', 0x800101a1, 0x80, 'step_ozzies_fort'],
        ['questFionasForest', 0x8001019e, 0x02, 'step_fionas_forest'],
        ['questRainbowShell', 0x800100a7, 0x40, 'step_rainbow_shell'],
        ['questSunStone', 0x8001013a, 0x40, 'step_sun_stone'],
        ['questNorthernRuins', 0x800101a3, 0x40, 'step_northern_ruins'],
        ['questGenoDome', 0x8001013b, 0x10, 'step_geno_dome'],
        ['questBlackOmen', 0x800101a8, 0x80, 'step_black_omen'],
    ] as const;

    /* the bytes of the scripts' own marks: bit 4 of the first, 2 of the second, 0 of the third */
    const FLAG_BYTES = { chefsFood: 0x800100a9, bridgeWon: 0x8001019a, cloneWon: 0x8001005e } as const;

    /* the made-up console has the Time Egg in its bag; without it and with no quest done, the endgame's first step is to get it */
    const dropTimeEgg = (psx: ReturnType<typeof seedCtFieldConsole>) => psx.write(CT_RAM.inventoryQtysBase + 1, 1, 0);

    it('CT-22: the quests are the eight whose bits are written out here', () =>
        expect(quests().sort()).toEqual(QUEST_BITS.map(([key]) => key).sort()));

    it.each(QUEST_BITS)('CT-22: %s ticks by its own bit alone', (key, ramVa, mask) => {
        const psx = seedCtFieldConsole();
        for (const [, other, bit] of QUEST_BITS) psx.write(other, 1, 0xff & ~bit);
        const flags = () => decodeAll(psx.memory).flags;
        expect(quests().filter(k => flags()[k])).toEqual([]);
        psx.write(ramVa, 1, mask);
        expect(quests().filter(k => flags()[k])).toEqual([key]);
    });

    /* what Next names, by step */
    const nextStep = (psx: ReturnType<typeof seedCtFieldConsole>) => {
        const { walkthrough } = ctPack.catalogue;
        if (!walkthrough) throw new Error('no walkthrough');
        const state = decodeAll(psx.memory);
        return findNextStep(walkthrough, state, createEvaluationContext(ctPack.catalogue, state))?.step.id;
    };

    it('CT-22, CT-24: at the endgame Next names each quest still open, then the Black Omen, then Lavos', () => {
        const psx = seedCtFieldConsole();
        dropTimeEgg(psx);
        for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
        for (const [, ramVa, mask, step] of QUEST_BITS) {
            expect(nextStep(psx)).toBe(step);
            psx.write(ramVa, 1, mask);
        }
        /* everything done and Lavos still ahead, at the last chapter too */
        expect(nextStep(psx)).toBe('step_lavos');
        psx.write(CT_RAM.storyline, 1, 0xff);
        expect(nextStep(psx)).toBe('step_lavos');
        const done = ctPack.catalogue.missions.find(m => m.id === 'chapter_25')?.done;
        if (!done) throw new Error('no last chapter');
        expect(evaluate(done, decodeAll(psx.memory))).toBe('unmet');
    });

    it.each(QUEST_BITS)('CT-24: %s alone left is what Next names, whatever else is done', (_key, ramVa, mask, step) => {
        const psx = seedCtFieldConsole();
        dropTimeEgg(psx);
        for (const [, other, bit] of QUEST_BITS) psx.write(other, 1, bit);
        psx.write(ramVa, 1, 0);
        /* the Omen down, and the story at Lavos's own chapter */
        for (const storyline of [0xd5, 0xd6]) {
            psx.write(CT_RAM.storyline, 1, storyline);
            expect(nextStep(psx), `storyline ${storyline}`).toBe(step);
        }
        psx.write(ramVa, 1, mask);
        expect(nextStep(psx)).toBe('step_lavos');
    });

    it('CT-22: Next leaves the Ocean Palace on waking in the Last Village, for the way to the endgame', () => {
        const psx = seedCtFieldConsole();
        dropTimeEgg(psx);
        psx.write(CT_RAM.storyline, 1, 204);
        expect(nextStep(psx)).toBe('step_woe_ocean_palace');
        for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
        for (const [storyline, step] of [
            [205, 'step_epoch_back'],
            [207, 'step_epoch_back'],
            [210, 'step_north_cape'],
        ] as const) {
            psx.write(CT_RAM.storyline, 1, storyline);
            expect(nextStep(psx), `storyline ${storyline}`).toBe(step);
        }
        psx.write(CT_RAM.storyline, 1, 211);
        expect(nextStep(psx)).toBe('step_time_egg');
        /* the egg, then the Clone, then the mountain */
        for (const [slot, id, step] of [
            [3, 0xd9, 'step_clone'],
            [4, 0xe2, 'step_death_peak_revive'],
        ] as const) {
            psx.write(CT_RAM.inventoryIdsBase + slot, 1, id);
            psx.write(CT_RAM.inventoryQtysBase + slot, 1, 1);
            expect(nextStep(psx)).toBe(step);
        }
    });

    it('CT-35: one who takes the Epoch and leaves North Cape for later isn’t held there, nor kept from the names of what is next', () => {
        const steps = ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const nextAt210 = (more: (psx: ReturnType<typeof seedCtFieldConsole>) => void) => {
            const psx = seedCtFieldConsole();
            dropTimeEgg(psx);
            for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
            psx.write(CT_RAM.storyline, 1, 210);
            more(psx);
            const id = nextStep(psx);
            const reveal = steps.find(s => s.id === id)?.revealWhen;
            const state = decodeAll(psx.memory);
            /* Missions names the endgame's quests no later than Next does */
            const held = ctPack.catalogue.missions.filter(m => m.id.startsWith('side_') && m.revealWhen && evaluate(m.revealWhen, state) !== 'met');
            return [id, reveal && evaluate(reveal, state), held.length];
        };
        expect(nextAt210(() => undefined)[0]).toBe('step_north_cape');
        const withEgg = nextAt210(psx => {
            psx.write(CT_RAM.inventoryIdsBase + 3, 1, 0xd9);
            psx.write(CT_RAM.inventoryQtysBase + 3, 1, 1);
        });
        expect(withEgg).toEqual(['step_clone', 'met', 0]);
        for (const [key, ramVa, mask] of QUEST_BITS) {
            const [id, reveal, held] = nextAt210(psx => psx.write(ramVa, 1, mask));
            expect(id, key).not.toBe('step_north_cape');
            expect([reveal, held], key).toEqual(['met', 0]);
        }
    });

    it('CT-35: with North Cape left for later, Chat and the strip along the top know the endgame has begun', () => {
        const shownAt210 = (eggs: number) => {
            const psx = seedCtFieldConsole();
            dropTimeEgg(psx);
            for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
            psx.write(CT_RAM.storyline, 1, 210);
            psx.write(CT_RAM.inventoryIdsBase + 3, 1, 0xd9);
            psx.write(CT_RAM.inventoryQtysBase + 3, 1, eggs);
            const state = decodeAll(psx.memory);
            const when = ctPack.catalogue.chips?.find(c => c.id === 'ct_endgame_checklist')?.when;
            return [when && evaluate(when, state), packViewsFor(ctPack, state).statusStrip?.right?.split(' · ')[0]];
        };
        expect(shownAt210(0)).toEqual(['unmet', 'Ch.23']);
        expect(shownAt210(1)).toEqual(['met', 'Quests 0/8']);
    });

    it('CT-22: on the way home from the cathedral, Next says how to leave 600 A.D.', () => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.storyline, 1, 27);
        expect(nextStep(psx)).toBe('step_king_600');
        const text = ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).find(s => s.id === 'step_king_600')?.text;
        expect(text).toMatch(/Time Gate in Truce Canyon home\.$/);
    });

    it('CT-26: on arriving in 600 A.D. Next is Guardia Castle, and the cathedral once the Queen’s Chamber has been seen', () => {
        const psx = seedCtFieldConsole();
        for (const [storyline, step] of [
            [12, 'step_castle_600'],
            [15, 'step_castle_600'],
            [16, 'step_cathedral_yakra'],
            [26, 'step_cathedral_yakra'],
        ] as const) {
            psx.write(CT_RAM.storyline, 1, storyline);
            expect(nextStep(psx), `storyline ${storyline}`).toBe(step);
        }
    });

    it('CT-22: Next leaves the cathedral once Yakra has fallen, before the Gate Key', () => {
        const psx = seedCtFieldConsole();
        const step = ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).find(s => s.id === 'step_cathedral_yakra')?.done;
        if (!step) throw new Error('no cathedral step');
        psx.write(CT_RAM.storyline, 1, 26);
        expect(evaluate(step, decodeAll(psx.memory))).toBe('unmet');
        psx.write(CT_RAM.storyline, 1, 27);
        expect(evaluate(step, decodeAll(psx.memory))).toBe('met');
    });

    it('CT-25: Next keeps the way back to Frog with the mended sword in hand, until the story is past it', () => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.inventoryIdsBase + 3, 1, 0x52);
        psx.write(CT_RAM.inventoryQtysBase + 3, 1, 1);
        const textOf = (id: string) => ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).find(s => s.id === id)?.text;
        /* 131 is in hand but not yet Frog's; at 132 his burrow's script has put him in the party with it */
        for (const storyline of [129, 131]) {
            psx.write(CT_RAM.storyline, 1, storyline);
            expect(decodeAll(psx.memory).inventory).toContain('item_masamune');
            expect(nextStep(psx), `storyline ${storyline}`).toBe('step_sword_to_frog');
        }
        expect(textOf('step_sword_to_frog')).toMatch(/^Frog is in his burrow there/);
        /* what a shared save at 132, and two at 135 and 136, still had wrong */
        for (const storyline of [132, 135, 136]) {
            psx.write(CT_RAM.storyline, 1, storyline);
            expect(nextStep(psx), `storyline ${storyline}`).toBe('step_magus_keep');
        }
        expect(textOf('step_magus_keep')).toMatch(/^With Frog in your party, the mended sword opens the Magic Cave/);
    });

    /*
     * Each step of the story and the values it is next at, written out from the rooms' scripts: a value is set
     * by the room named, as the work before it ends. The endgame's quests go by flags of their own (CT-24).
     */
    const NEXT_BY_STORYLINE: ReadonlyArray<readonly [step: string, from: number, setBy: string, firstJobAt: string]> = [
        ['step_fair_pendant', 0, 'a new game', 'leene-square'],
        ['step_castle_600', 12, 'Telepod Exhibit', 'guardia-castle-600'],
        ['step_cathedral_yakra', 16, 'Queen’s Chamber', 'cathedral'],
        ['step_king_600', 27, 'Cathedral Altar Room', 'guardia-castle-600'],
        ['step_trial_prison', 36, 'Truce Canyon Gate', 'guardia-castle-1000'],
        ['step_arris_seed', 51, 'Guardia Forest Clearing, at the Time Gate', 'arris-dome'],
        ['step_lab32', 55, 'Arris Dome', 'lab32-proto-dome'],
        ['step_factory_power', 60, 'Proto Dome', 'factory-ruins'],
        ['step_factory_end_of_time', 66, 'Factory Lower Level', 'lab32-proto-dome'],
        ['step_learn_magic', 73, 'Pillars of Light', 'end-of-time'],
        ['step_heckran_cave', 77, 'Spekkio’s Room', 'heckran-cave'],
        ['step_zenan_rations', 81, 'Heckran Cave Passages', 'guardia-castle-600'],
        ['step_zenan_bridge', 87, 'Zenan Bridge', 'zenan-dorino-600'],
        ['step_denadoro', 90, 'Zenan Bridge', 'denadoro-mts'],
        ['step_tata_medal', 96, 'Masamune’s Cave', 'zenan-dorino-600'],
        ['step_frogs_burrow', 102, 'Tata’s House', 'cursed-woods'],
        ['step_melchior_asks', 105, 'Frog’s Burrow', 'medina-village'],
        ['step_dreamstone', 108, 'Melchior’s Hut', 'ioka-prehistory'],
        ['step_masamune_reforge', 126, 'Mystic Mts. Gate', 'medina-village'],
        ['step_sword_to_frog', 129, 'Melchior’s Hut', 'cursed-woods'],
        ['step_magus_keep', 132, 'Frog’s Burrow', 'magus-castle'],
        ['step_laruba', 141, 'Chief’s Hut', 'ioka-prehistory'],
        ['step_dactyl_nest', 142, 'Laruba Ruins', 'tyrano-lair'],
        ['step_tyrano_lair', 147, 'Dactyl Nest Summit', 'tyrano-lair'],
        ['step_lair_gate', 153, 'Tyrano Lair Roof', 'tyrano-lair'],
        ['step_zeal_pendant', 159, 'Dark Ages Gate', 'zeal-palace'],
        ['step_keepers_dome', 168, 'Queen’s Throne Room', 'keepers-dome-death-peak'],
        ['step_mountain_woe', 177, 'the save writer’s table of chapters', 'mountain-of-woe'],
        ['step_zeal_return', 187, 'Terra Cave Elder’s Room', 'zeal-palace'],
        ['step_woe_ocean_palace', 189, 'Queen’s Throne Room, later', 'ocean-palace'],
        ['step_epoch_back', 205, 'Last Village Empty Hut', 'last-village'],
        ['step_north_cape', 210, 'Last Village', 'last-village'],
        ['step_time_egg', 211, 'North Cape', 'end-of-time'],
    ];

    it('CT-31: at every value of the story Next is the step whose work is in hand: it never goes back, and none outlives its work', () => {
        const psx = seedCtFieldConsole();
        dropTimeEgg(psx);
        for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
        const order = ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).map(s => s.id) ?? [];
        /* what the table leaves out is only the endgame's, which the story's number doesn't tick */
        expect(order.slice(0, NEXT_BY_STORYLINE.length)).toEqual(NEXT_BY_STORYLINE.map(([step]) => step));
        let last = 0;
        for (let storyline = 0; storyline <= 214; storyline++) {
            psx.write(CT_RAM.storyline, 1, storyline);
            /* the bridge's fight, which sets no number of its own, is won as its scene ends */
            if (storyline === 90) psx.write(FLAG_BYTES.bridgeWon, 1, 0x04);
            const next = nextStep(psx);
            expect(next, `storyline ${storyline}`).toBe(NEXT_BY_STORYLINE.filter(([, from]) => from <= storyline).at(-1)?.[0]);
            const at = order.indexOf(next ?? '');
            expect(at, `storyline ${storyline}`).toBeGreaterThanOrEqual(last);
            last = at;
        }
    });

    it('CT-32: the place Next marks is where its step’s first job is, at every value of the story', () => {
        const steps = ctPack.catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const marked = NEXT_BY_STORYLINE.map(([id]) => [id, steps.find(s => s.id === id)?.locationId]);
        expect(marked).toEqual(NEXT_BY_STORYLINE.map(([id, , , firstJobAt]) => [id, firstJobAt]));
        /* the endgame's go by their quests, not the story's number: the same, by what each text says first */
        const endgame = steps.slice(NEXT_BY_STORYLINE.length).map(s => [s.id, s.locationId]);
        expect(endgame).toEqual([
            ['step_clone', 'leene-square'],
            ['step_clone_collect', 'cronos-house'],
            ['step_death_peak_revive', 'keepers-dome-death-peak'],
            ['step_ozzies_fort', 'ozzies-fort'],
            ['step_fionas_forest', 'sunken-desert'],
            ['step_rainbow_shell', 'zenan-dorino-600'],
            ['step_sun_stone', 'sun-palace'],
            ['step_northern_ruins', 'choras-1000'],
            ['step_geno_dome', 'geno-dome'],
            ['step_black_omen', 'black-omen'],
            ['step_lavos', 'lavos'],
        ]);
    });

    it('CT-32: at 90 the bridge’s last fight is still ahead, and Next stays there until its script marks it won', () => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.mapId, 2, 0x87);
        const at = (storyline: number, won: boolean, battleActive = 0) => {
            psx.write(CT_RAM.storyline, 1, storyline);
            psx.write(FLAG_BYTES.bridgeWon, 1, won ? 0x04 : 0xfb);
            psx.write(CT_RAM.battleActive, 2, battleActive);
            return nextStep(psx);
        };
        expect(at(89, false)).toBe('step_zenan_bridge');
        /* the talk before the fight, the fight, and after it */
        expect(at(90, false)).toBe('step_zenan_bridge');
        expect(at(90, false, 1)).toBe('step_zenan_bridge');
        expect(at(90, true)).toBe('step_denadoro');
        expect(at(93, false)).toBe('step_denadoro');
    });

    it('CT-32: Next is the bridge once the Chef has given the food, and Jerky from a shop doesn’t count', () => {
        const psx = seedCtFieldConsole();
        psx.write(CT_RAM.inventoryIdsBase + 3, 1, 0xdb);
        psx.write(CT_RAM.inventoryQtysBase + 3, 1, 1);
        psx.write(CT_RAM.storyline, 1, 84);
        psx.write(FLAG_BYTES.chefsFood, 1, 0xef);
        expect(decodeAll(psx.memory).inventory).toContain('item_jerky');
        expect(nextStep(psx)).toBe('step_zenan_rations');
        psx.write(FLAG_BYTES.chefsFood, 1, 0x10);
        expect(nextStep(psx)).toBe('step_zenan_bridge');
    });

    it('CT-32: the Clone is won at the tent, and collected in Crono’s Room', () => {
        const psx = seedCtFieldConsole();
        for (const [, ramVa] of QUEST_BITS) psx.write(ramVa, 1, 0);
        psx.write(CT_RAM.storyline, 1, 213);
        psx.write(FLAG_BYTES.cloneWon, 1, 0xfe);
        expect(nextStep(psx)).toBe('step_clone');
        psx.write(FLAG_BYTES.cloneWon, 1, 0x01);
        expect(nextStep(psx)).toBe('step_clone_collect');
        /* the room clears the mark as it hands the Clone over */
        psx.write(FLAG_BYTES.cloneWon, 1, 0);
        psx.write(CT_RAM.inventoryIdsBase + 3, 1, 0xe2);
        psx.write(CT_RAM.inventoryQtysBase + 3, 1, 1);
        expect(nextStep(psx)).toBe('step_death_peak_revive');
        /* and both are behind the player once the quest is done, with nothing in the bag */
        psx.write(CT_RAM.inventoryQtysBase + 3, 1, 0);
        psx.write(CT_RAM.questCronoRevivalAddr, 1, 0x40);
        expect(nextStep(psx)).toBe('step_ozzies_fort');
    });

    it('CT-23: a key item the story used up still counts as found, and only then', () => {
        const psx = seedCtFieldConsole();
        const items = (rawIds: readonly number[]) => {
            for (let s = 0; s < 8; s++) {
                psx.write(CT_RAM.inventoryIdsBase + s, 1, rawIds[s] ?? 0);
                psx.write(CT_RAM.inventoryQtysBase + s, 1, rawIds[s] === undefined ? 0 : 1);
            }
            const state = decodeAll(psx.memory);
            const found = (state.inventory ?? []).filter(i => i.startsWith('item_'));
            expect(state.counters?.['keyItemsHeld']).toBe(found.length);
            return found;
        };
        const seedless = CT_RAM.charStatsBase;
        psx.write(seedless + CT_CHAR_OFF.weaponId, 1, 0);
        psx.write(seedless + 4 * CT_RAM.charStatsStride + CT_CHAR_OFF.weaponId, 1, 0);
        for (const q of CT_ENDGAME_QUESTS) psx.write(q.ramVa, 1, 0);
        psx.write(CT_RAM.storyline, 1, 0x10);
        expect(items([])).toEqual([]);
        expect(items([0xd5])).toEqual(['item_seed', 'item_bike_key']);
        expect(items([0xdf])).toEqual(['item_sun_stone']);
        const sword = ['item_bent_sword', 'item_bent_hilt', 'item_dreamstone', 'item_masamune'];
        expect(items([0x52])).toEqual(sword);
        expect(items([0x42])).toEqual([...sword, 'item_masamune_2']);
        psx.write(CT_RAM.questCronoRevivalAddr, 1, 0x40);
        expect(items([])).toEqual(['item_c_trigger', 'item_clone']);
        psx.write(CT_RAM.questCronoRevivalAddr, 1, 0);
        /* the bit each one's room sets as it changes hands, whatever its quest reads */
        for (const [id, ramVa, mask] of [
            ['item_tomas_pop', 0x800101a0, 0x02],
            ['item_moon_stone', 0x8001013a, 0x02],
            ['item_jerky', 0x800101d2, 0x04],
            ['item_tools', 0x8001019e, 0x80],
        ] as const) {
            psx.write(ramVa, 1, 0xff & ~mask);
            expect(items([]), `${id} by another bit`).not.toContain(id);
            psx.write(ramVa, 1, mask);
            expect(items([]), id).toEqual([id]);
            psx.write(ramVa, 1, 0);
        }
        /* the Ruby Knife goes in the Ocean Palace */
        psx.write(CT_RAM.storyline, 1, 0xce);
        expect(items([])).toEqual([]);
        psx.write(CT_RAM.storyline, 1, 0xcf);
        expect(items([])).toEqual(['item_ruby_knife']);
    });

    it('aborts the sample when any one read fails', () => {
        for (const overlay of [CT_OVERLAY.OVERWORLD_KAZ, null]) {
            const psx = seedCtFieldConsole();
            if (overlay !== null) {
                psx.writeU32(CT_RAM.overlayId, overlay);
                psx.write(CT_RAM.mapId, 2, 0x1f0);
            }
            const reads: bigint[] = [];
            const watched = { ...psx.memory, read: (a: bigint, n: number) => (reads.push(a), psx.memory.read(a, n)) };
            expect(readCtRaw(watched)).not.toBeNull();
            expect(reads.length).toBeGreaterThan(3);
            const passes = [...new Set(reads)].filter(bad => {
                const memory = { ...psx.memory, read: (a: bigint, n: number) => (a === bad ? null : psx.memory.read(a, n)) };
                return readCtRaw(memory) !== null;
            });
            expect(passes).toEqual([]);
        }
    });

    const snapshotsDir = process.env.CT_SNAPSHOTS;
    it.runIf(Boolean(snapshotsDir))(
        'decodes real BizHawk 2.10 New Game snapshots across boot, Pendulum Title, 1000 A.D. Overworld, Crono Bedroom/House 1F, and screen-verified Party & ITEM Menus',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(CT_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
                const state = decodeAll(psx.memory);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };

            const frames = fs
                .readdirSync(snapshotsDir ?? '')
                .filter(f => fs.existsSync(path.join(snapshotsDir ?? '', f, 'ram.bin')))
                .sort();
            expect(frames.length).toBeGreaterThanOrEqual(15);
            for (const f of frames) {
                /* a New Game: no Tech learned, no Epoch */
                const early = loadFrame(f);
                expect(early.counters?.['techsLearned'] ?? 0, f).toBe(0);
                expect(early.flags['epochUnlocked'] ?? false, f).toBe(false);
                loadFrame(f);
            }

            /* 1. SCPH-5501 BIOS & SLUS_013.63 pre-overlay boot -> loading */
            expect(loadFrame('000031')).toMatchObject({ phase: 'loading', locationId: 'menus', flags: {} });
            expect(loadFrame('000121')).toMatchObject({ phase: 'loading', locationId: 'menus', flags: {} });
            expect(loadFrame('000500')).toMatchObject({ phase: 'loading', locationId: 'menus', flags: {} });

            /* 2. Opening FMV (MOVIE.BIN), Pendulum Title (MINIGAME.BIN), File Select (MC_READ.BIN), Name Entry (MENU.BIN mapId=0) -> title */
            expect(loadFrame('002001')).toMatchObject({ phase: 'title', locationId: 'menus', flags: {} });
            expect(loadFrame('002121')).toMatchObject({ phase: 'title', locationId: 'menus', flags: {} });
            expect(loadFrame('002400')).toMatchObject({ phase: 'title', locationId: 'menus', flags: {} });
            expect(loadFrame('003200')).toMatchObject({ phase: 'title', locationId: 'menus', flags: {} });
            expect(loadFrame('004311')).toMatchObject({ phase: 'title', locationId: 'menus', flags: {} });

            /* 3. 1000 A.D. Overworld (KAZ.BIN, mapId 0x1F0) */
            const ow = loadFrame('005900');
            expect(ow).toMatchObject({
                phase: 'in_stage',
                locationId: '1000-ad',
                flags: { onOverworld: true, gameOver: false },
                counters: { hp: 70, maxHp: 70, gold: 400, recruitedCount: 1 },
            });
            /* the opening flight over the town: nobody walks the Overworld yet */
            expect(ow.position).toBeNull();
            expect(ow.inventory).toContain('char_crono');

            /* the first room is named while the Overworld's program is still in, then read in */
            for (const frame of ['006501', '006621'])
                expect(loadFrame(frame), frame).toMatchObject({ phase: 'loading', locationId: 'menus' });

            /* 4. Crono's Bedroom (KOK.BIN, mapId 0x002): walking to the stairs */
            /* Positions are checked by the walk's direction, never by numbers from the run:
               the recipe walks West, then South, then East */
            const atStairs = loadFrame('011120');
            expect(atStairs).toMatchObject({
                phase: 'in_stage',
                locationId: 'cronos-house',
                position: { y: 0, headingDeg: 180, roomId: 2 },
                counters: { hp: 70, maxHp: 70, level: 1, gold: 400, chestsOpened: 0 },
            });
            const walkWest = loadFrame('011189').position;
            const walkSouth = loadFrame('011220').position;
            const walkEast = loadFrame('011310').position;
            if (!atStairs.position || !walkWest || !walkSouth || !walkEast) {
                throw new Error('expected positions along the bedroom walk');
            }
            expect(walkWest).toMatchObject({ headingDeg: 270, roomId: 2, z: atStairs.position.z });
            expect(walkWest.x).toBeLessThan(atStairs.position.x);
            expect(walkSouth).toMatchObject({ headingDeg: 180, roomId: 2 });
            expect(walkSouth.z).toBeLessThan(walkWest.z);
            expect(walkEast).toMatchObject({ headingDeg: 90, roomId: 2 });
            expect(walkEast.x).toBeGreaterThan(walkSouth.x);

            /* 5. Crono's House 1F (KOK.BIN, mapId 0x001) with Mom & Cat actor dots */
            const house1F = loadFrame('012450');
            expect(house1F).toMatchObject({
                phase: 'in_stage',
                locationId: 'cronos-house',
                position: { y: 0, headingDeg: 90, roomId: 1 },
                counters: { hp: 70, maxHp: 70, gold: 400, silverPoints: 0, chestsOpened: 0 },
            });
            expect((house1F.npcs ?? []).length).toBeGreaterThanOrEqual(1);
            expect(house1F.counters?.playtimeMs).toBeGreaterThan(90_000);

            /* 6. Screen-verified Party Menu (`013350/screen.png`: Crono LV 1, HP 55/70, MP 8/8, SPD 13, MGC 5, STAM 8, M DEF 2, TIME 00:02, 7777G) & ITEM Menu (`013800/screen.png`: Pendant, C. Trigger, Gold Rock) */
            const pokedField = loadFrame('012560');
            expect(pokedField).toMatchObject({
                phase: 'in_stage',
                locationId: 'cronos-house',
                counters: {
                    hp: 55,
                    maxHp: 70,
                    mp: 8,
                    maxMp: 8,
                    gold: 7777,
                    keyItemsHeld: 2,
                    rocksHeld: 1,
                },
            });

            const pausedPartyMenu = loadFrame('013350');
            expect(pausedPartyMenu).toMatchObject({
                phase: 'paused',
                locationId: 'cronos-house',
                /* The menu overlay reads no field objects: no position from the spawn tile */
                position: null,
                counters: {
                    level: 1,
                    hp: 55,
                    maxHp: 70,
                    mp: 8,
                    maxMp: 8,
                    spd: 13,
                    mag: 5,
                    sta: 8,
                    mdef: 2,
                    gold: 7777,
                },
            });
            expect(Math.floor((pausedPartyMenu.counters?.playtimeMs ?? 0) / 60_000)).toBe(2);

            const pausedItemMenu = loadFrame('013800');
            expect(pausedItemMenu).toMatchObject({
                phase: 'paused',
                locationId: 'cronos-house',
                counters: {
                    hp: 55,
                    maxHp: 70,
                    gold: 7777,
                    keyItemsHeld: 2,
                    rocksHeld: 1,
                },
            });
            expect(pausedItemMenu.inventory).toEqual(
                expect.arrayContaining([
                    'char_crono',
                    'item_pendant',
                    'item_c_trigger',
                    'rock_gold',
                ]),
            );
        },
        30_000,
    );
});
