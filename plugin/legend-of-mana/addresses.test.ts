/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import {
    LOM_ADDR_ABILITY_BITS,
    LOM_ADDR_ARTIFACT_COUNT,
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_ENCYCLOPEDIA_BITS,
    LOM_ADDR_ENEMIES_DEFEATED,
    LOM_ADDR_EVENT_WORDS,
    LOM_ACTOR_HIDDEN,
    LOM_CONTACT_ANIMATION_HIDDEN,
    LOM_OBJECT_FROZEN,
    LOM_OBJECT_KNOCKED_OUT,
    LOM_ADDR_FIELD_ACTIVE_GROUP,
    LOM_ADDR_FIELD_BATTLE_ENTRY,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_ENTRY_SCENE,
    LOM_ADDR_FIELD_GOVER_COUNTDOWN,
    LOM_ADDR_FIELD_MODAL_STATE,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_FIELD_RUNTIME_CTX,
    LOM_ADDR_FIELD_BRIGHTNESS,
    LOM_ADDR_FIELD_SCENE_PENDING,
    LOM_ADDR_FIELD_TEXT_SESSION,
    LOM_ADDR_FIELD_TITLE_PROMPT,
    LOM_ADDR_FIELD_TRANSITION,
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_GOLEM_COUNT,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_JOINED_GOLEM,
    LOM_ADDR_JOINED_PET,
    LOM_ADDR_LANDS,
    LOM_ADDR_LUCRE,
    LOM_ADDR_MOVIE_END_STATE,
    LOM_ADDR_PARTY_STRIDE,
    LOM_ADDR_PETS,
    LOM_ADDR_PLACED_LAND_COUNT,
    LOM_ADDR_PLAY_TIME,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_ADDR_SAVED_GAME,
    LOM_ADDR_SAVED_LOCATION,
    LOM_ADDR_SAVED_OPTIONS,
    LOM_ADDR_SAVED_SCENE_ID,
    LOM_ADDR_SCENE_MAP_ID,
    LOM_ADDR_SCENE_OBJECT_IDX,
    LOM_ADDR_SCRIPT_WORDS,
    LOM_ADDR_SECONDARY_OVERLAY,
    LOM_ADDR_TECHNIQUE_BITS,
    LOM_ADDR_WEEKDAY,
    LOM_ADDR_WMAP_CURSOR_COL,
    LOM_ADDR_WMAP_CURSOR_ROW,
    LOM_ADDR_MAP_BOUNDS,
    LOM_ADDR_WMAP_SCROLL_MODE,
    LOM_ADDR_WMAP_SEQUENCES,
    LOM_ADDR_WMAP_VIEW,
    LOM_ADDR_WMAP_VIEW_MODE,
    LOM_ADDR_WORLD_PICK,
    LOM_CHARACTER,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_SLOTS,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_LAND_STRIDE,
    LOM_PARTY_SLOTS,
    LOM_PET_STRIDE,
    LOM_WMAP_CELL_SPACING,
} from './addresses.js';

function probeLomSpec(decompPath: string) {
    const absSpec = path.resolve('tools/lom-addresses.json');
    const spec = AddressSpecSchema.parse(
        expandEnv(JSON.parse(fs.readFileSync(absSpec, 'utf8')), {
            ...process.env,
            LOM_DECOMP: decompPath,
            CLANG_INCLUDE: process.env.CLANG_INCLUDE ?? '/usr/lib/llvm-18/lib/clang/18/include',
        }),
    );
    const decomp = path.resolve(path.dirname(absSpec), spec.decomp);
    return buildAddressTable(spec, {
        read: file => fs.readFileSync(path.join(decomp, file), 'utf8'),
        compile: source => {
            const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lom-probe-'));
            try {
                const probe = path.join(tmp, 'probe.c');
                fs.writeFileSync(probe, source);
                return execFileSync(spec.clang.binary, [...spec.clang.args, '-S', '-o', '-', probe], {
                    cwd: decomp,
                    encoding: 'utf8',
                });
            } finally {
                fs.rmSync(tmp, { recursive: true, force: true });
            }
        },
    });
}

