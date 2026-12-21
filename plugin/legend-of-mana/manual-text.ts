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

/** Someone the game's manual introduces: safe to name from the start. */
export interface LomPerson {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly where?: string;
    readonly notes?: readonly string[];
}

export interface LomHowTo {
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: ReadonlyArray<{ readonly label: string; readonly detail: string }>;
    readonly notes?: readonly string[];
}

export const LOM_BACKSTORY: ReadonlyArray<{ readonly id: string } & LomManualText> = [
    {
        id: 'mana-tree',
        title: 'The Mana Tree',
        summary: 'One great tree gave Fa’Diel its life and magic, until it burned.',
        notes: [
            'About nine centuries ago the tree burned, and the Mana it left behind started a war.',
            'Humans, faeries and others fought over the scraps. When the war ended, the tree was left asleep.',
        ],
    },
    {
        id: 'artifacts',
        title: 'Artifacts',
        summary: 'The war sealed the lands away inside Artifacts.',
        notes: [
            'Each Artifact holds the forgotten memories of one place.',
            'Set one down on the map and its land returns. You rebuild the world one at a time.',
        ],
    },
    {
        id: 'hero',
        title: 'You',
        summary: 'A hero with no name and no past: you decide who they are.',
        notes: [
            'Choose a boy or a girl. The story is the same either way.',
            'Pick a name (YOU if you leave it) and one of eleven weapon types.',
            'Use the Mailbox to put your Home on the map.',
        ],
    },
];

export const LOM_STORY: Readonly<Record<LomStoryStage, LomManualText>> = {
    home: {
        title: 'Home and Domina',
        summary: 'You start at Home with Li’l Cactus, then set out for the town of Domina.',
        notes: [
            'Three big stories wait out in the world, and you can take them in any order.',
            'Smaller tales are scattered between them, and you don’t have to finish every one.',
        ],
    },
    jumi: {
        title: 'Elazul, Pearl and the Jumi',
        summary: 'The gem-hearted Jumi are hunted for their gems, and you help two of them.',
        notes: [
            'Elazul, a knight, and Pearl, a guardian, are trying to protect what is left of their people.',
            'The jewel thief Sandra is the one hunting them.',
        ],
    },
    'faerie-war': {
        title: 'Matilda, Irwin, Daena and Escad',
        summary: 'Four childhood friends pulled apart, and a war between humans and faeries.',
        notes: [
            'Irwin, half demon, loves Matilda, and the world they live in stands between them.',
            'Escad wants to stop Irwin. Daena tries to keep the peace between them.',
            'The quarrel grows into open war between humans and faeries.',
        ],
    },
    dragons: {
        title: 'Larc, Sierra and the dragons',
        summary: 'Larc hunts the dragons of wisdom while Sierra tries to stop him.',
        notes: [
            'Drakonis, a dragon with big plans, is the one behind it.',
            'Sierra is the dragoon of Vadise, the White Dragon.',
            'In the end Drakonis is beaten for good.',
        ],
    },
    'mana-tree': {
        title: 'The last story',
        summary: 'Finish any one of the three big stories to open the last one.',
        notes: [
            'The Mana Tree returns, and you climb it.',
            'At the top the Mana Goddess turns her dark half against you.',
            'Beat it, and the rotten tree can be restored.',
        ],
    },
};

/* the manual's party members in its order, after Li'l Cactus, who is at Home from the start */
export const LOM_PEOPLE: readonly LomPerson[] = [
    { id: 'lil-cactus', title: 'Li’l Cactus', summary: 'Your housemate: a cactus who keeps a diary of what you’ve done.' },
    { id: 'niccolo', title: 'Niccolo', summary: 'A rabbit merchant who sells his wares across Fa’Diel.' },
    { id: 'daena', title: 'Daena', summary: 'A cat-like guard of the temple at Gato.' },
    { id: 'pearl', title: 'Pearl', summary: 'A Jumi guardian, one of the last of her people.' },
    { id: 'elazul', title: 'Elazul', summary: 'A Jumi knight sworn to keep Pearl safe.' },
    { id: 'escad', title: 'Escad', summary: 'A holy knight who fights for what he thinks is just.' },
    { id: 'sierra', title: 'Sierra', summary: 'The dragoon who serves the White Dragon.' },
    { id: 'larc', title: 'Larc', summary: 'A dragoon in service to a dark dragon.' },
    { id: 'lisa', title: 'Lisa', summary: 'A young sorceress, Bud’s twin.' },
    { id: 'bud', title: 'Bud', summary: 'A young sorcerer who dreams of being a great magician.' },
];

export const LOM_HOW_TO_PLAY: readonly LomHowTo[] = [
    {
        id: 'controls',
        title: 'Controls',
        summary: 'Move with the pad or left stick, confirm with Cross and open the menu with Start.',
        rows: [
            { label: 'Move', detail: 'Directional buttons or left stick' },
            { label: 'Talk, look, choose', detail: 'Cross' },
            { label: 'Open the menu', detail: 'Start' },
            { label: 'Special Technique or magic, in battle', detail: 'L1, L2, R1 or R2, as set in the menu' },
            { label: 'Turn the menu’s pages', detail: 'L1 or R1' },
            { label: 'Help, on the World Map', detail: 'Select' },
            { label: 'Back to the title screen', detail: 'L1, L2, R1, R2, Start and Select together' },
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
            'Mana has eight elements, each ruled by a spirit.',
            'A newly placed land changes the levels of its neighbors, from 0 up to 3.',
            'Where an element runs high, its spirit may turn up when you walk in.',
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
