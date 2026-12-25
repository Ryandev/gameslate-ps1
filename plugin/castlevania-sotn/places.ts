/*
 * Castle zones, Prologue, Warp networks, and Boss overlay -> parent zone mapping for
 * Castlevania: Symphony of the Night (`SLUS-00067`).
 */

export interface SotnZoneSpec {
    readonly id: string;
    readonly name: string;
    readonly inverted: boolean;
    /** Primary `ST/<dir>/<dir>.BIN` directory on disc for room & collision extraction. */
    readonly stageDir: string;
    /** Additional `ST/<dir>/<dir>.BIN` variants whose rooms belong to this zone (`NO3` + `NP3`). */
    readonly extraStageDirs?: readonly string[];
    /** `g_StageId` values (including alt/demo and dedicated boss overlays) that resolve here. */
    readonly stageIds: readonly number[];
}

export const SOTN_ZONES: readonly SotnZoneSpec[] = [
    /* Prologue */
    {
        id: 'prologue-bloodlines',
        name: 'Prologue (Richter, 1792)',
        inverted: false,
        stageDir: 'ST0',
        stageIds: [0x1f],
    },
    /* Normal Castle (15 zones + Nightmare) */
    {
        id: 'castle-entrance',
        name: 'Castle Entrance',
        inverted: false,
        stageDir: 'NP3',
        extraStageDirs: ['NO3'],
        stageIds: [0x07, 0x41],
    },
    {
        id: 'alchemy-laboratory',
        name: 'Alchemy Laboratory',
        inverted: false,
        stageDir: 'NZ0',
        stageIds: [0x0c, 0x13],
    },
    {
        id: 'marble-gallery',
        name: 'Marble Gallery',
        inverted: false,
        stageDir: 'NO0',
        stageIds: [0x00, 0x10, 0x17], // 0x17 = Maria Clock Room cutscene overlay
    },
    {
        id: 'outer-wall',
        name: 'Outer Wall',
        inverted: false,
        stageDir: 'NO1',
        stageIds: [0x01, 0x0f, 0x1a], // 0x1a = Doppleganger10 boss overlay
    },
    {
        id: 'long-library',
        name: 'Long Library',
        inverted: false,
        stageDir: 'LIB',
        stageIds: [0x02, 0x15],
    },
    {
        id: 'olroxs-quarters',
        name: "Olrox's Quarters",
        inverted: false,
        stageDir: 'NO2',
        stageIds: [0x04, 0x1e], // 0x1e = Olrox boss overlay
    },
    {
        id: 'royal-chapel',
        name: 'Royal Chapel',
        inverted: false,
        stageDir: 'DAI',
        stageIds: [0x06, 0x19], // 0x19 = Hippogryph boss overlay
    },
    {
        id: 'colosseum',
        name: 'Colosseum',
        inverted: false,
        stageDir: 'ARE',
        stageIds: [0x0a, 0x1c], // 0x1c = Minotaur & Werewolf boss overlay
    },
    {
        id: 'castle-keep',
        name: 'Castle Keep',
        inverted: false,
        stageDir: 'TOP',
        stageIds: [0x0b, 0x4b, 0x18], // 0x18 = Richter Belmont boss overlay
    },
    {
        id: 'clock-tower',
        name: 'Clock Tower',
        inverted: false,
        stageDir: 'NZ1',
        stageIds: [0x0d, 0x14],
    },
    {
        id: 'underground-caverns',
        name: 'Underground Caverns',
        inverted: false,
        stageDir: 'NO4',
        stageIds: [0x09, 0x1b], // 0x1b = Scylla boss overlay
    },
    {
        id: 'nightmare',
        name: 'Nightmare',
        inverted: false,
        stageDir: 'DRE',
        stageIds: [0x12], // Succubus dream arena
    },
    {
        id: 'abandoned-mine',
        name: 'Abandoned Mine',
        inverted: false,
        stageDir: 'CHI',
        stageIds: [0x05, 0x16], // 0x16 = Cerberus boss overlay
    },
    {
        id: 'catacombs',
        name: 'Catacombs',
        inverted: false,
        stageDir: 'CAT',
        stageIds: [0x03, 0x1d], // 0x1d = Granfaloon / Legion boss overlay
    },
    {
        id: 'center-cube',
        name: 'Castle Center',
        inverted: false,
        stageDir: 'CEN',
        stageIds: [0x08],
    },
    {
        id: 'castle-warp',
        name: 'Castle Warp Rooms',
        inverted: false,
        stageDir: 'WRP',
        stageIds: [0x0e],
    },
    /* Inverted Castle (15 zones) */
    {
        id: 'reverse-entrance',
        name: 'Reverse Entrance',
        inverted: true,
        stageDir: 'RNO3',
        stageIds: [0x27],
    },
    {
        id: 'necromancy-laboratory',
        name: 'Necromancy Laboratory',
        inverted: true,
        stageDir: 'RNZ0',
        stageIds: [0x2c, 0x3d], // 0x3d = Beelzebub boss overlay
    },
    {
        id: 'black-marble-gallery',
        name: 'Black Marble Gallery',
        inverted: true,
        stageDir: 'RNO0',
        stageIds: [0x20],
    },
    {
        id: 'reverse-outer-wall',
        name: 'Reverse Outer Wall',
        inverted: true,
        stageDir: 'RNO1',
        stageIds: [0x21, 0x3a], // 0x3a = The Creature boss overlay
    },
    {
        id: 'forbidden-library',
        name: 'Forbidden Library',
        inverted: true,
        stageDir: 'RLIB',
        stageIds: [0x22],
    },
    {
        id: 'death-wings-lair',
        name: "Death Wing's Lair",
        inverted: true,
        stageDir: 'RNO2',
        stageIds: [0x24, 0x37], // 0x37 = Akmodan II boss overlay
    },
    {
        id: 'anti-chapel',
        name: 'Anti-Chapel',
        inverted: true,
        stageDir: 'RDAI',
        stageIds: [0x26, 0x3b], // 0x3b = Medusa boss overlay
    },
    {
        id: 'reverse-colosseum',
        name: 'Reverse Colosseum',
        inverted: true,
        stageDir: 'RARE',
        stageIds: [0x2a, 0x3e], // 0x3e = Fake Trevor, Grant & Sypha boss overlay
    },
    {
        id: 'reverse-keep',
        name: 'Reverse Keep',
        inverted: true,
        stageDir: 'RTOP',
        stageIds: [0x2b],
    },
    {
        id: 'reverse-clock-tower',
        name: 'Reverse Clock Tower',
        inverted: true,
        stageDir: 'RNZ1',
        stageIds: [0x2d, 0x35],
    },
    {
        id: 'reverse-caverns',
        name: 'Reverse Caverns',
        inverted: true,
        stageDir: 'RNO4',
        stageIds: [0x29, 0x39], // 0x39 = Doppleganger40 boss overlay
    },
    {
        id: 'cave',
        name: 'Cave',
        inverted: true,
        stageDir: 'RCHI',
        stageIds: [0x25, 0x3c], // 0x3c = Death boss overlay
    },
    {
        id: 'floating-catacombs',
        name: 'Floating Catacombs',
        inverted: true,
        stageDir: 'RCAT',
        stageIds: [0x23, 0x36], // 0x36 = Galamoth boss overlay
    },
    {
        id: 'reverse-center',
        name: 'Reverse Castle Center',
        inverted: true,
        stageDir: 'RCEN',
        stageIds: [0x28, 0x38], // 0x38 = Shaft & Dracula final boss overlay
    },
    {
        id: 'reverse-warp',
        name: 'Reverse Warp Rooms',
        inverted: true,
        stageDir: 'RWRP',
        stageIds: [0x2e],
    },
];

