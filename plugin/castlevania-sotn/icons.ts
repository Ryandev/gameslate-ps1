import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import {
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_ACCESSORY_DEF,
    SOTN_EQUIP_DEF,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_DRA_EQUIP_ICON_GFX_OFF,
    SOTN_DRA_EQUIP_ICON_PAL_OFF,
    SOTN_DRA_SUBWPN_ICON_STRIDE,
    SOTN_DRA_SUBWPN_ICONS_OFF,
    SOTN_FGAME_SUBWPN_CLUT_OFF,
    SOTN_TITLE_PATH,
} from './addresses.js';
import { SOTN_BAG_ITEMS, type SotnBagItem } from './equipment.js';
import { SOTN_KEY_GEAR, SOTN_RELICS, SOTN_SUBWEAPONS } from './items.js';
import { sotnHudHeartOutput } from './hud.js';
import { sotnTitleLogoOutput } from './logo.js';

/*
 * Extracts lossless 64x64 (4x nearest-neighbour scaled 16x16) WebP icons directly from the
 * player's Castlevania: Symphony of the Night US disc (`SLUS-00067`):
 * - All 30 Relic icons (`g_GfxEquipIcon` @ `DRA.BIN + 0x25324` + `g_PalEquipIcon` @ `0x388D4`).
 * - All 9 Sub-Weapon HUD icons (`D_800C4CEC..D_800C5190` @ `DRA.BIN + 0x24CEC` + CLUT `0x0173`
 *   @ `BIN/F_GAME.BIN + 0x40E60`).
 * - All 10 Key Progression Equipment icons (`Holy Glasses`, `Gold Ring`, `Silver Ring`,
 *   `Spike Breaker`, `Alucard Sword`, `Alucard Shield`, `Alucard Mail`, `Dragon Helm`,
 *   `Twilight Cloak`, `Shield Rod`) plus `sotn_icon_map` (`Castle Map` scroll icon `264/271`).
 * - Every other piece Alucard can carry (SOTN-47), by the `icon` and `iconPalette` its own def
 *   gives (`Equipment` at 0x2C, `Accessory` at 0x18).
 * - The title screen's logo, for the header (`logo.ts`).
 * - The HUD's heart, for the Hearts counter (`hud.ts`).
 */

const ICON_SIZE = 16;
const ICON_BYTES_4BPP = 0x80; // 16 * 16 / 2
const PAL_BYTES = 0x20; // 16 * u16 RGB5551
const ICON_SCALE = 4;

export interface SotnEquipDefFields {
    /** a hand item's `itemCategory`, a worn piece's `equipType` */
    readonly category: number;
    readonly icon: number;
    readonly palette: number;
}

/** A piece's category and picture, as its own def in DRA.BIN gives them. */
export function readEquipDefFields(dra: Uint8Array, piece: Pick<SotnBagItem, 'kind' | 'tableIndex'>): SotnEquipDefFields {
    const at =
        piece.kind === 'hand'
            ? SOTN_DRA_EQUIP_DEFS_OFF + piece.tableIndex * SOTN_DRA_EQUIP_STRIDE
            : SOTN_DRA_ACCESSORY_DEFS_OFF + piece.tableIndex * SOTN_DRA_ACCESSORY_STRIDE;
    const end = at + (piece.kind === 'hand' ? SOTN_DRA_EQUIP_STRIDE : SOTN_DRA_ACCESSORY_STRIDE);
    if (end > dra.length) throw new RangeError(`DRA.BIN truncated reading ${piece.kind} def ${piece.tableIndex}`);
    const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
    if (piece.kind === 'hand')
        return {
            category: view.getUint8(at + SOTN_EQUIP_DEF.itemCategory),
            icon: view.getUint16(at + SOTN_EQUIP_DEF.icon, true),
            palette: view.getUint16(at + SOTN_EQUIP_DEF.iconPalette, true),
        };
    return {
        category: view.getUint16(at + SOTN_ACCESSORY_DEF.equipType, true),
        icon: view.getUint16(at + SOTN_ACCESSORY_DEF.icon, true),
        palette: view.getUint16(at + SOTN_ACCESSORY_DEF.iconPalette, true),
    };
}

function readDiscFile(disc: PsxDisc, path: string): Uint8Array {
    const entry = disc.findFile(path);
    if (!entry || entry.size <= 0) {
        throw new Error(`${path} missing on Castlevania: Symphony of the Night disc`);
    }
    return disc.readRange(entry.lba, entry.size);
}

