import { consolePsx } from '../fake-psx.js';
import { XG_CHAR_OFF, XG_FIELD_ENTITY, XG_GEAR_OFF, XG_OVERLAY, XG_RAM, XG_SIG, XG_US_CD1_BUILD, encodeXgCustomName } from './addresses.js';
import { XG_FIELD_SCRIPT_PTR, XG_FIELD_TEXT_PTR } from './talk.js';

/* A console in Sky City Shevat mid-game, as the live pack reads it: source.test.ts and manual.test.ts share it. */
const ACTOR_ARRAY_ADDR = 0x80110000;
const SCRIPT_ARRAY_ADDR = 0x80114000;

function writeBytes(psx: ReturnType<typeof consolePsx>, baseAddr: number, bytes: Uint8Array): void {
    for (let i = 0; i < bytes.byteLength; i++) {
        psx.write(baseAddr + i, 1, bytes[i] ?? 0);
    }
}

const FIELD_TEXT_ADDR = 0x80120000;
const FIELD_SCRIPT_ADDR = 0x80130000;
const word = (n: number): number[] => [n & 255, n >> 8];

/** Text as a field's lines hold it: `Name|what is said`, or only what is said. */
export function xgLine(text: string): number[] {
    const plain = (t: string) => [...encodeXgCustomName(t, t.length + 1)].slice(0, t.length);
    const [by = '', said] = text.split('|');
    return said === undefined ? [...plain(by), 0] : [...plain(by), 0x01, 0x58, ...plain(said), 0];
}

/** A field's script, `talks[actor]` being what each runs when talked to, and its lines. */
export function xgFieldBlocks(talks: ReadonlyMap<number, readonly number[]>, lines: ReadonlyArray<readonly number[]>) {
    const actors = Math.max(...talks.keys()) + 1;
    /* a byte first, as a slot at 0 is one an actor hasn't */
    const code = [0];
    const slots = Array.from({ length: actors * 32 }, () => 0);
    for (const [actor, ops] of talks) {
        slots[actor * 32 + 2] = code.length;
        code.push(...ops, 0);
    }
    const text: number[] = [];
    const starts = lines.map(line => {
        const at = 4 + lines.length * 2 + text.length;
        text.push(...line);
        return at;
    });
    return {
        script: Uint8Array.from([...Array.from({ length: 0x80 }, () => 0), ...word(actors), 0, 0, ...slots.flatMap(word), ...code]),
        text: Uint8Array.from([...word(lines.length - 1), 0, 0, ...starts.flatMap(word), ...text]),
    };
}

/** Puts a field's script and lines where the running game has them. */
export function seedXgTalk(psx: ReturnType<typeof consolePsx>, ...field: Parameters<typeof xgFieldBlocks>): void {
    const { script, text } = xgFieldBlocks(...field);
    psx.writeU32(XG_FIELD_TEXT_PTR, FIELD_TEXT_ADDR);
    psx.writeU32(XG_FIELD_SCRIPT_PTR, FIELD_SCRIPT_ADDR);
    psx.writeBytes(FIELD_TEXT_ADDR, text);
    psx.writeBytes(FIELD_SCRIPT_ADDR, script);
}