const STAGE_TO_ZONE = new Map<number, SotnZoneSpec>();
const ID_TO_ZONE = new Map<string, SotnZoneSpec>();
for (const zone of SOTN_ZONES) {
    ID_TO_ZONE.set(zone.id, zone);
    for (const sid of zone.stageIds) {
        STAGE_TO_ZONE.set(sid, zone);
    }
}

export const SOTN_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries(
    SOTN_ZONES.map(z => [z.id, z.name]),
);

export function getSotnZone(id: string): SotnZoneSpec {
    const zone = SOTN_ZONES.find(z => z.id === id);
    if (!zone) throw new Error(`unknown Castlevania: SotN zone "${id}"`);
    return zone;
}

export function sotnZoneForStageId(stageId: number): SotnZoneSpec | null {
    return STAGE_TO_ZONE.get(stageId) ?? null;
}

export function sotnLocationName(locationId: string): string {
    if (locationId === 'menus') return 'Menus';
    return ID_TO_ZONE.get(locationId)?.name ?? locationId;
}

/** Whether the game's castle map draws the zone: the prologue and the nightmare it doesn't, nor counts their rooms. */
export const isZoneOnCastleMap = (id: string): boolean => id !== 'prologue-bloodlines' && id !== 'nightmare';

/**
 * Whether the stage is a zone's own, which lists all its rooms, not an overlay for one fight or scene
 * there: a zone's own stage has its first id, and each it adds the next.
 */
export function isZoneOwnStage(stageId: number): boolean {
    const zone = sotnZoneForStageId(stageId);
    return zone !== null && zone.stageIds.indexOf(stageId) <= (zone.extraStageDirs?.length ?? 0);
}

export function sotnIsInvertedStage(stageId: number): boolean {
    return stageId >= 0x20 && stageId < 0x40;
}
