import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of characters, places and Artifacts only; no game text.
 *
 * The controls are the PlayStation's, each row a button the US manual names in words (Start,
 * Select, L1 to R2, the directional buttons) or by the sign our own runs pressed (Cross, which
 * confirms on every screen `verify/legend-of-mana-new-game.steps` drives). The manual's scan
 * reads the other face buttons as signs no source pairs with a button, so the moves on them are
 * left out (README, Limitations).
 */

/** A part of the story: the opening at Home, the three arcs in any order, then the final story. */
export type LomStoryStage = 'home' | 'jumi' | 'faerie-war' | 'dragons' | 'mana-tree';

export interface LomManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

export type LomPersonId = 'lil-cactus' | 'niccolo' | 'daena' | 'pearl' | 'elazul' | 'escad' | 'sierra' | 'larc' | 'lisa' | 'bud';

/** Someone the game's manual introduces: safe to name from the start. */
export interface LomPerson {
    readonly id: LomPersonId;
    readonly title: string;
    readonly summary: string;
    readonly where?: string;
    readonly notes?: readonly string[];
}

export interface LomHowTo {
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const LOM_BACKSTORY: ReadonlyArray<{ readonly id: string } & LomManualText> = [
    {
        id: 'mana-tree',
        title: 'The Mana Tree',
        summary: 'Fa’Diel once drew all its life and magic from a single tree.',
        notes: [
            'It has slept since a fire nine centuries ago, and the lands have been sealed in Artifacts nearly as long.',
            'The war in between was fought over what Mana the fire spared.',
        ],
    },
    {
        id: 'artifacts',
        title: 'Artifacts',
        summary: 'Every land you visit begins as an Artifact you place yourself.',
        notes: [
            'After the war, Fa’Diel’s lands lay hidden in these objects, each keeping a lost place in memory.',
            'Pick an empty spot for one and that place grows back around it, so the world you explore is the one you laid out.',
        ],
    },
    {
        id: 'hero',
        title: 'You',
        summary: 'Whoever you like: the game gives your hero no name and no history.',
        notes: [
            'Boy or girl, every tale plays out alike.',
            'Keep the name it offers and you are YOU. Your first weapon is one of eleven kinds.',
            'Your Home is the first land you lay down, with the Mailbox Artifact.',
        ],
    },
];

export const LOM_STORY: Readonly<Record<LomStoryStage, LomManualText>> = {
    home: {
        title: 'Starting out from Home',
        summary: 'Li’l Cactus keeps house with you at Home; Domina is the first town you head for.',
        notes: [
            'No single road runs through the game: three long tales open as you go, in whatever order you meet them.',
            'Many short ones sit between, and any of those can be skipped.',
        ],
    },
    jumi: {
        title: 'Elazul, Pearl and the Jumi',
        summary: 'Two survivors of the Jumi, whose gem cores make them prey, need your help.',
        notes: ['Pearl is a guardian, and Elazul the knight sworn to her.', 'The one taking Jumi cores is Sandra, a thief of jewels.'],
    },
    'faerie-war': {
        title: 'Matilda, Irwin, Daena and Escad',
        summary: 'A falling-out among friends from childhood ends with humans and faeries at war.',
        notes: [
            'Matilda: a holy leader, loved by the part-demon Irwin.',
            'Escad: a holy knight sworn to stop Irwin.',
            'Daena: caught between the others, trying to keep the peace.',
        ],
    },
    dragons: {
        title: 'Larc, Sierra and the dragons',
        summary: 'Larc is the hunter in this one, killing dragons for his dark master Drakonis.',
        notes: [
            'Sierra: Larc’s sister, dragoon of Vadise, the White Dragon, and on the other side.',
            'Drakonis: wants Fa’Diel for himself, with no other dragon left in his way. He is beaten for good before the tale is over.',
        ],
    },
    'mana-tree': {
        title: 'The last story',
        summary: 'This opens as soon as any one of the three long tales is done.',
        notes: [
            'It is played on the Mana Tree itself, back in the world and climbed to its crown.',
            'Waiting up there is the Mana Goddess’s dark half; only beating it lets the rotten tree be made whole.',
        ],
    },
};

/* the manual's party members in its order, after Li'l Cactus, who is at Home from the start */
export const LOM_PEOPLE: readonly LomPerson[] = [
    { id: 'lil-cactus', title: 'Li’l Cactus', summary: 'Your housemate: a cactus who keeps a diary of what you’ve done.' },
    { id: 'niccolo', title: 'Niccolo', summary: 'A long-eared trader you run into all over Fa’Diel.' },
    { id: 'daena', title: 'Daena', summary: 'A cat-like guard of the temple at Gato.' },
    { id: 'pearl', title: 'Pearl', summary: 'A Jumi guardian, one of the last of her people.' },
    { id: 'elazul', title: 'Elazul', summary: 'A Jumi knight sworn to keep Pearl safe.' },
    { id: 'escad', title: 'Escad', summary: 'A holy knight who fights for what he thinks is just.' },
    { id: 'sierra', title: 'Sierra', summary: 'Rides for the White Dragon as its dragoon.' },
    { id: 'larc', title: 'Larc', summary: 'Fights for a dark dragon as its dragoon.' },
    { id: 'lisa', title: 'Lisa', summary: 'A young sorceress, Bud’s twin.' },
    { id: 'bud', title: 'Bud', summary: 'A young sorcerer who dreams of being a great magician.' },
];

export const LOM_HOW_TO_PLAY: readonly LomHowTo[] = [
    {
        id: 'controls',
        title: 'Controls',
        summary: 'Move with the pad or left stick, confirm with Cross and open the menu with Start.',
        rows: [
            { label: 'Move', detail: 'Directional buttons or left stick', buttons: ['dpad', 'L3'] },
            { label: 'Talk', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Look', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Choose', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Open the menu', detail: 'Start', buttons: ['start'] },
            { label: 'Special Technique or magic, in battle', detail: 'L1, L2, R1 or R2, as set in the menu', buttons: ['L1', 'L2', 'R1', 'R2'], when: ['in battle'], short: 'Special Technique or magic' },
            { label: 'Turn the menu’s pages', detail: 'L1 or R1', buttons: ['L1', 'R1'], when: ['in a menu'], short: 'Turn the page' },
            { label: 'Help, on the World Map', detail: 'Select', buttons: ['select'], short: 'World Map help' },
            { label: 'Back to the title screen', detail: 'L1, L2, R1, R2, Start and Select together', buttons: ['start'], with: ['select', 'L1', 'L2', 'R1', 'R2'] },
        ],
    },
    {
        id: 'land-make',
        title: 'Land Make',
        summary: 'You build the world by setting Artifacts down on its map.',
        notes: [
            'People and Events give you Artifacts. Each one is placed on a square of the map’s grid.',
            'A placed Artifact becomes a land you can visit. It can’t be picked up and moved.',
            'Traveling between lands costs a day for every space you cross.',
        ],
    },
    {
        id: 'mana',
        title: 'Mana and spirits',
        summary: 'Each land has Mana levels that shift as you build next to it.',
        notes: [
            'You may meet a spirit on arriving in a land that is strong in its element.',
            'The eight of them, from Wisp’s light to Undine’s water, are listed above under The 8 Mana Spirits.',
            'Levels are counted from 0 to 3, and setting an Artifact down alongside can alter them.',
        ],
    },
    {
        id: 'battles',
        title: 'Battles',
        summary: 'Fights happen in real time wherever enemies find you.',
        notes: [
            'Landing hits fills the Special Technique meter, and a full meter lets you use one.',
            'Choose which techniques and magic go on the shoulder buttons in the menu.',
            'If your whole party falls, you can try the fight again.',
        ],
    },
    {
        id: 'home',
        title: 'Home',
        summary: 'Save, raise pets and craft at your own place.',
        notes: [
            'Save at the bed upstairs at Home, at Save Points, or at the inn in Domina.',
            'Pets and workshops at Home let you tend creatures and make gear.',
        ],
    },
];
