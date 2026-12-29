/*
 * PlayStation 1 Main RAM (`0x80000000..0x801FFFFF`, `2 MiB`) and ISO 9660 disc file offsets for
 * Chrono Trigger US (`Final Fantasy Chronicles - Chrono Trigger`, `SLUS-01363`, PS-X EXE CRC-32
 * `0x12d8bb23`, data-track SHA-1 `d169c65f4d2ed543ac9bcb961e429c04a2674f28`).
 *
 * All addresses and formats were derived via clean-room binary inspection and MIPS R3000A
 * disassembly of `SLUS_013.63`, `GAME1/*.BIN`, `GAME2/*.BIN`, `ROM.BIN`, `DATA/SUBMAP.DAT`, and
 * `IMAI/*.TIM`.
 *
 * Non-contiguous 3-segment SNES WRAM layout in PS1 Main RAM:
 * - `0x80010000..0x8001FFFF` (`64 KB`) -> SNES WRAM Bank `$7F:0000..$7F:FFFF`
 * - `0x80020000..0x8002DFFF` (`56 KB`) -> SNES WRAM Bank `$7E:2000..$7E:FFFF`
 * - `0x8002E000..0x8002FFFF` (`8 KB`)  -> SNES WRAM Bank `$7E:0000..$7E:1FFF`
 */

export const CT_GAME_ID = 'chrono-trigger';
export const CT_US_BUILD = 'SLUS-01363.12d8bb23';
export const CT_US_DATA_SHA1 = 'd169c65f4d2ed543ac9bcb961e429c04a2674f28';

export const PSX_KSEG0_BASE = 0x80000000;
export const PSX_RAM_BYTES = 0x200000;

export const psxOffset = (va: number): number => (va - PSX_KSEG0_BASE) >>> 0;

/** Translates a 24-bit SNES WRAM address (`0x7E0000..0x7FFFFF`) to its PS1 KSEG0 virtual address. */
export function snesWramToPs1(snesAddr: number): number {
    const bank = (snesAddr >>> 16) & 0xff;
    const off = snesAddr & 0xffff;
    if (bank === 0x7f) return (0x80010000 + off) >>> 0;
    if (bank === 0x7e) return (off < 0x2000 ? 0x8002e000 + off : 0x8001e000 + off) >>> 0;
    throw new RangeError(`Address 0x${snesAddr.toString(16)} is outside SNES WRAM ($7E..$7F)`);
}

export const CT_EXE_LOAD_VA = 0x80034500;
export const CT_EXE_TEXT_SIZE = 0x2e800;
/** `"GAME1\\KAZ.BIN\0\0\0"` stored at the very start of `SLUS_013.63` (`0x80034500`). */
export const CT_RESIDENT_SIG_WORD0 = 0x454d4147; // "GAME"
export const CT_RESIDENT_SIG_WORD1 = 0x414b5c31; // "1\\KA"

export const CT_OVERLAY = {
    NONE: 0x00,
    FIELD_KOK: 0x04, // GAME1/KOK.BIN
    WARP: 0x05, // GAME2/WARP.BIN (Time Gate tunnel)
    OVERWORLD_KAZ: 0x06, // GAME1/KAZ.BIN
    BATTLE_BTL: 0x07, // GAME1/BTL.BIN
    MENU: 0x08, // GAME1/MENU.BIN
    MINIGAME_MODE7: 0x09, // GAME2/MINIGAME.BIN (Title mode=2, GameOver mode=7|8, Epoch/Jetbike)
    MOVIE_FMV: 0x0a, // GAME2/MOVIE.BIN
    OMAKE_EXTRAS: 0x0b, // GAME2/OMAKE.BIN
    MC_READ: 0x0c, // GAME2/MC_READ.BIN
    MC_WRITE: 0x0d, // GAME2/MC_WRITE.BIN
    MC_SYSTM: 0x0e, // GAME2/MC_SYSTM.BIN
    SYSDEMO: 0x0f, // GAME2/SYSDEMO.BIN
    STAFF_CREDITS: 0x10, // GAME2/STAFF.BIN
} as const;

/*
 * Sources: clean-room disassembly of the retail overlays, which is a lead, not evidence
 * (memory-offsets.md, "The route without a usable decomp"). The run that confirmed an address is
 * named in the README's Verification; `evidence.ts` keeps every other address's values out of
 * the state until its run is recorded.
 */
