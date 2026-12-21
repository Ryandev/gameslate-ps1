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

/** A part of the story, in the order the game tells it. */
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
export interface SotnPerson {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export interface SotnHowTo {
    readonly id: string;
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
            'It is a maze of grand halls, grim corridors and twisted tunnels.',
            'Five years ago a Belmont tore it down. It has come back with no warning.',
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
        summary: 'You are Alucard, a son caught between a vampire father and a human mother.',
        notes: [
            'Your father’s hunger and your mother’s kindness pull at you every day.',
            'Your mission is to bring the castle down and bury what it holds, in it and in you.',
        ],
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
        summary: 'A man greets Alucard, calls himself Richter and claims the castle as his.',
        notes: ['He sets a werewolf and a minotaur on Alucard.'],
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
        summary: 'Richter plans to bring Dracula back. The glasses let Alucard free him.',
        notes: [
            'Alucard wears them and breaks the green orb that hangs above Richter.',
            'Shaft, Dracula’s priest, shows himself. A copy of the castle, upside down, appears in the sky.',
            'Alucard follows Shaft into it.',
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
        notes: ['Alucard beats him, and Dracula rises.'],
    },
    father: {
        title: 'Father and son',
        summary: 'Dracula rises and blames all humans for Lisa’s death.',
        notes: [
            'Alucard will not join him, and wins.',
            'He tells his father that losing love is why he keeps failing, and that Lisa’s last words begged them not to hate people.',
            'Dracula asks her forgiveness and dies. The castle falls.',
            'Alucard means to vanish because of his blood. How much of the castle you explored decides whether Maria chases him or stays with Richter.',
        ],
    },
};

/** The people the US manual introduces, in its order, then those met later in the story. */
export const SOTN_PEOPLE: readonly SotnPerson[] = [
    {
        id: 'alucard',
        title: 'Alucard',
        summary: 'Dracula’s son by a human woman, about 400 years old.',
        notes: [
            'Strong beyond human limits, with dark magic of his own.',
            'He fights with swords, takes the shape of a wolf, a bat or mist, and leans on old relics.',
        ],
    },
    {
        id: 'richter',
        title: 'Richter Belmont',
        summary: 'A 24-year-old vampire hunter, the best his family has produced.',
        notes: [
            'He beat Dracula five years ago with the family’s holy whip.',
            'A year ago he vanished under a full moon.',
        ],
    },
    {
        id: 'maria',
        title: 'Maria Renard',
        summary: 'A 17-year-old hunter, Richter’s sister-in-law, not a Belmont by blood.',
        notes: [
            'She fought beside him five years ago and swore to find him.',
            'When the castle came back she went in alone.',
        ],
    },
    {
        id: 'librarian',
        title: 'Master Librarian',
        summary: 'Keeps the castle’s library and sells items to travellers.',
        notes: ['Centuries of study have given him a store of knowledge and a few rare goods.'],
    },
    {
        id: 'dracula',
        title: 'Dracula',
        summary: 'Master of the castle and father of Alucard, about 800 years old.',
        notes: [
            'The castle is said to surface once every hundred years.',
            'It was destroyed five years ago, yet it has returned without warning.',
        ],
    },
    {
        id: 'lisa',
        title: 'Lisa',
        summary: 'Alucard’s mother and the only woman Dracula ever loved.',
        notes: [
            'He chose not to turn her into a vampire.',
            'She was kind-hearted. She made medicine for the sick and was put to death as a witch.',
        ],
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
            'Each sub-weapon costs a number of hearts per use.',
            'You hold one at a time. A new pick-up knocks the old one aside.',
            'It lingers a moment, so you can grab it back if you change your mind.',
        ],
    },
    {
        id: 'relics',
        title: 'Relics',
        summary: 'Relics give you new powers, and you can switch each on or off.',
        notes: [
            'Use the Relics menu to turn one on or off. An off relic does nothing.',
            'Some rooms stay shut until you hold the right relic.',
            'The Cube of Zoe is usually the first you find. It makes candles drop items.',
        ],
    },
    {
        id: 'spells',
        title: 'Spells',
        summary: 'Spells are cast with a pad motion and an attack button, for MP.',
        notes: [
            'They drain magic, not hearts.',
            'Work out each motion by trying. Once done, the spell is listed in the Spells menu.',
            'The Master Librarian can sell you help.',
        ],
    },
    {
        id: 'levels',
        title: 'Levels and stats',
        summary: 'Kills earn experience, and enough of it raises Alucard’s level.',
        notes: [
            'STR sets the power of your plain attacks. CON sets how well you shrug off hits.',
            'INT sets the power of magic attacks. LCK affects critical hits.',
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
