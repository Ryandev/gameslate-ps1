import { consolePsx } from '../fake-psx.js';
import {
    FFT_ADDR_BATTLE_INIT_STEP,
    FFT_ADDR_BATTLE_MAP_ID,
    FFT_ADDR_BATTLE_STATE,
    FFT_ADDR_BATTLE_UNITS,
    FFT_ADDR_DEPLOY_SQUAD_COUNT,
    FFT_ADDR_EXE_BASE,
    FFT_ADDR_GIL,
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_OVERLAY_MAIN,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_PLAYTIME_FRAMES,
    FFT_ADDR_STORY_PROGRESS,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TILES,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_ADDR_WORLD_LOCATION,
    FFT_BATTLE_UNIT,
    FFT_BATTLE_UNIT_STRIDE,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_PARTY_UNIT,
    FFT_TILE_BYTES,
    FFT_TILES_A_LEVEL,
    FFT_US_BUILD,
} from './addresses.js';

/* A battle in Chapter 3 at Orbonne Monastery: Ramza, Agrias as a guest and an enemy Knight, with the campaign's values set (the decoder tests and the manual's share it) */
export function seedFftBattleConsole() {
    const psx = consolePsx(FFT_US_BUILD);
    psx.writeU32(FFT_ADDR_EXE_BASE, FFT_EXE_MAGIC_0);
    psx.writeU32(FFT_ADDR_EXE_BASE + 4, FFT_EXE_MAGIC_1);
    psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_BATTLE_MAGIC);
    psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 13);
    psx.writeU32(FFT_ADDR_BATTLE_STATE, 4);
    psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 56); // Orbonne Monastery (10x14)
    psx.write(FFT_ADDR_TERRAIN_WIDTH, 1, 10);
    psx.write(FFT_ADDR_TERRAIN_WIDTH + 4, 1, 14);
    /* Ramza's tile (4, 3) has its middle at 5.5, with a bridge at 12 over it; Agrias is on the upper level of (5, 4), at 9 */
    const tileAt = (level: number, x: number, y: number) => FFT_ADDR_TILES + (level * FFT_TILES_A_LEVEL + y * 10 + x) * FFT_TILE_BYTES;
    psx.write(tileAt(0, 4, 3) + 2, 1, 4);
    psx.write(tileAt(0, 4, 3) + 3, 1, 3 | (2 << 5));
    psx.write(tileAt(1, 4, 3) + 2, 1, 12);
    psx.write(tileAt(0, 5, 4) + 2, 1, 1);
    psx.write(tileAt(1, 5, 4) + 2, 1, 9);
    psx.writeU32(FFT_ADDR_DEPLOY_SQUAD_COUNT, 5);
    psx.writeU32(FFT_ADDR_WORLD_LOCATION, 18); // Orbonne Monastery
    psx.writeU32(FFT_ADDR_STORY_PROGRESS, 37); // Chapter 3
    psx.writeU32(FFT_ADDR_GIL, 18500);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 4, 45);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 8, 12);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 12, 5);

    /* Treasures: Germonik Scriptures (t=31 -> byte 4 bit 0), Aries (t=34 -> byte 4 bit 3), Scorpio (t=41 -> byte 5 bit 2) */
    psx.write(FFT_ADDR_TREASURE_BITS + 4, 1, (1 << 0) | (1 << 3));
    psx.write(FFT_ADDR_TREASURE_BITS + 5, 1, 1 << 2);
    psx.write(FFT_ADDR_UNEXPLORED_LANDS, 2, 0x001f); // 5 lands

    /* Inventory: Excalibur (35) in bag, Materia Blade (32) equipped on Ramza */
    psx.write(FFT_ADDR_ITEM_QUANTITIES + 35, 1, 1);

    /* Ramza persistent slot 0 */
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.spriteSet, 1, 2); // Ch2-3 Ramza
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.partyId, 1, 0);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.jobId, 1, 2);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.equipment + 3, 1, 32); // Materia Blade
    /* The record before the battle differs from the battle unit, so a test tells which was read */
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.level, 1, 27);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.exp, 1, 12);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.brave, 1, 60);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.faith, 1, 55);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.unlockedJobs, 1, 0xfc); // 6 jobs

    /* Battle unit slot 16: Ramza at (4, 3) facing North (2 -> 0 deg) */
    const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
    psx.write(ramzaBase + FFT_BATTLE_UNIT.identity, 1, 2);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.activeId, 1, 16);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.jobId, 1, 2);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x08); // Blue + player-controlled
    psx.write(ramzaBase + FFT_BATTLE_UNIT.level, 1, 28);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.exp, 1, 64);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.brave, 1, 82);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.faith, 1, 70);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.hp, 2, 42);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.maxHp, 2, 210);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.mp, 2, 38);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.maxMp, 2, 55);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.pa, 1, 11);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.ma, 1, 9);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.speed, 1, 8);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.ct, 1, 80);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.gridX, 1, 4);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.gridY, 1, 3);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.posFlags, 1, 2); // North -> 0 deg
    psx.write(ramzaBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.existence, 1, 1);

    /* Battle unit slot 0: Guest Agrias at (5, 4) facing East (3 -> 90 deg) */
    const agriasBase = FFT_ADDR_BATTLE_UNITS;
    psx.write(agriasBase + FFT_BATTLE_UNIT.identity, 1, 30);
    psx.write(agriasBase + FFT_BATTLE_UNIT.activeId, 1, 0);
    psx.write(agriasBase + FFT_BATTLE_UNIT.jobId, 1, 30); // Holy Knight
    psx.write(agriasBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x00); // Blue AI Guest
    psx.write(agriasBase + FFT_BATTLE_UNIT.level, 1, 14);
    psx.write(agriasBase + FFT_BATTLE_UNIT.exp, 1, 19);
    psx.write(agriasBase + FFT_BATTLE_UNIT.brave, 1, 71);
    psx.write(agriasBase + FFT_BATTLE_UNIT.faith, 1, 63);
    psx.write(agriasBase + FFT_BATTLE_UNIT.hp, 2, 195);
    psx.write(agriasBase + FFT_BATTLE_UNIT.maxHp, 2, 195);
    psx.write(agriasBase + FFT_BATTLE_UNIT.gridX, 1, 5);
    psx.write(agriasBase + FFT_BATTLE_UNIT.gridY, 1, 4);
    psx.write(agriasBase + FFT_BATTLE_UNIT.posFlags, 1, 0x80 | 3); // East -> 90 deg, on the upper level
    psx.write(agriasBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(agriasBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(agriasBase + FFT_BATTLE_UNIT.existence, 1, 1);

    /* Battle unit slot 1: Enemy Knight at (4, 9) facing South (0 -> 180 deg) */
    const foeBase = FFT_ADDR_BATTLE_UNITS + FFT_BATTLE_UNIT_STRIDE;
    psx.write(foeBase + FFT_BATTLE_UNIT.identity, 1, 0x80);
    psx.write(foeBase + FFT_BATTLE_UNIT.activeId, 1, 1);
    psx.write(foeBase + FFT_BATTLE_UNIT.jobId, 1, 76); // Knight
    psx.write(foeBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x10); // Red Enemy
    psx.write(foeBase + FFT_BATTLE_UNIT.hp, 2, 134);
    psx.write(foeBase + FFT_BATTLE_UNIT.maxHp, 2, 160);
    psx.write(foeBase + FFT_BATTLE_UNIT.gridX, 1, 4);
    psx.write(foeBase + FFT_BATTLE_UNIT.gridY, 1, 9);
    psx.write(foeBase + FFT_BATTLE_UNIT.posFlags, 1, 0); // South -> 180 deg
    psx.write(foeBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(foeBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(foeBase + FFT_BATTLE_UNIT.existence, 1, 1);

    return psx;
}