function decode16x164bpp(pixels4bpp: Uint8Array, paletteRgba: Uint8Array): Uint8Array {
    const rgba = new Uint8Array(ICON_SIZE * ICON_SIZE * 4);
    for (let y = 0; y < ICON_SIZE; y++) {
        const rowOff = y * 8;
        for (let x = 0; x < ICON_SIZE; x++) {
            const b = pixels4bpp[rowOff + (x >>> 1)] ?? 0;
            const cIdx = (x & 1) === 0 ? b & 0x0f : (b >>> 4) & 0x0f;
            if (cIdx === 0) continue;
            const dst = (y * ICON_SIZE + x) * 4;
            rgba.set(paletteRgba.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }
    return rgba;
}

/** The equipment sheet's picture `gfxIndex` in colour table `palIndex`. */
export function extractEquipSheetIcon(
    dra: Uint8Array,
    iconId: string,
    gfxIndex: number,
    palIndex: number,
): AssetOutput {
    const gfxOff = SOTN_DRA_EQUIP_ICON_GFX_OFF + gfxIndex * ICON_BYTES_4BPP;
    const palOff = SOTN_DRA_EQUIP_ICON_PAL_OFF + palIndex * PAL_BYTES;
    if (gfxOff + ICON_BYTES_4BPP > dra.length || palOff + PAL_BYTES > dra.length) {
        throw new Error(`DRA.BIN truncated reading icon ${gfxIndex}/${palIndex}`);
    }
    const palette = psxBgr555ToRgba(dra.subarray(palOff, palOff + PAL_BYTES));
    const rgba = decode16x164bpp(dra.subarray(gfxOff, gfxOff + ICON_BYTES_4BPP), palette);
    return psxIconOutput(iconId, rgba, ICON_SIZE, ICON_SIZE, ICON_SCALE);
}

/** A piece's picture, by the icon and colour table its own def names (SOTN-47). */
export function sotnEquipIconOutput(
    dra: Uint8Array,
    iconId: string,
    piece: Pick<SotnBagItem, 'kind' | 'tableIndex'>,
): AssetOutput {
    const def = readEquipDefFields(dra, piece);
    return extractEquipSheetIcon(dra, iconId, def.icon, def.palette);
}

export function extractSotnIcons(disc: PsxDisc): AssetOutput[] {
    const dra = readDiscFile(disc, 'DRA.BIN');
    const fGame = readDiscFile(disc, 'BIN/F_GAME.BIN');
    if (SOTN_FGAME_SUBWPN_CLUT_OFF + PAL_BYTES > fGame.length) {
        throw new Error('BIN/F_GAME.BIN truncated reading sub-weapon CLUT 0x0173');
    }
    const subwpnPal = psxBgr555ToRgba(
        fGame.subarray(SOTN_FGAME_SUBWPN_CLUT_OFF, SOTN_FGAME_SUBWPN_CLUT_OFF + PAL_BYTES),
    );

    const outputs: AssetOutput[] = [];

    for (const relic of SOTN_RELICS) {
        outputs.push(
            extractEquipSheetIcon(dra, relic.iconId, relic.draIconIndex, relic.draPaletteIndex),
        );
    }

    for (const sub of SOTN_SUBWEAPONS) {
        const recOff = SOTN_DRA_SUBWPN_ICONS_OFF + sub.subWeaponId * SOTN_DRA_SUBWPN_ICON_STRIDE;
        const pixOff = recOff + 4; // skip { u8 w=16, u8 h=16, u16 pad=0 }
        if (pixOff + ICON_BYTES_4BPP > dra.length) {
            throw new Error(`DRA.BIN truncated reading sub-weapon icon ${sub.subWeaponId}`);
        }
        const rgba = decode16x164bpp(dra.subarray(pixOff, pixOff + ICON_BYTES_4BPP), subwpnPal);
        outputs.push(psxIconOutput(sub.iconId, rgba, ICON_SIZE, ICON_SIZE, ICON_SCALE));
    }

    for (const gear of SOTN_KEY_GEAR) {
        outputs.push(
            extractEquipSheetIcon(dra, gear.iconId, gear.draIconIndex, gear.draPaletteIndex),
        );
    }

    for (const piece of SOTN_BAG_ITEMS) outputs.push(sotnEquipIconOutput(dra, piece.iconId, piece));

    /* the header's logo (theme.logo) */
    outputs.push(sotnTitleLogoOutput(readDiscFile(disc, SOTN_TITLE_PATH)));
    /* the Hearts counter's icon (SOTN-39) */
    outputs.push(sotnHudHeartOutput(fGame));

    return outputs;
}
