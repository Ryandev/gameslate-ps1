import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of people, places, relics and moves only; no game text.
 *
 * The controls are the PlayStation's defaults on the US disc: the decomp's button settings
 * (`g_ButtonMask` in `dra/game_handlers.c`) and the code each use runs, which
 * controls-decomp.test.ts names use by use; the manual's scan and the guides agree where they
 * tell of a use. L1 + R1 for mist is the PSP release's, not this one's.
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

export type SotnHowToId =
    | 'controls'
    | 'fighting'
    | 'menus'
    | 'double-jump'
    | 'super-jump'
    | 'bat'
    | 'bat-sonar'
    | 'bat-fire'
    | 'wing-smash'
    | 'wolf'
    | 'wolf-swim'
    | 'wolf-charge'
    | 'mist'
    | 'hearts'
    | 'relics'
    | 'spells'
    | 'levels'
    | 'map';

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
            { label: 'Move', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Duck', detail: 'Hold D-pad down', buttons: ['dpad'], when: ['held'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Jump higher', detail: 'Hold Cross; let go early for a short hop', buttons: ['Cross'], when: ['held'] },
            { label: 'Drop through a thin floor', detail: 'Hold D-pad down and press Cross', buttons: ['Cross'], with: ['dpad'], short: 'Drop through a thin floor' },
            { label: 'Use what’s in the right hand', detail: 'Square', buttons: ['Square'], short: 'Use the right hand' },
            { label: 'Use what’s in the left hand', detail: 'Circle', buttons: ['Circle'], short: 'Use the left hand' },
            { label: 'Back dash', detail: 'Triangle, on the ground', buttons: ['Triangle'] },
            { label: 'Pause and the menu', detail: 'Start', buttons: ['start'], short: 'Pause, open the menu' },
            { label: 'Skip a scene', detail: 'Start, in the scenes that allow it', buttons: ['start'] },
            { label: 'The map', detail: 'Select, and again to close it', buttons: ['select'], short: 'Open the map' },
            { label: 'Save, in a save room', detail: 'D-pad up, under the floating shape', buttons: ['dpad'], when: ['at the right spot'], short: 'Save' },
            { label: 'Warp, sit down, or ride a lift', detail: 'D-pad up, standing at it; D-pad down sends a lift down', buttons: ['dpad'], when: ['at the right spot'], short: 'Warp, sit, ride a lift' },
        ],
        notes: ['To swap buttons, open the System menu and choose Button settings.', 'The back dash is quicker than walking and gets you out of reach in a fight.'],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        rows: [
            { label: 'Keep a shield up', detail: 'Hold Square or Circle, whichever hand has the shield', buttons: ['Square', 'Circle'], when: ['held'] },
            { label: 'Throw your sub-weapon', detail: 'Hold D-pad up and press Square or Circle', buttons: ['Square', 'Circle'], with: ['dpad'], short: 'Throw your sub-weapon' },
            { label: 'A weapon’s own move', detail: 'Roll the D-pad down, down-forward, forward, then Square or Circle', buttons: ['Square', 'Circle'], short: 'Some weapons’ own move' },
            { label: 'Use both hands at once', detail: 'Square and Circle together', buttons: ['Square'], with: ['Circle'] },
            { label: 'Break free', detail: 'Keep tapping the D-pad this way and that, fast', buttons: ['dpad'], when: ['tapped fast'], short: 'Break free of stone or an Imp' },
        ],
        notes: [
            'Only some weapons have a move of their own. It costs MP and works with both feet on the ground.',
            'A few weapons do something else on back, forward and the attack button.',
            'Both hands at once does something new only for certain pairs, such as the Shield Rod with a shield.',
            'Break free when you’re turned to stone, or when an Imp has hold of you.',
        ],
    },
    {
        id: 'menus',
        title: 'In the menus',
        rows: [
            { label: 'Choose', detail: 'Cross', buttons: ['Cross'], when: ['in a menu'] },
            { label: 'Go back', detail: 'Triangle', buttons: ['Triangle'], when: ['in a menu'] },
            { label: 'Sort what you carry in your hands', detail: 'Square, on the Equip screen', buttons: ['Square'], when: ['in a menu'], short: 'Sort hand items' },
            { label: 'Next slot', detail: 'R2, on the Equip screen', buttons: ['R2'], when: ['in a menu'], short: 'Next equipment slot' },
            { label: 'Slot before', detail: 'L2, on the Equip screen', buttons: ['L2'], when: ['in a menu'], short: 'Equipment slot before' },
            { label: 'Page up', detail: 'L1, in a list of equipment', buttons: ['L1'], when: ['in a menu'] },
            { label: 'Page down', detail: 'R1, in a list of equipment', buttons: ['R1'], when: ['in a menu'] },
            { label: 'Quit to the title screen', detail: 'Hold Select, then press Start and hold both for about two seconds', buttons: ['start'], with: ['select'], short: 'Quit to the title screen' },
        ],
        notes: ['Quitting to the title doesn’t save: anything since your last save is lost.'],
    },
    {
        id: 'double-jump',
        title: 'Jumping twice',
        rows: [
            { label: 'Jump again in the air', detail: 'Cross', buttons: ['Cross'], when: ['in the air'], short: 'Jump again' },
            { label: 'Flying kick', detail: 'After the second jump, hold D-pad down and press Cross', buttons: ['Cross'], with: ['dpad'], when: ['in the air'] },
            { label: 'Bounce higher off a kick', detail: 'Hold Cross as the kick lands', buttons: ['Cross'], when: ['held', 'in the air'], short: 'Bounce higher off a kick' },
        ],
        notes: ['The Leap Stone lets you press jump a second time while airborne.', 'A flying kick that hits bounces you back up, and you can jump again from there.'],
    },
    {
        id: 'super-jump',
        title: 'Leaping to the ceiling',
        rows: [
            { label: 'Super jump', detail: 'Tap the D-pad down, then up, then press Cross', buttons: ['Cross'], short: 'Super jump, after down, up' },
        ],
        notes: [
            'The Gravity Boots let you do this. It costs MP, and you need room to stand.',
            'With the Leap Stone too, it also works in the air once you’ve used your second jump, as often as your MP allows.',
        ],
    },
    {
        id: 'bat',
        title: 'Flying as a bat',
        rows: [
            { label: 'Turn into a bat', detail: 'R1, and again to change back', buttons: ['R1'] },
            { label: 'Fly', detail: 'D-pad, any way', buttons: ['dpad'], when: ['flying'] },
            { label: 'Stop in the air', detail: 'Hold Cross', buttons: ['Cross'], when: ['held', 'flying'], short: 'Stop in the air, as a bat' },
        ],
        notes: ['The Soul of Bat gives you this form. It uses MP all the while.', 'Water puts an end to it, and you can’t change into it there.'],
    },
    {
        id: 'bat-sonar',
        title: 'The bat’s sonar',
        rows: [{ label: 'Send out a sound wave', detail: 'Triangle, as a bat', buttons: ['Triangle'], when: ['flying'], short: 'Sonar, as a bat' }],
        notes: ['The Echo of Bat gives the bat this. It shows you the way in a dark room.'],
    },
    {
        id: 'bat-fire',
        title: 'The bat’s fireball',
        rows: [{ label: 'Breathe a fireball', detail: 'Square or Circle, as a bat', buttons: ['Square', 'Circle'], when: ['flying'], short: 'Fireball, as a bat' }],
        notes: ['The Fire of Bat gives the bat this. Each one costs MP.'],
    },
    {
        id: 'wing-smash',
        title: 'Dashing as a bat',
        rows: [
            { label: 'Wing Smash', detail: 'As a bat, hold Cross, roll the D-pad from up round behind you and under to forward, then let go of Cross', buttons: ['Cross'], when: ['held', 'flying'], short: 'Wing Smash, as a bat' },
        ],
        notes: ['You’re back in your own shape when it ends, or when you hit a wall.'],
    },
    {
        id: 'wolf',
        title: 'Running as a wolf',
        rows: [
            { label: 'Turn into a wolf', detail: 'R2, and again to change back', buttons: ['R2'] },
            { label: 'Run', detail: 'Tap the D-pad twice the same way and hold it', buttons: ['dpad'], when: ['tapped twice', 'held'], short: 'Run, as a wolf' },
            { label: 'Jump high as a wolf', detail: 'Hold D-pad up and press Cross', buttons: ['Cross'], with: ['dpad'], short: 'High jump, as a wolf' },
        ],
        notes: ['The Soul of Wolf gives you this form. It uses MP slowly.', 'The longer you run, the faster you go. Running into a wall at speed throws you back.'],
    },
    {
        id: 'wolf-swim',
        title: 'Swimming as a wolf',
        rows: [
            { label: 'Swim', detail: 'Hold Triangle in deep water, as a wolf; steer with the D-pad', buttons: ['Triangle'], when: ['held', 'in water'], short: 'Swim, as a wolf' },
        ],
        notes: ['It takes the Skill of Wolf and the Holy Symbol together. You rise while you hold left, right or up, and sink when you don’t; press Cross to leap.'],
    },
    {
        id: 'wolf-charge',
        title: 'Biting as a wolf',
        rows: [
            { label: 'Wolf Charge', detail: 'As a wolf, roll the D-pad down, down-forward, forward, then Square', buttons: ['Square'], short: 'Wolf Charge, as a wolf' },
        ],
        notes: ['The Skill of Wolf allows it. Circle won’t do it, only Square. Without the motion the wolf has no bite.'],
    },
    {
        id: 'mist',
        title: 'Drifting as mist',
        rows: [
            { label: 'Turn into mist', detail: 'L1, and again to change back', buttons: ['L1'] },
            { label: 'Drift', detail: 'D-pad, any way, as mist', buttons: ['dpad'], when: ['with a direction'], short: 'Drift, as mist' },
        ],
        notes: [
            'The Form of Mist gives you this form. At first it’s over in a moment and costs a lot of MP; there’s no need to hold the button.',
            'Water puts an end to it, and you can’t change into it there.',
        ],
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
