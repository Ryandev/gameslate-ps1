import type {
    Catalogue,
    CollectibleSet,
    GamePack,
    GameState,
    ReferenceEntry,
    StatusStripView,
    Walkthrough,
} from '@mabelguide/sdk';
import { specToChecklistFacts, specToGuideFacts } from '../entry-facts.js';
import { psxTheme } from '../psx-theme.js';
import { FFT_GAME_ID } from './addresses.js';
import {
    FFT_BAR_TREASURES,
    FFT_CHECKLISTS_FILE,
    FFT_JOB_ENTRIES,
    FFT_LAND_COUNT,
    FFT_LANDS_KEY,
    FFT_LANDS_SET,
    FFT_RAMZA_JOBS,
    FFT_TREASURES_KEY,
    FFT_TREASURES_SET,
} from './checklists.js';
import { FFT_HIDDEN_ITEMS_SET } from './hidden-items.js';
import {
    FFT_GENERIC_JOBS,
    FFT_LEGENDARY_ARMS,
    FFT_SCRIPTURES_AND_NOVELS,
    FFT_STORY_MILESTONES,
    FFT_ZODIAC_STONES,
} from './items.js';
import { FFT_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { fftJobIconId } from './portraits.js';
import { FFT_WORLD_MAP_LOCATION_ID, FFT_WORLD_NODES, FFT_WORLD_PLACES_SET, fftLocationName, fftWorldPinId } from './places.js';

function usesOf(summary: string): string[] {
    return summary
        .split(/(?<=\.)\s+/)
        .map(s => s.replace(/\.$/, ''))
        .filter(s => s.length > 0);
}

const itemGuide: ReferenceEntry[] = [
    ...FFT_ZODIAC_STONES.map(
        (s): ReferenceEntry => ({
            id: s.id,
            title: s.label,
            item: s.id,
            ...specToGuideFacts(s),
            uses: usesOf(s.summary),
            ...(s.locationId
                ? { pinId: fftWorldPinId(s.locationId), locationId: FFT_WORLD_MAP_LOCATION_ID }
                : {}),
        }),
    ),
    ...FFT_SCRIPTURES_AND_NOVELS.map(
        (d): ReferenceEntry => ({
            id: d.id,
            title: d.label,
            item: d.id,
            ...specToGuideFacts(d),
            uses: usesOf(d.summary),
            ...(d.locationId
                ? { pinId: fftWorldPinId(d.locationId), locationId: FFT_WORLD_MAP_LOCATION_ID }
                : {}),
        }),
    ),
    ...FFT_LEGENDARY_ARMS.map(
        (a): ReferenceEntry => ({
            id: a.id,
            title: a.label,
            item: a.id,
            ...specToGuideFacts(a),
            uses: usesOf(a.summary),
        }),
    ),
];

const storySteps: Walkthrough = {
    /* One step for each place the World Map's own scripts wait at, by story value (FFT-25) */
    chapters: [
        {
            id: 'chapter_1',
            title: 'Chapter 1',
            locationId: 'magic-city-gariland',
            steps: [
                {
                    id: 'step_gariland',
                    title: 'Clear the Streets of Gariland',
                    text: 'Equip Chemists with Potions, then win the cadets’ first battle in the town. The fight at Orbonne Monastery, which opens the story, comes before it.',
                    done: { counter: 'storyProgress', gte: 1 },
                    locationId: 'magic-city-gariland',
                },
                {
                    id: 'step_gariland_mandalia',
                    title: 'Save the Young Man Under Attack at Mandalia Plains',
                    text: 'Choose to save the young man under attack for an immediate Brave boost to your squad.',
                    done: { counter: 'storyProgress', gte: 3 },
                    locationId: 'mandalia-plains',
                },
                {
                    id: 'step_igros_home',
                    title: 'Report to Igros Castle',
                    text: 'Follow the road past Mandalia Plains to the castle. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 4 },
                    locationId: 'igros-castle',
                },
                {
                    id: 'step_sweegy',
                    title: 'Cross Sweegy Woods',
                    text: 'Go back through Gariland and win in the woods to the east.',
                    done: { counter: 'storyProgress', gte: 5 },
                    locationId: 'sweegy-woods',
                },
                {
                    id: 'step_dorter_ambush',
                    title: 'Survive the Rooftop Archers at Dorter Trade City',
                    text: 'Send two fighters up the northern rooftop ladder with Delita and Algus to neutralize the high-ground Wizard and Archer before engaging the Knight below.',
                    done: { counter: 'storyProgress', gte: 6 },
                    locationId: 'dorter-trade-city',
                },
                {
                    id: 'step_zeklaus',
                    title: 'Search Zeklaus Desert',
                    text: 'Take the road north from Dorter and win the fight for the cellar in the sand.',
                    done: { counter: 'storyProgress', gte: 7 },
                    locationId: 'zeklaus-desert',
                },
                {
                    id: 'step_igros_report',
                    title: 'Return to Igros Castle',
                    text: 'Walk back to the castle. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 8 },
                    locationId: 'igros-castle',
                },
                {
                    id: 'step_thieves_fort',
                    title: 'Take Thieves Fort',
                    text: 'The fort is south of Mandalia Plains.',
                    done: { counter: 'storyProgress', gte: 9 },
                    locationId: 'thieves-fort',
                },
                {
                    id: 'step_igros_orders',
                    title: 'Return to Igros Castle Again',
                    text: 'Walk back to the castle for new orders. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 10 },
                    locationId: 'igros-castle',
                },
                {
                    id: 'step_lenalia',
                    title: 'Cross Lenalia Plateau',
                    text: 'Go back through Mandalia Plains to Gariland, and win on the plateau north of it.',
                    done: { counter: 'storyProgress', gte: 12 },
                    locationId: 'lenalia-plateau',
                },
                {
                    id: 'step_fovoham',
                    title: 'Win at Fovoham Plains',
                    text: 'The battle is beside the windmill, one stop past Lenalia Plateau.',
                    done: { counter: 'storyProgress', gte: 13 },
                    locationId: 'fovoham-plains',
                },
                {
                    id: 'step_zeakden_finale',
                    title: 'Win at Fort Zeakden',
                    text: 'Unlock Monk, Wizard and Auto-Potion before you go in: the fort is the last battle of the chapter.',
                    done: { counter: 'storyProgress', gte: 15 },
                    locationId: 'fort-zeakden',
                },
            ],
        },
        {
            id: 'chapter_2',
            title: 'Chapter 2',
            locationId: 'lionel-castle',
            steps: [
                {
                    id: 'step_dorter_again',
                    title: 'Win Behind Dorter Trade City',
                    text: 'Go back to the town from Orbonne Monastery: the battle starts as you arrive.',
                    done: { counter: 'storyProgress', gte: 16 },
                    locationId: 'dorter-trade-city',
                },
                {
                    id: 'step_araguay',
                    title: 'Cross Araguay Woods',
                    text: 'Go east from Dorter and win in the woods.',
                    done: { counter: 'storyProgress', gte: 17 },
                    locationId: 'araguay-woods',
                },
                {
                    id: 'step_zirekile',
                    title: 'Win at Zirekile Falls',
                    text: 'The falls are one stop past Araguay Woods.',
                    done: { counter: 'storyProgress', gte: 18 },
                    locationId: 'zirekile-falls',
                },
                {
                    id: 'step_zaland',
                    title: 'Save the Man Under Attack at Zaland Fort City',
                    text: 'Go south from the falls. Get over the wall quickly: the man inside is outnumbered.',
                    done: { counter: 'storyProgress', gte: 19 },
                    locationId: 'zaland-fort-city',
                },
                {
                    id: 'step_bariaus_hill',
                    title: 'Win at Bariaus Hill',
                    text: 'The hill is on the road south from Zaland.',
                    done: { counter: 'storyProgress', gte: 21 },
                    locationId: 'bariaus-hill',
                },
                {
                    id: 'step_lionel_audience',
                    title: 'Go on to Lionel Castle',
                    text: 'The castle is past Bariaus Hill. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 22 },
                    locationId: 'lionel-castle',
                },
                {
                    id: 'step_zigolis',
                    title: 'Cross Zigolis Swamp',
                    text: 'Go west from the castle and win in the swamp.',
                    done: { counter: 'storyProgress', gte: 23 },
                    locationId: 'zigolis-swamp',
                },
                {
                    id: 'step_mustadio_goug',
                    title: 'Win at Goug Machine City',
                    text: 'Goug lies past the swamp; a battle waits in its back streets.',
                    done: { counter: 'storyProgress', gte: 25 },
                    locationId: 'goug-machine-city',
                },
                {
                    id: 'step_warjilis',
                    title: 'Go to Warjilis Trade City',
                    text: 'The port is a long way east of Goug. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 26 },
                    locationId: 'warjilis-trade-city',
                },
                {
                    id: 'step_bariaus_valley',
                    title: 'Win at Bariaus Valley',
                    text: 'Go north from Warjilis and reach the knight under attack before the soldiers do.',
                    done: { counter: 'storyProgress', gte: 28 },
                    locationId: 'bariaus-valley',
                },
                {
                    id: 'step_golgorand_lionel_gate',
                    title: 'Win at Golgorand Execution Site',
                    text: 'The site is one stop west of Bariaus Valley: go in ready for a hard battle.',
                    done: { counter: 'storyProgress', gte: 29 },
                    locationId: 'golgorand-execution-site',
                },
                {
                    id: 'step_queklain_scorpio',
                    title: 'Win Scorpio at Lionel Castle',
                    text: 'Keep a Thief or a Knight with Weapon Break for the swordsman at the gate, or send a high-Jump unit over the wall to its lever. A second battle follows inside: bring accessories against Sleep and Doom.',
                    done: { counter: 'storyProgress', gte: 31 },
                    locationId: 'lionel-castle',
                },
            ],
        },
        {
            id: 'chapter_3',
            title: 'Chapter 3',
            locationId: 'riovanes-castle',
            steps: [
                {
                    id: 'step_goland',
                    title: 'Win at Goland Coal City',
                    text: 'Go north to the coal city: the battle starts as you arrive.',
                    done: { counter: 'storyProgress', gte: 32 },
                    locationId: 'goland-coal-city',
                },
                {
                    id: 'step_lesalia',
                    title: 'Go to Lesalia Imperial Capital',
                    text: 'Take the road from Goland to the capital and win the battle at its back gate.',
                    done: { counter: 'storyProgress', gte: 34 },
                    locationId: 'lesalia-imperial-capital',
                },
                {
                    id: 'step_orbonne_germonik',
                    title: 'Descend Orbonne’s Book Vaults for Germonik Scriptures',
                    text: 'Fight down three floors of Orbonne’s Underground Book Storage to recover the Germonik Scriptures.',
                    done: { counter: 'storyProgress', gte: 35 },
                    locationId: 'orbonne-monastery',
                },
                {
                    id: 'step_dorter_meeting',
                    title: 'Return to Dorter Trade City',
                    text: 'The town is one stop from the monastery. No battle waits there.',
                    done: { counter: 'storyProgress', gte: 36 },
                    locationId: 'dorter-trade-city',
                },
                {
                    id: 'step_grog_hill',
                    title: 'Win at Grog Hill',
                    text: 'The hill lies past Lesalia on the road to Riovanes Castle.',
                    done: { counter: 'storyProgress', gte: 38 },
                    locationId: 'grog-hill',
                },
                {
                    id: 'step_yardow',
                    title: 'Win at Yardow Fort City',
                    text: 'Yardow is one stop past Grog Hill.',
                    done: { counter: 'storyProgress', gte: 39 },
                    locationId: 'yardow-fort-city',
                },
                {
                    id: 'step_yuguo',
                    title: 'Cross Yuguo Woods',
                    text: 'The woods are west of Yardow, the last stop before Riovanes Castle.',
                    done: { counter: 'storyProgress', gte: 40 },
                    locationId: 'yuguo-woods',
                },
                {
                    id: 'step_riovanes_keep_roof',
                    title: 'Fight Through Riovanes Castle to Its Roof',
                    text: 'Keep a separate save outside Riovanes Castle: its battles run back to back, and one of them is Ramza alone (Squire Yell and Accumulate, or Auto-Potion with a Chameleon Robe, carry him through).',
                    done: { counter: 'storyProgress', gte: 41 },
                    locationId: 'riovanes-castle',
                },
            ],
        },
        {
            id: 'chapter_4',
            title: 'Chapter 4',
            locationId: 'murond-death-city',
            steps: [
                {
                    id: 'step_doguola',
                    title: 'Win at Doguola Pass',
                    text: 'The pass is one stop east of Grog Hill.',
                    done: { counter: 'storyProgress', gte: 42 },
                    locationId: 'doguola-pass',
                },
                {
                    id: 'step_bervenia',
                    title: 'Win at Bervenia Free City',
                    text: 'The city is one stop past Doguola Pass.',
                    done: { counter: 'storyProgress', gte: 43 },
                    locationId: 'bervenia-free-city',
                },
                {
                    id: 'step_finath',
                    title: 'Cross Finath River',
                    text: 'The river is on the road from Bervenia to Zeltennia Castle.',
                    done: { counter: 'storyProgress', gte: 44 },
                    locationId: 'finath-river',
                },
                {
                    id: 'step_zeltennia',
                    title: 'Go to Zeltennia Castle',
                    text: 'The castle is past Finath River: a battle waits at the church there.',
                    done: { counter: 'storyProgress', gte: 45 },
                    locationId: 'zeltennia-castle',
                },
                {
                    id: 'step_bed_desert',
                    title: 'Cross Bed Desert',
                    text: 'Go south towards Bethla Garrison and win in the desert.',
                    done: { counter: 'storyProgress', gte: 46 },
                    locationId: 'bed-desert',
                },
                {
                    id: 'step_bethla_cid',
                    title: 'Open the Sluice at Bethla Garrison',
                    text: 'Get past the garrison’s wall, then capture both northern sluice levers to flood the basin. Keep a place free in your roster: a strong fighter joins afterwards.',
                    done: { counter: 'storyProgress', gte: 47 },
                    locationId: 'bethla-garrison',
                },
                {
                    id: 'step_germinas',
                    title: 'Cross Germinas Peak',
                    text: 'The peak is east of Zarghidas Trade City, on the road to Limberry Castle.',
                    done: { counter: 'storyProgress', gte: 48 },
                    locationId: 'germinas-peak',
                },
                {
                    id: 'step_poeskas',
                    title: 'Win at Poeskas Lake',
                    text: 'The lake is the last stop before Limberry Castle.',
                    done: { counter: 'storyProgress', gte: 49 },
                    locationId: 'poeskas-lake',
                },
                {
                    id: 'step_limberry_igros',
                    title: 'Storm Limberry Castle',
                    text: 'Three battles run back to back; Gemini is won in the last, beneath the castle.',
                    done: { counter: 'storyProgress', gte: 50 },
                    locationId: 'limberry-castle',
                },
                {
                    id: 'step_igros',
                    title: 'Return to Igros Castle',
                    text: 'Go back west to the castle, ready for battle.',
                    done: { counter: 'storyProgress', gte: 52 },
                    locationId: 'igros-castle',
                },
                {
                    id: 'step_murond_temple',
                    title: 'Win at Murond Holy Place',
                    text: 'Three battles run back to back in the temple.',
                    done: { counter: 'storyProgress', gte: 53 },
                    locationId: 'murond-holy-place',
                },
                {
                    id: 'step_murond_altima',
                    title: 'Go Below Orbonne Monastery & Win the Last Battle',
                    text: 'Stock up first and keep a separate save: once you go down there is no way back to the World Map.',
                    done: { counter: 'storyProgress', gte: 99 },
                    locationId: 'orbonne-monastery',
                },
            ],
        },
    ],
};

/* every step waits at a place on the World Map, whose pin there has Next's mark (FFT-30) */
const walkthrough: Walkthrough = {
    ...storySteps,
    chapters: storySteps.chapters.map(chapter => ({
        ...chapter,
        steps: chapter.steps.map(step =>
            step.locationId === undefined ? step : { ...step, pinId: fftWorldPinId(step.locationId) },
        ),
    })),
};

const collectibles: CollectibleSet[] = [
    {
        id: 'auracite_zodiac_stones',
        title: 'Zodiac Stones (13)',
        noun: 'Zodiac Stone',
        icon: 'fft_stone_aries',
        counter: 'zodiacStones',
        entries: FFT_ZODIAC_STONES.map(s => ({
            id: s.id,
            name: s.label,
            ...specToChecklistFacts(s),
            ...(s.locationId
                ? {
                      locationId: FFT_WORLD_MAP_LOCATION_ID,
                      locationName: fftLocationName(s.locationId),
                      pinId: fftWorldPinId(s.locationId),
                  }
                : {}),
            collectedBy: { has: s.id },
        })),
    },
    {
        id: 'brave_story_scriptures',
        title: 'Scriptures & Sound Novels (5)',
        noun: 'Scripture / Novel',
        icon: 'fft_treasure_germonik',
        counter: 'scripturesAndNovels',
        entries: FFT_SCRIPTURES_AND_NOVELS.map(d => ({
            id: d.id,
            name: d.label,
            ...specToChecklistFacts(d),
            collectedBy: { has: d.id },
        })),
    },
    {
        id: 'legendary_arms_set',
        title: 'Legendary Weapons & Relics (14)',
        noun: 'Legendary Arm',
        icon: 'fft_item_35',
        entries: FFT_LEGENDARY_ARMS.map(a => ({
            id: a.id,
            name: a.label,
            ...specToChecklistFacts(a),
            collectedBy: { has: a.id },
        })),
    },
];

/* what the other counts open (design rule 12); names from the player's disc (checklists.ts) */
const countLists: CollectibleSet[] = [
    {
        id: 'ramza_jobs',
        title: 'Ramza’s Jobs',
        noun: 'Job',
        counter: 'unlockedJobs',
        entries: [...FFT_JOB_ENTRIES],
    },
    {
        id: 'proposition_treasures',
        title: 'Proposition Treasures',
        noun: 'Treasure',
        counter: 'rareTreasures',
        localSource: { file: FFT_CHECKLISTS_FILE, key: FFT_TREASURES_KEY },
    },
    {
        id: 'unexplored_lands',
        title: 'Unexplored Lands',
        noun: 'Unexplored Land',
        counter: 'unexploredLands',
        localSource: { file: FFT_CHECKLISTS_FILE, key: FFT_LANDS_KEY },
    },
];

const catalogue: Catalogue = {
    items: [
        ...FFT_ZODIAC_STONES.map(s => ({
            id: s.id,
            label: s.label,
            short: s.short,
            icon: s.iconId,
            category: 'Zodiac Stone',
            source: s.where,
        })),
        ...FFT_SCRIPTURES_AND_NOVELS.map(d => ({
            id: d.id,
            label: d.label,
            short: d.short,
            icon: d.iconId,
            category: 'Brave Story Chronicle',
            source: d.where,
        })),
        ...FFT_LEGENDARY_ARMS.map(a => ({
            id: a.id,
            label: a.label,
            short: a.short,
            icon: a.iconId,
            category: 'Legendary Equipment',
            source: a.where,
        })),
    ],
    counters: [
        { id: 'hp', label: 'Leader HP', role: 'health', max: 'maxHp' },
        { id: 'maxHp', label: 'Leader Max HP' },
        { id: 'mp', label: 'Leader MP', role: 'magic', max: 'maxMp' },
        { id: 'maxMp', label: 'Leader Max MP' },
        { id: 'ct', label: 'Charge Time (CT)', max: 100, amount: true },
        { id: 'chapter', label: 'Chapter', max: 4, amount: true },
        /* no max: the ending sets 99, past the 53 of the last battle */
        { id: 'storyProgress', label: 'Story Step', amount: true },
        { id: 'ramzaLevel', label: 'Ramza Level', max: 99, amount: true },
        { id: 'ramzaExp', label: 'Ramza EXP', max: 99, amount: true },
        /* FFT-17 */
        { id: 'expToNext', label: 'Ramza EXP to Next Level', amount: true },
        { id: 'expStep', label: 'EXP This Level Takes', amount: true },
        { id: 'ramzaBrave', label: 'Ramza Brave', max: 100, amount: true },
        { id: 'ramzaFaith', label: 'Ramza Faith', max: 100, amount: true },
        { id: 'pa', label: 'Physical Attack (PA)' },
        { id: 'ma', label: 'Magic Attack (MA)' },
        { id: 'speed', label: 'Speed' },
        { id: 'partySize', label: 'Company Roster', max: 16, amount: true },
        { id: 'guestsInCompany', label: 'Guests with You', max: 4, amount: true },
        { id: 'highestLevel', label: 'Highest Unit Lv', max: 99, amount: true },
        { id: 'unlockedJobs', label: 'Ramza Unlocked Jobs', max: FFT_RAMZA_JOBS.length },
        { id: 'alliesDeployed', label: 'Allies on Field' },
        { id: 'enemiesRemaining', label: 'Hostiles on Field' },
        { id: 'zodiacStones', label: 'Zodiac Stones', max: 13, icon: 'fft_stone_aries' },
        {
            id: 'scripturesAndNovels',
            label: 'Scriptures & Novels',
            max: 5,
            icon: 'fft_treasure_germonik',
        },
        { id: 'rareTreasures', label: 'Proposition Treasures', max: FFT_BAR_TREASURES.length },
        { id: 'unexploredLands', label: 'Unexplored Lands', max: FFT_LAND_COUNT },
        { id: 'gil', label: 'Gil (War Funds)' },
        { id: 'injured', label: 'Total K.O.s' },
        { id: 'casualties', label: 'Casualties' },
        { id: 'playtimeMs', label: 'Play Time', format: 'duration' },
    ],
    /* Ramza's, whose HP and Level stand beside it (FFT-17) */
    levelProgress: { toNext: 'expToNext', step: 'expStep', level: 'ramzaLevel' },
    flagSets: [FFT_TREASURES_SET, FFT_LANDS_SET, FFT_HIDDEN_ITEMS_SET, FFT_WORLD_PLACES_SET],
    counterRow: [
        { kind: 'count', counter: 'zodiacStones', label: 'Stones' },
        { kind: 'count', counter: 'chapter', label: 'Chapter' },
        { kind: 'count', counter: 'unlockedJobs', label: 'Jobs' },
        { kind: 'count', counter: 'partySize', label: 'Squad' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'ramza_and_battle_vitals',
            title: 'Ramza & Active Battle Vitals',
            counters: [
                'hp',
                'mp',
                'ct',
                'ramzaLevel',
                'ramzaExp',
                'expToNext',
                'ramzaBrave',
                'ramzaFaith',
                'pa',
                'ma',
                'speed',
                'alliesDeployed',
                'enemiesRemaining',
            ],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'company_and_chronicle',
            title: 'Company & Brave Story Chronicle',
            counters: [
                'chapter',
                'storyProgress',
                'partySize',
                'guestsInCompany',
                'highestLevel',
                'unlockedJobs',
                'zodiacStones',
                'scripturesAndNovels',
                'rareTreasures',
                'unexploredLands',
                'gil',
                'injured',
                'casualties',
                'playtimeMs',
            ],
            hideMissing: true,
        },
        {
            kind: 'slotGrid',
            id: 'zodiac_stones_grid',
            title: 'The 13 Zodiac Stones (Auracite)',
            columns: 7,
            slots: FFT_ZODIAC_STONES.map(s => s.id),
        },
        {
            kind: 'slotGrid',
            id: 'scriptures_novels_grid',
            title: 'Germonik Scriptures & Sound Novels (5)',
            columns: 5,
            slots: FFT_SCRIPTURES_AND_NOVELS.map(d => d.id),
        },
        {
            kind: 'slotGrid',
            id: 'legendary_arms_grid',
            title: 'Legendary Weapons, Shields & Relics (14)',
            columns: 7,
            slots: FFT_LEGENDARY_ARMS.map(a => a.id),
        },
    ],
    missions: [
        ...FFT_STORY_MILESTONES.map(m => ({
            id: m.id,
            title: m.title,
            group: 'main' as const,
            section: m.section,
            done: { counter: 'storyProgress', gte: m.minStoryProgress },
        })),
        {
            id: 'side_beowulf_reis_goland',
            title: 'Clear the colliery',
            location: 'Goland Colliery',
            detail: 'The Aquarius Zodiac Stone.',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: { has: 'stone_aquarius' },
        },
        {
            id: 'side_nelveska_temple',
            title: 'Defeat Construct 7',
            location: 'Nelveska Temple',
            detail: 'The Cancer Zodiac Stone.',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: { has: 'stone_cancer' },
        },
        {
            id: 'side_cloud_materia_blade',
            title: 'Start Goug’s strange machine and claim the Materia Blade',
            location: 'Goug, then Bervenia Volcano',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: { has: 'item_materia_blade' },
        },
        {
            id: 'side_deep_dungeon_serpentarius',
            title: 'Reach the bottom of the Deep Dungeon',
            location: 'Deep Dungeon Floor 10 ("end")',
            detail: 'The Serpentarius Zodiac Stone.',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: { has: 'stone_serpentarius' },
        },
        {
            id: 'side_unexplored_lands',
            title: 'Discover all 16 Unexplored Lands',
            detail: 'Found through tavern propositions.',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: { counter: 'unexploredLands', gte: 16 },
        },
        {
            id: 'side_sound_novels',
            title: 'Collect all 4 Sound Novels',
            detail: 'Found through tavern propositions.',
            group: 'side',
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            done: {
                all: [
                    { has: 'novel_m_fiction' },
                    { has: 'novel_nanai' },
                    { has: 'novel_wyuvle' },
                    { has: 'novel_enavia' },
                ],
            },
        },
    ],
    missionSections: [
        {
            section: 'Chapter 1',
            note: 'Ramza and Delita’s cadet campaign against the Death Corps across Gallione.',
        },
        {
            section: 'Chapter 2',
            note: 'The ride after Princess Ovelia, and the road to Lionel Castle.',
        },
        {
            section: 'Chapter 3',
            note: 'The War of the Lions escalates from Orbonne’s underground vaults to Riovanes Castle.',
        },
        {
            section: 'Chapter 4',
            note: 'Gathering the Zodiac Stones, and the road to Murond.',
        },
        {
            section: 'Chapter 4 Side Quests & Deep Dungeon',
            note: 'Optional Chapter 4 quests unlocked via Goland rumors, Goug’s machines, and Warjilis.',
        },
    ],
    collectibles: [...collectibles, ...countLists],
    itemGuide,
    walkthrough,
    reference: [
        {
            id: 'job_unlock_tree',
            title: 'Ivalice Job Tree & Prerequisites (20 Jobs)',
            intro: 'Rows cross off automatically as Ramza unlocks each job in his career wheel (Dancer never: only women can be one). Allies share spillover JP (25% of earned JP) across the squad.',
            defaultOpen: true,
            entries: FFT_GENERIC_JOBS.map(j => ({
                id: `ref_job_${j.careerSlot}`,
                title: j.name,
                icon: fftJobIconId(j.careerSlot),
                summary: j.prereq,
                /* only a woman can be a Dancer, so his save never says: its row has no mark and isn't counted */
                ...(FFT_RAMZA_JOBS.includes(j) ? { done: { flag: `job_${j.careerSlot}` } } : {}),
            })),
        },
        {
            id: 'zodiac_compatibility',
            title: 'Zodiac Sign Compatibility Rules',
            defaultOpen: false,
            entries: [
                {
                    id: 'zodiac_good_bad',
                    title: 'Good (+25%) & Bad (-25%) Sign Angles',
                    summary:
                        'Signs 4 steps apart in the same element triad (Fire: Aries/Leo/Sagittarius, Earth: Taurus/Virgo/Capricorn, Air: Gemini/Libra/Aquarius, Water: Cancer/Scorpio/Pisces) have Good (+25%) compatibility; 3 steps apart (90° square) have Bad (-25%).',
                },
                {
                    id: 'zodiac_best_worst',
                    title: 'Opposite Signs (6 Steps Apart: Best +50% or Worst -50%)',
                    summary:
                        'Opposite signs (Aries↔Libra, Taurus↔Scorpio, Gemini↔Sagittarius, Cancer↔Capricorn, Leo↔Aquarius, Virgo↔Pisces) give Best (+50%) between opposite genders, Worst (-50%) between same genders, and Bad (-25%) with monsters. Serpentarius is Neutral with all signs.',
                },
            ],
        },
        {
            id: 'brave_faith_move_find',
            title: 'Brave, Faith & Move-Find Item Mechanics',
            defaultOpen: false,
            entries: [
                {
                    id: 'mech_brave',
                    title: 'Brave (Reaction Trigger % & Move-Find Rare Rate)',
                    summary:
                        'Most Reaction abilities trigger at Brave% probability, and Knightswords/Katanas/Bare Hands scale directly with Brave. Every +4 Brave in battle adds +1 permanent Brave (keep ≤ 97; < 10 causes Chicken). Conversely, Move-Find Item finds the RARE buried item at (100 - Brave)% chance!',
                },
                {
                    id: 'mech_faith',
                    title: 'Faith (Magic Power & Desertion Threshold)',
                    summary:
                        'All spell damage, healing, and status accuracy multiply by both caster Faith and target Faith. Every +4 Faith in battle adds +1 permanent Faith, but units (other than Ramza) permanently leave the party at 95+ permanent Faith!',
                },
            ],
        },
        {
            id: 'ivalice_gazetteer',
            title: 'Ivalice Locations (43 World Map Nodes)',
            defaultOpen: false,
            entries: FFT_WORLD_NODES.map(n => ({
                id: `node_${n.id}`,
                title: n.name,
                pinId: fftWorldPinId(n.id),
                locationId: FFT_WORLD_MAP_LOCATION_ID,
            })),
        },
        /* the game's manual, after the pack's own sections (manual.ts; manual.test.ts holds it) */
        ...FFT_MANUAL,
    ],
    chips: [
        {
            id: 'fft_tactical_advice',
            label: 'Tactical advice for this battle',
            prompt: 'In Final Fantasy Tactics (Chapter {counter:chapter}) I am fighting in {location} with {counter:alliesDeployed} allies against {counter:enemiesRemaining} hostiles (Leader HP {counter:hp}/{counter:maxHp}, CT {counter:ct}, Lv {counter:ramzaLevel}). What terrain positioning, job skills, or priority targets should I focus on here?',
            when: { flag: 'inTacticalBattle' },
        },
        {
            id: 'fft_job_builds',
            label: 'What Jobs should I unlock next?',
            prompt: 'In Final Fantasy Tactics I am in Chapter {counter:chapter} (Ramza Lv {counter:ramzaLevel}, Brave {counter:ramzaBrave}, Faith {counter:ramzaFaith}, {counter:unlockedJobs}/19 Jobs unlocked, {counter:gil} Gil). Which Job prerequisites and Reaction/Support abilities will help most for upcoming Chapter {counter:chapter} battles?',
            when: { not: { at: 'menus' } },
        },
        {
            id: 'fft_sidequests',
            label: 'Chapter 4 sidequests & Zodiac Stones',
            prompt: 'I am in Chapter 4 of Final Fantasy Tactics with {counter:zodiacStones}/13 Zodiac Stones ({counter:unexploredLands}/16 Unexplored Lands). Which optional Chapter 4 quests (Beowulf, Reis, Cloud, Worker 8, Nelveska Temple, Deep Dungeon) can I tackle right now from {location}?',
            when: { counter: 'chapter', gte: 4 },
        },
    ],
    pinRules: [],
    pinCategories: [
        { id: PIN_CATEGORIES.castles, label: 'Castles', shownByDefault: true, icon: 'armor' },
        { id: PIN_CATEGORIES.towns, label: 'Towns & Cities', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.objectives, label: 'Story Sites', shownByDefault: true, icon: 'enemy' },
        {
            id: PIN_CATEGORIES.hiddenItems,
            label: 'Hidden items',
            shownByDefault: true,
            icon: 'secret',
            doneWord: 'Found',
        },
        { id: PIN_CATEGORIES.dungeons, label: 'Dungeons & Temples', shownByDefault: true, icon: 'secret' },
        { id: PIN_CATEGORIES.wilderness, label: 'Wilderness', shownByDefault: true, icon: 'exit' },
    ],
};

function buildFftStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const inBattle = Boolean(state.flags.inTacticalBattle) || c.hp !== undefined;

    const rightParts: string[] = [];
    if (state.flags.onWorldMap) {
        if (c.chapter !== undefined) rightParts.push(`Ch.${c.chapter}`);
        if (c.zodiacStones !== undefined) rightParts.push(`Stones ${c.zodiacStones}/13`);
    } else {
        if (c.enemiesRemaining !== undefined) rightParts.push(`Foes ${c.enemiesRemaining}`);
        if (c.chapter !== undefined) rightParts.push(`Ch.${c.chapter}`);
    }

    const detailParts: string[] = [];
    const shortParts: string[] = [];
    if (inBattle) {
        if (c.ramzaLevel !== undefined) detailParts.push(`Lv ${c.ramzaLevel}`);
        if (c.hp !== undefined && c.maxHp !== undefined) {
            detailParts.push(`HP ${c.hp}/${c.maxHp}`);
            shortParts.push(`HP ${c.hp}`);
        }
        if (c.ct !== undefined) {
            detailParts.push(`CT ${c.ct}`);
            shortParts.push(`CT ${c.ct}`);
        }
    } else {
        if (c.ramzaLevel !== undefined) {
            detailParts.push(`Ramza Lv ${c.ramzaLevel}`);
            shortParts.push(`Lv ${c.ramzaLevel}`);
        }
        if (c.partySize !== undefined) detailParts.push(`Squad ${c.partySize}`);
        if (c.gil !== undefined) detailParts.push(`${c.gil} Gil`);
        if (c.chapter !== undefined) shortParts.push(`Ch.${c.chapter}`);
    }

    return {
        label: fftLocationName(state.locationId),
        ...(detailParts.length > 0 ? { detail: detailParts.join(' · ') } : {}),
        ...(shortParts.length > 0 ? { detailShort: shortParts.join(' · ') } : {}),
        ...(rightParts.length > 0 ? { right: rightParts.join(' · ') } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

export const fftPack: GamePack = {
    /* War of the Lions heraldic burgundy, Zodiac gold crest & Brave Story chronicle vellum */
    theme: psxTheme({
        base: '#240d14',
        accent: '#ffc857',
        page: ['#fbf0d9', '#dfc496'],
        tabTitles: { inventory: 'Chronicle', reference: 'Jobs' },
        tabIcons: {
            map: 'fft_stone_leo',
            inventory: 'fft_item_35', // Excalibur
            missions: 'fft_stone_aries',
            reference: 'fft_treasure_germonik',
            chat: 'fft_stone_virgo',
        },
    }),
    id: FFT_GAME_ID,
    title: 'Final Fantasy Tactics',
    world: { unitsPerMeter: 50, northIsPositiveZ: true },
    catalogue,
    ui: {
        statusStrip: buildFftStatusStrip,
    },
    describeState: state => {
        if (state.locationId === 'menus') return [];
        const c = state.counters ?? {};
        const heldStones = FFT_ZODIAC_STONES.filter(s => state.inventory?.includes(s.id)).map(
            s => s.label,
        );
        const heldArms = FFT_LEGENDARY_ARMS.filter(a => state.inventory?.includes(a.id)).map(
            a => a.label,
        );
        const battleCountNote =
            c.alliesDeployed !== undefined && c.enemiesRemaining !== undefined
                ? ` (${c.alliesDeployed} allies vs ${c.enemiesRemaining} hostiles)`
                : '';
        const mode = state.flags.onWorldMap
            ? 'on the Ivalice World Map'
            : state.flags.inTacticalBattle
              ? `in tactical combat at ${fftLocationName(state.locationId)}${battleCountNote}`
              : `at ${fftLocationName(state.locationId)}`;

        const lines: string[] = [];
        const headerParts: string[] = [];
        if (c.chapter !== undefined) {
            const stepNote =
                c.storyProgress !== undefined ? ` (story step ${c.storyProgress})` : '';
            headerParts.push(`Chapter ${c.chapter}${stepNote}`);
        }
        headerParts.push(mode);
        lines.push(headerParts.join(', '));

        if (c.hp !== undefined && c.maxHp !== undefined) {
            const battleStats = [`HP ${c.hp}/${c.maxHp}`];
            if (c.expToNext !== undefined) battleStats.unshift(`${c.expToNext} EXP to the next level`);
            if (c.ramzaLevel !== undefined) battleStats.unshift(`Leader Lv ${c.ramzaLevel}`);
            if (c.mp !== undefined && c.maxMp !== undefined) {
                battleStats.push(`MP ${c.mp}/${c.maxMp}`);
            }
            if (c.ct !== undefined) battleStats.push(`CT ${c.ct}`);
            if (c.ramzaBrave !== undefined) battleStats.push(`Brave ${c.ramzaBrave}`);
            if (c.ramzaFaith !== undefined) battleStats.push(`Faith ${c.ramzaFaith}`);
            if (c.pa !== undefined) battleStats.push(`PA ${c.pa}`);
            if (c.ma !== undefined) battleStats.push(`MA ${c.ma}`);
            if (c.speed !== undefined) battleStats.push(`Speed ${c.speed}`);
            lines.push(battleStats.join(', '));
        } else {
            const companyParts: string[] = [];
            if (c.ramzaLevel !== undefined) {
                const expNote = c.ramzaExp !== undefined ? ` (EXP ${c.ramzaExp})` : '';
                companyParts.push(`Ramza Lv ${c.ramzaLevel}${expNote}`);
            }
            if (c.ramzaBrave !== undefined) companyParts.push(`Brave ${c.ramzaBrave}`);
            if (c.ramzaFaith !== undefined) companyParts.push(`Faith ${c.ramzaFaith}`);
            if (c.unlockedJobs !== undefined) {
                companyParts.push(`${c.unlockedJobs}/${FFT_RAMZA_JOBS.length} Jobs unlocked`);
            }
            if (c.partySize !== undefined) companyParts.push(`${c.partySize} roster members`);
            if (c.gil !== undefined) companyParts.push(`${c.gil} Gil`);
            if (companyParts.length > 0) lines.push(companyParts.join(', '));
        }

        const tallyParts: string[] = [];
        if (c.zodiacStones !== undefined) tallyParts.push(`${c.zodiacStones}/13 Zodiac Stones`);
        if (c.scripturesAndNovels !== undefined) {
            tallyParts.push(`${c.scripturesAndNovels}/5 Scriptures & Sound Novels`);
        }
        if (c.rareTreasures !== undefined) {
            tallyParts.push(`${c.rareTreasures}/${FFT_BAR_TREASURES.length} Proposition Treasures`);
        }
        if (c.unexploredLands !== undefined) {
            tallyParts.push(`${c.unexploredLands}/${FFT_LAND_COUNT} Unexplored Lands`);
        }
        if (tallyParts.length > 0) lines.push(tallyParts.join(', '));

        if (heldStones.length > 0) lines.push(`Zodiac Stones held: ${heldStones.join(', ')}`);
        if (heldArms.length > 0) lines.push(`Legendary Arms owned: ${heldArms.join(', ')}`);
        return lines;
    },
};
