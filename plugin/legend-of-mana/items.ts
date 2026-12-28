/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
/*
 * Legend of Mana (SLUS-01013) 26 Land Make Artifacts, 8 Mana Spirits, and 68 Teardrop Crystal
 * Events. Event titles are stored as neutral numbered fallbacks in git and overlaid with official
 * disc-extracted English titles from `BIN/MENU.BIN` (`events` labels asset) at asset extraction
 * time, keeping zero copyrighted diary/quest prose in the repository.
 */

export interface LomArtifactSpec {
    readonly id: string;
    readonly landId: number;
    readonly label: string;
    readonly short: string;
    readonly landName: string;
    readonly iconId: string;
}

export const LOM_ARTIFACTS: readonly LomArtifactSpec[] = [
    { id: 'artifact_mailbox', landId: 0, label: 'Mailbox', short: 'Mail', landName: 'Home', iconId: 'lom_artifact_0' },
    { id: 'artifact_colorblocks', landId: 1, label: 'Colorblocks', short: 'Block', landName: 'Domina', iconId: 'lom_artifact_1' },
    { id: 'artifact_flame', landId: 2, label: 'Flame', short: 'Flame', landName: 'Gato Grottoes', iconId: 'lom_artifact_2' },
    { id: 'artifact_rusty_anchor', landId: 3, label: 'Rusty Anchor', short: 'Anchr', landName: 'Polpota Harbor', iconId: 'lom_artifact_3' },
    { id: 'artifact_firefly_lamp', landId: 4, label: 'Firefly Lamp', short: 'Lamp', landName: 'Lumina', iconId: 'lom_artifact_4' },
    { id: 'artifact_tome_of_magic', landId: 5, label: 'Tome of Magic', short: 'Tome', landName: 'Geo', iconId: 'lom_artifact_5' },
    { id: 'artifact_torch_of_coral', landId: 7, label: 'Torch of Coral', short: 'Coral', landName: 'Madora Beach', iconId: 'lom_artifact_7' },
    { id: 'artifact_bottled_spirit', landId: 8, label: 'Bottled Spirit', short: 'Bottl', landName: 'Ulkan Mines', iconId: 'lom_artifact_8' },
    { id: 'artifact_dragonbone', landId: 9, label: 'Dragonbone', short: 'Bone', landName: 'The Bone Fortress', iconId: 'lom_artifact_9' },
    { id: 'artifact_stone_eye', landId: 10, label: 'Stone Eye', short: 'Eye', landName: 'Lake Kilma', iconId: 'lom_artifact_10' },
    { id: 'artifact_moons_mirror', landId: 11, label: "Moon's Mirror", short: 'Mirr', landName: 'Tower of Leires', iconId: 'lom_artifact_11' },
    { id: 'artifact_green_cane', landId: 12, label: 'Green Cane', short: 'Cane', landName: 'The White Forest', iconId: 'lom_artifact_12' },
    { id: 'artifact_jade_egg', landId: 13, label: 'Jade Egg', short: 'Jade', landName: 'Mekiv Caverns', iconId: 'lom_artifact_13' },
    { id: 'artifact_skull_lantern', landId: 15, label: 'Skull Lantern', short: 'Skull', landName: 'Norn Peaks', iconId: 'lom_artifact_15' },
    { id: 'artifact_trembling_spoon', landId: 16, label: 'Trembling Spoon', short: 'Spoon', landName: 'The Underworld', iconId: 'lom_artifact_16' },
    { id: 'artifact_sand_rose', landId: 17, label: 'Sand Rose', short: 'Rose', landName: 'Duma Desert', iconId: 'lom_artifact_17' },
    { id: 'artifact_wheel', landId: 18, label: 'Wheel', short: 'Wheel', landName: 'Luon Highway', iconId: 'lom_artifact_18' },
    { id: 'artifact_broken_doll', landId: 19, label: 'Broken Doll', short: 'Doll', landName: 'Junkyard', iconId: 'lom_artifact_19' },
    { id: 'artifact_medallion', landId: 21, label: 'Medallion', short: 'Medal', landName: 'Jungle', iconId: 'lom_artifact_21' },
    { id: 'artifact_brooch_of_love', landId: 24, label: 'Brooch of Love', short: 'Broch', landName: 'Lucemia', iconId: 'lom_artifact_24' },
    { id: 'artifact_jumis_staff', landId: 25, label: "Jumi's Staff", short: 'Staff', landName: 'Bejeweled City', iconId: 'lom_artifact_25' },
    { id: 'artifact_frozen_heart', landId: 26, label: 'Frozen Heart', short: 'Heart', landName: 'Fieg Snowfields', iconId: 'lom_artifact_26' },
    { id: 'artifact_pirates_hook', landId: 27, label: "Pirate's Hook", short: 'Hook', landName: 'SS Buccaneer', iconId: 'lom_artifact_27' },
    { id: 'artifact_ancient_tablet', landId: 30, label: 'Ancient Tablet', short: 'Tablt', landName: 'Mindas Ruins', iconId: 'lom_artifact_30' },
    { id: 'artifact_sword_of_mana', landId: 31, label: 'Sword of Mana', short: 'Sword', landName: 'Tree of Mana', iconId: 'lom_artifact_31' },
    { id: 'artifact_golden_seed', landId: 32, label: 'Golden Seed', short: 'Seed', landName: 'Orchard', iconId: 'lom_artifact_32' },
];

