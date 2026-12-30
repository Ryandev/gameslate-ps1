/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { InputFile } from '@mabelguide/sdk';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import { decodeItype, opName } from '../mips.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    VS_ACTIONS,
    VS_ACTOR,
    VS_ADDR,
    VS_ARTS_STATUS,
    VS_BATTLE_COMPLETION_FLAGS_OFFSET,
    VS_ENTITY,
    VS_MAINMENU_ITEM_ACTIONS_OFFSET,
    VS_MAP_STATUS,
    VS_SCOREDATA_BASE,
    VS_SLOT0,
    VS_STATE_FLAGS_BASE,
    VS_STATS,
    VS_STORY,
} from './addresses.js';
import { VS_ABILITY_KINDS, VS_COUNTED_ROOM_WORDS, VS_SPELL_CLASSES, VS_SPELL_IDS } from './checklists.js';
import { decodeVsString } from './items.js';

/* vs_battle_warlockSpellIds in BATTLE/BATTLE.PRG, its three neighbours after it */
const VS_BATTLE_SPELL_LISTS_OFFSET = 0x83570;
/* vs_battle_chainAbilityOffsets there, vs_battle_defenseAbilityOffsets 16 bytes after it */
const VS_BATTLE_ABILITY_LISTS_OFFSET = 0x835bc;
/* unlockableChainAbilities in MENU/MENU2.PRG, unlockableDefenseAbilities 12 bytes after it */
const VS_MENU2_UNLOCKABLE_OFFSET = 0x2860;

function fileInput(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        name: path.basename(filePath),
        size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            const got = fs.readSync(fd, buf, 0, length, offset);
            return got === length ? buf : buf.subarray(0, got);
        },
    };
}

