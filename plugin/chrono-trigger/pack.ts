import type {
    Catalogue,
    CollectibleSet,
    Condition,
    GamePack,
    GameState,
    ReferenceEntry,
    StatusStripView,
    Walkthrough,
} from '@mabelguide/sdk';
import { evaluate } from '@mabelguide/sdk';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { withWaysIn } from '../ways-in.js';
import { CT_GAME_ID } from './addresses.js';
import {
    CT_CHECKLISTS_FILE,
    CT_CHESTS_KEY,
    CT_CHESTS_SET,
    CT_TECH_COUNT,
    CT_TECHS_KEY,
    CT_TECHS_SET,
} from './checklists.js';
import {
    CT_CHARACTERS,
    CT_ELEMENTAL_ROCKS,
    CT_ENDGAME_QUESTS,
    CT_KEY_ITEMS,
    CT_MAIN_CHAPTERS,
    type CtChapterSpec,
} from './items.js';
import { CT_ENEMY_NOTES_FILE, CT_ENEMY_REFERENCE } from './enemies.js';
import { CT_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { CT_SCRIPT_FLAGS_SET, CT_SEALED_ALONE_RULE, CT_SEALED_PAIR_RULE, ctFlagSet } from './pickups.js';
import { CT_ERA_WORLDS, CT_WAYS_IN, ctLocationName } from './places.js';

function usesOf(summary: string): string[] {
    return summary
        .split(/(?<=\.)\s+/)
        .map(s => s.replace(/\.$/, ''))
        .filter(s => s.length > 0);
}

const SECTION_LABELS: Readonly<Record<CtChapterSpec['section'], string>> = {
    act1_time_gates: 'Act I — Leene Square & the First Time Gates',
    act2_magus_war: 'Act II — The Masamune & Prehistory',
    act3_zeal_antiquity: 'Act III — Kingdom of Zeal & Ocean Palace',
    act4_endgame: 'Act IV — Death Peak & Facing Lavos',
};
/* Chapters (from 0) whose title on the disc tells a turn of the story: a "?" until reached (#12). */
const CT_TELLING_CHAPTERS: ReadonlySet<number> = new Set([2, 4, 22, 23]);
const ENDGAME_SECTION = 'Endgame — Era Side Quests';

const itemGuide: ReferenceEntry[] = [
    ...CT_CHARACTERS.map(
        (ch): ReferenceEntry => ({
            id: ch.id,
            title: ch.label,
            item: ch.id,
            ...specToGuideFacts(ch),
            rows: [
                { label: 'Era', detail: ch.era },
                { label: 'Element', detail: ch.element },
            ],
            uses: usesOf(ch.summary),
            locationId: ch.locationId,
        }),
    ),
    ...CT_KEY_ITEMS.map(
        (k): ReferenceEntry => ({
            id: k.id,
            title: k.label,
            item: k.id,
            ...specToGuideFacts(k),
            uses: usesOf(k.summary),
            ...(k.locationId ? { locationId: k.locationId } : {}),
        }),
    ),
    ...CT_ELEMENTAL_ROCKS.map(
        (r): ReferenceEntry => ({
            id: r.id,
            title: r.label,
            item: r.id,
            ...specToGuideFacts(r),
            uses: usesOf(r.summary),
            ...(r.locationId ? { locationId: r.locationId } : {}),
        }),
    ),
];

/*
 * A chapter past the last, which no save reaches: the game saves nothing after Lavos falls but a New
 * Game +, back at chapter 1, so any story in play has him still ahead (CT-22). As the walkthrough's
 * last step it also keeps the endgame open: the core takes a chapter as behind the player once its
 * last tracked step is done, which left quests out once the Black Omen was down (CT-24).
 */
const LAVOS_BEATEN: Condition = { counter: 'chapter', gte: CT_MAIN_CHAPTERS.length };

/* The chapter, from 0, that opens in Zeal, whose Mammon Machine charges the Pendant (CT-27) */
const CT_ZEAL_CHAPTER = 17;

/* The story's step once the Queen's Chamber's scene is over (the script of room 0x07A sets it) */
const CT_QUEENS_CHAMBER_STORYLINE = 16;

/* The story's step from the end of Yakra's fight (the script of room 0x0C6 sets it) */
const CT_YAKRA_BEATEN_STORYLINE = 27;

/*
 * The story's steps where a step's work ends, each set by the script of the room named (CT-31). None is a
 * chapter's start: the save's chapters turn over later, or in the middle of a job.
 */
const CT_STORYLINE = {
    /* room 0x071, at the Time Gate, as it takes the party home */
    past600Left: 36,
    /* room 0x0D6, as Doan takes the Seed and gives the Bike Key */
    bikeKeyGiven: 55,
    /* room 0x0E2, once the robot there is mended */
    protoDomeReached: 60,
    /* room 0x0E6, after the last fight of the Factory */
    factoryDone: 66,
    /* room 0x1D1, as Spekkio teaches the first spells; the pillars of light wait for it */
    magicLearned: 77,
    /* room 0x02F, as Heckran falls. 84 is set later, by room 0x071 on coming to 600 A.D. */
    heckranBeaten: 81,
    /* room 0x087, as the bridge takes the food */
    rationsDelivered: 87,
    /* room 0x091, on coming to the Denadoro Mountains */
    denadoroReached: 93,
    /* room 0x097, once the fight in Masamune's Cave is won */
    denadoroWon: 96,
    /* room 0x098, as Tata hands over the Hero Medal */
    medalGiven: 102,
    /* room 0x08D, as the chest in Frog's Burrow gives up what it holds */
    burrowChestOpened: 105,
    /* room 0x028, once Melchior has said what he needs */
    melchiorAsked: 108,
    /* room 0x110, back at the Time Gate with the stone and the Gate Key */
    prehistoryLeft: 126,
    /* room 0x028, as Melchior hands the sword over */
    swordMended: 129,
    /* room 0x08D, after Frog has joined with it */
    frogJoined: 132,
    /* room 0x113, on waking in the Chief's Hut after the castle */
    magusCastleOver: 141,
    /* room 0x124, the Laruba Ruins */
    larubaSeen: 142,
    /* room 0x127, as Ayla joins at the Dactyl Nest's summit */
    dactylsReady: 147,
    /* room 0x12D, once the fights on the lair's roof are won */
    tyranoLairWon: 153,
    /* room 0x15F, on coming out in 12,000 B.C. */
    zealReached: 159,
    /* room 0x14C, as the party is taken in the Queen's Throne Room */
    pendantCharged: 168,
    /* room 0x17E, as the Ruby Knife is handed over */
    rubyKnifeGiven: 187,
    /* room 0x14E, after the fight in the Queen's Throne Room */
    throneRoomWon: 189,
    /* room 0x1A8, as the party lands with the Epoch, free to go to other times */
    epochBack: 210,
} as const;

/* Marks the rooms' scripts keep, for work whose end sets no step of the story */
const CT_STORY_FLAGS = {
    /* room 0x078, as the Chef hands over the food; the bridge's script asks for this, not for the Jerky, which a shop sells too */
    chefsFood: 0xa9 * 8 + 4,
    /* room 0x087, after the bridge's last fight: step 90 is set before it, and before the talk that leads to it */
    bridgeWon: 0x19a * 8 + 2,
    /* room 0x1B2, as the Clone is won; room 0x002 clears it as it hands the Clone over */
    cloneWon: 0x5e * 8,
} as const;

/* The story's step on waking after the Ocean Palace (the script of room 0x1A9 sets it) */
const CT_OCEAN_PALACE_OVER_STORYLINE = 205;

/** North Cape is behind the party: its scene played, or a quest of the endgame's under way without it. */
const ENDGAME_BEGUN: Condition = {
    any: [{ flag: 'endgameUnlocked' }, { counter: 'chapter', gte: 23 }, { has: 'item_c_trigger' }, ...CT_ENDGAME_QUESTS.map(q => ({ flag: q.flagKey }))],
};

const walkthrough: Walkthrough = {
    chapters: [
        {
            id: 'wt_millennial_fair_600ad',
            title: '1. Leene Square & Guardia Castle (1000 A.D. & 600 A.D.)',
            locationId: 'leene-square',
            steps: [
                {
                    id: 'step_fair_pendant',
                    title: 'Meet Marle at Leene Bell & Test Lucca’s Telepod',
                    text: 'Bump into Marle at Leene Bell Plaza, give her Pendant back without trying to sell it, and leave the old man’s lunch alone: how you behave at the fair is remembered. Then try Lucca’s Telepod.',
                    done: { counter: 'chapter', gte: 1 },
                    locationId: 'leene-square',
                },
                {
                    id: 'step_castle_600',
                    title: 'Visit Guardia Castle (600 A.D.)',
                    text: 'Cross Truce Canyon and the forest to Guardia Castle, and look in at the Queen’s Chamber.',
                    done: { counter: 'storyline', gte: CT_QUEENS_CHAMBER_STORYLINE },
                    locationId: 'guardia-castle-600',
                },
                {
                    id: 'step_cathedral_yakra',
                    title: 'Search Manoria Cathedral (600 A.D.)',
                    text: 'Leave the castle through the forest and go on to Manoria Cathedral. Examine the shiny spot by the altar, be ready for a fight, then use the organ to find the hidden door. X-Strike, a Tech for two, works well on the boss.',
                    /* the altar room's fight sets this step, chapters before the Gate Key */
                    done: { counter: 'storyline', gte: CT_YAKRA_BEATEN_STORYLINE },
                    locationId: 'cathedral',
                },
                {
                    id: 'step_king_600',
                    title: 'See the King in Guardia Castle (600 A.D.)',
                    text: 'Talk to the King in the throne room, look in at the Queen’s Chamber, then take the Time Gate in Truce Canyon home.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.past600Left },
                    locationId: 'guardia-castle-600',
                },
                {
                    id: 'step_trial_prison',
                    title: 'Go Back to Guardia Castle (1000 A.D.) & Find a New Time Gate',
                    text: 'From the fair, go to Guardia Castle. If you get stuck there, wait and help comes. Destroy the Dragon Tank’s head first so it cannot heal, then make for the Time Gate in Guardia Forest.',
                    done: { counter: 'chapter', gte: 5 },
                    locationId: 'guardia-castle-1000',
                },
            ],
        },
        {
            id: 'wt_ruined_future_end_of_time',
            title: '2. Arris Dome & The End of Time (2300 A.D.)',
            locationId: 'arris-dome',
            steps: [
                {
                    id: 'step_arris_seed',
                    title: 'Defeat Guardian in Arris Dome & Bring Back the Seed',
                    text: 'Catch the scurrying rat in Arris Dome’s rafters to learn how to open the console, destroy Guardian’s two Bits before hitting its core, and deliver the Seed to Doan for the Bike Key.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.bikeKeyGiven },
                    locationId: 'arris-dome',
                },
                {
                    id: 'step_lab32',
                    title: 'Cross Lab 32 to Proto Dome (2300 A.D.)',
                    text: 'Johnny races you across Lab 32 for the way through, and he can be beaten by keeping in front of him: save your boosts for the end. Proto Dome is on the far side.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.protoDomeReached },
                    locationId: 'lab32-proto-dome',
                },
                {
                    id: 'step_factory_power',
                    title: 'Turn the Power On in the Factory Ruins (2300 A.D.)',
                    text: 'Proto Dome’s inner door has no power, and the Factory Ruins can give it some. A computer in there shows the codes for the cranes: note them before you work one.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.factoryDone },
                    locationId: 'factory-ruins',
                },
                {
                    id: 'step_factory_end_of_time',
                    title: 'Go Through Proto Dome’s Gate',
                    text: 'The power is on, so the inner door of Proto Dome opens. The Time Gate behind it leads somewhere new.',
                    done: { counter: 'chapter', gte: 7 },
                    locationId: 'lab32-proto-dome',
                },
            ],
        },
        {
            id: 'wt_masamune_magus',
            title: '3. The Masamune & Magus’s Castle (600 A.D. & 65M B.C.)',
            locationId: 'magus-castle',
            steps: [
                {
                    id: 'step_learn_magic',
                    title: 'Learn Magic at The End of Time',
                    text: 'Spekkio is behind the door at the back. He teaches you once you have been three times round his room along the walls, clockwise from the door.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.magicLearned },
                    locationId: 'end-of-time',
                },
                {
                    id: 'step_heckran_cave',
                    title: 'Clear Heckran Cave (1000 A.D.)',
                    text: 'One of the pillars of light at The End of Time takes you to Medina, and the cave is near it. Weapons do next to nothing to Heckran, at the far end: magic is what hurts, so save your MP for him.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.heckranBeaten },
                    locationId: 'heckran-cave',
                },
                {
                    id: 'step_zenan_rations',
                    title: 'Fetch the Soldiers’ Food from Guardia Castle (600 A.D.)',
                    text: 'The men who hold Zenan Bridge are going hungry. Ask the Chef in the castle’s kitchen, and he brings the food to you in the throne room, with a Power Tab.',
                    done: { any: [ctFlagSet(CT_STORY_FLAGS.chefsFood), { counter: 'storyline', gte: CT_STORYLINE.rationsDelivered }] },
                    locationId: 'guardia-castle-600',
                },
                {
                    id: 'step_zenan_bridge',
                    title: 'Take the Food to Zenan Bridge (600 A.D.)',
                    text: 'Give it to the soldiers, and the bridge is yours to cross. Zombor at the end comes in two halves: finish the top one first, with ice, and the lower one with fire or lightning.',
                    done: { any: [ctFlagSet(CT_STORY_FLAGS.bridgeWon), { counter: 'storyline', gte: CT_STORYLINE.denadoroReached }] },
                    locationId: 'zenan-dorino-600',
                },
                {
                    id: 'step_denadoro',
                    title: 'Climb the Denadoro Mountains (600 A.D.)',
                    text: 'The mountains are past Zenan Bridge, and the cave you want is at the very top. Whoever guards the sword there fights you twice: when a whirlwind starts to gather, have Crono use Slash to break it up.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.denadoroWon },
                    locationId: 'denadoro-mts',
                },
                {
                    id: 'step_tata_medal',
                    title: 'Call on Tata in Porre (600 A.D.)',
                    text: 'Everyone takes Tata for the hero. He is at home now, and gives you his Hero Medal: it is what changes Frog’s mind.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.medalGiven },
                    locationId: 'zenan-dorino-600',
                },
                {
                    id: 'step_frogs_burrow',
                    title: 'Look in the Chest in the Cursed Woods (600 A.D.)',
                    text: 'The chest is in Frog’s Burrow. With the Hero Medal in your bag, Frog lets you look.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.burrowChestOpened },
                    locationId: 'cursed-woods',
                },
                {
                    id: 'step_melchior_asks',
                    title: 'Show Melchior What You Found (1000 A.D.)',
                    text: 'Melchior’s Hut is near Medina, in 1000 A.D. His name is on one of the two pieces, and he can say what mending them takes.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.melchiorAsked },
                    locationId: 'medina-village',
                },
                {
                    id: 'step_dreamstone',
                    title: 'Win the Stone Melchior Needs (65,000,000 B.C.)',
                    text: 'No one has any left in 1000 A.D., but Ioka does: the pillar of light at The End of Time takes you there, and the feast is where you win it. You can’t go home until you have been through Reptite Lair, where lightning softens Nizbel’s hide.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.prehistoryLeft },
                    locationId: 'ioka-prehistory',
                },
                {
                    id: 'step_masamune_reforge',
                    title: 'Take the Stone to Melchior (1000 A.D.)',
                    text: 'Everything he asked for is in your bag now, so go back to Melchior’s Hut near Medina. The sword he hands you is not for Crono: it does nothing until its owner has it.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.swordMended },
                    locationId: 'medina-village',
                },
                {
                    id: 'step_sword_to_frog',
                    title: 'Take the Mended Sword to the Cursed Woods (600 A.D.)',
                    text: 'Frog is in his burrow there. Go in with the sword and he joins you: nobody else can open the way on.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.frogJoined },
                    locationId: 'cursed-woods',
                },
                {
                    id: 'step_magus_keep',
                    title: 'Storm Magus’s Castle (600 A.D.)',
                    text: 'With Frog in your party, the mended sword opens the Magic Cave, the way to the castle. Defeat Ozzie, Slash, and Flea inside, then break Magus’s barrier shifts by matching whichever element he casts.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.magusCastleOver },
                    locationId: 'magus-castle',
                },
                {
                    id: 'step_laruba',
                    title: 'Go to the Laruba Ruins (65,000,000 B.C.)',
                    text: 'You wake in Ioka, and there is trouble at Laruba. Talk to the people left in the ruins.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.larubaSeen },
                    locationId: 'ioka-prehistory',
                },
                {
                    id: 'step_dactyl_nest',
                    title: 'Climb the Dactyl Nest (65,000,000 B.C.)',
                    text: 'Ayla joins you at the very top, where the Dactyls are.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.dactylsReady },
                    locationId: 'tyrano-lair',
                },
                {
                    id: 'step_tyrano_lair',
                    title: 'Ride the Dactyls to Tyrano Lair (65,000,000 B.C.)',
                    text: 'On the lair’s roof put everything into Azala before Black Tyrano, whose count to zero ends in a blast of fire.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.tyranoLairWon },
                    locationId: 'tyrano-lair',
                },
            ],
        },
        {
            id: 'wt_zeal_ocean_palace',
            title: '4. Kingdom of Zeal, Epoch & Ocean Palace (12,000 B.C.)',
            locationId: 'zeal-palace',
            steps: [
                {
                    id: 'step_lair_gate',
                    title: 'Take the Time Gate Where the Lair Stood (65,000,000 B.C.)',
                    text: 'A Time Gate is open in what is left of the lair. It leads to 12,000 B.C.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.zealReached },
                    locationId: 'tyrano-lair',
                },
                {
                    id: 'step_zeal_pendant',
                    title: 'Charge Marle’s Pendant in Zeal Palace (12,000 B.C.)',
                    text: 'The Skyways lift you from the snow to the lands above it. In the palace, hold the Pendant to the Mammon Machine: it then opens the door to the throne room.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.pendantCharged },
                    locationId: 'zeal-palace',
                },
                {
                    id: 'step_keepers_dome',
                    title: 'Open the Sealed Door in Keeper’s Dome (2300 A.D.)',
                    text: 'Marle’s Pendant is charged now, so the door that would not move opens. The Epoch stands behind it, and it travels through time.',
                    done: { any: [{ flag: 'epochUnlocked' }, { counter: 'chapter', gte: 19 }] },
                    locationId: 'keepers-dome-death-peak',
                },
                {
                    id: 'step_mountain_woe',
                    title: 'Climb the Mountain of Woe (12,000 B.C.)',
                    text: 'The way up starts in Terra Cave. On the summit, put one of Giga Gaia’s hands out of action before you turn on the head.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.rubyKnifeGiven },
                    locationId: 'mountain-of-woe',
                },
                {
                    id: 'step_zeal_return',
                    title: 'Go Back to the Throne Room in Zeal Palace (12,000 B.C.)',
                    text: 'You have the Ruby Knife, and the palace has the only way down to the Ocean Palace. Be ready for a fight in the throne room.',
                    done: { counter: 'storyline', gte: CT_STORYLINE.throneRoomWon },
                    locationId: 'zeal-palace',
                },
                {
                    id: 'step_woe_ocean_palace',
                    title: 'Descend into the Ocean Palace (12,000 B.C.)',
                    text: 'It is a long way down, with fights all along it, so stock up first. Take the Ruby Knife to the very bottom.',
                    done: { counter: 'storyline', gte: CT_OCEAN_PALACE_OVER_STORYLINE },
                    locationId: 'ocean-palace',
                },
                {
                    id: 'step_epoch_back',
                    title: 'Get Back to the Epoch (12,000 B.C.)',
                    text: 'Talk to everyone in the Last Village. If you lose your gear, look for it in the rooms the air ducts lead to before you fight your way out.',
                    done: { any: [{ counter: 'storyline', gte: CT_STORYLINE.epochBack }, { counter: 'chapter', gte: 23 }] },
                    locationId: 'last-village',
                },
            ],
        },
        {
            id: 'wt_endgame_lavos',
            title: '5. Endgame Side Quests & Lavos (All Eras)',
            locationId: 'end-of-time',
            steps: [
                {
                    /* the Epoch can go anywhere before this: a chapter that ended on it held Next there for one who went (CT-35) */
                    id: 'step_north_cape',
                    title: 'Go to North Cape (12,000 B.C.)',
                    text: 'The Epoch can take you anywhere now, but go to North Cape in 12,000 B.C. first. Say no to the fight offered there: refusing gains you more.',
                    done: ENDGAME_BEGUN,
                    locationId: 'last-village',
                },
                {
                    id: 'step_time_egg',
                    title: 'Speak to the Old Man at The End of Time',
                    text: 'Gaspar, the old man there, has the Time Egg for you.',
                    done: { has: 'item_c_trigger' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'end-of-time',
                },
                {
                    id: 'step_clone',
                    title: 'Win Crono’s Clone at the Millennial Fair',
                    text: 'Bekkler’s Tent of Horrors is at Leene Square in 1000 A.D., and one of its games has the Clone for a prize.',
                    /* a Clone held counts once the quest is done too, when it is used up */
                    done: { all: [{ has: 'item_c_trigger' }, { any: [ctFlagSet(CT_STORY_FLAGS.cloneWon), { has: 'item_clone' }] }] },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'leene-square',
                },
                {
                    id: 'step_clone_collect',
                    title: 'Collect the Clone from Crono’s Room (1000 A.D.)',
                    text: 'The tent doesn’t hand it over: it waits for you upstairs in Crono’s House.',
                    done: { all: [{ has: 'item_c_trigger' }, { has: 'item_clone' }] },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'cronos-house',
                },
                {
                    id: 'step_death_peak_revive',
                    title: 'Hatch the Time Egg atop Death Peak',
                    text: 'Ask Belthasar’s Nu in Keeper’s Dome for the three Poyozo dolls first. On Death Peak, stand behind the trees while the wind blows.',
                    done: { flag: 'questCronoRevived' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'keepers-dome-death-peak',
                },
                {
                    id: 'step_ozzies_fort',
                    title: 'Beat Ozzie, Flea & Slash in Their Fort (600 A.D.)',
                    text: 'Fly the Epoch to Ozzie’s Fort in 600 A.D. and chase the three of them through it. Before you leave, look for the hidden room in the wall: it holds the best gear for one of your party.',
                    done: { flag: 'questOzziesFort' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'ozzies-fort',
                },
                {
                    id: 'step_fionas_forest',
                    title: 'Bring Back Fiona’s Forest',
                    text: 'Talk to Fiona at her villa in 600 A.D., then beat Retinite under the desert: hit it with water first. Let Robo stay to plant the trees, and go and meet him in 1000 A.D.',
                    done: { flag: 'questFionasForest' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'sunken-desert',
                },
                {
                    id: 'step_rainbow_shell',
                    title: 'Find the Many-Coloured Shell & Help the King',
                    text: 'Meet Toma in the Choras Cafe in 600 A.D., and pour his Pop on his grave at West Cape in 1000 A.D.: he shows you the Giant’s Claw. Beat the Rust Tyrano at the bottom, then go to Guardia Castle in 1000 A.D., where the King needs you.',
                    done: { flag: 'questRainbowShell' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'zenan-dorino-600',
                },
                {
                    id: 'step_sun_stone',
                    title: 'Win the Stone in the Sun Palace & Charge It',
                    text: 'Win the Moon Stone in the Sun Palace (2300 A.D.) and leave it in the Sun Keep in prehistory. In 1000 A.D. it is gone, and the Mayor of Porre has it: give Jerky away for nothing in the Elder’s House in Porre in 600 A.D., and he hands it back. Return it to the Sun Keep, then pick it up in 2300 A.D.',
                    done: { flag: 'questSunStone' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'sun-palace',
                },
                {
                    id: 'step_northern_ruins',
                    title: 'Mend the Northern Ruins & Lay Cyrus to Rest',
                    text: 'Borrow the Tools from the carpenter’s wife in Choras in 1000 A.D., and take them to the carpenter in the Choras Cafe in 600 A.D. Clear the ruins as he mends them, then visit the grave there with Frog in the party.',
                    done: { flag: 'questNorthernRuins' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'choras-1000',
                },
                {
                    id: 'step_geno_dome',
                    title: 'Shut Down the Robots’ Factory (2300 A.D.)',
                    text: 'Take Robo to the Geno Dome in 2300 A.D. He fights Atropos XR alone on the way. In the last fight, leave one of Mother Brain’s three Displays standing: she hits much harder once all are gone.',
                    done: { flag: 'questGenoDome' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'geno-dome',
                },
                {
                    id: 'step_black_omen',
                    title: 'Climb the Fortress in the Sky & Face Queen Zeal',
                    text: 'Finish the quests you want first: Lavos comes soon after. Fly the Epoch up to the Black Omen and beat Queen Zeal at the top. For its treasures three times, clear it in 1000 A.D., then 600 A.D., then 12,000 B.C.',
                    done: { flag: 'questBlackOmen' },
                    revealWhen: ENDGAME_BEGUN,
                    locationId: 'black-omen',
                },
                {
                    id: 'step_lavos',
                    title: 'Defeat Lavos',
                    text: 'Reach Lavos from the Black Omen, by the bucket at The End of Time, or in the Epoch. In the last fight of all, aim at the Right Bit first.',
                    done: LAVOS_BEATEN,
                    locationId: 'lavos',
                },
            ],
        },
    ],
};

const collectibles: CollectibleSet[] = [
    {
        id: 'time_travelers',
        title: 'Recruited Time Travelers (7)',
        noun: 'Time Traveler',
        icon: 'ct_char_crono',
        counter: 'recruitedCount',
        entries: CT_CHARACTERS.map(ch => ({
            id: ch.id,
            name: ch.label,
            ...specToChecklistFacts(ch),
            locationId: ch.locationId,
            locationName: ctLocationName(ch.locationId),
            collectedBy: { has: ch.id },
        })),
    },
    {
        id: 'key_items_relics',
        title: 'Key Items & Legendary Relics (22)',
        noun: 'Key Item',
        counter: 'keyItemsHeld',
        entries: CT_KEY_ITEMS.map(k => ({
            id: k.id,
            name: k.label,
            ...specToChecklistFacts(k),
            ...(k.locationId
                ? { locationId: k.locationId, locationName: ctLocationName(k.locationId) }
                : {}),
            collectedBy: { has: k.id },
        })),
    },
    {
        id: 'elemental_rocks',
        title: 'Triple-Tech Elemental Rocks (5)',
        noun: 'Elemental Rock',
        counter: 'rocksHeld',
        entries: CT_ELEMENTAL_ROCKS.map(r => ({
            id: r.id,
            name: r.label,
            ...specToChecklistFacts(r),
            ...(r.locationId
                ? { locationId: r.locationId, locationName: ctLocationName(r.locationId) }
                : {}),
            collectedBy: { has: r.id },
        })),
    },
    /* built from the player's disc (checklists.ts) */
    {
        id: 'techs',
        title: 'Techs',
        noun: 'Tech',
        counter: 'techsLearned',
        localSource: { file: CT_CHECKLISTS_FILE, key: CT_TECHS_KEY },
    },
    {
        id: 'treasure_chests',
        title: 'Treasure Chests',
        noun: 'Chest',
        counter: 'chestsOpened',
        localSource: { file: CT_CHECKLISTS_FILE, key: CT_CHESTS_KEY },
        rows: 'left',
    },
];

const catalogue: Catalogue = {
    items: [
        ...CT_CHARACTERS.map(ch => ({
            id: ch.id,
            label: ch.label,
            icon: ch.iconId,
            category: 'Time Traveler',
            source: ch.where,
        })),
        ...CT_KEY_ITEMS.map(k => ({
            id: k.id,
            label: k.label,
            category: 'Key Item & Relic',
            source: k.where,
        })),
        ...CT_ELEMENTAL_ROCKS.map(r => ({
            id: r.id,
            label: r.label,
            category: 'Elemental Rock',
            source: r.where,
        })),
    ],
    counters: [
        { id: 'hp', label: 'Leader HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Leader Max HP' },
        { id: 'mp', label: 'Leader MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Leader Max MP' },
        { id: 'level', label: 'Leader Level', max: 99, amount: true },
        /* the party screen's NEXT, and what it starts the level at (CT-10, CT-11) */
        { id: 'expToNext', label: 'Leader NEXT (EXP)', amount: true },
        { id: 'expStep', label: 'EXP This Level Takes', amount: true },
        { id: 'pow', label: 'Power', max: 99, amount: true },
        { id: 'sta', label: 'Stamina', max: 99, amount: true },
        { id: 'spd', label: 'Speed', max: 16, amount: true },
        { id: 'mag', label: 'Magic', max: 99, amount: true },
        { id: 'mdef', label: 'Magic Defense', role: 'armor', max: 99 },
        { id: 'gold', label: 'Gold (G)' },
        { id: 'silverPoints', label: 'Silver Points', max: 200, amount: true },
        { id: 'chapter', label: 'Chapter Index', max: 25, amount: true },
        { id: 'storyline', label: 'Storyline Step', max: 255, amount: true },
        { id: 'recruitedCount', label: 'Recruited Allies', max: 7, icon: 'ct_char_crono' },
        { id: 'keyItemsHeld', label: 'Key Items Found', role: 'keys', max: CT_KEY_ITEMS.length },
        { id: 'rocksHeld', label: 'Elemental Rocks', max: 5 },
        { id: 'techsLearned', label: 'Techs Learned', max: CT_TECH_COUNT },
        { id: 'chestsOpened', label: 'Treasure Chests Opened', max: 248 },
        { id: 'endgameQuestsDone', label: 'Endgame Quests', max: 8 },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    /* the leader's, whose HP and Level stand beside it (CT-11) */
    levelProgress: { toNext: 'expToNext', step: 'expStep', level: 'level' },
    flagSets: [CT_CHESTS_SET, CT_TECHS_SET, CT_SCRIPT_FLAGS_SET],
    counterRow: [
        { kind: 'count', counter: 'level', label: 'Lv' },
        { kind: 'count', counter: 'gold', label: 'G' },
        { kind: 'count', counter: 'chestsOpened', label: 'Chests' },
        { kind: 'count', counter: 'techsLearned', label: 'Techs' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'leader_combat_vitals',
            title: 'Party Leader Vitals & Stats',
            counters: [
                'hp',
                'mp',
                'level',
                'expToNext',
                'pow',
                'sta',
                'spd',
                'mag',
                'mdef',
                'techsLearned',
            ],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'chronicle_progress',
            title: 'Timeline Progress & Funds',
            counters: [
                'chapter',
                'storyline',
                'recruitedCount',
                'chestsOpened',
                'endgameQuestsDone',
                'gold',
                'silverPoints',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'roster_grid',
            title: 'Time Travelers (7 Heroes)',
            columns: 7,
            slots: CT_CHARACTERS.map(ch => ch.id),
        },
        {
            kind: 'slotGrid',
            id: 'key_items_grid',
            title: 'Key Items & Quest Relics (22)',
            columns: 6,
            slots: CT_KEY_ITEMS.map(k => k.id),
        },
        {
            kind: 'slotGrid',
            id: 'rocks_grid',
            title: 'Triple-Tech Elemental Rocks (5)',
            columns: 5,
            slots: CT_ELEMENTAL_ROCKS.map(r => r.id),
        },
    ],
    missions: [
        ...CT_MAIN_CHAPTERS.map(ch => ({
            id: ch.id,
            title: ch.fallbackTitle,
            group: 'main' as const,
            section: SECTION_LABELS[ch.section],
            ...(CT_TELLING_CHAPTERS.has(ch.chapterIndex) ? { revealWhen: { counter: 'chapter', gte: ch.chapterIndex } } : {}),
            done:
                ch.chapterIndex < 25
                    ? { counter: 'chapter', gte: ch.chapterIndex + 1 }
                    : LAVOS_BEATEN,
        })),
        ...CT_ENDGAME_QUESTS.map(q => ({
            id: q.id,
            title: q.title,
            group: 'side' as const,
            section: ENDGAME_SECTION,
            location: ctLocationName(q.locationId),
            detail: q.rewardSummary,
            /* what they give names who joins and what is lost */
            revealWhen: ENDGAME_BEGUN,
            done: { flag: q.flagKey },
        })),
    ],
    missionSections: [
        {
            section: SECTION_LABELS.act1_time_gates,
            note: 'Crono, Marle and Lucca cross from 1000 A.D. through 600 A.D. and 2300 A.D. to The End of Time.',
        },
        {
            section: SECTION_LABELS.act2_magus_war,
            note: 'The search for the Masamune, back as far as 65,000,000 B.C., and on to Tyrano Lair.',
        },
        {
            section: SECTION_LABELS.act3_zeal_antiquity,
            note: 'The floating Kingdom of Zeal in 12,000 B.C., the Wings of Time (Epoch), and the Ocean Palace.',
        },
        {
            section: SECTION_LABELS.act4_endgame,
            note: 'The climb up Death Peak, and the fight with Lavos.',
        },
        {
            section: ENDGAME_SECTION,
            note: 'Quests across every era for ultimate weapons and Prism armor.',
        },
    ],
    collectibles,
    walkthrough: withWaysIn(walkthrough, CT_WAYS_IN),
    itemGuide,
    reference: [
        {
            id: 'mysterious_sealed_chests',
            title: 'Sealed Mysterious Chests — 600 A.D. → 1000 A.D. Upgrade Rule',
            defaultOpen: false,
            entries: [
                {
                    id: 'rule_pendant_upgrade',
                    title: 'Touch in 600 A.D. (Say NO!), Loot in 1000 A.D., Then Return to 600 A.D.',
                    revealWhen: { counter: 'chapter', gte: CT_ZEAL_CHAPTER },
                    summary: `Once Marle’s Pendant is charged in Zeal (12,000 B.C.), sealed chests open, and many stand in both 600 A.D. and 1000 A.D. ${CT_SEALED_PAIR_RULE} That is two treasures from each pair.`,
                },
                {
                    id: 'sealed_locations_list',
                    title: 'Upgradable Chest Pairs (Truce Inn, Guardia Castle, Porre, Northern Ruins)',
                    revealWhen: { counter: 'chapter', gte: CT_ZEAL_CHAPTER },
                    summary:
                        `Truce Inn (Blue Vest → Blue Mail), Guardia Castle (Red Vest → Red Mail), Porre Elder’s House (Black Vest & White Vest → Black Mail & White Mail), and Northern Ruins (Nova Armor → Moon Armor, Kali Blade → Shiva Edge, Siren → Valkerye). A chest in Magic Cave, Heckran Cave or Guardia Forest is on its own. ${CT_SEALED_ALONE_RULE}`,
                },
            ],
        },
        {
            id: 'rock_triple_techs',
            title: 'Elemental Rock Triple Techs & Party Requirements',
            defaultOpen: false,
            entries: [
                {
                    id: 'tech_dark_eternal',
                    title: 'Dark Eternal',
                    needs: ['rock_black', 'char_marle', 'char_lucca', 'char_magus'],
                    needsText: 'Ice 2, Fire 2, and Dark Matter learned',
                    summary:
                        'Equip Black Rock on any of the three casters for massive room-wide Shadow damage.',
                },
                {
                    id: 'tech_omega_flare',
                    title: 'Omega Flare',
                    needs: ['rock_blue', 'char_lucca', 'char_robo', 'char_magus'],
                    needsText: 'Flare, Laser Spin, and Dark Bomb',
                    summary: 'Focuses an overwhelming laser-flare beam onto a single boss.',
                },
                {
                    id: 'tech_spin_strike',
                    title: 'Spin Strike',
                    needs: ['rock_silver', 'char_robo', 'char_frog', 'char_ayla'],
                    needsText: 'Robo Tackle, Leap Slash, and Dino Tail',
                    summary: 'Devastating single-target physical dive.',
                },
                {
                    id: 'tech_poyozo_dance',
                    title: 'Poyozo Dance',
                    needs: ['rock_white', 'char_marle', 'char_lucca', 'char_ayla'],
                    needsText: 'Provoke, Hypno Wave, and Tail Spin',
                    summary: 'Inflicts heavy magic damage plus Chaos confusion on all foes.',
                },
                {
                    id: 'tech_grand_dream',
                    title: 'Grand Dream',
                    needs: ['rock_gold', 'char_marle', 'char_robo', 'char_frog'],
                    needsText: 'Arise, Cure Beam, and Frog Squash',
                    summary:
                        'Frog’s ultimate attack whose power scales higher the lower Frog’s current HP is.',
                },
            ],
        },
        {
            id: 'era_time_gates',
            title: 'Time Gates & Era Overview (All 8 Overworlds)',
            defaultOpen: false,
            entries: CT_ERA_WORLDS.map(w => ({
                id: `era_ref_${w.id}`,
                title: w.name,
                locationId: w.id,
                summary:
                    w.id === '1000-ad'
                        ? 'Present-day Guardia. Gates at Leene Square (→ 600 A.D. Truce Canyon), Guardia Forest (→ 2300 A.D. Bangor Dome), Medina Elder’s House (→ 600 A.D. Magic Cave / End of Time).'
                        : w.id === '600-ad'
                          ? 'Middle Ages war against Magus. Gates at Truce Canyon (→ 1000 A.D.) and Magic Cave / Ozzie’s Fort aftermath.'
                          : w.id === '2300-ad'
                            ? 'Post-Lavos wasteland. Gates at Bangor Dome (→ 1000 A.D.) and Proto Dome (→ The End of Time).'
                            : w.id === '65000000-bc'
                              ? 'Prehistoric struggle between Ayla’s Ioka Tribe and Azala’s Reptites. Gates at Mystic Mountains (→ End of Time) and Tyrano Lair crater (→ 12,000 B.C.).'
                              : w.id === '12000-bc-zeal'
                                ? 'Floating Magic Kingdom of Zeal above the ice-covered Earthbound continent.'
                                : w.id === '12000-bc-dark-ages'
                                  ? 'The 12,000 B.C. surface in a later age, with its own towns and gates.'
                                  : w.id === '1999-ad'
                                    ? 'The 1999 A.D. apocalypse — reachable via the End of Time bucket, Lavos portal, or flying the Epoch directly into 1999 A.D.'
                                    : 'Later in 12,000 B.C.: the Last Village and the snow around it.',
            })),
        },
        /* the game's manual, after the pack's own sections (manual.ts) */
        ...CT_MANUAL,
    ],
    chips: [
        {
            id: 'ct_where_next',
            label: 'Where do I go next in time?',
            prompt: 'In Chrono Trigger I am at {location} (Chapter index {counter:chapter}, storyline step {counter:storyline}, Leader Lv {counter:level} HP {counter:hp}/{counter:maxHp}, {counter:recruitedCount}/7 allies, {counter:gold} G). Which Time Gate or objective should I head to next, and are there any missable items or sealed chests nearby?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'ct_boss_tech_strategy',
            label: 'Best party & Double/Triple Techs here',
            prompt: 'In Chrono Trigger I am exploring {location} (Leader Lv {counter:level}, MP {counter:mp}/{counter:maxMp}, {counter:techsLearned} Techs learned, {counter:rocksHeld}/5 Elemental Rocks). Which 3-person party lineup, elemental resistances, and Double/Triple Techs work best for bosses in this area?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'ct_endgame_checklist',
            label: 'Endgame side quests & ultimate gear',
            prompt: 'I have reached the endgame side quests in Chrono Trigger ({counter:chestsOpened} chests opened) and am currently at {location}. Which remaining Gaspar side quests, sealed chest upgrades, or Black Omen Charm steals should I prioritize before fighting Lavos?',
            when: ENDGAME_BEGUN,
        },
    ],
    pinRules: [],
    /* CT-28: read from the player's disc (`enemies.ts`) */
    actorNotes: { file: CT_ENEMY_NOTES_FILE, reference: CT_ENEMY_REFERENCE },
    pinCategories: [
        { id: PIN_CATEGORIES.chests, label: 'Treasure Chests', shownByDefault: true, icon: 'bonus' },
        { id: PIN_CATEGORIES.sealed_chests, label: 'Sealed Chests', shownByDefault: true, icon: 'key' },
        {
            id: PIN_CATEGORIES.pickups,
            label: 'On the Ground',
            shownByDefault: true,
            icon: 'powerup',
            doneWord: 'Collected',
        },
        { id: PIN_CATEGORIES.exits, label: 'Doors & Exits', shownByDefault: true, icon: 'door' },
        { id: PIN_CATEGORIES.time_gates, label: 'Time Gates', shownByDefault: true, icon: 'secret' },
        { id: PIN_CATEGORIES.towns, label: 'Towns & Domes', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.dungeons, label: 'Dungeons & Ruins', shownByDefault: true, icon: 'enemy' },
        { id: PIN_CATEGORIES.objectives, label: 'Objectives', shownByDefault: true, icon: 'armor' },
    ],
};

function buildCtStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const rightParts: string[] = [];
    if (evaluate(ENDGAME_BEGUN, state) === 'met' && c.endgameQuestsDone !== undefined) {
        rightParts.push(`Quests ${c.endgameQuestsDone}/8`);
    } else if (c.chapter !== undefined) {
        rightParts.push(`Ch.${c.chapter + 1}`);
    }
    if (c.chestsOpened !== undefined) rightParts.push(`Chests ${c.chestsOpened}`);

    const detailParts: string[] = [];
    const shortParts: string[] = [];
    if (c.level !== undefined) {
        detailParts.push(`Lv ${c.level}`);
        shortParts.push(`Lv ${c.level}`);
    }
    if (c.hp !== undefined && c.maxHp !== undefined) {
        detailParts.push(`HP ${c.hp}/${c.maxHp}`);
        shortParts.push(`HP ${c.hp}/${c.maxHp}`);
    }
    if (c.mp !== undefined && c.maxMp !== undefined) {
        detailParts.push(`MP ${c.mp}/${c.maxMp}`);
    }
    if (c.gold !== undefined) {
        detailParts.push(`${c.gold.toLocaleString('en-US')} G`);
    }

    return {
        label: ctLocationName(state.locationId),
        ...(detailParts.length > 0 ? { detail: detailParts.join(' · ') } : {}),
        ...(shortParts.length > 0 ? { detailShort: shortParts.join(' · ') } : {}),
        ...(rightParts.length > 0 ? { right: rightParts.join(' · ') } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

export const ctPack: GamePack = {
    /* Chrono Trigger box-art Crono/Lucca flame-vermilion & pendulum copper-parchment */
    theme: psxTheme({
        base: '#23110b',
        accent: '#ff8c5a',
        page: ['#fbede4', '#e0bfa8'],
        tabTitles: { inventory: 'Relics', reference: 'Epochs' },
        /* the others keep the app's own: the disc has faces, and no picture for a map or a book (PICS-03) */
        tabIcons: {
            missions: 'ct_char_crono',
            chat: 'ct_char_lucca',
        },
    }),
    id: CT_GAME_ID,
    title: 'Chrono Trigger',
    world: { unitsPerMeter: 16, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildCtStatusStrip,
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const allies = CT_CHARACTERS.filter(ch => state.inventory?.includes(ch.id)).map(
            ch => ch.label,
        );
        const keyItems = CT_KEY_ITEMS.filter(k => state.inventory?.includes(k.id)).map(
            k => k.label,
        );
        const rocks = CT_ELEMENTAL_ROCKS.filter(r => state.inventory?.includes(r.id)).map(
            r => r.label,
        );
        const mode = state.flags.inBattle
            ? `in battle at ${ctLocationName(state.locationId)}`
            : state.flags.onOverworld
              ? `traveling across ${ctLocationName(state.locationId)}`
              : `exploring ${ctLocationName(state.locationId)}`;

        const lines: string[] = [];
        const headerParts: string[] = [];
        if (c.chapter !== undefined) {
            const stepNote =
                c.storyline !== undefined ? ` (storyline step ${c.storyline})` : '';
            headerParts.push(`Chapter ${c.chapter + 1}/26${stepNote}`);
        }
        headerParts.push(mode);
        lines.push(headerParts.join(', '));

        const vitals: string[] = [];
        if (c.level !== undefined) vitals.push(`Leader Lv ${c.level}`);
        if (c.expToNext !== undefined) vitals.push(`${c.expToNext} EXP to the next level`);
        if (c.hp !== undefined && c.maxHp !== undefined) vitals.push(`HP ${c.hp}/${c.maxHp}`);
        if (c.mp !== undefined && c.maxMp !== undefined) vitals.push(`MP ${c.mp}/${c.maxMp}`);
        if (c.pow !== undefined) vitals.push(`Pow ${c.pow}`);
        if (c.sta !== undefined) vitals.push(`Sta ${c.sta}`);
        if (c.spd !== undefined) vitals.push(`Spd ${c.spd}`);
        if (c.mag !== undefined) vitals.push(`Mag ${c.mag}`);
        if (c.mdef !== undefined) vitals.push(`MDef ${c.mdef}`);
        if (vitals.length > 0) lines.push(vitals.join(', '));

        const progress: string[] = [];
        if (c.gold !== undefined) progress.push(`${c.gold} G`);
        if (c.silverPoints !== undefined) progress.push(`${c.silverPoints} Silver Points`);
        if (c.techsLearned !== undefined) progress.push(`${c.techsLearned} Techs learned`);
        if (c.chestsOpened !== undefined) progress.push(`${c.chestsOpened}/248 chests opened`);
        if (c.endgameQuestsDone !== undefined) {
            progress.push(`${c.endgameQuestsDone}/8 endgame quests done`);
        }
        if (progress.length > 0) lines.push(progress.join(', '));

        if (allies.length > 0) lines.push(`Recruited Time Travelers: ${allies.join(', ')}`);
        if (keyItems.length > 0) lines.push(`Key Items found (some may be used up): ${keyItems.join(', ')}`);
        if (rocks.length > 0) lines.push(`Elemental Rocks held: ${rocks.join(', ')}`);
        return lines;
    },
};
