/*
 * What a row of the switches' tables says (`switches-castle.ts`, `switches-inverted.ts`), and the
 * castle flags the rows name. Where each stands isn't here: the extractor reads it on the player's
 * PC (SOTN-55).
 */

/** `CastleFlagOffsets`' names (`include/castle_flags.h`), held to it by `addresses.test.ts`. */
export const SOTN_SWITCH_FLAG = {
    CEN_OPEN: 0x00,
    NO4_OPEN: 0x01,
    NO1_ELEVATOR_ACTIVATED: 0x10,
    NO1_SECRET_WALL_BROKEN: 0x12,
    NO2_SECRET_WALL_OPEN: 0x20,
    NO2_SECRET_CEILING_OPEN: 0x21,
    NO4_TO_NP3_SHORTCUT: 0x30,
    NO0_TO_NP3_SHORTCUT: 0x31,
    WRP_TO_NP3_SHORTCUT: 0x32,
    JEWEL_SWORD_ROOM_STEPS: 0x33,
    DEATH_STAIRWAY_BROKEN: 0x38,
    JEWEL_SWORD_ROOM_OPEN: 0x3a,
    CAT_LEFT_SECRET_WALL_OPEN: 0x40,
    CAT_RIGHT_SECRET_WALL_OPEN: 0x41,
    CAT_SPIKE_ROOM_LIT: 0x42,
    SPIKE_BREAKER_SECRET: 0x44,
    CHI_DEMON_SWITCH: 0x50,
    CHI_SECRET_WALL_OPEN: 0x51,
    NO2_TO_DAI_SHORTCUT: 0x60,
    LIB_BOOKSHELF_SECRET: 0x70,
    NZ0_SECRET_WALL_OPEN: 0x81,
    NZ0_SECRET_FLOOR_OPEN: 0x82,
    NZ0_CANNON_WALL_SHORTCUT: 0x83,
    TOP_SECRET_WALL_1_BROKEN: 0x91,
    TOP_SECRET_WALL_2_BROKEN: 0x92,
    TOP_SECRET_STAIRS: 0x94,
    NZ1_LOWER_WALL_OPEN: 0xa1,
    NZ1_UPPER_WALL_OPEN: 0xa2,
    NZ1_STATUE_ROOM_BREAKABLE_WALLS: 0xa3,
    ARE_TO_DAI_SHORTCUT: 0xb1,
    ARE_ELEVATOR_ACTIVATED: 0xb2,
    ARE_SECRET_CEILING_OPEN: 0xb3,
    NO4_WATER_BLOCKED: 0xc1,
    FERRYMAN_GATE_OPEN: 0xc2,
    NO4_SECRET_FLOOR_OPEN: 0xc4,
    NO4_SECRET_WALL_OPEN: 0xc6,
    NO4_SKELETON_APE_AND_BRIDGE: 0xc7,
    RNO1_SECRET_WALL_BROKEN: 0x18,
    RNO2_SECRET_WALL_OPEN: 0x28,
    RNO2_SECRET_FLOOR_OPEN: 0x29,
    JEWEL_ROOM_STEPS: 0x3b,
    INV_DEATH_STAIRWAY_BROKEN: 0x3c,
    JEWEL_ROOM_OPEN: 0x3d,
    RCAT_RIGHT_SECRET_WALL_OPEN: 0x48,
    RCAT_SECRET_WALL_BROKEN: 0x49,
    RCAT_LEFT_SECRET_WALL_OPEN: 0x4b,
    RCHI_DEMON_SWITCH: 0x58,
    RCHI_SECRET_WALL_OPEN: 0x59,
    RNZ0_SECRET_WALL_OPEN: 0x88,
    RNZ0_SECRET_CEILING_OPEN: 0x89,
    RTOP_SECRET_WALL_1_BROKEN: 0x98,
    RTOP_SECRET_WALL_2_BROKEN: 0x99,
    RNZ1_LOWER_WALL_OPEN: 0xa9,
    RNZ1_UPPER_WALL_OPEN: 0xaa,
    RNZ1_STATUE_ROOM_BREAKABLE_WALLS: 0xab,
    RARE_SECRET_FLOOR_OPEN: 0xb8,
    RNO4_SECRET_CEILING_OPEN: 0xca,
    RNO4_SECRET_WALL_OPEN: 0xcb,
    RCEN_OPEN: 0xe4,
} as const;
export type SotnSwitchFlag = keyof typeof SOTN_SWITCH_FLAG;

/** A byte of `g_CastleFlags`, by the decomp's name for it: any bit of it, or the one numbered. */
export interface SotnSwitchBit {
    readonly flag: SotnSwitchFlag;
    readonly bit?: number;
}

/**
 * When the pin is named: 'seen' once the game's map shows its cell, or a cell of what `seenWith`
 * names. A hidden thing only once it was found: a flag says so (with `andSeen`, its cell on the
 * game's map too, where the first castle's twin sets the same flag), or, for one no flag records, the
 * game's map shows the cell on its other side.
 */
export type SotnSwitchReveal = 'seen' | { readonly found: SotnSwitchBit; readonly andSeen?: true } | { readonly beyond: 'left' | 'right' };

/** What it is, which picks the Map Options switch its pin is under. */
export type SotnSwitchKind = 'switch' | 'elevator' | 'gate' | 'hiddenWay';

export interface SotnSwitchRow {
    readonly id: string;
    readonly label: string;
    /** our own words for its card */
    readonly context: string;
    readonly kind: SotnSwitchKind;
    /** the place of its code in the stage's `EntityUpdates[]`, plus one, and that code's name */
    readonly entityId: number;
    readonly code: string;
    readonly params?: number;
    /** how many places the disc gives it (1 unless said): more or fewer is a misread */
    readonly places?: number;
    /** its code stands it somewhere else than the layout says: the disc's own code is run to tell where */
    readonly placedByCode?: true;
    /** the flag set when it's done */
    readonly doneBy?: SotnSwitchBit;
    /** the code that sets that flag, when it isn't the thing's own */
    readonly setBy?: string;
    readonly reveal: SotnSwitchReveal;
    /** ids whose places name this one too: the lift that won't run names the lever that starts it */
    readonly seenWith?: readonly string[];
}

export interface SotnSwitchSpec extends SotnSwitchRow {
    readonly zoneId: string;
    readonly stageDir: string;
}

/** One zone's rows, from the stage that places them. */
export const zoneSwitches = (zoneId: string, stageDir: string, rows: readonly SotnSwitchRow[]): SotnSwitchSpec[] =>
    rows.map(row => ({ ...row, zoneId, stageDir }));
