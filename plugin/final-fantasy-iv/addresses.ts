/*
 * The first US release of Final Fantasy Chronicles' first disc. The game is the Super Nintendo's own program, turned
 * routine by routine into the PlayStation's: it still names each value by where the older console kept it, and a few
 * helper routines say where that is in this one's memory. So the numbers below are the older console's, `ffivRam` is what
 * those helpers do, and program.disc.test.ts runs the disc's own helpers against it (README).
 */
export const FFIV_BUILD = 'SLUS-01360.29b021c5';

/** Where the program is in memory, and its helpers: they take the bank and the offset the older console would have used. */
export const FFIV_PROGRAM = { base: 0x800f2400, header: 0x800, helper: 0x800f3b04, bank: 0x1f8003d2 } as const;
/** The cartridge, as the disc has it: its first quarter megabyte was program and is left out. */
export const FFIV_CARTRIDGE = { file: 'ENGBIN/FF4.BIN', from: 0x44000, bytes: 0xbc000 } as const;

const LOW_BYTES = 0x2000;
const BANK_BYTES = 0x10000;
/** Where a value of the older console's working memory is in this one's: its first 8 KB, the rest of that bank, and the second bank. */
export const ffivRam = (address: number): number => (address < LOW_BYTES ? 0x800d0000 : address < BANK_BYTES ? 0x800d2400 : 0x800e2400 - BANK_BYTES) + address;

/** What a saved game holds, all of it in one stretch of the working memory. */
export const FFIV_SAVE = {
    from: 0x1000,
    to: 0x1730,
    /** Five places in the party, 64 bytes each. */
    party: 0x1000,
    events: 0x1280,
    eventBytes: 0x20,
    chests: 0x12a0,
    chestBytes: 0x40,
    /** 48 places in the bag: a thing and how many. */
    bag: 0x1440,
    bagSlots: 48,
    /** Thirteen lists of 24 spells. */
    spells: 0x1560,
    gil: 0x16a0,
    /** Pictures shown since the last whole second, then the seconds. */
    pictures: 0x16a3,
    seconds: 0x16a4,
    /** 0 to 2 a world, 3 a place. */
    where: 0x1700,
    /** 1 for a place of the second 256, and on any world but the first. */
    half: 0x1701,
    map: 0x1702,
    vehicle: 0x1704,
    facing: 0x1705,
    x: 0x1706,
    y: 0x1707,
} as const;
export const FFIV_IN_A_PLACE = 3;

/** What sorts the bag and what throws things away: every game that is begun or loaded has them in it from the first moment. */
export const FFIV_BAG_TOOLS: readonly number[] = [254, 255];

/** The five as the game's menu has them, from the top: which of the kept places each is. Who comes first is drawn walking. */
export const FFIV_LINE = [1, 3, 0, 4, 2] as const;
/** One place in the party. */
export const FFIV_MEMBER = {
    bytes: 0x40, count: 5, who: 0x0, whoBits: 0x1f, level: 0x2, hp: 0x7, maxHp: 0x9, mp: 0xb, maxMp: 0xd,
    head: 0x30, body: 0x31, arms: 0x32, right: 0x33, left: 0x35, experience: 0x37,
} as const;

/**
 * Which part of the program runs, by where it sent the older console's picture interrupt: the bank of that routine. The
 * walking about and the menus are the first bank's.
 */
export const FFIV_RUNNING = { at: 0x203, walking: 0x00, fight: 0x02, scene: 0x13 } as const;
/** While a fight goes on each of the five is kept twice as wide, laid out as before, and copied back when it is over. */
export const FFIV_FIGHT = { from: 0x2000, bytes: 0x80 } as const;

/** Where the cartridge has what the maps are made of. */
export const FFIV_ROM = {
    /** 13 bytes a map. */
    maps: 0xa9c84,
    mapBytes: 13,
    layouts: 0xb8000,
    laterLayouts: 0xc0000,
    /** Four small tiles to a square, and what each square is to walk on. */
    squares: 0xa1e00,
    kinds: 0xa0e00,
    graphics: 0xf0000,
    graphicsBanks: 0xab104,
    moving: 0xfb9c0,
    movingSets: 0xacb4f,
    /** The windows' sixteen colours are the first; a map's own follow. */
    windowColours: 0x687d0,
    colours: 0xa5e10,
    triggers: 0xa8200,
    triggerData: 0xa8500,
    worldTriggers: 0xa8000,
    worldTriggerData: 0xa8006,
    worldSquares: 0xa0000,
    worldGraphics: 0xe8000,
    worldColourRows: 0xa0600,
    worldColours: 0xa0900,
    worldKinds: 0xa0a80,
    names: 0x9cc30,
    items: 0x78000,
    events: 0x90000,
    eventData: 0x90200,
    spells: 0x78900,
    spellBytes: 6,
    /** For each list of spells, a level and what it brings, two bytes each. */
    spellLevels: 0x7c700,
} as const;
