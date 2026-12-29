import { consolePsx } from '../fake-psx.js';
import { SH_CHARACTER, SH_COMBAT, SH_GAME_STATE, SH_ITEM, SH_RAM, SH_SAVE, SH_SYS_STATE, SH_WORK } from './addresses.js';
import { CONSTANTS, OFFSETS } from './decomp-addresses.js';
import { shSheetReader, type ShSheets } from './sheet-state.js';
import { li, MADE_UP_SHEETS, slti, sra, word } from './sheets/sheets.fixtures.js';

/* A console with made-up values in it: no save or dump of the game's is here. What could be read from
 * two places differs between them, so a test tells which was read. */

/** The player's health now, and the save's copy of it from the last save or change of place. */
export const HEALTH = { live: 62.5, saved: 88 } as const;
/** Rounds in the gun in hand, and what its slot in the inventory still says. */
export const ROUNDS = { live: 9, slot: 15, spare: 45 } as const;
export const FRAMES = 5000;
/** Where the game's arrow is on the old town's sheet for the player's place below, by the made-up numbers of `seedSheets`. */
export const ON_SHEET = { x: 320 + 2 * (-41.5 / 2 + 7), z: 240 + 2 * (-120.25 / 2 - 3) } as const;

const fixed = (value: number): number => Math.round(value * SH_CHARACTER.one);

/** The numbers in the main program that are the streets' scale of the old town, two metres to a pixel; and its lists of marks, on sheet 9 alone. */
function seedSheets(writeBytes: (guest: number, bytes: Uint8Array) => void): void {
    const streets = [word(0x80067a6c, slti(4)), word(0x80067aa8, sra(13)), word(0x80067ab0, li(7)), word(0x80067acc, li(-3))];
    for (const [address, bytes] of [...streets, ...MADE_UP_SHEETS]) writeBytes(address, Uint8Array.from(bytes));
}

/** The console's own tables of its paper maps. */
export const sheetsOf = ({ memory }: Pick<Console, 'memory'>): (() => ShSheets | null) => shSheetReader(memory);

export type Console = ReturnType<typeof seedShConsole>;

/** The items in the inventory, from its first slot on; the other slots empty. */
export function writeItems({ write }: Pick<Console, 'write'>, items: readonly (readonly [id: number, count: number])[]): void {
    for (let slot = 0; slot < SH_SAVE.itemSlots; slot++) {
        const [id, count] = items[slot] ?? [SH_ITEM.empty, 0];
        const at = SH_RAM.save + SH_SAVE.items + slot * SH_SAVE.itemBytes;
        write(at + SH_ITEM.id, 1, id);
        write(at + SH_ITEM.count, 1, count);
    }
}

export function setFlag({ memory, writeU32 }: Pick<Console, 'memory' | 'writeU32'>, flag: number): void {
    const at = SH_RAM.save + SH_SAVE.eventFlags + 4 * (flag >> 5);
    const word = memory.read(BigInt(at), 4)?.readUInt32LE(0) ?? 0;
    writeU32(at, (word | (1 << (flag & 31))) >>> 0);
}

/** Another being in record `slot`: its kind, its health and where it is, in metres. */
export function writeOther({ write }: Pick<Console, 'write'>, slot: number, kind: number, health: number, x = 0, z = 0): void {
    const base = SH_RAM.sysWork + SH_WORK.others + slot * SH_CHARACTER.bytes;
    write(base + SH_CHARACTER.kind, 1, kind);
    write(base + SH_CHARACTER.x, 4, fixed(x));
    write(base + SH_CHARACTER.z, 4, fixed(z));
    write(base + SH_CHARACTER.health, 4, fixed(health));
}

/** Harry in the first streets, gun in hand, with the game being played. */
export function seedShConsole(gameState: number = SH_GAME_STATE.play, sysState: number = SH_SYS_STATE.play, prevGameState: number = SH_GAME_STATE.loading) {
    const psx = consolePsx('test');
    const { write, writeU32 } = psx;
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => write(SH_RAM.save + offset, size, value);
    const work = (offset: number, size: 1 | 2 | 4, value: number): void => write(SH_RAM.sysWork + offset, size, value);

    writeU32(SH_RAM.gameState, gameState);
    writeU32(SH_RAM.prevGameState, prevGameState);
    writeU32(SH_RAM.sysWork + SH_WORK.sysState, sysState);
    writeU32(SH_RAM.frames, FRAMES);

    /* the copy the game restarts from: another place, other things */
    write(SH_RAM.gameWork + OFFSETS['s_GameWork.autosave'] + SH_SAVE.map, 1, CONSTANTS.MapIdx_MAP7_S00);
    write(SH_RAM.gameWork + OFFSETS['s_GameWork.autosave'] + SH_SAVE.items, 1, CONSTANTS.InvItemId_Katana);

    writeItems(psx, [
        [CONSTANTS.InvItemId_Handgun, ROUNDS.slot],
        [CONSTANTS.InvItemId_HandgunBullets, ROUNDS.spare],
        [CONSTANTS.InvItemId_HealthDrink, 3],
        [CONSTANTS.InvItemId_Flashlight, 1],
        [CONSTANTS.InvItemId_PocketRadio, 1],
        [CONSTANTS.InvItemId_HouseKey, 1],
    ]);
    seedSheets(psx.writeBytes);
    save(SH_SAVE.map, 1, CONSTANTS.MapIdx_MAP2_S00);
    save(SH_SAVE.sheet, 1, CONSTANTS.PaperMapIdx_OldTown);
    save(SH_SAVE.room, 1, 4);
    save(SH_SAVE.weapon, 1, CONSTANTS.InvItemId_Handgun);
    save(SH_SAVE.toggles, 4, CONSTANTS.ItemToggleFlag_RadioOn);
    save(SH_SAVE.sheets, 4, 1 << CONSTANTS.PaperMapIdx_OldTown);
    save(SH_SAVE.health, 4, fixed(HEALTH.saved));
    save(SH_SAVE.time, 4, fixed(3661.5));
    setFlag(psx, CONSTANTS.EventFlag_M0S01_CafeCutsceneStarted);
    setFlag(psx, CONSTANTS.EventFlag_M2S00_PickupDogHouseKey);

    work(SH_WORK.combat + SH_COMBAT.rounds, 1, ROUNDS.live);
    const player = SH_WORK.player;
    work(player + SH_CHARACTER.kind, 1, CONSTANTS.Chara_Harry);
    work(player + SH_CHARACTER.x, 4, fixed(-41.5));
    work(player + SH_CHARACTER.y, 4, fixed(-2));
    work(player + SH_CHARACTER.z, 4, fixed(120.25));
    work(player + SH_CHARACTER.facing, 2, 1024);
    work(player + SH_CHARACTER.health, 4, fixed(HEALTH.live));
    return psx;
}