export const CT_RAM = {
    /* Resident supervisor & active overlay dispatch */
    residentSig0: 0x80034500, // u32 LE == 0x454d4147 ("GAME")
    residentSig1: 0x80034504, // u32 LE == 0x414b5c31 ("1\KA")
    masterMode: 0x8006255c, // u32 LE: 0=Overworld, 1=Field, 2=Mode7, 0xFD=Title FileSelect, 0xFF=Boot/OP
    mode7Mirror: 0x80062640, // u16 LE mirror of Mode-7 sub-mode
    prevFieldMapId: 0x8006268c, // u16 LE previous Field mapId cached on exit to Overworld
    battleActive: 0x80062758, // u16 LE: 1 during active battle
    overlayId: 0x8009fc00, // u32 LE: 0x04..0x10 active overlay ID

    /* Segment 1: SNES $7F:0000..$7F:FFFF -> 0x80010000..0x8001FFFF */
    storyline: 0x80010000, // u8 monotonic main storyline progression (0x00..0xFF; >=0xD3 endgame side quests open)
    chestFlagsBase: 0x80010001, // u8[32] (256 bits) for all 249 treasure chests (LSB-first)
    chestFlagsBytes: 32,
    chestCount: 249, // bits, the first map 0's placeholder: the chests in GAME1/K_NEW3.BIN (addresses.test.ts counts them on the disc)
    questCronoRevivalAddr: 0x80010057, // bit 6 (0x40): set by the scene on Death Peak that brings Crono back
    silverPoints: 0x8001005f, // u8 (0..200) Millennial Fair Silver Points
    /* Gaspar's script (room 0x1D0) asks about these six to say which quests are still open
       (pickups.disc.test.ts); each came on in the shared save made after its own quest */
    questRainbowShellAddr: 0x800100a7, // bit 6 (0x40): the King's trial over
    questSunStoneAddr: 0x8001013a, // bit 6 (0x40): the Sun Stone taken in Sun Keep, 2300 A.D.
    questGenoDomeAddr: 0x8001013b, // bit 4 (0x10): Mother Brain defeated
    questFionasForestAddr: 0x8001019e, // bit 1 (0x02): Fiona's Shrine stands
    questOzziesFortAddr: 0x800101a1, // bit 7 (0x80): Ozzie's Fort cleared
    questNorthernRuinsAddr: 0x800101a3, // bit 6 (0x40): Cyrus laid to rest, the Masamune II won
    questBlackOmenAddr: 0x800101a8, // bit 7 (0x80): the Black Omen brought down

    /* Segment 2: SNES $7E:2000..$7E:FFFF -> 0x80020000..0x8002DFFF */
    inventoryIdsBase: 0x80020400, // u8[256] item IDs (0x00 = empty, 0x01..0xF1)
    inventoryQtysBase: 0x80020500, // u8[256] item quantities (1..99)
    inventorySlots: 256,

    charStatsBase: 0x80020600, // 7 * 0x50 bytes (0=Crono..6=Magus)
    charStatsStride: 0x50,
    charCount: 7,

    singleTechCountBase: 0x80020830, // u8[7] count (0..8)
    singleTechMaskBase: 0x80020837, // u8[7], a character each: the first Tech in the top bit
    doubleTechMaskBase: 0x8002083e, // u8[15], a pair each: its three Dual Techs in the top three bits
    doubleTechBytes: 15,
    tripleTechMaskBase: 0x8002084d, // u8[15], a trio each: its one Triple Tech in the top bit
    tripleTechBytes: 15,

    partySlot1: 0x80020980, // u8 (0..6, or >=7 / 0x80 = empty)
    partySlot2: 0x80020981, // u8
    partySlot3: 0x80020982, // u8
    partySlotCount: 9, // the three walking, then the six waiting
    reserveSlotsBase: 0x80020983, // u8[6]: a hero's id; 0x80 empty, 0x80 | id a hero who left it
    recruitedMask: 0x800209af, // u8, everyone who ever joined (it keeps those who left: ctRoster), MSB-first: 0x80=Crono, 0x40=Marle, 0x20=Lucca, 0x10=Robo, 0x08=Frog, 0x04=Ayla, 0x02=Magus

    customNamesBase: 0x80020c23, // 8 entries * 6B (5 chars 0xA0-based + 0x00): 0..6=PCs, 7=Epoch
    customNameStride: 6,
    goldU24: 0x80020c53, // u24 LE (0..9,999,999 G)

    /* Segment 3: SNES $7E:0000..$7E:1FFF -> 0x8002E000..0x8002FFFF */
    mapId: 0x8002e100, // u16 LE (& 0x01FF): 0x000..0x1EF Field, 0x1F0..0x1F7 Overworld
    spawnTileX: 0x8002e102, // u8 saved/transition tile X
    spawnTileY: 0x8002e103, // u8 saved/transition tile Y
    spawnFacing: 0x8002e104, // u8 (& 3): 0=Up, 1=Down, 2=Left, 3=Right
    leadPcSlotOffset: 0x8002e197, // u8 byte_off = slot * 2 (0x00..0x7E; 0x80 = none)
    pc2SlotOffset: 0x8002e199, // u8
    pc3SlotOffset: 0x8002e19b, // u8

    epochFlags: 0x8002e27e, // u16 LE (0x0002 = the party is aboard the Epoch)
    overworldPixelX: 0x8002e283, // u16 LE (0..1535 px)
    overworldPixelY: 0x8002e285, // u16 LE (0..1023 px)
    epochPixelX: 0x8002e290, // u16 LE
    epochPixelY: 0x8002e292, // u16 LE
    epochStatus: 0x8002e294, // u8 (0x80 = the party has the Epoch); the Dactyls' record follows at 0x8002e29a
    epochMapId: 0x8002e29f, // u16 LE (& 0x01FF) the map the Epoch is on, the End of Time's included

    mode7SubMode: 0x8002e384, // u8 (& 0x0F): 2=Pendulum Title, 7=Party Wipe GameOver, 8=1999 GameOver

    playTimeFrames: 0x8002e400, // u8 binary (0..59)
    playTimeSecs: 0x8002e401, // u8 binary (0..59)
    /* one decimal digit a byte, ones first, as the save writer (GAME2/MC_WRITE.BIN) reads them */
    playTimeMinOnes: 0x8002e402,
    playTimeMinTens: 0x8002e403,
    playTimeHourOnes: 0x8002e404,
    playTimeHourTens: 0x8002e405,

    /* Overworld objects (`KAZ.BIN`), 14 records; the leader's is the one its handler id names */
    overworldObjectsBase: 0x8002ec70,
    overworldObjectBytes: 0x40,
    overworldObjectCount: 14,

    /* 64-slot Field Entity SoA (`KOK.BIN`, stride = 2 bytes, off = slot * 2 in 0x00..0x7E; the
       X and Y arrays are 0x80 bytes apart) */
    fieldEntitySlots: 64,
    fieldEntityActiveBase: 0x8002f000, // u8 (bit 0 / != 0 when active)
    fieldEntityKindBase: 0x8002f100, // u8 CT_FIELD_KIND (0x80 = none); the byte after it is the character or foe
    fieldEntityTypeBase: 0x8002f200, // u8 entity priority / type
    fieldEntityColClassBase: 0x8002f500, // u8 collision / monster interaction class
    fieldEntityFacingBase: 0x8002f600, // u8 (& 3): 0=Up, 1=Down, 2=Left, 3=Right
    fieldEntityX88Base: 0x8002f800, // u16 LE 8.8 fixed-point tiles (pixelX = u16 >>> 4)
    fieldEntityY88Base: 0x8002f880, // u16 LE 8.8 fixed-point tiles (pixelY = u16 >>> 4)
} as const;