export function seedXgFieldConsole() {
    const psx = consolePsx(XG_US_CD1_BUILD);

    /* Resident PS-X EXE signature + Disc 1 */
    psx.write(XG_SIG.discNumberAddr, 2, 1);
    psx.writeU32(XG_SIG.overlayLoadPtrAddr, XG_SIG.overlayLoadExpected);
    psx.writeU32(XG_SIG.pc0Addr, XG_SIG.pc0Word0Expected);
    psx.writeU32(XG_SIG.pc0Addr + 4, XG_SIG.pc0Word1Expected);

    /* Active `field.ovl` (4) in Sky City Shevat (`Field 423`), free player control */
    psx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.field);
    psx.writeU32(XG_RAM.fieldMapNumber, 423);
    psx.write(XG_RAM.inMenuCleared, 1, 1);
    psx.writeU32(XG_RAM.menuOverlayGuard, 0);
    psx.write(XG_RAM.fieldTransitionDone, 1, 1);
    psx.write(XG_RAM.fieldMenuDisabled, 1, 0);
    psx.write(XG_RAM.fieldCompassDisabled, 1, 0);

    /* A save loaded 1m 37s after power-on. Playtime: 24h 15m 40s + 30 frames = 87,340,500 ms */
    psx.write(XG_RAM.timeVsyncMod60, 1, 12);
    psx.write(XG_RAM.sinceBootSeconds, 1, 37);
    psx.write(XG_RAM.sinceBootMinutes, 1, 1);
    psx.write(XG_RAM.sinceBootHours, 1, 0);
    psx.writeU32(XG_RAM.playTimeInVsync, ((24 * 60 + 15) * 60 + 40) * 60 + 30);

    /* Custom names: Fei (slot 0), Elly (slot 1), Citan (slot 2), Weltall-2 (slot 11+1 = 12) */
    writeBytes(psx, XG_RAM.customNamesBase + 0 * XG_RAM.customNameStride, encodeXgCustomName('Fei'));
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 1 * XG_RAM.customNameStride,
        encodeXgCustomName('Elly'),
    );
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 2 * XG_RAM.customNameStride,
        encodeXgCustomName('Citan'),
    );
    writeBytes(
        psx,
        XG_RAM.customNamesBase + 12 * XG_RAM.customNameStride,
        encodeXgCustomName('Weltall-2'),
    );

    /* Scenario progress `245` (Disc 2 "Broken Ties", Chapter index 54) + chest flag byte 448 mask 4 */
    psx.write(XG_RAM.fieldVarsBackup, 2, 245);
    psx.write(XG_RAM.fieldVarsLive, 2, 245);
    psx.write(XG_RAM.fieldVarsBackup + 448, 1, 0x04);
    psx.write(XG_RAM.fieldVarsLive + 448, 1, 0x04);

    /* Gold (`128,500 G`), Roster: Fei (0), Elly (1), Sword Citan (9), Adult Emeralda (10) */
    psx.writeU32(XG_RAM.gold, 128500);
    const partyBits = (1 << 0) | (1 << 1) | (1 << 9) | (1 << 10);
    psx.write(XG_RAM.partyMemberBits, 2, partyBits);
    psx.write(XG_RAM.partyFrameMask, 2, partyBits);
    psx.write(XG_RAM.currentParty, 1, 0);
    psx.write(XG_RAM.currentParty + 1, 1, 9);
    psx.write(XG_RAM.currentParty + 2, 1, 10);
    psx.write(XG_RAM.isOnGear, 1, 0);
    psx.write(XG_RAM.isOnGear + 1, 1, 0);
    psx.write(XG_RAM.isOnGear + 2, 1, 0);

    /* Fei (slot 0): Lv 58, HP 110/620 (<= 25% -> warning tone!), EP 38/50, Speed Shoes (124) equipped, Gear = Weltall-2 (1) */
    const feiBase = XG_RAM.charactersBase;
    psx.write(feiBase + XG_CHAR_OFF.hp, 2, 110);
    psx.write(feiBase + XG_CHAR_OFF.maxHp, 2, 620);
    psx.write(feiBase + XG_CHAR_OFF.ep, 2, 38);
    psx.write(feiBase + XG_CHAR_OFF.maxEp, 2, 50);
    psx.write(feiBase + XG_CHAR_OFF.level, 1, 58);
    psx.write(feiBase + XG_CHAR_OFF.nextLevelExp, 4, 70_123);
    psx.write(feiBase + XG_CHAR_OFF.atk, 1, 92);
    psx.write(feiBase + XG_CHAR_OFF.def, 1, 64);
    psx.write(feiBase + XG_CHAR_OFF.agi, 1, 13);
    psx.write(feiBase + XG_CHAR_OFF.eth, 1, 55);
    psx.write(feiBase + XG_CHAR_OFF.ethDef, 1, 51);
    psx.write(feiBase + XG_CHAR_OFF.accIds, 1, 124); // Speed Shoes equipped
    psx.write(feiBase + XG_CHAR_OFF.gearNum, 1, 1); // Weltall-2 (implies Weltall!)
    psx.write(XG_RAM.deathblowsBase, 2, 0xff80); // his first 9 Deathblows

    /* Elly (slot 1 -> Vierge 2), Sword Citan (slot 9 -> Fenrir 11, implies Heimdal!), Adult Emeralda (slot 10 -> Crescens 9) */
    psx.write(XG_RAM.charactersBase + 1 * XG_RAM.characterStride + XG_CHAR_OFF.gearNum, 1, 2);
    const citan9 = XG_RAM.charactersBase + 9 * XG_RAM.characterStride;
    psx.write(citan9 + XG_CHAR_OFF.hp, 2, 580);
    psx.write(citan9 + XG_CHAR_OFF.maxHp, 2, 580);
    psx.write(citan9 + XG_CHAR_OFF.gearNum, 1, 11); // El-Fenrir
    psx.write(XG_RAM.deathblowsBase + 9 * XG_RAM.deathblowStride, 2, 0xfc00); // his first 6 Deathblows
    psx.write(XG_RAM.charactersBase + 10 * XG_RAM.characterStride + XG_CHAR_OFF.gearNum, 1, 9);

    /* Weltall-2 (Gear slot 1): HP 15,200/17,700, Fuel 4,800/6,600, GNRS50 (100) equipped */
    const weltall2 = XG_RAM.gearsBase + 1 * XG_RAM.gearStride;
    psx.writeU32(weltall2 + XG_GEAR_OFF.hp, 15200);
    psx.writeU32(weltall2 + XG_GEAR_OFF.maxHp, 17700);
    psx.write(weltall2 + XG_GEAR_OFF.fuel, 2, 4800);
    psx.write(weltall2 + XG_GEAR_OFF.maxFuel, 2, 6600);
    psx.write(weltall2 + XG_GEAR_OFF.partIds, 1, 100); // GNRS50 equipped

    /* Bag Key Items (RPS + H&S + Tag Badges!), EtherDoubler (126), Frame HP90 (94) */
    const keyCodes = [0x4c, 0x4d, 0x4e, 0x63]; // RPS, H&S, Tag, Shevat Map
    keyCodes.forEach((code, idx) => {
        psx.write(XG_RAM.itemIds + idx, 1, code);
        psx.write(XG_RAM.itemQtys + idx, 1, 1);
    });
    psx.write(XG_RAM.charAccIds + 0, 1, 126); // EtherDoubler
    psx.write(XG_RAM.charAccQtys + 0, 1, 1);
    psx.write(XG_RAM.gearPartIds + 0, 1, 94); // Frame HP90
    psx.write(XG_RAM.gearPartQtys + 0, 1, 1);

    /* Live 3D Field Entities: actor 1 = Fei (player), actor 2 = Citan companion, actor 3 = hidden prop, actor 4 = Shevat NPC */
    psx.writeU32(XG_RAM.fieldTotalActors, 5);
    psx.writeU32(XG_RAM.fieldActorArrayPtr, ACTOR_ARRAY_ADDR);
    psx.writeU32(XG_RAM.fieldPlayerActorIdx, 1);

    const writeFieldActor = (
        idx: number,
        eFlags: number,
        f4Flags: number,
        x: number,
        y: number,
        z: number,
        rot: number,
        pcId: number,
    ) => {
        const eo = ACTOR_ARRAY_ADDR + idx * XG_FIELD_ENTITY.stride;
        const so = SCRIPT_ARRAY_ADDR + idx * 0x180;
        psx.writeU32(eo + XG_FIELD_ENTITY.scriptPtrOff, so);
        psx.write(eo + XG_FIELD_ENTITY.flagsOff, 2, eFlags);
        psx.writeU32(so + 4, f4Flags);
        psx.writeU32(so + XG_FIELD_ENTITY.posVxOff, (x << 16) >>> 0);
        psx.writeU32(so + XG_FIELD_ENTITY.posVyOff, (y << 16) >>> 0);
        psx.writeU32(so + XG_FIELD_ENTITY.posVzOff, (z << 16) >>> 0);
        psx.write(so + XG_FIELD_ENTITY.rotSpriteOff, 2, rot);
        psx.write(so + XG_FIELD_ENTITY.pcCharIdOff, 1, pcId);
    };

    writeFieldActor(1, 0x240, 0, 240, -12, -380, 0, 0); // Fei facing East (rot 0 -> 90 deg)
    writeFieldActor(2, 0x240, 0, 180, -12, -380, 0, 9); // Citan companion
    writeFieldActor(3, 0x260, 0x800, 0, 0, 0, 0, 2); // Hidden unused party slot -> excluded!
    writeFieldActor(4, 0x241, 0, -90, 0, 150, 3072, 0xff); // Visible NPC facing North (rot 3072 -> 0 deg)
    seedXgTalk(psx, new Map([[4, [0xd2, 0, 0, 0]]]), [xgLine('Tester|Hello')]);

    return psx;
}
