import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import {
    LOM_ADDR_ABILITY_BITS,
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_ENCYCLOPEDIA_BITS,
    LOM_ADDR_EVENT_WORDS,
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
    LOM_ADDR_SECONDARY_OVERLAY,
    LOM_ADDR_TECHNIQUE_BITS,
    LOM_ADDR_WMAP_CURSOR_COL,
    LOM_ADDR_WMAP_CURSOR_ROW,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_LAND_STRIDE,
    LOM_OVERLAY_CHECKPS,
    LOM_OVERLAY_CLOAD,
    LOM_OVERLAY_FIELD,
    LOM_OVERLAY_GNAME,
    LOM_OVERLAY_MOVIE,
    LOM_OVERLAY_TITLE,
    LOM_OVERLAY_WMAP,
    LOM_OVERLAY_WSEL,
    LOM_US_BUILD,
} from './addresses.js';
import { lomPack } from './pack.js';
import { lomSource, lomState, readLomRaw } from './source.js';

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

function mustState(psx: FakePsx, asOf: number) {
    const raw = readLomRaw(psx.memory);
    if (!raw) throw new Error('expected readLomRaw sample');
    const state = lomState(raw, asOf);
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
        /* Off the field (WMAP.BIN), live current HP is omitted rather than fabricated from maxHp */
        expect(wmapState?.locationId).toBe('world-map');
        expect(wmapState?.position).toEqual({ x: 350, y: 0, z: 350, headingDeg: 0 });
        expect(wmapState?.counters?.hp).toBeUndefined();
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
    });

    it('covers GNAME, pre-game vs NG+ WSEL, pre-field POST.STR/END cutscenes, GOVER, field transitions/prompts, and sanity bounds', () => {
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

        /* Sanity bounds reject out-of-range Lucre (> 10,000,000) or live HP > maxHp, and dead memory returns null */
        psx.writeU32(LOM_ADDR_LUCRE, 99_999_999);
        const rawBadLucre = readLomRaw(psx.memory);
        expect(rawBadLucre).not.toBeNull();
        expect(lomState(rawBadLucre!, 110)).toBeNull();
        psx.writeU32(LOM_ADDR_LUCRE, 2450);

        psx.write(LOM_ADDR_HERO_RECORD + 0x24, 2, 2500);
        psx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + 0x00, 2500);
        const rawBadHp = readLomRaw(psx.memory);
        expect(lomState(rawBadHp!, 120)).toBeNull();

        expect(lomSource.createSession({ ...psx.memory, read: () => null })?.poll()).toBeNull();
    });
});