/*
 * A battle (`BTL.BIN`), only while its overlay is loaded: the SNES layout at its usual places.
 * It writes over the field's object table and gives it back afterwards from a copy, 0x1C920 bytes
 * down, which is where the camera stands meanwhile.
 */
export const CT_BATTLE = {
    fighters: 11, // three heroes in the party's order, then eight foes
    heroes: 3,
    recordsBase: 0x80023e2d, // a record each ($7E:5E2D), `CT_CHAR_OFF`'s id, HP and MP at its head
    recordBytes: 0x80,
    kindsBase: 0x80028eff, // u8[11] ($7E:AEFF) a hero's character or a foe's kind; 0xff once it falls
    rosterBase: 0x80028f0a, // u8[11] ($7E:AF0A) the same, kept when one falls
    noFighter: 0xff,
    screenXBase: 0x8002fd0c, // u8[11] ($7E:1D0C) where each stands on the screen, in pixels
    screenYBase: 0x8002fd23, // u8[11] ($7E:1D23)
    cameraTileX: 0x800133ea, // u8 the copy of $7E:1D0A, the camera's left edge in 8 px tiles
    cameraTileY: 0x800133ee, // u8 the copy of $7E:1D0E, its top edge
    cameraTilePx: 8,
    scroll: 0x80011508, // s16 x, y: how far the view has scrolled in this room; the pixels within a tile
    fieldCopyOffset: 0x1c920, // how far below the field's own object table its copy lies
    namesBase: 0x80176700, // every kind's name, each ended by 0
    namesBytes: 0x740,
} as const;