export interface LomManaSpiritSpec {
    readonly index: number;
    readonly id: string;
    readonly name: string;
    readonly element: string;
    readonly menuIconIndex: number;
    readonly iconId: string;
}

export const LOM_MANA_SPIRITS: readonly LomManaSpiritSpec[] = [
    { index: 0, id: 'wisp', name: 'Wisp', element: 'Light', menuIconIndex: 0x35, iconId: 'lom_spirit_wisp' },
    { index: 1, id: 'shade', name: 'Shade', element: 'Darkness', menuIconIndex: 0x36, iconId: 'lom_spirit_shade' },
    { index: 2, id: 'dryad', name: 'Dryad', element: 'Wood', menuIconIndex: 0x37, iconId: 'lom_spirit_dryad' },
    { index: 3, id: 'aura', name: 'Aura', element: 'Gold', menuIconIndex: 0x38, iconId: 'lom_spirit_aura' },
    { index: 4, id: 'salamander', name: 'Salamander', element: 'Fire', menuIconIndex: 0x39, iconId: 'lom_spirit_salamander' },
    { index: 5, id: 'gnome', name: 'Gnome', element: 'Earth', menuIconIndex: 0x3a, iconId: 'lom_spirit_gnome' },
    { index: 6, id: 'jinn', name: 'Jinn', element: 'Wind', menuIconIndex: 0x3b, iconId: 'lom_spirit_jinn' },
    { index: 7, id: 'undine', name: 'Undine', element: 'Water', menuIconIndex: 0x3c, iconId: 'lom_spirit_undine' },
];

/** A Mana Spirit's catalogue item: its picture on its Ref entry (PICS-02) */
export const lomSpiritItemId = (spirit: LomManaSpiritSpec): string => `spirit_${spirit.id}`;

const UNUSED_EVENT_IDS = new Set<number>([21, 27, 35, 45, 46, 48, 50, 70, 74, 75]);

export interface LomEventMissionSpec {
    readonly eventId: number;
    readonly id: string;
    readonly fallbackTitle: string;
    readonly doneFlagId: string;
    readonly activeFlagId: string;
    readonly failedFlagId: string;
}

function buildEventMissionSpecs(): readonly LomEventMissionSpec[] {
    const out: LomEventMissionSpec[] = [];
    let ordinal = 1;
    for (let eventId = 0; eventId <= 77; eventId++) {
        if (UNUSED_EVENT_IDS.has(eventId)) continue;
        const suffix = eventId.toString().padStart(2, '0');
        out.push({
            eventId,
            id: `event_${suffix}`,
            fallbackTitle: `Event ${ordinal}`,
            doneFlagId: `event_done_${suffix}`,
            activeFlagId: `event_active_${suffix}`,
            failedFlagId: `event_failed_${suffix}`,
        });
        ordinal += 1;
    }
    return out;
}

/* Exactly 68 valid Teardrop Crystal / Cactus Diary quests (IDs 0..77 minus 10 unused slots) */
export const LOM_EVENTS: readonly LomEventMissionSpec[] = buildEventMissionSpecs();

/** The final story's Event: the one with no page in the Cactus Diary. */
export const LOM_FINAL_EVENT_ID = 20;

/** The Events Li'l Cactus writes a page on, as the game's own encyclopedia lists its Cactus Diaries. */
export const LOM_DIARY_IDS: readonly number[] = LOM_EVENTS.map(ev => ev.eventId).filter(
    id => id !== LOM_FINAL_EVENT_ID,
);
