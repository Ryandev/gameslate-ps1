import fs from 'node:fs';
import path from 'node:path';
import { evaluate } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { createPsxCpu } from '../psx-cpu.js';
import {
    LOM_ADDR_ABILITY_BITS,
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_ENCYCLOPEDIA_BITS,
    LOM_ADDR_EVENT_WORDS,
    LOM_ADDR_FIELD_ACTOR_HEAP,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_ENTRY_SCENE,
    LOM_ADDR_FIELD_GOVER_COUNTDOWN,
    LOM_ADDR_FIELD_MODAL_STATE,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_FIELD_RUNTIME_FLAGS,
    LOM_ADDR_FIELD_SCENE_PENDING,
    LOM_ADDR_FIELD_TEXT_SESSION,
    LOM_ADDR_FIELD_TITLE_PROMPT,
    LOM_ADDR_FIELD_TRANSITION,
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_LANDS,
    LOM_ADDR_LUCRE,
    LOM_ADDR_PARTY_STRIDE,
    LOM_ADDR_PLAY_TIME,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_ADDR_SAVED_OPTIONS,
    LOM_ADDR_SECONDARY_OVERLAY,
    LOM_ADDR_TECHNIQUE_BITS,
    LOM_ADDR_WMAP_CURSOR_COL,
    LOM_ADDR_WMAP_CURSOR_ROW,
    LOM_ADDR_WMAP_VIEW,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_HEAP_ACTIVE,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_LAND_STRIDE,
    LOM_OVERLAY_CHECKPS,
    LOM_OVERLAY_CLOAD,
    LOM_OVERLAY_FIELD,
    LOM_OVERLAY_GNAME,
    LOM_OVERLAY_GOVER,
    LOM_OVERLAY_MENU,
    LOM_OVERLAY_MOVIE,
    LOM_OVERLAY_TITLE,
    LOM_OVERLAY_WMAP,
    LOM_OVERLAY_WSEL,
    LOM_CHARACTER,
    LOM_US_BUILD,
} from './addresses.js';
import { LOM_ARTIFACTS, LOM_MANA_SPIRITS, lomSpiritItemId } from './items.js';
import { lomPack } from './pack.js';
import { readReadme, caveatAbout, untrackedGroupsIn } from '../readme-sections.js';
import { LOM_ALL_GROUPS, LOM_EVIDENCE_GROUPS, LOM_TRACKED, type LomEvidenceGroup } from './evidence.js';
import { lomSession, lomSource, lomState, readLomRaw } from './source.js';

type FakePsx = ReturnType<typeof consolePsx>;

function writeAscii(psx: FakePsx, address: number, text: string): void {
    for (let i = 0; i < text.length; i++) {
        psx.write(address + i, 1, text.charCodeAt(i));
    }
    psx.write(address + text.length, 1, 0);
}

function seedReadyHero(psx: FakePsx): void {
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_A, 11);
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_B, 19);
    psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 0xff);
    psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
    psx.write(LOM_ADDR_GAME_STATE, 4, 0);
    psx.write(LOM_ADDR_CURRENT_LAND, 2, 0); // Home
    psx.writeU32(LOM_ADDR_FIELD_ENTRY_SCENE, 18); // MHM_RM00
    psx.writeU32(LOM_ADDR_LUCRE, 2450);
    psx.write(LOM_ADDR_PLAY_TIME, 4, 60 * 120); // 120s

    /* Hero in characters[0] */
    writeAscii(psx, LOM_ADDR_HERO_RECORD, 'Shiloh');
    psx.writeU32(LOM_ADDR_HERO_RECORD + 0x20, 12 | (4800 << 8)); // Lv 12, EXP 4800
    psx.write(LOM_ADDR_HERO_RECORD + 0x24, 2, 185); // Saved Max HP
    psx.write(LOM_ADDR_HERO_RECORD + 0x26, 2, 44); // Weapon Power
    writeAscii(psx, LOM_ADDR_HERO_RECORD + 0x50, 'LorimarBlade');
    for (let i = 0; i < 8; i++) {
        psx.write(LOM_ADDR_HERO_RECORD + 0x30 + i * 2, 2, (15 + i) << 9);
    }

    /* Live Hero actor in FIELD.BIN slot 0 */
    psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.X, 4, 200 * 256);
    psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.Y, 4, -40 * 256);
    psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.Z, 4, 300 * 256);
    psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.DIRECTION, 1, 192); // North (0 deg)
    psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.PRESENCE, 1, 0x00); // visible
    psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.MAXIMUM_HP, 185);
    psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.CURRENT_HP, 140);
    psx.write(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.TECHNIQUE_GAUGE, 2, 255);

    /* Mark slots 1..12 unused by default */
    for (let slot = 1; slot < 13; slot++) {
        psx.write(
            LOM_ADDR_FIELD_ACTORS + slot * LOM_FIELD_ACTOR_STRIDE + LOM_FIELD_ACTOR.PRESENCE,
            1,
            0xff,
        );
    }
}