/** An Overworld object (`KAZ.BIN`): what drives it and which way it faces. */
export const CT_OVERWORLD_OBJECT = {
    handler: 0x00, // u16 LE
    facing: 0x28, // u8 (& 3), as on the field
    LEADER_HANDLER: 0x3404,
    EPOCH_HANDLER: 0x42dd,
} as const;

/** What a field object is (`fieldEntityKindBase`): 0 to 2 are the party, in its order. */
export const CT_FIELD_KIND = {
    PARTY_LAST: 2,
    RESERVE: 3, // a character of yours who isn't in the party, standing about
    PERSON: 4, // townspeople, and things drawn as objects (a save point)
    FOE: 5,
} as const;

export const CT_CHAR_OFF = {
    charId: 0x00, // u8
    ailments: 0x01, // u8 (0x80 = KO)
    hp: 0x03, // u16 LE
    maxHp: 0x05, // u16 LE
    mp: 0x07, // u16 LE
    maxMp: 0x09, // u16 LE
    basePow: 0x0b, // u8
    baseSta: 0x0c, // u8
    baseSpd: 0x0d, // u8
    baseMag: 0x0e, // u8
    baseHit: 0x0f, // u8
    baseEva: 0x10, // u8
    baseMDef: 0x11, // u8
    level: 0x12, // u8
    expU24: 0x13, // u24 LE
    nextTechTp: 0x17, // u16 LE
    helmId: 0x27, // u8
    armorId: 0x28, // u8
    weaponId: 0x29, // u8
    accessoryId: 0x2a, // u8
    nextLevelExp: 0x2b, // u16 LE, the party screen's NEXT: counts down to the next level, 0 at the last
    effPow: 0x36, // u8 (verified on 013350/screen.png & all 7 character structs at 0x80020600)
    effSta: 0x37, // u8 (`STAM 8` on 013350/screen.png)
    effSpd: 0x38, // u8 (`SPD 13` = base 12 + Bandana 1 on 013350/screen.png)
    effMag: 0x39, // u8 (`MGC 5` on 013350/screen.png)
    effHit: 0x3a, // u8 (`HIT 8` on 013350/screen.png)
    effEva: 0x3b, // u8 (`EV 8` on 013350/screen.png)
    effMDef: 0x3c, // u8 (`M DEF 2` on 013350/screen.png)
    attack: 0x3d, // u8 (`8` on 013350/screen.png)
    defense: 0x3e, // u8 (`16` on 013350/screen.png)
    effMaxHp: 0x3f, // u16 LE (`70` on 013350/screen.png)
} as const;

/*
 * The EXP each level takes (98 * u16 LE, the first for level 1), which refills `nextLevelExp` at a
 * level-up. Each overlay that uses it carries a copy at its own place (`ROM.BIN` 0xC22F1 on the
 * disc); in the field no place holds it dependably.
 */
export const CT_LEVEL_EXP_COUNT = 98;
export const CT_LEVEL_EXP_BY_OVERLAY: Readonly<Partial<Record<number, number>>> = {
    [CT_OVERLAY.OVERWORLD_KAZ]: 0x801822f1,
    [CT_OVERLAY.BATTLE_BTL]: 0x801722f1,
    [CT_OVERLAY.MENU]: 0x801a2634,
    [CT_OVERLAY.MC_READ]: 0x801a2634,
    [CT_OVERLAY.MC_WRITE]: 0x801a2634,
};

export const CT_DISC_FILES = {
    ROM_BIN: 'ROM.BIN',
    K_NEW3_BIN: 'GAME1/K_NEW3.BIN',
    KAZ_ROM_BIN: 'GAME1/KAZ_ROM.BIN',
    MC_WRITE_BIN: 'GAME2/MC_WRITE.BIN',
    SUBMAP_DAT: 'DATA/SUBMAP.DAT',
    PICCHARA_BIN: 'IMAI/PICCHARA.BIN',
    ICONS_8X8E_TIM: 'IMAI/8X8E.TIM',
    AGE_TIM: 'IMAI/AGE.TIM',
    YANBIN6_BIN: 'GAME1/YANBIN6.BIN',
} as const;

