import type { ReferenceRow } from '@gameslate/sdk';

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
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const SOTN_BACKSTORY: ReadonlyArray<{ readonly id: string } & SotnManualText> = [
    {
        id: 'castle',
        title: 'The castle',
        summary: 'Dracula’s dark home comes back into the world about once a century.',
        notes: [
            'Its rooms join up in every direction, and many stay out of reach until you hold the right relic.',
            'It stands again only five years after a Belmont last tore it down.',
        ],
    },
    {
        id: 'richter-gone',
        title: 'The missing hunter',
        summary: 'Richter Belmont beat Dracula, then vanished under a full moon.',
        notes: [
            'Nobody has seen him for a year now. His win over Dracula came four years before that.',
            'His sister-in-law Maria went looking for him, and the castle rose soon after.',
        ],
    },
    {
        id: 'alucard',
        title: 'Who you play',
        summary: 'You are Alucard, Dracula’s son, whose mother was human.',
        notes: ['He has come to destroy his father’s castle.'],
    },
];

export const SOTN_STORY: Readonly<Record<SotnStoryStage, SotnManualText>> = {
    bloodlines: {
        title: 'The last fight',
        summary: 'Your first fight is Richter Belmont’s, not Alucard’s: his duel with Dracula in 1792.',
        notes: ['Win it, and the game jumps five years ahead.'],
    },
    arrival: {
        title: 'The castle returns',
        summary: 'Now you are Alucard, roused from a long sleep because the castle has risen again.',
        notes: [
            'The year is 1797, and nobody has seen Richter since the year before.',
            'Death waits just inside the entrance and strips Alucard of his gear; the pieces lie scattered about the castle after that.',
        ],
    },
    maria: {
        title: 'Maria in the gallery',
        summary: 'Maria Renard is in the castle too, hunting for Richter; Alucard first crosses her path in the Marble Gallery.',
        notes: [],
    },
    lord: {
        title: 'A familiar face',
        summary: 'Richter turns up in the Colosseum and talks to Alucard like the castle’s new master.',
        notes: ['The Colosseum is also where a werewolf and a minotaur fight Alucard together.'],
    },
    dream: {
        title: 'A dream of home',
        summary: 'Alucard sleeps in a strange coffin and dreams of his mother.',
        notes: ['The dream is a trap laid by a succubus.'],
    },
    glasses: {
        title: 'Maria’s gift',
        summary: 'Maria gives Alucard the Holy Glasses: with them on, illusions no longer fool him.',
        notes: ['She is sure Richter is not acting of his own will, and asks Alucard to spare him.'],
    },
    'throne-room': {
        title: 'Richter in the Keep',
        summary: 'Fight Richter in the Keep with the glasses on, and a green orb shows over his head: smash that, not him.',
        notes: [
            'He had set out to raise Dracula again; the orb is what bent him to it.',
            'With Richter himself again, Shaft steps out: the priest who wants his master returned.',
            'A second castle, upside down, now hangs over the first.',
            'Alucard goes up after Shaft.',
        ],
    },
    remains: {
        title: 'The five remains',
        summary: 'Bosses in the upturned castle each keep a piece of Dracula: his Eye, Heart, Rib, Ring and Tooth.',
        notes: ['Hold all five and the way into the upturned castle’s centre opens.'],
    },
    shaft: {
        title: 'Shaft’s plan',
        summary: 'At the upturned castle’s centre, Shaft is waiting for Alucard.',
        notes: [],
    },
    father: {
        title: 'Father and son',
        summary: 'The last fight is with Dracula, and how much of both castles you explored picks the ending.',
        notes: [
            'Lisa’s wish was no hatred for humankind. Dracula fights to avenge her on them anyway, and Alucard takes her side.',
            'Once Dracula dies the castle crumbles and Alucard leaves the world. Maria follows him only if your map shows enough of both castles; otherwise she stays with Richter.',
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
        notes: ['Dracula’s last defeat was his doing.', 'One full-moon night a year ago he disappeared.'],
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
        notes: ['Legend says his castle rises once a century.', 'It is back only five years after Richter’s victory.'],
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
            { label: 'Move', detail: 'Directional buttons', buttons: ['dpad'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Use what’s in the right hand', detail: 'Square', buttons: ['Square'], short: 'Use the right hand' },
            { label: 'Use what’s in the left hand', detail: 'Circle', buttons: ['Circle'], short: 'Use the left hand' },
            { label: 'Back dash', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Pause and the menu', detail: 'Start', buttons: ['start'], short: 'Pause, open the menu' },
            { label: 'The map', detail: 'Select', buttons: ['select'], short: 'Open the map' },
            { label: 'Save, in a save room', detail: 'Up, under the floating shape', buttons: ['dpad'], when: ['at the right spot'], short: 'Save' },
        ],
        notes: ['To swap buttons, open the System menu and choose Button settings.'],
    },
    {
        id: 'double-jump',
        title: 'Jumping twice',
        rows: [
            { label: 'Jump again in the air', detail: 'Cross', buttons: ['Cross'], when: ['in the air'], short: 'Jump again' },
        ],
        notes: ['The Leap Stone lets you press jump a second time while airborne.'],
    },
    {
        id: 'bat',
        title: 'Flying as a bat',
        rows: [
            { label: 'Turn into a bat', detail: 'R1', buttons: ['R1'] },
        ],
        notes: ['The Soul of Bat gives you this form.'],
    },
    {
        id: 'wolf',
        title: 'Running as a wolf',
        rows: [
            { label: 'Turn into a wolf', detail: 'R2', buttons: ['R2'] },
        ],
        notes: ['The Soul of Wolf gives you this form.'],
    },
    {
        id: 'mist',
        title: 'Drifting as mist',
        rows: [
            { label: 'Turn into mist', detail: 'L1', buttons: ['L1'] },
        ],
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
