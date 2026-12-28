/*
 * Chrono Cross main story milestones keyed by `SCENARIO` (`u16` at `0x80070ED8`), matching the 28
 * story chapters in `menu/menutest.prd` ("stbl" thresholds 0..209). Committed titles use place and
 * chapter numbers only (per data-licensing.md); `ccExtractor` extracts the player's own "stbl"
 * save-slot titles as a `labels` asset (`chapters`) to overlay on their PC.
 */

export interface CcMissionSpec {
    readonly id: string;
    readonly title: string;
    readonly location: string;
    /** `SCENARIO` value when this chapter begins. */
    readonly startScenario: number;
    /** `SCENARIO` value at which this chapter is complete (next chapter begins). */
    readonly doneScenario: number;
}

export const CC_MISSIONS: readonly CcMissionSpec[] = [
    {
        id: 'chapter_01',
        title: 'Chapter 1: Fort Dragonia (Prologue)',
        location: 'fort-dragonia-prologue',
        startScenario: 0,
        doneScenario: 8,
    },
    {
        id: 'chapter_02',
        title: 'Chapter 2: Arni Village (Home World)',
        location: 'arni-village',
        startScenario: 8,
        doneScenario: 16,
    },
    {
        id: 'chapter_03',
        title: 'Chapter 3: Lizard Rock & Opassa Beach',
        location: 'lizard-rock',
        startScenario: 16,
        doneScenario: 24,
    },
    {
        id: 'chapter_04',
        title: 'Chapter 4: Arni Village (Another World)',
        location: 'arni-village',
        startScenario: 24,
        doneScenario: 26,
    },
    {
        id: 'chapter_05',
        title: 'Chapter 5: Cape Howl',
        location: 'cape-howl',
        startScenario: 26,
        doneScenario: 28,
    },
    {
        id: 'chapter_06',
        title: 'Chapter 6: Fossil Valley',
        location: 'fossil-valley',
        startScenario: 28,
        doneScenario: 30,
    },
    {
        id: 'chapter_07',
        title: 'Chapter 7: Termina',
        location: 'termina',
        startScenario: 30,
        doneScenario: 36,
    },
    {
        id: 'chapter_08',
        title: 'Chapter 8: Viper Manor',
        location: 'viper-manor',
        startScenario: 36,
        doneScenario: 52,
    },
    {
        id: 'chapter_09',
        title: 'Chapter 9: Guldove',
        location: 'guldove',
        startScenario: 52,
        doneScenario: 64,
    },
    {
        id: 'chapter_10',
        title: "Chapter 10: Hermit's Hideaway",
        location: 'hermits-hideaway',
        startScenario: 64,
        doneScenario: 72,
    },
    {
        id: 'chapter_11',
        title: 'Chapter 11: S.S. Invincible',
        location: 'ss-invincible',
        startScenario: 72,
        doneScenario: 80,
    },
    {
        id: 'chapter_12',
        title: 'Chapter 12: Water Dragon Isle',
        location: 'water-dragon-isle',
        startScenario: 80,
        doneScenario: 92,
    },
    {
        id: 'chapter_13',
        title: 'Chapter 13: Mount Pyre & Fort Dragonia',
        location: 'fort-dragonia',
        startScenario: 92,
        doneScenario: 100,
    },
    {
        id: 'chapter_14',
        title: 'Chapter 14: Temporal Vortex',
        location: 'temporal-vortex',
        startScenario: 100,
        doneScenario: 108,
    },
    {
        id: 'chapter_15',
        title: 'Chapter 15: Hydra Marshes',
        location: 'hydra-marshes',
        startScenario: 108,
        doneScenario: 112,
    },
    {
        id: 'chapter_16',
        title: 'Chapter 16: Opassa Beach (Home World)',
        location: 'opassa-beach-home',
        startScenario: 112,
        doneScenario: 116,
    },
    {
        id: 'chapter_17',
        title: 'Chapter 17: Termina & Viper Manor',
        location: 'termina',
        startScenario: 116,
        doneScenario: 124,
    },
    {
        id: 'chapter_18',
        title: 'Chapter 18: S.S. Zelbess & Marbule',
        location: 'ss-zelbess',
        startScenario: 124,
        doneScenario: 128,
    },
    {
        id: 'chapter_19',
        title: 'Chapter 19: Isle of the Damned',
        location: 'isle-of-the-damned',
        startScenario: 128,
        doneScenario: 140,
    },
    {
        id: 'chapter_20',
        title: 'Chapter 20: The Dead Sea',
        location: 'the-dead-sea',
        startScenario: 140,
        doneScenario: 144,
    },
    {
        id: 'chapter_21',
        title: 'Chapter 21: Opassa Beach (Another World)',
        location: 'opassa-beach-another',
        startScenario: 144,
        doneScenario: 156,
    },
    {
        id: 'chapter_22',
        title: 'Chapter 22: Viper Manor (Another World)',
        location: 'viper-manor',
        startScenario: 156,
        doneScenario: 164,
    },
    {
        id: 'chapter_23',
        title: "Chapter 23: Hermit's Hideaway & Dragon Isles",
        location: 'hermits-hideaway',
        startScenario: 164,
        doneScenario: 172,
    },
    {
        id: 'chapter_24',
        title: 'Chapter 24: Fort Dragonia (Home World)',
        location: 'fort-dragonia',
        startScenario: 172,
        doneScenario: 184,
    },
    {
        id: 'chapter_25',
        title: 'Chapter 25: Sea of Eden & Chronopolis',
        location: 'chronopolis',
        startScenario: 184,
        doneScenario: 195,
    },
    {
        id: 'chapter_26',
        title: 'Chapter 26: Terra Tower',
        location: 'terra-tower',
        startScenario: 195,
        doneScenario: 202,
    },
    {
        id: 'chapter_27',
        title: 'Chapter 27: Darkness Beyond Time',
        location: 'darkness-beyond-time',
        startScenario: 202,
        doneScenario: 209,
    },
];

/** Active story chapter mission for a live `SCENARIO` value. */
export function activeMissionForScenario(scenario: number): CcMissionSpec | undefined {
    let current = CC_MISSIONS[0];
    for (const mission of CC_MISSIONS) {
        if (scenario >= mission.startScenario) current = mission;
    }
    return current;
}