export const CT_DISC_OFFSETS = {
    /* GAME1/K_NEW3.BIN (184,320 B) */
    kNew3ItemNamesOff: 0x12400, // 244 * 11 B (byte 0 = icon glyph, bytes 1..10 = Encoding A name)
    kNew3ItemCount: 244,
    kNew3ItemEntryBytes: 11,
    kNew3TechNamesOff: 0x12e66, // 117 * 11 B (0 = blank, 1..116 = Player Techs)
    kNew3TechCount: 117,
    kNew3ChestPtrsOff: 0x1b000, // 513 * u16 (ptr - 0xF000 + 0x1B000 -> 249 * 4 B chests at 0x1B402)
    kNew3MapHeadersOff: 0x1d000, // 496 * 14 B Field Map Headers (byte 3 = colours, bytes 8..9 = script, bytes 10..13 = room tile bounds)
    kNew3RoomColoursOff: 0x1f4c0, // 210 B a set (7 rows * 15 colours, 15 bits each)
    roomColourBytes: 210,

    /* ROM.BIN (4,194,304 B) */
    romExitPtrsOff: 0x250000, // 513 * u16 (0x250000 + ptr -> 814 * 7 B Field Exits at 0x250402)
    romExitTableBytes: 0x1a44,
    romScriptPtrsOff: 0x36a000, // 3 B each, less 0xC00000 -> a room's SNES-LZ script (map header bytes 8..9 = which)
    romScriptPtrBase: 0xc00000,
    romFoesOff: 0xc4800, // 251 * 23 B: +0 HP (u16), +2 level, +16..19 how lightning, shadow, water and fire count
    romFoeCount: 251,
    romFoeBytes: 23,

    /* GAME1/YANBIN6.BIN (372,756 B): the battle's list of foes' names, as it lies in memory at `CT_BATTLE.namesBase` */
    yanbin6FoeNamesOff: 0x21714,

    /* GAME1/KAZ_ROM.BIN (655,360 B) */
    kazOverworldHdrPtrsOff: 0x7fd00, // 8 * u16 (+ 0x70000 -> 23 B Era Overworld headers)
    kazOverworldTilemapPtrsOff: 0x7ff20, // 8 * 3 B SNES-LZ pointers (12,288 B = 96x64 L2 + 96x64 L1)
    kazOverworldPropsPtrsOff: 0x7ff80, // 7 * 3 B SNES-LZ pointers (512 B terrain walkability)

    /* GAME2/MC_WRITE.BIN (63,024 B, loaded at 0x8009FC00) */
    mcWriteLoadVa: 0x8009fc00,
    mcWriteChapterPtrsOff: 0x0d85c, // 26 * u32 VAs -> 0x80 0xFF-terminated Encoding C strings
    mcWriteChapterCount: 26,
    mcWriteChapterStepsOff: 0x104, // 26 * 33 B (byte 0 = the storyline step the chapter starts at)
    mcWriteChapterStepBytes: 33,

    /* DATA/SUBMAP.DAT (22,319,104 B = 496 * 0xB000 B) */
    submapPackageBytes: 0x0b000,
    submapTrailerOff: 0x0a800, // 12 * u16 LE sub-chunk offsets (`u16[9]` = tilemap + RLE collision)
    fieldMapCount: 496,

    /* IMAI/PICCHARA.BIN (16 * 0x40800 B uncompressed 8bpp TIMs; 0..6 = Crono..Magus) */
    piccharaStrideBytes: 0x40800,
} as const;

/** A field room's script (`scripts.ts`), the same in memory as unpacked off the disc. */
export const CT_SCRIPT = {
    ram: 0x80012000,
    /* the longest real one is 5,882 B; the disc's stand-ins unpack to 479,761 */
    maxBytes: 0x2000,
    /* as much of the packed one as that can take */
    maxPackedBytes: 0x3000,
    maxObjects: 64,
    objectBytes: 32, // 16 * u16 entry points
    /* what `loadThing` (0x82) loads for each */
    sealedChestThing: 0xb7,
    sparkleThing: 0x70,
} as const;

