import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    FFT_ADDR_BATTLE_COMPANION_STATE,
    FFT_ADDR_BATTLE_DEPLOY_FINISHED,
    FFT_ADDR_BATTLE_DEPLOY_SKIPPED,
    FFT_ADDR_BATTLE_INIT_STEP,
    FFT_ADDR_BATTLE_MAP_ID,
    FFT_ADDR_BATTLE_STATE,
    FFT_ADDR_BATTLE_STATUS_OPEN,
    FFT_ADDR_BATTLE_STATUS_SELECTED,
    FFT_ADDR_BATTLE_UNITS,
    FFT_ADDR_CASUALTIES_COUNT,
    FFT_ADDR_CD_DEST,
    FFT_ADDR_CD_STATE,
    FFT_ADDR_CURRENT_EVENT,
    FFT_ADDR_DAY,
    FFT_ADDR_DEPLOY_SQUAD_COUNT,
    FFT_ADDR_ENCOUNTER_ID,
    FFT_ADDR_FORMATION_MENU,
    FFT_ADDR_FORMATION_RUNNING,
    FFT_ADDR_FORMATION_UNITS_UP,
    FFT_ADDR_GIL,
    FFT_ADDR_INJURED_COUNT,
    FFT_ADDR_ITEM_LOCATION_FLAGS,
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_MONTH,
    FFT_ADDR_OPEN_DEPTH,
    FFT_ADDR_OPEN_HANDLERS,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_PLAYTIME_FRAMES,
    FFT_ADDR_SCENARIO_FINISH_OPS,
    FFT_ADDR_SCRIPT_MAP_ID,
    FFT_ADDR_SCRIPT_VARS,
    FFT_ADDR_STORY_PROGRESS,
    FFT_ADDR_TERRAIN_DEPTH,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TILES,
    FFT_ADDR_WORLD_TILES,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_ADDR_WLD_MENU_DEPTH,
    FFT_ADDR_WLD_MENU_TYPES,
    FFT_ADDR_WLD_SELECTED_LOC,
    FFT_ADDR_WLD_MARKER,
    FFT_WLD_MARKER,
    FFT_WORLD_MAP_FLAG,
    FFT_ADDR_WORLD_SHOP_MENU_RUNNING,
    FFT_ADDR_WORLD_LOCATION,
    FFT_ADDR_WORLD_MAP_FLAGS,
    FFT_ADDR_WORLD_SCREEN_REQ,
    FFT_ADDR_WORLD_SHOP_STEP,
    FFT_BATTLE_LOAD_ADDR,
    FFT_BATTLE_MOVE_FIND_OFF,
    FFT_BATTLE_UNIT,
    FFT_BATTLE_UNIT_STRIDE,
    FFT_EXE_ITEM_PRIMARY_DATA_OFF,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_MOVE_FIND_ENTRY_COUNT,
    FFT_MOVE_FIND_ENTRY_STRIDE,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_OPEN_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_OVERLAY_WORLD_MAGIC,
    FFT_PARTY_STRIDE,
    FFT_PARTY_UNIT,
    FFT_TEAM_PLAYER_CONTROLLED,
    FFT_US_BUILD,
    FFT_WLDCORE_LOC_DOTS_OFF,
    FFT_EXE_JOB_REQUIREMENTS_OFF,
    FFT_WLDCORE_BAR_JOBS_OFF,
    FFT_WLDCORE_LOAD_ADDR,
} from './addresses.js';
import { FFT_WORLD_NODES } from './places.js';

function yamlSymbolsToSplat(raw: string, file: string): string {
    const mod = path.basename(file, '.yaml');
    const out: string[] = [];
    const re = /\{\s*addr:\s*(0x[0-9a-fA-F]+)\s*,\s*name:\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}/g;
    for (const m of raw.matchAll(re)) {
        out.push(`${m[2]} = ${m[1]};`);
        out.push(`${mod}__${m[2]} = ${m[1]};`);
    }
    return out.join('\n');
}