describe('Legend of Mana addresses vs celophi/lom-decomp clang-18 probe', () => {
    const decompDir = process.env.LOM_DECOMP;

    it('keeps tools/lom-addresses.json schema-valid with placeholder env expansion', () => {
        const parsed = AddressSpecSchema.safeParse(
            expandEnv(JSON.parse(fs.readFileSync('tools/lom-addresses.json', 'utf8')), {
                LOM_DECOMP: '/tmp/lom-decomp',
                CLANG_INCLUDE: '/usr/lib/llvm-18/lib/clang/18/include',
            }),
        );
        expect(parsed.success).toBe(true);
    });

    it.runIf(Boolean(decompDir))(
        'matches every symbol, SavedGameLayout member, FieldActor, FieldObjectState, and FieldRuntimeContext offset',
        () => {
            const table = probeLomSpec(decompDir ?? '');
            const sym = new Map(Object.entries(table.symbols));
            const off = new Map(Object.entries(table.offsets));
            const sz = new Map(Object.entries(table.sizes));
            const cst = new Map(Object.entries(table.constants));

            const u32 = (n: number | undefined) => (n ?? 0) >>> 0;

            /* Resident & overlay symbols */
            expect(sym.get('g_game_state')).toBe(LOM_ADDR_GAME_STATE);
            expect(sym.get('g_startup_unused_a')).toBe(LOM_ADDR_BOOT_SENTINEL_A);
            expect(sym.get('g_field_entry_scene')).toBe(LOM_ADDR_FIELD_ENTRY_SCENE);
            expect(sym.get('g_save_compatibility_tag')).toBe(LOM_ADDR_SAVE_COMPAT_TAG);
            expect(sym.get('g_startup_unused_b')).toBe(LOM_ADDR_BOOT_SENTINEL_B);
            expect(sym.get('g_saved_game')).toBe(LOM_ADDR_SAVED_GAME);
            expect(sym.get('g_current_land')).toBe(LOM_ADDR_CURRENT_LAND);
            expect(sym.get('g_overlay_load_base')).toBe(LOM_ADDR_PRIMARY_OVERLAY);
            expect(u32(cst.get('SECONDARY_OVERLAY_ADDRESS'))).toBe(LOM_ADDR_SECONDARY_OVERLAY);
            expect(sym.get('g_wmap_cursor_column')).toBe(LOM_ADDR_WMAP_CURSOR_COL);
            expect(sym.get('g_wmap_layout_selection')).toBe(LOM_ADDR_WORLD_PICK);
            expect(sym.get('g_wmap_view_mode')).toBe(LOM_ADDR_WMAP_VIEW_MODE);
            expect(sym.get('g_wmap_view_scroll_mode')).toBe(LOM_ADDR_WMAP_SCROLL_MODE);
            expect(sym.get('g_wmap_sequence_count')).toBe(LOM_ADDR_WMAP_SEQUENCES);
            expect(u32(cst.get('MAP_BOUNDS_ADDRESS'))).toBe(LOM_ADDR_MAP_BOUNDS);
            expect(sym.get('g_wmap_cursor_row')).toBe(LOM_ADDR_WMAP_CURSOR_ROW);
            expect(sym.get('g_field_return_to_title_prompt_state')).toBe(
                LOM_ADDR_FIELD_TITLE_PROMPT,
            );
            expect(sym.get('g_field_gover_load_countdown')).toBe(LOM_ADDR_FIELD_GOVER_COUNTDOWN);
            expect(sym.get('g_field_actors')).toBe(LOM_ADDR_FIELD_ACTORS);
            expect(sym.get('g_field_active_group')).toBe(LOM_ADDR_FIELD_ACTIVE_GROUP);
            expect(sym.get('g_field_battle_entry_state')).toBe(LOM_ADDR_FIELD_BATTLE_ENTRY);
            expect(sym.get('g_field_object_states')).toBe(LOM_ADDR_FIELD_OBJECT_STATES);
            expect(sym.get('g_field_scene_request_pending')).toBe(LOM_ADDR_FIELD_SCENE_PENDING);
            expect(sym.get('g_field_fade_current')).toBe(LOM_ADDR_FIELD_BRIGHTNESS);
            expect(sym.get('g_field_modal_state')).toBe(LOM_ADDR_FIELD_MODAL_STATE);
            expect(sym.get('g_field_text_session_active')).toBe(LOM_ADDR_FIELD_TEXT_SESSION);
            expect(sym.get('g_field_script_locals')).toBe(LOM_ADDR_FIELD_RUNTIME_CTX);

            /* SavedGameLayout offsets from g_saved_game */
            const sg = LOM_ADDR_SAVED_GAME;
            expect(sg + (off.get('SavedGameLayout.location') ?? 0)).toBe(LOM_ADDR_SAVED_LOCATION);
            expect(sg + (off.get('SavedGameLayout.scene_id') ?? 0)).toBe(LOM_ADDR_SAVED_SCENE_ID);
            expect(sg + (off.get('SavedGameLayout.options') ?? 0)).toBe(LOM_ADDR_SAVED_OPTIONS);
            expect(sg + (off.get('SavedGameLayout.money') ?? 0)).toBe(LOM_ADDR_LUCRE);
            expect(sg + (off.get('SavedGameLayout.play_time') ?? 0)).toBe(LOM_ADDR_PLAY_TIME);
            expect(sg + (off.get('SavedGameLayout.technique_bits') ?? 0)).toBe(
                LOM_ADDR_TECHNIQUE_BITS,
            );
            expect(sg + (off.get('SavedGameLayout.ability_bits') ?? 0)).toBe(LOM_ADDR_ABILITY_BITS);
            expect(
                sg +
                    (off.get('SavedGameLayout.words') ?? 0) +
                    (cst.get('SAVED_GAME_WORD_EVENT_PROGRESS') ?? 0) * 4,
            ).toBe(LOM_ADDR_EVENT_WORDS);
            expect(LOM_ADDR_EVENT_WORDS - LOM_ADDR_SCRIPT_WORDS).toBe(8 * 4);
            expect(sg + (off.get('SavedGameLayout.control.fields.artifact_count') ?? 0)).toBe(
                LOM_ADDR_ARTIFACT_COUNT,
            );
            expect(sg + (off.get('SavedGameLayout.control.fields.placed_land_count') ?? 0)).toBe(
                LOM_ADDR_PLACED_LAND_COUNT,
            );
            expect(sg + (off.get('SavedGameLayout.control.fields.weekday') ?? 0)).toBe(
                LOM_ADDR_WEEKDAY,
            );
            expect(sg + (off.get('SavedGameLayout.lands') ?? 0)).toBe(LOM_ADDR_LANDS);
            expect(sg + (off.get('SavedGameLayout.characters') ?? 0)).toBe(LOM_ADDR_HERO_RECORD);
            expect(sg + (off.get('SavedGameLayout.golem_count') ?? 0)).toBe(LOM_ADDR_GOLEM_COUNT);
            expect(sg + (off.get('SavedGameLayout.joined_golem') ?? 0)).toBe(LOM_ADDR_JOINED_GOLEM);
            expect(sg + (off.get('SavedGameLayout.joined_pet') ?? 0)).toBe(LOM_ADDR_JOINED_PET);
            expect(sg + (off.get('SavedGameLayout.pets') ?? 0)).toBe(LOM_ADDR_PETS);
            expect(sg + (off.get('SavedGameLayout.encyclopedia_bits') ?? 0)).toBe(
                LOM_ADDR_ENCYCLOPEDIA_BITS,
            );
            expect(sg + (off.get('SavedGameLayout.enemies_defeated') ?? 0)).toBe(
                LOM_ADDR_ENEMIES_DEFEATED,
            );

            /* Struct sizes & FieldCharacterRecord / FieldActor / FieldObjectState / FieldRuntimeContext */
            expect(sz.get('FieldLandRecord')).toBe(LOM_LAND_STRIDE);
            expect(sz.get('FieldCharacterRecord')).toBe(LOM_ADDR_PARTY_STRIDE);
            expect(sz.get('PetRecord')).toBe(LOM_PET_STRIDE);
            expect(sz.get('FieldActor')).toBe(LOM_FIELD_ACTOR_STRIDE);
            expect(sz.get('FieldObjectState')).toBe(LOM_FIELD_STATE_STRIDE);
            expect(cst.get('FIELD_PARTY_SIZE')).toBe(LOM_PARTY_SLOTS);
            expect(cst.get('FIELD_ACTOR_COUNT')).toBe(LOM_FIELD_ACTOR_SLOTS);

            expect(off.get('FieldCharacterRecord.name')).toBe(LOM_CHARACTER.NAME);
            expect(off.get('FieldCharacterRecord.info')).toBe(LOM_CHARACTER.INFO);
            expect(off.get('FieldCharacterRecord.progress')).toBe(LOM_CHARACTER.PROGRESS);
            expect(off.get('FieldCharacterRecord.hp')).toBe(LOM_CHARACTER.HP);
            expect(off.get('FieldCharacterRecord.stats')).toBe(LOM_CHARACTER.STATS);
            expect(off.get('FieldCharacterRecord.equipment')).toBe(LOM_CHARACTER.EQUIPMENT);
            expect(LOM_CHARACTER.EQUIPMENT + (off.get('FieldItemRecord.derived.weapon.power') ?? NaN)).toBe(LOM_CHARACTER.WEAPON_POWER);

            expect(off.get('FieldActor.x')).toBe(LOM_FIELD_ACTOR.X);
            expect(off.get('FieldActor.y')).toBe(LOM_FIELD_ACTOR.Y);
            expect(off.get('FieldActor.z')).toBe(LOM_FIELD_ACTOR.Z);
            expect(off.get('FieldActor.direction')).toBe(LOM_FIELD_ACTOR.DIRECTION);
            expect(off.get('FieldActor.presence')).toBe(LOM_FIELD_ACTOR.PRESENCE);
            expect(off.get('FieldActor.resource_index')).toBe(LOM_FIELD_ACTOR.RESOURCE_INDEX);

            expect(off.get('FieldObjectState.maximum_hp')).toBe(LOM_FIELD_STATE.MAXIMUM_HP);
            expect(off.get('FieldObjectState.current_hp')).toBe(LOM_FIELD_STATE.CURRENT_HP);
            expect(off.get('FieldObjectState.hp_display')).toBe(LOM_FIELD_STATE.HP_DISPLAY);
            expect(off.get('FieldObjectState.flags')).toBe(LOM_FIELD_STATE.FLAGS);
            expect(off.get('FieldObjectState.group')).toBe(LOM_FIELD_STATE.GROUP);
            expect(cst.get('FIELD_ACTOR_HIDDEN')).toBe(LOM_ACTOR_HIDDEN);
            expect(cst.get('FIELD_OBJECT_FLAG_FROZEN')).toBe(LOM_OBJECT_FROZEN);
            expect(cst.get('FIELD_OBJECT_FLAG_KNOCKED_OUT')).toBe(LOM_OBJECT_KNOCKED_OUT);
            expect(cst.get('FIELD_CONTACT_ANIMATION_HIDDEN')).toBe(LOM_CONTACT_ANIMATION_HIDDEN);
            expect(off.get('FieldObjectState.key')).toBe(LOM_FIELD_STATE.KEY);
            expect(off.get('FieldObjectState.enabled_events')).toBe(LOM_FIELD_STATE.ENABLED_EVENTS);
            expect(off.get('FieldObjectState.technique_gauge')).toBe(
                LOM_FIELD_STATE.TECHNIQUE_GAUGE,
            );
            expect(off.get('FieldObjectState.label')).toBe(LOM_FIELD_STATE.LABEL);
            expect(off.get('FieldObjectState.contact')).toBe(LOM_FIELD_STATE.CONTACT);

            expect(
                LOM_ADDR_FIELD_RUNTIME_CTX + (off.get('FieldRuntimeContext.transition') ?? 0),
            ).toBe(LOM_ADDR_FIELD_TRANSITION);

            expect(u32(cst.get('SCENE_STATE_ADDRESS')) + (off.get('SceneState.map_id') ?? 0)).toBe(
                LOM_ADDR_SCENE_MAP_ID,
            );
            expect(
                u32(cst.get('SCENE_STATE_ADDRESS')) + (off.get('SceneState.object_index') ?? 0),
            ).toBe(LOM_ADDR_SCENE_OBJECT_IDX);
            expect(
                u32(cst.get('MOVIE_STATE_ADDRESS')) + (off.get('MovieState.end_state') ?? 0),
            ).toBe(LOM_ADDR_MOVIE_END_STATE);
            expect(sym.get('g_wmap_view')).toBe(LOM_ADDR_WMAP_VIEW);
            expect(off.get('WmapView.x')).toBe(0);
            expect(off.get('WmapView.y')).toBe(4);
            expect(cst.get('WMAP_CELL_SPACING')).toBe(LOM_WMAP_CELL_SPACING);
        },
    );
});
