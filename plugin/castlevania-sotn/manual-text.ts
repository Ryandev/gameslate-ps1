/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of people, places, relics and moves only; no game text.
 *
 * The controls are the PlayStation's defaults on the US disc, each row agreed by three sources:
 * the decomp's button settings (sotn-decomp `src/config_us.h`, `g_MenuStr` "Right hand", "Left
 * hand", "Jump", "Special", "Wolf", "Mist", "Bat" against `g_ButtonMask`'s Square, Circle, Cross,
 * Triangle, R2, L1, R1 in `dra/game_handlers.c`), the US manual's scan where its sign is legible,
 * and the guides. The sub-weapon's button pair has only two sources, so it is left out (README,
 * Limitations).
 */

/** A part of the story, in the order most saves reach it. */
export type SotnStoryStage =
    | 'bloodlines'
    | 'arrival'
    | 'maria'
    | 'lord'
    | 'dream'
    | 'glasses'
    | 'throne-room'
    | 'remains'
    | 'shaft'
    | 'father';

export interface SotnManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** Someone in the story: `met` in manual.ts says when they are safe to name. */
export type SotnPersonId = 'alucard' | 'richter' | 'maria' | 'librarian' | 'dracula' | 'lisa' | 'death' | 'shaft';

export interface SotnPerson {
    readonly id: SotnPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type SotnHowToId = 'controls' | 'double-jump' | 'bat' | 'wolf' | 'mist' | 'hearts' | 'relics' | 'spells' | 'levels' | 'map';

export interface SotnHowTo {
    readonly id: SotnHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: ReadonlyArray<{ readonly label: string; readonly detail: string }>;
    readonly notes?: readonly string[];
}

export const SOTN_BACKSTORY: ReadonlyArray<{ readonly id: string } & SotnManualText> = [
    {
        id: 'castle',
        title: 'The castle',
        summary: 'Dracula’s dark home comes back into the world about once a century.',
        notes: [
            'Its rooms join up in every direction, and many stay out of reach until you hold the right relic.',
            'A Belmont brought it down five years ago. Now it stands again.',
        ],
    },
    {
        id: 'richter-gone',
        title: 'The missing hunter',
        summary: 'Richter Belmont beat Dracula, then vanished under a full moon.',
        notes: [
            'That fight was five years ago. He has been gone for a year.',
            'His sister-in-law Maria went looking for him, and the castle rose soon after.',
        ],
    },
    {
        id: 'alucard',
        title: 'Who you play',
        summary: 'You are Alucard: half vampire through his father, half human through his mother.',
        notes: ['He has come to destroy his father’s castle.'],
    },
];

export const SOTN_STORY: Readonly<Record<SotnStoryStage, SotnManualText>> = {
    bloodlines: {
        title: 'The last fight',
        summary: 'The game opens with Richter Belmont’s final fight against Dracula, in 1792.',
        notes: ['You play it yourself, as Richter. He wins.'],
    },
    arrival: {
        title: 'The castle returns',
        summary: 'In 1797 the castle is back, and Richter was last seen a year before.',
        notes: [
            'Alucard wakes from a long sleep and walks in.',
            'Death stops him at the entrance and takes his gear. It ends up scattered through the castle.',
        ],
    },
    maria: {
        title: 'Maria in the gallery',
        summary: 'Alucard meets Maria in the Marble Gallery. She is searching for Richter.',
        notes: [],
    },
    lord: {
        title: 'A familiar face',
        summary: 'In the Colosseum a man named Richter speaks to Alucard as if the castle were his.',
        notes: ['The Colosseum is also where a werewolf and a minotaur fight Alucard together.'],
    },
    dream: {
        title: 'A dream of home',
        summary: 'Alucard sleeps in a strange coffin and dreams of his mother.',
        notes: ['The dream is a trap laid by a succubus.'],
    },
    glasses: {
        title: 'Maria’s gift',
        summary: 'Maria thinks someone is steering Richter, and begs Alucard not to kill him.',
        notes: ['She hands Alucard the Holy Glasses, which see through illusions.'],
    },
    'throne-room': {
        title: 'Richter in the Keep',
        summary: 'In the Keep, Richter means to raise Dracula again. With the glasses on, Alucard sees what holds him.',
        notes: [
            'Breaking the green orb above Richter sets him free.',
            'Shaft, a priest who serves Dracula, appears. Overhead hangs the castle again, upside down.',
            'Alucard goes up after him.',
        ],
    },
    remains: {
        title: 'The five remains',
        summary: 'Five parts of Dracula’s body are held by guardians in the upturned castle.',
        notes: [
            'They are the Heart, Tooth, Rib, Ring and Eye.',
            'Collect all five and the road to its heart opens.',
        ],
    },
    shaft: {
        title: 'Shaft’s plan',
        summary: 'Shaft waits at the centre of the upturned castle.',
        notes: [],
    },
    father: {
        title: 'Father and son',
        summary: 'Dracula wakes, still bitter at the humans who killed Lisa.',
        notes: [
            'Alucard turns his father down and beats him.',
            'He reminds Dracula what Lisa wanted of them both: no hatred for humankind.',
            'Dracula begs Lisa’s pardon, then dies, and the castle crumbles.',
            'Alucard decides to disappear because of the blood he carries. How much of the castle you explored decides whether Maria chases him or stays with Richter.',
        ],
    },
};

/** The people the US manual introduces, in its order, then those met later in the story. */
export const SOTN_PEOPLE: readonly SotnPerson[] = [
    {
        id: 'alucard',
        title: 'Alucard',
        summary: 'Son of Dracula and a human mother, some four centuries old.',
        notes: ['A swordsman with magic of his own.', 'Relics give him his powers, among them three other shapes: bat, wolf and mist.'],
    },
    {
        id: 'richter',
        title: 'Richter Belmont',
        summary: 'Vampire hunter of the whip-carrying family, aged 24.',
        notes: ['Five years ago he defeated Dracula.', 'One full-moon night a year ago he disappeared.'],
    },
    {
        id: 'maria',
        title: 'Maria Renard',
        summary: 'Aged 17, related to Richter by marriage.',
        notes: ['She was at his side in the fight against Dracula five years ago.', 'Now she is looking for him inside the castle.'],
    },
    {
        id: 'librarian',
        title: 'Master Librarian',
        summary: 'Runs the castle’s library, and trades with anyone who can pay.',
        notes: ['He has been there for centuries.'],
    },
    {
        id: 'dracula',
        title: 'Dracula',
        summary: 'Ruler of the castle and Alucard’s father, some eight centuries old.',
        notes: ['Legend says his castle rises once a century.', 'Richter brought it down five years ago; it is standing again already.'],
    },
    {
        id: 'lisa',
        title: 'Lisa',
        summary: 'Alucard’s mother, a human woman Dracula married and loved.',
        notes: ['She healed the sick with her medicines.', 'People took her for a witch and killed her.'],
    },
    {
        id: 'death',
        title: 'Death',
        summary: 'A servant of the castle’s master who waits at its gate.',
        notes: ['He meets Alucard at the entrance and takes his gear.'],
    },
    {
        id: 'shaft',
        title: 'Shaft, the dark priest',
        summary: 'A priest in Dracula’s service, hiding behind the scenes.',
        notes: ['He is the one who wants Dracula back.'],
    },
];

export const SOTN_HOW_TO_PLAY: readonly SotnHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        summary: 'The pad’s default layout. You can reassign it in the game.',
        rows: [
            { label: 'Move', detail: 'Directional buttons' },
            { label: 'Jump', detail: 'Cross' },
            { label: 'Use what’s in the right hand', detail: 'Square' },
            { label: 'Use what’s in the left hand', detail: 'Circle' },
            { label: 'Back dash', detail: 'Triangle' },
            { label: 'Pause and the menu', detail: 'Start' },
            { label: 'The map', detail: 'Select' },
            { label: 'Save, in a save room', detail: 'Up, under the floating shape' },
        ],
        notes: ['To swap buttons, open the System menu and choose Button settings.'],
    },
    {
        id: 'double-jump',
        title: 'Jumping twice',
        rows: [{ label: 'Jump again in the air', detail: 'Cross' }],
        notes: ['The Leap Stone lets you press jump a second time while airborne.'],
    },
    {
        id: 'bat',
        title: 'Flying as a bat',
        rows: [{ label: 'Turn into a bat', detail: 'R1' }],
        notes: ['The Soul of Bat gives you this form.'],
    },
    {
        id: 'wolf',
        title: 'Running as a wolf',
        rows: [{ label: 'Turn into a wolf', detail: 'R2' }],
        notes: ['The Soul of Wolf gives you this form.'],
    },
    {
        id: 'mist',
        title: 'Drifting as mist',
        rows: [{ label: 'Turn into mist', detail: 'L1' }],
        notes: ['The Form of Mist gives you this form.'],
    },
    {
        id: 'hearts',
        title: 'Hearts and sub-weapons',
        summary: 'Hearts pay for sub-weapons. Candles and enemies drop them.',
        notes: [
            'How many hearts a throw spends depends on the sub-weapon.',
            'You carry only one. Grab another and your old one falls to the floor, where it stays for a short time.',
        ],
    },
    {
        id: 'relics',
        title: 'Relics',
        summary: 'Relics give you new powers, and you can switch each on or off.',
        notes: [
            'Each relic has a switch in the Relics menu.',
            'Many rooms open only once you hold a certain relic.',
            'The Cube of Zoe usually comes first: with it, broken candles leave items.',
        ],
    },
    {
        id: 'spells',
        title: 'Spells',
        summary: 'Spells are cast with a pad motion and an attack button, for MP.',
        notes: [
            'Hearts are not spent.',
            'The game doesn’t list the motions; one you pull off joins the Spells menu.',
            'The Master Librarian can sell you help.',
        ],
    },
    {
        id: 'levels',
        title: 'Levels and stats',
        summary: 'Kills earn experience, and enough of it raises Alucard’s level.',
        notes: [
            'STR: weapon damage. CON: defence. INT: magic damage. LCK: critical hits.',
        ],
    },
    {
        id: 'map',
        title: 'The map',
        summary: 'Select pauses the game and shows the rooms you have explored.',
        notes: [
            'Rooms fill in as you walk through them.',
            'Save rooms and warp rooms are marked on it.',
        ],
    },
];