function probeAddressSpec(specPath: string, envOverrides: Record<string, string>) {
    const absSpec = path.resolve(specPath);
    const spec = AddressSpecSchema.parse(
        expandEnv(JSON.parse(fs.readFileSync(absSpec, 'utf8')), {
            ...process.env,
            CLANG_INCLUDE: process.env.CLANG_INCLUDE ?? '/usr/lib/llvm-18/lib/clang/18/include',
            ...envOverrides,
        }),
    );
    const decomp = path.resolve(path.dirname(absSpec), spec.decomp);
    return buildAddressTable(spec, {
        read: file => fs.readFileSync(path.join(decomp, file), 'utf8'),
        compile: source => {
            const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-probe-'));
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

describe('Vagrant Story addresses vs rood-reverse clang probe & retail disc code', () => {
    const decompDir = process.env.ROOD_REVERSE_DECOMP;
    const romPath = process.env.VS_ROM;

    it('keeps tools/vs-addresses.json schema-valid with placeholder env expansion', () => {
        const parsed = AddressSpecSchema.safeParse(
            expandEnv(JSON.parse(fs.readFileSync('tools/vs-addresses.json', 'utf8')), {
                ROOD_REVERSE_DECOMP: '/tmp/rood-reverse',
                CLANG_INCLUDE: '/usr/lib/llvm-18/lib/clang/18/include',
            }),
        );
        expect(parsed.success).toBe(true);
    });

    it.runIf(Boolean(decompDir))(
        'matches every symbol, struct offsetof, sizeof, and enum in rood-reverse via clang-18',
        () => {
            const table = probeAddressSpec('tools/vs-addresses.json', {
                ROOD_REVERSE_DECOMP: decompDir ?? '',
            });
            const sym = new Map(Object.entries(table.symbols));
            const off = new Map(Object.entries(table.offsets));
            const sz = new Map(Object.entries(table.sizes));
            const cst = new Map(Object.entries(table.constants));

            /* BATTLE.PRG symbol_addrs.txt globals */
            expect(sym.get('zoneContext')).toBe(VS_ADDR.ZONE_ZND_ID);
            expect((sym.get('zoneContext') ?? 0) + (off.get('ZoneContext.mapId') ?? 0)).toBe(
                VS_ADDR.ZONE_MAP_ID,
            );
            expect(sym.get('D_800F18E8')).toBe(VS_ADDR.ZONE_SCENE_ID);
            expect(sym.get('vs_battle_actors')).toBe(VS_ADDR.BATTLE_ACTORS);
            expect(sym.get('vs_battle_characterState')).toBe(VS_ADDR.ASHLEY_ACTOR_PTR);
            expect(sym.get('vs_battle_roomData')).toBe(VS_ADDR.ROOM_LOADED);
            expect(sym.get('D_800F4538')).toBe(VS_ADDR.ENTITY_PTRS);

            /* vs_Scoredata & vs_Flags member addresses */
            expect(VS_SCOREDATA_BASE + (off.get('vs_Scoredata.maxChain') ?? 0)).toBe(
                VS_ADDR.MAX_CHAIN,
            );
            expect(VS_SCOREDATA_BASE + (off.get('vs_Scoredata.openedChestCount') ?? 0)).toBe(
                VS_ADDR.OPENED_CHEST_COUNT,
            );
            expect(VS_SCOREDATA_BASE + (off.get('vs_Scoredata.enemyKillFlags') ?? 0)).toBe(
                VS_ADDR.ENEMY_KILL_FLAGS,
            );
            expect(VS_STATE_FLAGS_BASE + (off.get('vs_Flags.unk80') ?? 0)).toBe(VS_ADDR.STORY_FLAGS);
            expect(off.get('vs_Flags.unk80')).toBe(VS_STORY.FIRST);
            expect(off.get('vs_Flags.unkBB')).toBe(VS_STORY.ROUTE);
            expect(VS_STATE_FLAGS_BASE + (off.get('vs_Flags.gameOver') ?? 0)).toBe(
                VS_ADDR.GAME_OVER_FLAG,
            );
            expect(VS_STATE_FLAGS_BASE + (off.get('vs_Flags.bronzeKeyObtained') ?? 0)).toBe(
                VS_ADDR.KEYS_OBTAINED,
            );
            expect(VS_STATE_FLAGS_BASE + (off.get('vs_Flags.chamomileSigilUsed') ?? 0)).toBe(
                VS_ADDR.SIGILS_OBTAINED,
            );
            expect(VS_STATE_FLAGS_BASE + (off.get('vs_Flags.chestsOpened') ?? 0)).toBe(
                VS_ADDR.CHESTS_OPENED,
            );

            /* Actor, EntityBase, vs_ActorStats, vs_UiWeapon, vs_Action */
            expect(sz.get('Actor')).toBe(VS_ACTOR.SIZE);
            expect(off.get('Actor.subType')).toBe(VS_ACTOR.SUB_TYPE);
            expect(off.get('Actor.role')).toBe(VS_ACTOR.ROLE);
            expect(off.get('Actor.weaponDrawn')).toBe(VS_ACTOR.WEAPON_DRAWN);
            expect(off.get('Actor.equippedWeaponCategory')).toBe(VS_ACTOR.WEAPON_CATEGORY);
            expect(off.get('Actor.defeated')).toBe(VS_ACTOR.DEFEATED);
            expect(off.get('Actor.stats')).toBe(VS_ACTOR.STATS_PTR);
            expect(off.get('Actor.unk44')).toBe(VS_ACTOR.ENTITY_PTR);
            expect(cst.get('actorRoleAshley')).toBe(VS_ACTOR.ROLE_ASHLEY);
            expect(cst.get('actorRoleFriendly')).toBe(VS_ACTOR.ROLE_NPC);
            expect(cst.get('actorRoleEngagedEnemy')).toBe(VS_ACTOR.ROLE_ENGAGED);
            expect(
                (cst.get('actorRoleEngagedEnemy') ?? 0) |
                    (cst.get('actorRoleDisengagedEnemy') ?? 0),
            ).toBe(VS_ACTOR.ROLE_ENEMY_MASK);

            expect(sz.get('EntityBase')).toBe(VS_ENTITY.SIZE);
            expect(off.get('EntityBase.position')).toBe(VS_ENTITY.POS_X);
            expect(off.get('EntityBase.facing')).toBe(VS_ENTITY.FACING);

            expect(off.get('vs_ActorStats.name')).toBe(VS_STATS.NAME);
            expect(off.get('vs_ActorStats.currentHP')).toBe(VS_STATS.CURRENT_HP);
            expect(off.get('vs_ActorStats.maxHP')).toBe(VS_STATS.MAX_HP);
            expect(off.get('vs_ActorStats.currentMP')).toBe(VS_STATS.CURRENT_MP);
            expect(off.get('vs_ActorStats.maxMP')).toBe(VS_STATS.MAX_MP);
            expect(off.get('vs_ActorStats.risk')).toBe(VS_STATS.RISK);
            expect(off.get('vs_ActorStats.totalStrength')).toBe(VS_STATS.TOTAL_STR);
            expect(off.get('vs_ActorStats.totalIntelligence')).toBe(VS_STATS.TOTAL_INT);
            expect(off.get('vs_ActorStats.totalAgility')).toBe(VS_STATS.TOTAL_AGL);
            const wepOff = off.get('vs_ActorStats.weapon') ?? 0;
            expect(wepOff).toBe(VS_STATS.WEAPON_NAME);
            expect(wepOff + (off.get('vs_UiWeapon.currentPp') ?? 0)).toBe(VS_STATS.WEAPON_CUR_PP);
            expect(wepOff + (off.get('vs_UiWeapon.maxPp') ?? 0)).toBe(VS_STATS.WEAPON_MAX_PP);
            expect(wepOff + (off.get('vs_UiWeapon.currentDp') ?? 0)).toBe(VS_STATS.WEAPON_CUR_DP);
            expect(wepOff + (off.get('vs_UiWeapon.maxDp') ?? 0)).toBe(VS_STATS.WEAPON_MAX_DP);

            expect(sz.get('vs_MapStatus')).toBe(VS_MAP_STATUS.SIZE);
            expect(off.get('vs_MapStatus.areaFlags')).toBe(VS_MAP_STATUS.AREA_FLAGS);
            expect(VS_MAP_STATUS.ROOM_BYTES).toBe(VS_MAP_STATUS.AREA_FLAGS);
            expect(sz.get('vs_ArtsStatus')).toBe(VS_ARTS_STATUS.SIZE);
            expect(off.get('vs_ArtsStatus.kills')).toBe(VS_ARTS_STATUS.KILLS);
            expect(sz.get('vs_Action')).toBe(VS_ACTIONS.STRIDE);
            expect(off.get('vs_Action.name')).toBe(VS_ACTIONS.NAME);
            expect((off.get('vs_Action.flagsE') ?? 0) - 1).toBe(VS_ACTIONS.UNLOCKED_BYTE);
        },
    );

    it.runIf(Boolean(romPath))(
        'verifies SLUS_010.40, BATTLE.PRG, TITLE.PRG, ENDING.PRG, and MENU9.PRG signatures & .bss bases on disc',
        () => {
            const disc = openPsxDisc(fileInput(romPath ?? ''));
            if (!disc) throw new Error('failed to open VS_ROM');

            const btlEntry = disc.findFile('BATTLE/BATTLE.PRG');
            const ttlEntry = disc.findFile('TITLE/TITLE.PRG');
            const endEntry = disc.findFile('ENDING/ENDING.PRG');
            const m9Entry = disc.findFile('MENU/MENU9.PRG');
            const m1Entry = disc.findFile('MENU/MENU1.PRG');
            if (!btlEntry || !ttlEntry || !endEntry || !m9Entry || !m1Entry) {
                throw new Error('missing Vagrant Story overlay files on disc');
            }
            const btl = disc.readRange(btlEntry.lba, btlEntry.size);
            const ttl = disc.readRange(ttlEntry.lba, 4);
            const end = disc.readRange(endEntry.lba, 4);
            const m9 = disc.readRange(m9Entry.lba, m9Entry.size);

            /* Slot 0 (`0x80068800`) first-word overlay signatures */
            expect(new DataView(btl.buffer, btl.byteOffset, 4).getUint32(0, true)).toBe(
                VS_SLOT0.BATTLE_PRG,
            );
            expect(new DataView(ttl.buffer, ttl.byteOffset, 4).getUint32(0, true)).toBe(
                VS_SLOT0.TITLE_PRG,
            );
            expect(new DataView(end.buffer, end.byteOffset, 4).getUint32(0, true)).toBe(
                VS_SLOT0.ENDING_PRG,
            );

            /* MENU9.PRG `+0xADC..0xB0C` & `+0x55B0..0x55B8` load mapCompletion (+0x94), openedChestCount (+0x98), maxChain (+0x88) off 0x8005FEA0 */
            const m9View = new DataView(m9.buffer, m9.byteOffset, m9.byteLength);
            const scoreBase =
                (((decodeItype(m9View.getUint32(0xadc, true)).imm & 0xffff) << 16) +
                    decodeItype(m9View.getUint32(0xae0, true)).imm) >>>
                0;
            expect(scoreBase).toBe(VS_SCOREDATA_BASE);
            const wChests = m9View.getUint32(0xb0c, true);
            const wMaxChain = m9View.getUint32(0x55b8, true);
            expect([opName(wChests), scoreBase + decodeItype(wChests).imm]).toEqual([
                'lw',
                VS_ADDR.OPENED_CHEST_COUNT,
            ]);
            expect([opName(wMaxChain), scoreBase + decodeItype(wMaxChain).imm]).toEqual([
                'lhu',
                VS_ADDR.MAX_CHAIN,
            ]);

            /* calculateProgress (MENU9) loads vs_main_mapStatus; the arts menu's points left (MENU1) vs_main_artsStatus */
            const m1 = disc.readRange(m1Entry.lba, m1Entry.size);
            const loadedAt = (code: Uint8Array, lui: number, addiu: number): number => {
                const v = new DataView(code.buffer, code.byteOffset, code.byteLength);
                const hi = v.getUint32(lui, true);
                const lo = v.getUint32(addiu, true);
                expect([opName(hi), opName(lo)]).toEqual(['lui', 'addiu']);
                return (((decodeItype(hi).imm & 0xffff) << 16) + decodeItype(lo).imm) >>> 0;
            };
            expect(loadedAt(m9, 0x9c0, 0x9c8)).toBe(VS_ADDR.MAP_STATUS);
            expect(loadedAt(m1, 0x158, 0x15c)).toBe(VS_ADDR.ARTS_STATUS);

            /* the game's own lists: the rooms its percentage counts, and the menus' spells */
            const counted = new DataView(btl.buffer, btl.byteOffset + VS_BATTLE_COMPLETION_FLAGS_OFFSET, 64);
            expect(VS_COUNTED_ROOM_WORDS).toEqual(
                Array.from({ length: 16 }, (_, i) => counted.getUint32(4 * i, true)),
            );
            /* each class's list is padded to a word */
            let at = VS_BATTLE_SPELL_LISTS_OFFSET;
            for (const kind of VS_SPELL_CLASSES) {
                expect([...btl.subarray(at, at + kind.ids.length)], kind.name).toEqual([...kind.ids]);
                at += Math.ceil(kind.ids.length / 4) * 4;
            }

            /* the abilities the menus list, and those of them the unlock menu offers */
            const fileBytes = (name: string) => {
                const entry = disc.findFile(name);
                if (!entry) throw new Error(`no ${name}`);
                return disc.readRange(entry.lba, entry.size);
            };
            const m2 = fileBytes('MENU/MENU2.PRG');
            const ascending = (ids: Iterable<number>) => [...ids].sort((a, b) => a - b);
            VS_ABILITY_KINDS.forEach((kind, i) => {
                const all = VS_BATTLE_ABILITY_LISTS_OFFSET + 16 * i;
                expect(ascending([...kind.given, ...kind.chosen]), kind.name).toEqual([
                    ...btl.subarray(all, all + 14),
                ]);
                const offered = VS_MENU2_UNLOCKABLE_OFFSET + 12 * i;
                expect(ascending(kind.chosen), kind.name).toEqual(
                    ascending(m2.subarray(offered, offered + 11)),
                );
            });

            /* the misc items (323 to 457) named a Grimoire are those that teach a listed spell */
            const itemNames = fileBytes('MENU/ITEMNAME.BIN');
            const itemActions = fileBytes('MENU/MAINMENU.PRG').subarray(VS_MAINMENU_ITEM_ACTIONS_OFFSET);
            const misc = Array.from({ length: 135 }, (_, i) => i);
            const grimoires = misc.filter(i =>
                decodeVsString(itemNames, (323 + i) * 24, 24).startsWith('Grimoire'),
            );
            expect(grimoires).toHaveLength(VS_SPELL_IDS.length);
            expect(misc.filter(i => VS_SPELL_IDS.includes(itemActions[i] ?? 0))).toEqual(grimoires);
        },
    );
});