/* Decodes with every evidence group on, so a test of a read can fail while the shipped set is empty */
function mustState(
    psx: FakePsx,
    asOf: number,
    tracked: ReadonlySet<LomEvidenceGroup> = LOM_ALL_GROUPS,
) {
    const raw = readLomRaw(psx.memory);
    if (!raw) throw new Error('expected readLomRaw sample');
    const state = lomState(raw, asOf, tracked);
    if (!state) throw new Error('expected lomState');
    return state;
}

describe('Legend of Mana RAM reader & phase gating', () => {
    it('gates BIOS boot, CHECKPS splash, Title Screen, OPEN.STR attract FMV, and CLOAD browser', () => {
        const psx = consolePsx(LOM_US_BUILD);
        expect(mustState(psx, 100).phase).toBe('loading');

        seedReadyHero(psx);
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_CHECKPS);
        expect(mustState(psx, 100)).toMatchObject({
            phase: 'loading',
            locationId: 'menus',
            counters: {},
        });

        /* OPEN.STR title-idle attract FMV (`g_game_state == 8`) */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_TITLE);
        psx.write(LOM_ADDR_GAME_STATE, 4, 8);
        expect(mustState(psx, 100)).toMatchObject({
            phase: 'title',
            locationId: 'menus',
            counters: {},
        });

        /* CLOAD memory card browser from Title before FIELD.BIN loads */
        psx.write(LOM_ADDR_GAME_STATE, 4, 7);
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_CLOAD);
        expect(mustState(psx, 100)).toMatchObject({
            phase: 'title',
            locationId: 'menus',
        });
    });

    it('preserves real gameplay in gameState == 9 (Home opening) and gameState == 7 (post-Continue FIELD.BIN)', () => {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);

        psx.write(LOM_ADDR_GAME_STATE, 4, 9);
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_MOVIE);
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
        const opening = mustState(psx, 200);
        expect(opening.phase).toBe('in_stage');
        expect(opening.locationId).toBe('home');
        expect(opening.position).toEqual({
            x: 200,
            y: 40,
            z: 300,
            headingDeg: 0,
            roomId: 18,
        });
        expect(opening.counters?.hp).toBe(140);
        expect(opening.counters?.maxHp).toBe(185);
        expect(opening.counters?.stGauge).toBe(100);

        /* Post-Continue load into FIELD.BIN (`gameState` stays 7 until first exit to World Map!) */
        psx.write(LOM_ADDR_GAME_STATE, 4, 7);
        psx.write(LOM_ADDR_CURRENT_LAND, 2, 1); // Domina
        psx.writeU32(LOM_ADDR_FIELD_ENTRY_SCENE, 36);
        const loaded = mustState(psx, 300);
        expect(loaded.phase).toBe('in_stage');
        expect(loaded.locationId).toBe('domina');
        expect(loaded.position?.roomId).toBe(36);

        /* Orchard scenes (22, 707, 776) resolve to 'orchard' even when currentLand == 0 */
        psx.write(LOM_ADDR_CURRENT_LAND, 2, 0);
        psx.writeU32(LOM_ADDR_FIELD_ENTRY_SCENE, 707);
        expect(mustState(psx, 350).locationId).toBe('orchard');
    });

    it('tracks World Map cursor, 26 Artifacts (incl. Lucemia slot 33), 68 Events, companions, and combat monsters', () => {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);

        /* Artifacts: Mailbox placed (0x03), Colorblocks in bag (0x01), Lucemia cleared in slot 33 (0x07) */
        psx.write(LOM_ADDR_LANDS + 0 * LOM_LAND_STRIDE, 1, 0x03);
        psx.write(LOM_ADDR_LANDS + 1 * LOM_LAND_STRIDE, 1, 0x01);
        psx.write(LOM_ADDR_LANDS + 33 * LOM_LAND_STRIDE, 1, 0x07);

        /* Events: Event 0 completed (0xF), Event 1 active (0x3), Event 2 missed (0x8) */
        psx.writeU32(LOM_ADDR_EVENT_WORDS, 0x0000083f);

        /* Learned 3 techniques, 2 abilities, and 1 Cactus Diary (bit 200 -> word 6 bit 8) */
        psx.writeU32(LOM_ADDR_TECHNIQUE_BITS, 0b1011);
        psx.writeU32(LOM_ADDR_ABILITY_BITS, 0b0110);
        psx.writeU32(LOM_ADDR_ENCYCLOPEDIA_BITS + 6 * 4, 1 << 8);

        /* Partner Elazul in characters[1] & Pet Rabite in characters[2] */
        const guestBase = LOM_ADDR_HERO_RECORD + LOM_ADDR_PARTY_STRIDE;
        writeAscii(psx, guestBase, 'Elazul');
        psx.writeU32(guestBase + 0x20, 14);
        psx.write(guestBase + 0x24, 2, 210);

        const petBase = LOM_ADDR_HERO_RECORD + 2 * LOM_ADDR_PARTY_STRIDE;
        writeAscii(psx, petBase, 'Rabite');
        psx.writeU32(petBase + 0x20, 9);
        psx.write(petBase + 0x24, 2, 130);

        /* World Map mode (`WMAP.BIN` overlay 15) */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WMAP);
        psx.write(LOM_ADDR_WMAP_CURSOR_COL, 4, 3);
        psx.write(LOM_ADDR_WMAP_CURSOR_ROW, 4, 2);
        const wmapState = mustState(psx, 400);
        /* Off the field (WMAP.BIN), live current HP & ST gauge are omitted rather than fabricated */
        expect(wmapState?.locationId).toBe('world-map');
        expect(wmapState?.position).toEqual({ x: 350, y: 0, z: 350, headingDeg: 0 });
        expect(wmapState?.counters?.hp).toBeUndefined();
        expect(wmapState?.counters?.stGauge).toBeUndefined();
        expect(wmapState?.inventory).toEqual([
            'artifact_mailbox',
            'artifact_colorblocks',
            'artifact_brooch_of_love',
        ]);
        expect(wmapState?.counters).toMatchObject({
            maxHp: 185,
            landsPlaced: 2,
            artifactsObtained: 3,
            artifactsInBag: 1,
            eventsCompleted: 1,
            eventsActive: 1,
            eventsFailed: 1,
            cactusDiaries: 1,
            techniquesLearned: 3,
            abilitiesLearned: 2,
            guestMaxHp: 210,
            companionMaxHp: 130,
        });
        expect(wmapState?.flags.event_done_00).toBe(true);
        /* LOM-10: Lands Placed opens the Lands, ticked as many as it counts */
        const lands = lomPack.catalogue.collectibles.find(c => c.counter === 'landsPlaced')?.entries ?? [];
        expect(lands).toHaveLength(LOM_ARTIFACTS.length);
        expect(lands.filter(e => e.collectedBy && evaluate(e.collectedBy, wmapState) === 'met').map(e => e.name)).toEqual(['Home', 'Lucemia']);
        expect(wmapState?.flags.event_active_01).toBe(true);

        /* Switch back to FIELD.BIN in an active Boss Battle with a named monster in slot 3 */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
        psx.writeU32(LOM_ADDR_FIELD_RUNTIME_FLAGS, 0x00010000); // FIELD_STATE_BATTLE_ACTIVE
        const labelAddr = 0x80120000;
        writeAscii(psx, labelAddr, 'Mantis Ant');
        const a3 = LOM_ADDR_FIELD_ACTORS + 3 * LOM_FIELD_ACTOR_STRIDE;
        const s3 = LOM_ADDR_FIELD_OBJECT_STATES + 3 * LOM_FIELD_STATE_STRIDE;
        psx.write(a3 + LOM_FIELD_ACTOR.X, 4, 300 * 256);
        psx.write(a3 + LOM_FIELD_ACTOR.Z, 4, 250 * 256);
        psx.write(a3 + LOM_FIELD_ACTOR.DIRECTION, 1, 64); // South (180 deg)
        psx.write(a3 + LOM_FIELD_ACTOR.PRESENCE, 1, 0x00); // visible
        psx.writeU32(s3 + LOM_FIELD_STATE.MAXIMUM_HP, 650); // maxHp
        psx.writeU32(s3 + LOM_FIELD_STATE.CURRENT_HP, 420); // currentHp
        psx.writeU32(s3 + LOM_FIELD_STATE.HP_DISPLAY, 0x80000000); // boss bit 31
        psx.writeU32(s3 + LOM_FIELD_STATE.LABEL, labelAddr);

        const battleState = mustState(psx, 500);
        expect(battleState.flags.inBattle).toBe(true);

        /* Each read, the monster's label among them, failing alone aborts the sample */
        const reads = readsThatDontAbort(
            psx.memory,
            m => lomSession(m, LOM_ALL_GROUPS).poll(),
        );
        expect(reads.reads).toContain(labelAddr);
        expect(reads.survivors.map(a => a.toString(16))).toEqual([]);
        expect(battleState.enemies).toEqual([
            {
                id: 'actor-3',
                label: 'Mantis Ant',
                x: 300,
                y: 0,
                z: 250,
                headingDeg: 180,
                roomId: 18,
            },
        ]);
        expect(battleState.counters?.enemyHp).toBe(420);
        expect(battleState.counters?.enemyMaxHp).toBe(650);

        /* Shop / Forge modal pauses field exploration */
        psx.write(LOM_ADDR_FIELD_MODAL_STATE, 4, 2); // GOSUB (Forge)
        expect(mustState(psx, 600).phase).toBe('paused');

        /* Pack statusStrip and describeState render concise, accurate summaries */
        const strip = lomPack.ui?.statusStrip?.(battleState);
        expect(strip?.right).toBe('Battle');
        const facts = lomPack.describeState?.(wmapState) ?? [];
        expect(facts.join('\n')).toContain('Colorblocks (Domina)');

        /* Fail-loud check: empty counters must never invent Lands 0/26, Events 0/68, or ST 0% */
        const emptyStrip = lomPack.ui?.statusStrip?.({ ...battleState, flags: {}, counters: {} });
        expect(emptyStrip?.right).toBeUndefined();
        expect(emptyStrip?.detail).toBeUndefined();
        const emptyFacts = lomPack.describeState?.({ ...battleState, flags: {}, counters: {} }) ?? [];
        expect(emptyFacts).not.toEqual(
            expect.arrayContaining([expect.stringMatching(/0\/26|0\/68|ST 0%|Lucre 0/)]),
        );
    });

    it('covers GNAME, pre-game vs NG+ WSEL, pre-field POST.STR/END cutscenes, GOVER, field transitions/prompts, and a hacked save shown as held', () => {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);

        /* Pre-game GNAME (3) and pre-game WSEL (5 with startup saveTag 7) gate as title */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_GNAME);
        psx.write(LOM_ADDR_GAME_STATE, 4, 3);
        expect(mustState(psx, 10)).toMatchObject({ phase: 'title', locationId: 'menus' });

        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WSEL);
        psx.write(LOM_ADDR_GAME_STATE, 4, 5);
        psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 7);
        expect(mustState(psx, 20)).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 0xff);

        /* NG+ WSEL (`gameState == 13`, `WSEL.BIN` overlay 13) stays in-game on world-map */
        psx.write(LOM_ADDR_GAME_STATE, 4, 13);
        expect(mustState(psx, 30)).toMatchObject({
            phase: 'in_stage',
            locationId: 'world-map',
        });

        /* Pre-field POST.STR (`gameState == 9` before FIELD.BIN) and END FMVs (`10`) report cutscene */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_MOVIE);
        psx.write(LOM_ADDR_GAME_STATE, 4, 9);
        expect(mustState(psx, 40)).toMatchObject({
            phase: 'cutscene',
            locationId: 'cutscene',
        });

        psx.write(LOM_ADDR_GAME_STATE, 4, 10);
        expect(mustState(psx, 50)).toMatchObject({
            phase: 'cutscene',
            locationId: 'cutscene',
        });

        /* FIELD.BIN sub-phase table: GOVER -> cutscene+gameOver, titlePrompt/textSession -> paused, scenePending/transition -> loading */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
        psx.write(LOM_ADDR_GAME_STATE, 4, 0);

        psx.writeU32(LOM_ADDR_FIELD_GOVER_COUNTDOWN, 120);
        const gover = mustState(psx, 60);
        expect(gover.phase).toBe('cutscene');
        expect(gover.flags.gameOver).toBe(true);
        psx.writeU32(LOM_ADDR_FIELD_GOVER_COUNTDOWN, 0);

        psx.writeU32(LOM_ADDR_FIELD_TITLE_PROMPT, 1);
        expect(mustState(psx, 70).phase).toBe('paused');
        psx.writeU32(LOM_ADDR_FIELD_TITLE_PROMPT, 0);

        psx.writeU32(LOM_ADDR_FIELD_TEXT_SESSION, 0x80140000);
        expect(mustState(psx, 80).phase).toBe('paused');
        psx.writeU32(LOM_ADDR_FIELD_TEXT_SESSION, 0);

        psx.write(LOM_ADDR_FIELD_SCENE_PENDING, 1, 1);
        expect(mustState(psx, 90).phase).toBe('loading');
        psx.write(LOM_ADDR_FIELD_SCENE_PENDING, 1, 0);

        psx.writeU32(LOM_ADDR_FIELD_TRANSITION, 0x80000000);
        expect(mustState(psx, 100).phase).toBe('loading');
        psx.writeU32(LOM_ADDR_FIELD_TRANSITION, 0);

        /* A hacked save shows as the game holds it (fail-loud.md, "The game's own value", decided
         * 2026-12-17): Lucre past 10,000,000, level 0 and past 99, HP past 999 and over its maximum */
        psx.writeU32(LOM_ADDR_LUCRE, 99_999_999);
        psx.write(LOM_ADDR_HERO_RECORD + 0x24, 2, 2500);
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + 0x00, 2500);
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + 0x04, 3000);
        psx.write(LOM_ADDR_HERO_RECORD + 0x20, 1, 150);
        expect(mustState(psx, 110).counters).toMatchObject({
            lucre: 99_999_999,
            level: 150,
            maxHp: 2500,
            hp: 3000,
        });
        psx.write(LOM_ADDR_HERO_RECORD + 0x20, 1, 0);
        expect(mustState(psx, 120).counters).toMatchObject({ level: 0 });

        /* dead memory returns null */

        expect(lomSource.createSession({ ...psx.memory, read: () => null })?.poll()).toBeNull();
    });

    it('covers BizHawk hardware regressions: saveTag 7, wide-glyph GNAME, g_wmap_view, POST.STR/hidden hero, and MENU.BIN actor heap', () => {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);

        /* 1. g_save_compatibility_tag stays 7 (SAVE_TAG_STARTUP) throughout real New Games and saves */
        psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 7);
        /* 2. GNAME.BIN player-entered wide glyphs 0x80..0xDF ("YOU" = [0xB9, 0xAF, 0xB5, 0x00]) */
        psx.write(LOM_ADDR_HERO_RECORD + 0, 1, 0xb9);
        psx.write(LOM_ADDR_HERO_RECORD + 1, 1, 0xaf);
        psx.write(LOM_ADDR_HERO_RECORD + 2, 1, 0xb5);
        psx.write(LOM_ADDR_HERO_RECORD + 3, 1, 0x00);
        psx.writeU32(LOM_ADDR_FIELD_ACTOR_HEAP, LOM_FIELD_ACTOR_HEAP_ACTIVE);

        const activeNewGame = mustState(psx, 100);
        expect(activeNewGame.phase).toBe('in_stage');
        expect(activeNewGame.locationId).toBe('home');

        /* Pre-game WSEL.BIN (gameState == 5, GAME_CLEARED bit 0x04 unset) still gates as title; NG+ stays world-map */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WSEL);
        psx.write(LOM_ADDR_GAME_STATE, 4, 5);
        psx.writeU32(LOM_ADDR_SAVED_OPTIONS, 0);
        expect(mustState(psx, 110).phase).toBe('title');
        psx.writeU32(LOM_ADDR_SAVED_OPTIONS, 0x04);
        expect(mustState(psx, 115)).toMatchObject({ phase: 'in_stage', locationId: 'world-map' });
        psx.writeU32(LOM_ADDR_SAVED_OPTIONS, 0);

        /* 3. WMAP.BIN full 6x6 grid coordinates add g_wmap_view.{x,y} / 48 to g_wmap_cursor_{col,row} */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_WMAP);
        psx.write(LOM_ADDR_GAME_STATE, 4, 1);
        psx.write(LOM_ADDR_WMAP_VIEW + 0, 4, 96); // +2 cols
        psx.write(LOM_ADDR_WMAP_VIEW + 4, 4, 144); // +3 rows
        psx.write(LOM_ADDR_WMAP_CURSOR_COL, 4, 2); // -> col 4
        psx.write(LOM_ADDR_WMAP_CURSOR_ROW, 4, 1); // -> row 4
        const wmap = mustState(psx, 120);
        expect(wmap.locationId).toBe('world-map');
        expect(wmap.counters?.wmapCol).toBe(4);
        expect(wmap.counters?.wmapRow).toBe(4);

        /* 4. POST.STR pre-loads FIELD.BIN (4) + MOVIE.BIN (14) before actors initialize (maxHp == 0 -> cutscene) */
        psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_MOVIE);
        psx.write(LOM_ADDR_GAME_STATE, 4, 9);
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.MAXIMUM_HP, 0);
        expect(mustState(psx, 130)).toMatchObject({ phase: 'cutscene', locationId: 'cutscene' });

        /* Hidden prologue hero actor (presence == 0xFE in scene 857) omits position while reporting in_stage */
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.MAXIMUM_HP, 50);
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + LOM_FIELD_STATE.CURRENT_HP, 50);
        psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.PRESENCE, 1, 0xfe);
        const poem = mustState(psx, 140);
        expect(poem.phase).toBe('in_stage');
        expect(poem.position).toBeNull();
        psx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.PRESENCE, 1, 0x00);

        /* 5. Synchronous MENU.BIN (6) pauses while overwriting 0x80158000, and unpauses once 0x80401800 returns */
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_MENU);
        psx.writeU32(LOM_ADDR_FIELD_ACTOR_HEAP, 0x0529051d);
        expect(mustState(psx, 150).phase).toBe('paused');

        /* Actor CD stream starting with 6 or 10 while actor heap is active (0x80401800) must NOT false-trigger pause/GOVER */
        psx.writeU32(LOM_ADDR_FIELD_ACTOR_HEAP, LOM_FIELD_ACTOR_HEAP_ACTIVE);
        expect(mustState(psx, 160).phase).toBe('in_stage');
        psx.writeU32(LOM_ADDR_SECONDARY_OVERLAY, LOM_OVERLAY_GOVER);
        expect(mustState(psx, 170).flags.gameOver).toBe(false);
    });

    /* the Status screen's own figures (README, "EXP left to the next level") */
    it.each([
        [1, 0, 10, 10],
        [2, 10, 50, 50],
        [5, 300, 150, 170],
        [98, 190_000, 1100, 3890],
        [99, 200_000, 0, undefined],
        [0, 0, undefined, undefined],
        /* the next level is due: 0 would say there's none left */
        [5, 450, undefined, undefined],
        [5, 451, undefined, undefined],
    ])('LOM-11: at level %i with %i EXP, %s is left of a level of %s', (level, exp, expToNext, expStep) => {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);
        psx.writeU32(LOM_ADDR_HERO_RECORD + LOM_CHARACTER.PROGRESS, exp * 256 + level);
        const c = mustState(psx, 100).counters;
        expect([c?.level, c?.exp, c?.expToNext, c?.expStep]).toEqual([level, exp, expToNext, expStep]);
    });

    it('LOM-11: Items shows the EXP left beside the hero’s Level', () => {
        const vitals = lomPack.catalogue.inventoryLayouts.find(l => l.id === 'hero_vitals');
        expect(vitals?.kind === 'counters' && vitals.counters.slice(1, 3)).toEqual(['level', 'expToNext']);
        /* and the level bar's */
        expect(lomPack.catalogue.levelProgress).toEqual({ toNext: 'expToNext', step: 'expStep', level: 'level' });
    });

    const lomSnapshotsDir = process.env.LOM_SNAPSHOTS;
    it.runIf(Boolean(lomSnapshotsDir))('LOM-11: every level ends where the game’s own routine says', () => {
        /* `field_get_next_level_experience(party slot)`, FIELD.BIN */
        const routine = 0x800b607c;
        const psx = consolePsx(LOM_US_BUILD);
        psx.ram.set(fs.readFileSync(path.join(lomSnapshotsDir ?? '', '015850', 'ram.bin')));
        const cpu = createPsxCpu({ stackTop: 0x801ffff0, hooks: new Map() });
        for (let level = 1; level <= 99; level++) {
            psx.writeU32(LOM_ADDR_HERO_RECORD + LOM_CHARACTER.PROGRESS, 7 * 256 + level);
            cpu.u8.set(psx.ram);
            expect(mustState(psx, 100).counters?.expToNext, `level ${level}`).toBe(cpu.call(routine, [0]) - 7);
        }
    });

    it.runIf(Boolean(lomSnapshotsDir))(
        'verifies real BizHawk 2.9.1 snapshots across boot, GNAME, WSEL, WMAP, POST.STR, Home bedroom walk, and MENU.BIN pokes',
        () => {
            const snapState = (frame: string) => {
                const ram = new Uint8Array(
                    fs.readFileSync(path.join(lomSnapshotsDir ?? '', frame, 'ram.bin')),
                );
                const psx = consolePsx(LOM_US_BUILD);
                psx.ram.set(ram);
                return mustState(psx, Number(frame));
            };

            /* OPEN.STR, TITLE.BIN, GNAME.BIN ("YOU"), and pre-game WSEL.BIN gate cleanly */
            expect(snapState('002551').phase).toBe('loading');
            expect(snapState('003055').phase).toBe('title');
            expect(snapState('004067').phase).toBe('title');
            expect(snapState('004771').phase).toBe('title');

            /* WMAP.BIN Land Make: (3, 4) -> press Right -> (4, 4) */
            const wmap0 = snapState('006800');
            expect(wmap0.phase).toBe('in_stage');
            expect(wmap0.locationId).toBe('world-map');
            expect([wmap0.counters?.wmapCol, wmap0.counters?.wmapRow]).toEqual([3, 4]);

            const wmap1 = snapState('006980');
            expect([wmap1.counters?.wmapCol, wmap1.counters?.wmapRow]).toEqual([4, 4]);

            /* POST.STR FMV -> cutscene; Mana Tree prologue poem (scene 857, presence 0xFE) -> position: null */
            const postStr = snapState('008850');
            expect(postStr).toMatchObject({ phase: 'cutscene', locationId: 'cutscene' });
            expect(postStr.counters?.landsPlaced).toBe(1);
            expect(postStr.inventory).toContain('artifact_mailbox');

            const poem = snapState('011561');
            expect(poem.phase).toBe('in_stage');
            expect(poem.locationId).toBe('home');
            expect(poem.position).toBeNull();

            /* Home 2F bedroom (scene 19): unpoked standing -> walk South (-Z, 180 deg) -> walk East (+X, 90 deg) */
            const rug = snapState('015850');
            expect(rug.phase).toBe('in_stage');
            expect(rug.locationId).toBe('home');
            /* Checked by the walk's direction, never by positions from the run written here */
            expect(rug.position).toMatchObject({ y: 0, roomId: 19 });
            expect(rug.counters).toMatchObject({ hp: 50, maxHp: 50, level: 1, lucre: 0 });

            const south = snapState('015915');
            const east = snapState('015995');
            if (!rug.position || !south.position || !east.position) {
                throw new Error('expected positions along the bedroom walk');
            }
            expect(south.position).toMatchObject({ headingDeg: 180, roomId: 19, x: rug.position.x });
            expect(south.position.z).toBeLessThan(rug.position.z);
            expect(east.position).toMatchObject({ headingDeg: 90, roomId: 19, z: south.position.z });
            expect(east.position.x).toBeGreaterThan(south.position.x);

            /* Poked MENU.BIN Status page (016360): phase 'paused', 777 Lucre & 8 core stats = 5 */
            const menu = snapState('016360');
            expect(menu.phase).toBe('paused');
            expect(menu.locationId).toBe('home');
            expect(menu.counters).toMatchObject({
                hp: 37,
                maxHp: 50,
                level: 1,
                lucre: 777,
                power: 5,
                skill: 5,
                defense: 5,
                magic: 5,
                con: 5,
                spirit: 5,
                charm: 5,
                luck: 5,
            });
        },
    );
});

