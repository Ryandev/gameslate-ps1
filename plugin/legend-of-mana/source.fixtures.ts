import type { consolePsx } from '../fake-psx.js';
import {
    LOM_CHARACTER,
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_BRIGHTNESS,
    LOM_ADDR_FIELD_ENTRY_SCENE,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_LUCRE,
    LOM_ADDR_PLAY_TIME,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_OVERLAY_FIELD,
} from './addresses.js';
import { LOM_ALL_GROUPS, type LomEvidenceGroup } from './evidence.js';
import { lomState, readLomRaw } from './source.js';

export type FakePsx = ReturnType<typeof consolePsx>;

export function writeAscii(psx: FakePsx, address: number, text: string): void {
    for (let i = 0; i < text.length; i++) {
        psx.write(address + i, 1, text.charCodeAt(i));
    }
    psx.write(address + text.length, 1, 0);
}

/** The hero at Home, standing in slot 0, with every other field actor unused. */
export function seedReadyHero(psx: FakePsx): void {
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_A, 11);
    psx.writeU32(LOM_ADDR_BOOT_SENTINEL_B, 19);
    psx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 0xff);
    psx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
    psx.write(LOM_ADDR_GAME_STATE, 4, 0);
    for (let i = 0; i < 3; i++) psx.write(LOM_ADDR_FIELD_BRIGHTNESS + i * 2, 2, 0x100);
    psx.write(LOM_ADDR_CURRENT_LAND, 2, 0); // Home
    psx.writeU32(LOM_ADDR_FIELD_ENTRY_SCENE, 18); // MHM_RM00
    psx.writeU32(LOM_ADDR_LUCRE, 2450);
    psx.write(LOM_ADDR_PLAY_TIME, 4, 60 * 120); // 120s

    /* Hero in characters[0] */
    writeAscii(psx, LOM_ADDR_HERO_RECORD, 'Shiloh');
    psx.writeU32(LOM_ADDR_HERO_RECORD + 0x20, 12 | (4800 << 8)); // Lv 12, EXP 4800
    psx.write(LOM_ADDR_HERO_RECORD + 0x24, 2, 185); // Saved Max HP
    psx.write(LOM_ADDR_HERO_RECORD + 0x26, 2, 12); // the copy of the weapon's power, out of date
    psx.write(LOM_ADDR_HERO_RECORD + LOM_CHARACTER.WEAPON_POWER, 2, 44);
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
export function mustState(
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