function probeFftSpec(decompPath: string) {
    const absSpec = path.resolve('tools/fft-addresses.json');
    const spec = AddressSpecSchema.parse(
        expandEnv(JSON.parse(fs.readFileSync(absSpec, 'utf8')), {
            ...process.env,
            FFT_DECOMP: decompPath,
        }),
    );
    const decomp = path.resolve(path.dirname(absSpec), spec.decomp);
    return buildAddressTable(spec, {
        read: file => {
            const text = fs.readFileSync(path.join(decomp, file), 'utf8');
            return file.endsWith('.yaml') ? yamlSymbolsToSplat(text, file) : text;
        },
        compile: source => {
            const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fft-probe-'));
            try {
                const probe = path.join(tmp, 'probe.c');
                fs.writeFileSync(probe, source);
                return execFileSync(
                    spec.clang.binary,
                    [...spec.clang.args, '-S', '-o', '-', probe],
                    {
                        cwd: decomp,
                        encoding: 'utf8',
                    },
                );
            } finally {
                fs.rmSync(tmp, { recursive: true, force: true });
            }
        },
    });
}

/* where the boot program's file, its header included, would sit in RAM */
const FFT_EXE_FILE_BASE = 0x8000f800;

describe('Final Fantasy Tactics decomp addresses, binary signatures & disc offsets', () => {
    const decompDir = process.env.FFT_DECOMP;
    const romPath = process.env.FFT_ROM;

    it('keeps tools/fft-addresses.json schema-valid with placeholder env expansion', () => {
        const parsed = AddressSpecSchema.safeParse(
            expandEnv(JSON.parse(fs.readFileSync(path.resolve('tools/fft-addresses.json'), 'utf8')), {
                FFT_DECOMP: '/tmp/fft_decomp',
            }),
        );
        expect(parsed.success).toBe(true);
    });

    it.skipIf(!decompDir)(
        'matches symbol addresses, script variable offsets, and clang-18 MIPS32 struct layouts against FFT_DECOMP',
        () => {
            const table = probeFftSpec(decompDir ?? '');

            expect(table.symbols.g_save_play_time_frames).toBe(FFT_ADDR_PLAYTIME_FRAMES);
            expect(table.symbols.g_encounter_current_id).toBe(FFT_ADDR_ENCOUNTER_ID);
            expect(table.symbols.g_world_map_flags).toBe(FFT_ADDR_WORLD_MAP_FLAGS);
            expect(table.symbols.g_scenario_event_finish_operations).toBe(
                FFT_ADDR_SCENARIO_FINISH_OPS,
            );
            const cdBase = table.symbols.g_file_cd_state ?? 0;
            expect(cdBase + (table.offsets['file_load_descriptor_t.state'] ?? 0)).toBe(
                FFT_ADDR_CD_STATE,
            );
            expect(cdBase + (table.offsets['file_load_descriptor_t.destination'] ?? 0)).toBe(
                FFT_ADDR_CD_DEST,
            );

            expect(table.symbols.g_script_variable_storage).toBe(FFT_ADDR_SCRIPT_VARS);
            expect(table.symbols.g_party_units).toBe(FFT_ADDR_PARTY_UNITS);
            expect(table.symbols.g_item_quantities).toBe(FFT_ADDR_ITEM_QUANTITIES);
            expect(table.symbols.g_item_location_flags).toBe(FFT_ADDR_ITEM_LOCATION_FLAGS);
            expect((table.symbols.g_move_find_map_data ?? 0) - FFT_BATTLE_LOAD_ADDR).toBe(
                FFT_BATTLE_MOVE_FIND_OFF,
            );
            expect(table.sizes.move_find_entry_t).toBe(FFT_MOVE_FIND_ENTRY_STRIDE);
            expect(table.sizes.move_find_map_data_t).toBe(
                FFT_MOVE_FIND_ENTRY_COUNT * FFT_MOVE_FIND_ENTRY_STRIDE,
            );
            expect(table.constants).toMatchObject({
                MOVE_FIND_ENTRY_TRAP_DEGENERATOR: 0x01,
                MOVE_FIND_ENTRY_TRAP_DEATHTRAP: 0x02,
                MOVE_FIND_ENTRY_TRAP_SLEEPING_GAS: 0x04,
                MOVE_FIND_ENTRY_TRAP_STEEL_NEEDLE: 0x08,
                MOVE_FIND_ENTRY_NO_TRAP: 0x10,
                MOVE_FIND_ENTRY_NO_ITEM: 0x20,
                UNIT_TEAM_FLAG_PLAYER_CONTROLLED: FFT_TEAM_PLAYER_CONTROLLED,
                WORLD_MAP_FLAG_RUNNING: FFT_WORLD_MAP_FLAG.running,
                WORLD_MAP_FLAG_TITLE_TUTORIAL: FFT_WORLD_MAP_FLAG.titleTutorial,
            });

            expect(table.symbols.g_controller_handler_indices).toBe(FFT_ADDR_OPEN_HANDLERS);
            expect(table.symbols.g_controller_depth).toBe(FFT_ADDR_OPEN_DEPTH);

            expect(table.symbols.g_battle_state).toBe(FFT_ADDR_BATTLE_STATE);
            expect(table.symbols.g_menu_status_screen_selected).toBe(
                FFT_ADDR_BATTLE_STATUS_SELECTED,
            );
            expect(table.symbols.g_map_init_step).toBe(FFT_ADDR_BATTLE_INIT_STEP);
            expect(table.symbols.g_menu_status_open).toBe(FFT_ADDR_BATTLE_STATUS_OPEN);
            expect(table.symbols.g_map_id).toBe(FFT_ADDR_BATTLE_MAP_ID);
            expect(table.symbols.g_deploy_skipped).toBe(FFT_ADDR_BATTLE_DEPLOY_SKIPPED);
            expect(table.symbols.g_map_terrain_width).toBe(FFT_ADDR_TERRAIN_WIDTH);
            expect(table.symbols.g_map_terrain_depth).toBe(FFT_ADDR_TERRAIN_DEPTH);
            expect(table.symbols.g_world_map_tile_descriptors).toBe(FFT_ADDR_WORLD_TILES);
            expect(table.symbols.g_map_tile_data).toBe(FFT_ADDR_TILES);
            expect(table.symbols.g_deploy_finished).toBe(FFT_ADDR_BATTLE_DEPLOY_FINISHED);
            expect(table.symbols.battle__g_overlay_companion_overlay_state).toBe(
                FFT_ADDR_BATTLE_COMPANION_STATE,
            );
            expect(table.symbols.g_battle_units).toBe(FFT_ADDR_BATTLE_UNITS);

            expect(table.symbols.g_menu_stack_depth).toBe(FFT_ADDR_WLD_MENU_DEPTH);
            expect(table.symbols.g_world_map_marker_state).toBe(FFT_ADDR_WLD_MARKER);
            expect(table.offsets['world_map_marker_state_t.angle']).toBe(FFT_WLD_MARKER.angle);
            expect(table.offsets['world_map_marker_state_t.marker.position']).toBe(FFT_WLD_MARKER.x);
            expect(table.symbols.g_location_selected).toBe(FFT_ADDR_WLD_SELECTED_LOC);
            expect(table.symbols.g_menu_stack_types).toBe(FFT_ADDR_WLD_MENU_TYPES);
            expect(table.symbols.g_world_map_screen_request).toBe(FFT_ADDR_WORLD_SCREEN_REQ);
            expect(table.symbols.s_shop_main_menu_running).toBe(FFT_ADDR_WORLD_SHOP_MENU_RUNNING);
            expect(table.symbols.g_shop_menu_step).toBe(FFT_ADDR_WORLD_SHOP_STEP);
            expect(table.symbols.g_formation_current_menu).toBe(FFT_ADDR_FORMATION_MENU);
            expect(table.symbols.s_formation_main_menu_initialized).toBe(FFT_ADDR_FORMATION_UNITS_UP);
            expect(table.symbols.g_formation_screen_running).toBe(FFT_ADDR_FORMATION_RUNNING);
            expect((table.symbols.g_job_unlock_requirements ?? 0) - FFT_EXE_FILE_BASE).toBe(
                FFT_EXE_JOB_REQUIREMENTS_OFF,
            );
            /* A pointer to the table right after it, whose first section starts 0x3c in */
            expect((table.symbols.g_proposition_data ?? 0) + 4 + 0x3c - FFT_WLDCORE_LOAD_ADDR).toBe(
                FFT_WLDCORE_BAR_JOBS_OFF,
            );

            /* Script variables & packed Brave Story bitfields */
            const svar = (name: string): number =>
                FFT_ADDR_SCRIPT_VARS + (table.constants[name] ?? 0) * 4;
            expect(svar('SCRIPT_VAR_CURRENT_EVENT')).toBe(FFT_ADDR_CURRENT_EVENT);
            expect(svar('SCRIPT_VAR_WAR_FUNDS')).toBe(FFT_ADDR_GIL);
            expect(svar('SCRIPT_VAR_MONTH')).toBe(FFT_ADDR_MONTH);
            expect(svar('SCRIPT_VAR_DAY')).toBe(FFT_ADDR_DAY);
            expect(svar('SCRIPT_VAR_LOCATION')).toBe(FFT_ADDR_WORLD_LOCATION);
            expect(svar('SCRIPT_VAR_CURRENT_MAP')).toBe(FFT_ADDR_SCRIPT_MAP_ID);
            expect(svar('SCRIPT_VAR_DEPLOYMENT_SQUAD_COUNT')).toBe(FFT_ADDR_DEPLOY_SQUAD_COUNT);
            expect(svar('SCRIPT_VAR_INJURED')).toBe(FFT_ADDR_INJURED_COUNT);
            expect(svar('SCRIPT_VAR_CASUALTIES')).toBe(FFT_ADDR_CASUALTIES_COUNT);
            expect(svar('SCRIPT_VAR_STORY_PROGRESS')).toBe(FFT_ADDR_STORY_PROGRESS);

            const packedFirst = table.constants.SCRIPT_VAR_PACKED_BIT_WORD_FIRST ?? 0;
            const treasureFirst = table.constants.SCRIPT_VAR_TREASURE_FIRST ?? 0;
            const unexploredFirst = table.constants.SCRIPT_VAR_UNEXPLORED_LAND_FIRST ?? 0;
            expect(
                FFT_ADDR_SCRIPT_VARS + packedFirst * 4 + ((treasureFirst - packedFirst) >>> 3),
            ).toBe(FFT_ADDR_TREASURE_BITS);
            expect(
                FFT_ADDR_SCRIPT_VARS + packedFirst * 4 + ((unexploredFirst - packedFirst) >>> 3),
            ).toBe(FFT_ADDR_UNEXPLORED_LANDS);

            /* Struct sizes & field offsets */
            expect(table.sizes.party_unit_t).toBe(FFT_PARTY_STRIDE);
            expect(table.sizes.battle_unit_t).toBe(FFT_BATTLE_UNIT_STRIDE);

            expect(table.offsets['party_unit_t.sprite_set']).toBe(FFT_PARTY_UNIT.spriteSet);
            expect(table.offsets['party_unit_t.party_id']).toBe(FFT_PARTY_UNIT.partyId);
            expect(table.offsets['party_unit_t.job_id']).toBe(FFT_PARTY_UNIT.jobId);
            expect(table.offsets['party_unit_t.gender_flags']).toBe(FFT_PARTY_UNIT.genderFlags);
            expect(table.offsets['party_unit_t.zodiac']).toBe(FFT_PARTY_UNIT.zodiacByte);
            expect(table.offsets['party_unit_t.equipment']).toBe(FFT_PARTY_UNIT.equipment);
            expect(table.offsets['party_unit_t.experience']).toBe(FFT_PARTY_UNIT.exp);
            expect(table.offsets['party_unit_t.level']).toBe(FFT_PARTY_UNIT.level);
            expect(table.offsets['party_unit_t.brave']).toBe(FFT_PARTY_UNIT.brave);
            expect(table.offsets['party_unit_t.faith']).toBe(FFT_PARTY_UNIT.faith);
            expect(table.offsets['party_unit_t.career.unlocked_jobs']).toBe(
                FFT_PARTY_UNIT.unlockedJobs,
            );
            expect(table.offsets['party_unit_t.career.job_levels']).toBe(FFT_PARTY_UNIT.jobLevels);
            expect(table.offsets['party_unit_t.career.job_points']).toBe(FFT_PARTY_UNIT.currentJp);
            expect(table.offsets['party_unit_t.name']).toBe(FFT_PARTY_UNIT.name);

            expect(table.offsets['battle_unit_t.character_identity']).toBe(
                FFT_BATTLE_UNIT.identity,
            );
            expect(table.offsets['battle_unit_t.active_battle_unit_id']).toBe(
                FFT_BATTLE_UNIT.activeId,
            );
            expect(table.offsets['battle_unit_t.formation_index']).toBe(
                FFT_BATTLE_UNIT.formationIndex,
            );
            expect(table.offsets['battle_unit_t.job_id']).toBe(FFT_BATTLE_UNIT.jobId);
            expect(table.offsets['battle_unit_t.team_flags']).toBe(FFT_BATTLE_UNIT.teamFlags);
            expect(table.offsets['battle_unit_t.equipment']).toBe(FFT_BATTLE_UNIT.equipment);
            expect(table.offsets['battle_unit_t.experience']).toBe(FFT_BATTLE_UNIT.exp);
            expect(table.offsets['battle_unit_t.level']).toBe(FFT_BATTLE_UNIT.level);
            expect(table.offsets['battle_unit_t.brave']).toBe(FFT_BATTLE_UNIT.brave);
            expect(table.offsets['battle_unit_t.faith']).toBe(FFT_BATTLE_UNIT.faith);
            expect(table.offsets['battle_unit_t.hp']).toBe(FFT_BATTLE_UNIT.hp);
            expect(table.offsets['battle_unit_t.max_hp']).toBe(FFT_BATTLE_UNIT.maxHp);
            expect(table.offsets['battle_unit_t.mp']).toBe(FFT_BATTLE_UNIT.mp);
            expect(table.offsets['battle_unit_t.max_mp']).toBe(FFT_BATTLE_UNIT.maxMp);
            expect(table.offsets['battle_unit_t.attributes']).toBe(FFT_BATTLE_UNIT.pa);
            expect((table.offsets['battle_unit_t.attributes'] ?? 0) + 1).toBe(FFT_BATTLE_UNIT.ma);
            expect((table.offsets['battle_unit_t.attributes'] ?? 0) + 2).toBe(
                FFT_BATTLE_UNIT.speed,
            );
            expect(table.offsets['battle_unit_t.ct']).toBe(FFT_BATTLE_UNIT.ct);
            expect(table.offsets['battle_unit_t.move']).toBe(FFT_BATTLE_UNIT.move);
            expect(table.offsets['battle_unit_t.jump']).toBe(FFT_BATTLE_UNIT.jump);
            expect(table.offsets['battle_unit_t.x']).toBe(FFT_BATTLE_UNIT.gridX);
            expect(table.offsets['battle_unit_t.position']).toBe(FFT_BATTLE_UNIT.gridY);
            expect((table.offsets['battle_unit_t.position'] ?? 0) + 1).toBe(
                FFT_BATTLE_UNIT.posFlags,
            );
            expect(table.offsets['battle_unit_t.status_sets.current']).toBe(
                FFT_BATTLE_UNIT.currentStatus,
            );
            expect(table.offsets['battle_unit_t.name']).toBe(FFT_BATTLE_UNIT.name);
            expect(table.offsets['battle_unit_t.job_name']).toBe(FFT_BATTLE_UNIT.jobName);
            expect(table.offsets['battle_unit_t.existence']).toBe(FFT_BATTLE_UNIT.existence);
            expect(table.offsets['battle_unit_t.has_turn']).toBe(FFT_BATTLE_UNIT.hasTurn);
        },
    );

    it.skipIf(!romPath)(
        'verifies SCUS_942.21 & overlay SHA-256s against the decomp targets, magic words, and WLDCORE.BIN 43-node bounds on retail FFT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const disc = openPsxDisc({
                    name: 'FFT.bin',
                    size: stat.size,
                    read(offset, length) {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                expect(disc).not.toBeNull();
                if (!disc) return;
                expect(disc.buildId).toBe(FFT_US_BUILD);

                const exeSha256 = crypto
                    .createHash('sha256')
                    .update(disc.exe.bytes)
                    .digest('hex');
                expect(exeSha256).toBe(
                    '287169026029ea8ff80b9d4e2bdfd8a401e828b7cf7544e0a22c19d41b6cc562',
                );
                if (decompDir) {
                    const mainYaml = fs.readFileSync(
                        path.join(decompDir, 'target/main.yaml'),
                        'utf8',
                    );
                    expect(mainYaml).toContain(`sha256: ${exeSha256}`);
                }

                const exeView = new DataView(
                    disc.exe.bytes.buffer,
                    disc.exe.bytes.byteOffset,
                    disc.exe.bytes.byteLength,
                );
                expect(exeView.getUint32(0x800, true)).toBe(FFT_EXE_MAGIC_0);
                expect(exeView.getUint32(0x804, true)).toBe(FFT_EXE_MAGIC_1);
                expect(disc.exe.bytes.length).toBeGreaterThan(
                    FFT_EXE_ITEM_PRIMARY_DATA_OFF + 256 * 12,
                );

                const verifyOverlay = (
                    discPath: string,
                    magic: number,
                    expectedSha256: string,
                    yamlName: string,
                ): Uint8Array => {
                    const e = disc.findFile(discPath);
                    expect(e, discPath).not.toBeNull();
                    if (!e) throw new Error(`missing ${discPath}`);
                    const bytes = disc.readRange(e.lba, e.size);
                    expect(
                        new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true),
                    ).toBe(magic);
                    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
                    expect(sha256).toBe(expectedSha256);
                    if (decompDir) {
                        const yaml = fs.readFileSync(path.join(decompDir, yamlName), 'utf8');
                        expect(yaml).toContain(`sha256: ${sha256}`);
                    }
                    return bytes;
                };

                verifyOverlay(
                    'OPEN/OPEN.BIN',
                    FFT_OVERLAY_OPEN_MAGIC,
                    '0b4c6568edfc40dfd42e73b2bfd327318f8e4ac1409f72196c5e17d4857c389d',
                    'target/open.yaml',
                );
                verifyOverlay(
                    'BATTLE.BIN',
                    FFT_OVERLAY_BATTLE_MAGIC,
                    '7af579c7bcfd46f21f8d6886acb6aae156474dace667553e76079be7c7d6db94',
                    'target/battle.yaml',
                );
                const wldcore = verifyOverlay(
                    'WORLD/WLDCORE.BIN',
                    FFT_OVERLAY_WLDCORE_MAGIC,
                    'e607cde27bee35117116d085ba72ce240f979eb307bf70a24440b4e965d705fb',
                    'target/wldcore.yaml',
                );
                verifyOverlay(
                    'WORLD/WORLD.BIN',
                    FFT_OVERLAY_WORLD_MAGIC,
                    '795509be5082a87267c12af94c8bdf0b538cb607db09da55d3232b7b884fdcb4',
                    'target/world.yaml',
                );

                const wldView = new DataView(
                    wldcore.buffer,
                    wldcore.byteOffset,
                    wldcore.byteLength,
                );
                expect(FFT_WORLD_NODES).toHaveLength(43);
                for (const node of FFT_WORLD_NODES) {
                    const off = FFT_WLDCORE_LOC_DOTS_OFF + node.nodeId * 8;
                    const x = wldView.getInt16(off, true);
                    const y = wldView.getInt16(off + 4, true);
                    expect(x, `${node.id} X`).toBeGreaterThanOrEqual(-256);
                    expect(x, `${node.id} X`).toBeLessThanOrEqual(256);
                    expect(y, `${node.id} Y`).toBeGreaterThanOrEqual(-192);
                    expect(y, `${node.id} Y`).toBeLessThanOrEqual(192);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
    );
});