describe('Legend of Mana evidence groups (HONEST-01, HONEST-02)', () => {
    /* A battle on the field with something for every group: an Event done, a partner and a pet,
     * a boss in slot 3 */
    function seededBattle(): FakePsx {
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);
        psx.write(LOM_ADDR_LANDS, 1, 0x03);
        psx.writeU32(LOM_ADDR_EVENT_WORDS, 0x0000083f);
        writeAscii(psx, LOM_ADDR_HERO_RECORD + LOM_ADDR_PARTY_STRIDE, 'Elazul');
        psx.writeU32(LOM_ADDR_HERO_RECORD + LOM_ADDR_PARTY_STRIDE + 0x20, 14);
        psx.write(LOM_ADDR_HERO_RECORD + LOM_ADDR_PARTY_STRIDE + 0x24, 2, 210);
        writeAscii(psx, LOM_ADDR_HERO_RECORD + 2 * LOM_ADDR_PARTY_STRIDE, 'Rabite');
        psx.writeU32(LOM_ADDR_HERO_RECORD + 2 * LOM_ADDR_PARTY_STRIDE + 0x20, 9);
        psx.write(LOM_ADDR_HERO_RECORD + 2 * LOM_ADDR_PARTY_STRIDE + 0x24, 2, 130);
        psx.writeU32(LOM_ADDR_FIELD_RUNTIME_FLAGS, 0x00010000);
        const a3 = LOM_ADDR_FIELD_ACTORS + 3 * LOM_FIELD_ACTOR_STRIDE;
        const s3 = LOM_ADDR_FIELD_OBJECT_STATES + 3 * LOM_FIELD_STATE_STRIDE;
        psx.write(a3 + LOM_FIELD_ACTOR.PRESENCE, 1, 0x00);
        psx.writeU32(s3 + LOM_FIELD_STATE.MAXIMUM_HP, 650);
        psx.writeU32(s3 + LOM_FIELD_STATE.CURRENT_HP, 420);
        return psx;
    }

    const valuesOf = (state: ReturnType<typeof mustState>) => ({
        counters: Object.keys(state.counters ?? {}).sort(),
        flags: Object.keys(state.flags)
            .filter(f => !f.startsWith('event_'))
            .sort(),
        eventFlags: Object.keys(state.flags).some(f => f.startsWith('event_')),
        enemies: state.enemies !== undefined,
    });

    it('HONEST-02: ships the chests and no lead group on: the Events, the companions, the combat and the Cactus Diaries are left out, never false or 0', () => {
        expect([...LOM_TRACKED]).toEqual(['chests']);
        const shipped = mustState(seededBattle(), 1, LOM_TRACKED);
        for (const id of [
            'eventsCompleted',
            'eventsActive',
            'eventsFailed',
            'guestHp',
            'guestMaxHp',
            'companionMaxHp',
            'enemyHp',
            'enemiesInRoom',
            'cactusDiaries',
        ])
            expect(shipped.counters?.[id], id).toBeUndefined();
        for (const flag of ['event_done_00', 'event_active_01', 'hasGuest', 'hasCompanion', 'inBattle'])
            expect(shipped.flags[flag], flag).toBeUndefined();
        expect(shipped.enemies).toBeUndefined();
        /* what the runs showed stays */
        expect(shipped.counters).toMatchObject({ hp: 140, maxHp: 185, lucre: 2450, landsPlaced: 1 });
        expect(shipped.inventory).toEqual(['artifact_mailbox']);
    });

    it.each<[LomEvidenceGroup, { counters?: string[]; flags?: string[]; eventFlags?: boolean; enemies?: boolean }]>([
        ['events', { counters: ['eventsActive', 'eventsCompleted', 'eventsFailed'], eventFlags: true }],
        [
            'companions',
            {
                counters: ['companionLevel', 'companionMaxHp', 'guestLevel', 'guestMaxHp'],
                flags: ['hasCompanion', 'hasGuest'],
            },
        ],
        ['combat', { counters: ['enemiesInRoom', 'enemyHp', 'enemyMaxHp'], flags: ['inBattle'], enemies: true }],
        ['diaries', { counters: ['cactusDiaries'] }],
    ])('HONEST-02: %s alone adds only its own values', (group, added) => {
        const base = valuesOf(mustState(seededBattle(), 1, new Set()));
        const alone = valuesOf(mustState(seededBattle(), 1, new Set([group])));
        expect(alone.counters).toEqual([...base.counters, ...(added.counters ?? [])].sort());
        expect(alone.flags).toEqual([...base.flags, ...(added.flags ?? [])].sort());
        expect(alone.eventFlags).toBe(added.eventFlags ?? false);
        expect(alone.enemies).toBe(added.enemies ?? false);
    });

    it("HONEST-02: lists every untracked evidence group in the README's Untracked table", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        expect(untrackedGroupsIn(readme).sort()).toEqual(
            LOM_EVIDENCE_GROUPS.filter(g => !LOM_TRACKED.has(g)).sort(),
        );
    });

    it("HONEST-01: the README's Caveats mark Lands Placed past the first as untested", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        expect(caveatAbout(readme, 'Lands Placed')).toMatch(/\(untested\)/);
    });

    /* Shipped on, the decomp naming each read (a SavedGameLayout or FieldObjectState field and
     * the code that sets it), but no run's screen has shown one change */
    it.each(['techniquesLearned', 'abilitiesLearned', 'corralPets', 'ownedGolems', 'enemiesDefeated', 'stGauge'])(
        "HONEST-01: %s ships in the shipped state, with an (untested) Caveats line under its own label",
        id => {
            expect(mustState(seededBattle(), 1, LOM_TRACKED).counters?.[id], id).toBeTypeOf('number');
            const label = lomPack.catalogue.counters.find(c => c.id === id)?.label;
            if (label === undefined) throw new Error(`no counter ${id} in the catalogue`);
            const readme = readReadme(new URL('./README.md', import.meta.url));
            expect(caveatAbout(readme, label)).toMatch(/\(untested\)/);
        },
    );
});