export const CT_DEFAULT_PC_NAMES = [
    'Crono',
    'Marle',
    'Lucca',
    'Robo',
    'Frog',
    'Ayla',
    'Magus',
] as const;

/** Decodes Chrono Trigger's `0x80`-based fixed table encoding (Encoding A: `K_NEW3.BIN`). */
export function decodeCtFixedText(bytes: Uint8Array): string {
    const chars: string[] = [];
    for (const b of bytes) {
        if (b === 0x00) break;
        if (b >= 0x80 && b <= 0x99) chars.push(String.fromCharCode(65 + (b - 0x80)));
        else if (b >= 0x9a && b <= 0xb3) chars.push(String.fromCharCode(97 + (b - 0x9a)));
        else if (b >= 0xb4 && b <= 0xbd) chars.push(String.fromCharCode(48 + (b - 0xb4)));
        else if (b === 0xbe) chars.push('!');
        else if (b === 0xbf) chars.push('?');
        else if (b === 0xc0) chars.push('/');
        else if (b === 0xc1) chars.push('"');
        else if (b === 0xc2) chars.push(':');
        else if (b === 0xc3) chars.push("'");
        else if (b === 0xc4) chars.push('&');
        else if (b === 0xc5) chars.push('.');
        else if (b === 0xc6) chars.push(',');
        else if (b === 0xc7) chars.push('(');
        else if (b === 0xc8) chars.push(')');
        else if (b === 0xcb) chars.push('-');
        else if (b === 0xcc) chars.push('+');
        else if (b === 0xcd) chars.push('%');
        else if (b === 0xd8 || b === 0xef || b === 0xff) chars.push(' ');
    }
    return chars.join('').trim();
}

/**
 * Decodes Chrono Trigger PS1's `0x80`-based WRAM custom character/Epoch name encoding at
 * `0x80020C23..0x80020C52` (`0x80..0x99` = `A..Z`, `0x9A..0xB3` = `a..z`, `0xB4..0xBD` = `0..9`,
 * verified live in BizHawk 2.10 where `"Crono"` is `[0x82, 0xAB, 0xA8, 0xA7, 0xA8, 0x00]`).
 */
export function decodeCtWramName(bytes: Uint8Array, fallback: string): string {
    const chars: string[] = [];
    for (const b of bytes) {
        if (b === 0x00) break;
        if (b >= 0x80 && b <= 0x99) chars.push(String.fromCharCode(65 + (b - 0x80)));
        else if (b >= 0x9a && b <= 0xb3) chars.push(String.fromCharCode(97 + (b - 0x9a)));
        else if (b >= 0xb4 && b <= 0xbd) chars.push(String.fromCharCode(48 + (b - 0xb4)));
        else if (b === 0xbe) chars.push('!');
        else if (b === 0xbf) chars.push('?');
        else if (b === 0xc0) chars.push('/');
        else if (b === 0xc2) chars.push(':');
        else if (b === 0xc3) chars.push("'");
        else if (b === 0xc5) chars.push('.');
        else if (b === 0xcb) chars.push('-');
        else if (b === 0xd8 || b === 0xef || b === 0xff) chars.push(' ');
        else return fallback;
    }
    const trimmed = chars.join('').trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

/** Decodes PS1 proportional menu strings (`0x00`-based Encoding C, `0x80 0xFF`-terminated). */
export function decodeCtMenuText(bytes: Uint8Array, startOffset = 0): string {
    const chars: string[] = [];
    for (let i = startOffset; i < bytes.length; i++) {
        const b = bytes[i] ?? 0x80;
        if (b === 0x80 && (bytes[i + 1] ?? 0) === 0xff) break;
        if (b <= 0x19) chars.push(String.fromCharCode(65 + b));
        else if (b >= 0x1a && b <= 0x33) chars.push(String.fromCharCode(97 + (b - 0x1a)));
        else if (b >= 0x34 && b <= 0x3d) chars.push(String.fromCharCode(48 + (b - 0x34)));
        else if (b === 0x3e) chars.push('!');
        else if (b === 0x3f) chars.push('?');
        else if (b === 0x40) chars.push('/');
        else if (b === 0x42) chars.push(':');
        else if (b === 0x43) chars.push("'");
        else if (b === 0x45) chars.push('.');
        else if (b === 0x46) chars.push(',');
        else if (b === 0x4b) chars.push('-');
        else if (b === 0x58) chars.push(' ');
    }
    return chars.join('').trim();
}