describe('Legend of Mana pictures and names', () => {
    const items = lomPack.catalogue.items;
    const refEntries = (sectionId: string) =>
        lomPack.catalogue.reference?.find(s => s.id === sectionId)?.entries ?? [];

    it('PICS-02: each Mana Spirit the asset code pictures is an item with its picture, shown on its own Ref entry, and reads unknown', () => {
        const spirits = refEntries('mana_spirits');
        expect(spirits).toHaveLength(LOM_MANA_SPIRITS.length);
        for (const spirit of LOM_MANA_SPIRITS) {
            const item = items.find(i => i.icon === spirit.iconId);
            expect(item?.label, spirit.name).toBe(spirit.name);
            expect(spirits.find(e => e.item === item?.id)?.title).toBe(spirit.name);
        }
        const psx = consolePsx(LOM_US_BUILD);
        seedReadyHero(psx);
        expect(mustState(psx, 1, LOM_TRACKED).inventoryUnread).toEqual(
            LOM_MANA_SPIRITS.map(lomSpiritItemId),
        );
    });

    it('FACTS-04: an Artifact is named alone, one way, with its picture on its Ref entry and the Land it makes out of its name', () => {
        const lands = refEntries('fadiel_lands');
        for (const art of LOM_ARTIFACTS) {
            expect(items.find(i => i.id === art.id)?.label).toBe(art.label);
            const entry = lands.find(e => e.id === art.id);
            expect(entry?.title).toBe(art.label);
            expect(entry?.item).toBe(art.id);
            expect(entry?.uses?.join(' ')).toContain(art.landName);
        }
    });
});
