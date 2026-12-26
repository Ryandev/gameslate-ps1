import type { ReferenceRow } from '@gameslate/sdk';
import { SOTN_SUBWEAPONS } from './items.js';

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

/** What a line about a person waits for: a part of the story, or a meeting of its own (manual.ts). */
export type SotnPersonSince = SotnStoryStage | 'prologue-won' | 'in-the-castle' | 'gear-taken' | 'first-form' | 'librarian-met' | 'mother-remembered' | 'death-beaten';

export interface SotnPersonLine {
    /** where or when it happened: the line's own heading */
    readonly label: string;
    readonly detail: string;
    readonly since: SotnPersonSince;
}

export interface SotnPerson {
    readonly id: SotnPersonId;
    readonly title: string;
    /** the one line shown with the name, true from the first save to the last */
    readonly summary: string;
    /** what the save has told since, each once reached; told as past, so no later part undoes it */
    readonly lines: readonly SotnPersonLine[];
}

/** A set of moves on its own drawing of the pad: what the buttons do on foot, in a form, as Richter. */
export type SotnHowToSetId = 'foot' | 'menus' | 'bat' | 'wolf' | 'mist' | 'richter';
export type SotnHowToId = SotnHowToSetId | 'any' | 'hearts' | 'sub_weapons' | 'relics' | 'spells' | 'levels' | 'ailments' | 'food' | 'saving' | 'map';

/**
 * A row as the text gives it: manual.ts holds it back until all it `needs` is found and, for a
 * form's spell, until the game lists it as cast (gameslate#540). So a row's own words may name its
 * relic, and an entry's notes, which are shown with the entry, may not.
 */
export interface SotnHowToRow extends Omit<ReferenceRow, 'revealWhen'> {
    /** the spell's flag (`SOTN_SPELLS`) */
    readonly cast?: string;
}

export interface SotnHowTo {
    readonly id: SotnHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly SotnHowToRow[];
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
            'When the game begins he has been gone a year. His win over Dracula came four years before that.',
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
        lines: [
            { since: 'in-the-castle', label: 'Who he is', detail: 'A swordsman with magic of his own, born Adrian Farenheights Tepes.' },
            { since: 'gear-taken', label: 'At the entrance', detail: 'Death stripped him of his gear.' },
            { since: 'first-form', label: 'With a relic', detail: 'He can take another shape.' },
            { since: 'dream', label: 'In a dream', detail: 'He saw his mother again. It was a succubus’s trap.' },
            { since: 'throne-room', label: 'After the Keep', detail: 'He went up into the second castle after Shaft.' },
            { since: 'father', label: 'The last fight', detail: 'He took his mother’s side and beat his father.' },
        ],
    },
    {
        id: 'richter',
        title: 'Richter Belmont',
        summary: 'Vampire hunter of the whip-carrying family, aged 24.',
        lines: [
            { since: 'prologue-won', label: 'In 1792', detail: 'He beat Dracula. Four years later, one full-moon night, he disappeared.' },
            { since: 'lord', label: 'In the Colosseum', detail: 'He spoke to Alucard as if the castle were his.' },
            { since: 'throne-room', label: 'In the Keep', detail: 'A green orb had bent his will. With it smashed, he is himself again.' },
        ],
    },
    {
        id: 'maria',
        title: 'Maria Renard',
        summary: 'Aged 17, related to Richter by marriage.',
        lines: [
            { since: 'maria', label: 'In the Marble Gallery', detail: 'She had come to find Richter, whom she stood beside against Dracula five years before.' },
            { since: 'glasses', label: 'Her gift', detail: 'She gave Alucard the Holy Glasses and asked him to spare Richter.' },
            { since: 'throne-room', label: 'After the Keep', detail: 'Richter was found, and her search was over.' },
            { since: 'father', label: 'At the end', detail: 'She follows Alucard if your map shows enough of both castles. If not, she stays with Richter.' },
        ],
    },
    {
        id: 'librarian',
        title: 'Master Librarian',
        summary: 'Runs the castle’s library.',
        lines: [{ since: 'librarian-met', label: 'At his desk', detail: 'He trades with anyone who can pay, and has been there for centuries.' }],
    },
    {
        id: 'dracula',
        title: 'Dracula',
        summary: 'Ruler of the castle and Alucard’s father, some eight centuries old.',
        lines: [
            { since: 'prologue-won', label: 'In 1792', detail: 'Richter beat him. His castle was back within five years, not the usual century.' },
            { since: 'throne-room', label: 'After the Keep', detail: 'Shaft had used Richter to try to raise him again.' },
            { since: 'remains', label: 'His remains', detail: 'Bosses in the upturned castle each kept a piece of him.' },
            { since: 'father', label: 'The last fight', detail: 'He fought to avenge Lisa on humankind, and lost to his son.' },
        ],
    },
    {
        id: 'lisa',
        title: 'Lisa',
        summary: 'Alucard’s mother, a human woman Dracula married.',
        lines: [
            { since: 'mother-remembered', label: 'Her death', detail: 'She healed the sick with her medicines. People took her for a witch and killed her.' },
            { since: 'father', label: 'Her wish', detail: 'She wanted no hatred for humankind.' },
        ],
    },
    {
        id: 'death',
        title: 'Death',
        summary: 'A servant of the castle’s master.',
        lines: [
            { since: 'gear-taken', label: 'At the entrance', detail: 'He stopped Alucard just inside and took his gear.' },
            { since: 'death-beaten', label: 'In the Cave', detail: 'He held the Eye of Vlad there until Alucard beat him.' },
        ],
    },
    {
        id: 'shaft',
        title: 'Shaft, the dark priest',
        summary: 'A priest who wants Dracula back.',
        lines: [
            { since: 'throne-room', label: 'In the Keep', detail: 'He stepped out once the orb he controlled Richter with was gone.' },
            { since: 'shaft', label: 'Above it all', detail: 'He waited for Alucard at the upturned castle’s centre.' },
        ],
    },
];

/** The sets first, then what is the same in each of them (no pad of its own: it joins every set). */
export const SOTN_HOW_TO_PLAY: readonly SotnHowTo[] = [
    {
        id: 'foot',
        title: 'On foot',
        summary: 'The pad’s default layout. You can reassign it in the game.',
        rows: [
            { label: 'Move', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Duck', detail: 'Hold D-pad down', buttons: ['dpad'], withDirection: 'down', when: ['held'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Jump higher', detail: 'Hold Cross; let go early for a short hop', buttons: ['Cross'], when: ['held'] },
            { label: 'Jump again in the air', detail: 'Cross a second time', buttons: ['Cross'], when: ['pressed again', 'in the air'], short: 'Jump again', needs: ['relic_leap_stone'] },
            { label: 'Flying kick', detail: 'After the second jump, hold D-pad down and press Cross. A hit bounces you back up, and you can jump again from there', buttons: ['Cross'], with: ['dpad'], withDirection: 'down', when: ['in the air'], needs: ['relic_leap_stone'] },
            { label: 'Bounce higher off a kick', detail: 'Hold Cross as the kick lands', buttons: ['Cross'], when: ['held', 'in the air'], short: 'Bounce higher off a kick', needs: ['relic_leap_stone'] },
            { label: 'Super jump', detail: 'Tap the D-pad down, then up, then press Cross. It costs MP, and you need room to stand', buttons: ['Cross'], sequence: ['down', 'up'], short: 'Super jump', needs: ['relic_gravity_boots'], also: ['MP'] },
            { label: 'Super jump in the air', detail: 'The same motion and Cross, once you’ve used your second jump, as often as your MP allows', buttons: ['Cross'], sequence: ['down', 'up'], when: ['in the air'], needs: ['relic_gravity_boots', 'relic_leap_stone'], also: ['MP'] },
            { label: 'Drop through a thin floor', detail: 'Hold D-pad down and press Cross', buttons: ['Cross'], with: ['dpad'], withDirection: 'down', short: 'Drop through a thin floor' },
            { label: 'Use what’s in the right hand', detail: 'Square', buttons: ['Square'], short: 'Use the right hand' },
            { label: 'Use what’s in the left hand', detail: 'Circle', buttons: ['Circle'], short: 'Use the left hand' },
            { label: 'Keep a shield up', detail: 'Hold Square or Circle, whichever hand has the shield', buttons: ['Square', 'Circle'], when: ['held'], also: ['a shield in that hand'] },
            { label: 'Throw your sub-weapon', detail: 'Hold D-pad up and press Square or Circle', buttons: ['Square', 'Circle'], with: ['dpad'], withDirection: 'up', short: 'Throw your sub-weapon', also: ['a sub-weapon', 'hearts'] },
            { label: 'A weapon’s own move', detail: 'Roll the D-pad down, down-forward, forward, then Square or Circle, with both feet on the ground. It costs MP', buttons: ['Square', 'Circle'], sequence: ['down', 'down-forward', 'forward'], short: 'A weapon’s own move', also: ['a weapon that has one', 'MP'] },
            { label: 'Use both hands at once', detail: 'Square and Circle together. Only certain pairs do something new, such as the Shield Rod with a shield', buttons: ['Square'], with: ['Circle'], also: ['a pair that has a move'] },
            { label: 'Back dash', detail: 'Triangle, on the ground', buttons: ['Triangle'] },
            { label: 'Break free', detail: 'Keep tapping the D-pad this way and that, fast', buttons: ['dpad'], when: ['tapped fast'], short: 'Break free of stone or an Imp' },
            { label: 'Save, in a save room', detail: 'D-pad up, under the floating shape', buttons: ['dpad'], withDirection: 'up', when: ['at the right spot'], short: 'Save' },
            { label: 'Warp, sit down, or ride a lift', detail: 'D-pad up, standing at it; D-pad down sends a lift down', buttons: ['dpad'], withDirection: 'up', when: ['at the right spot'], short: 'Warp, sit, ride a lift' },
            { label: 'Turn into a bat', detail: 'R1. Not in water', buttons: ['R1'], needs: ['relic_soul_of_bat'], also: ['MP'] },
            { label: 'Turn into a wolf', detail: 'R2', buttons: ['R2'], needs: ['relic_soul_of_wolf'], also: ['MP'] },
            { label: 'Turn into mist', detail: 'L1. Not in water', buttons: ['L1'], needs: ['relic_form_of_mist'], also: ['MP'] },
        ],
        notes: [
            'To swap buttons, open the System menu and choose Button settings.',
            'The back dash is quicker than walking and gets you out of reach in a fight.',
            'A few weapons do something else on back, forward and the attack button.',
            'Break free when you’re turned to stone, or when an Imp has hold of you.',
        ],
    },
    {
        id: 'bat',
        title: 'The bat’s moves',
        rows: [
            { label: 'Fly', detail: 'D-pad, any way', buttons: ['dpad'] },
            { label: 'Stop in the air', detail: 'Hold Cross', buttons: ['Cross'], when: ['held'] },
            { label: 'Send out a sound wave', detail: 'Triangle. It shows you the way in a dark room', buttons: ['Triangle'], short: 'Sonar', needs: ['relic_echo_of_bat', 'relic_soul_of_bat'] },
            { label: 'Breathe a fireball', detail: 'Square or Circle. Each one costs MP', buttons: ['Square', 'Circle'], short: 'Fireball', needs: ['relic_fire_of_bat', 'relic_soul_of_bat'], also: ['MP'] },
            { label: 'Wing Smash', detail: 'Hold Cross, roll the D-pad from up round behind you and under to forward, then let go of Cross. You’re back in your own shape when it ends, or when you hit a wall', buttons: ['Cross'], sequence: ['up', 'up-back', 'back', 'down-back', 'down', 'down-forward', 'forward'], when: ['held'], short: 'Wing Smash: roll, then let go', needs: ['relic_soul_of_bat'], cast: 'spell_6', also: ['MP'] },
            { label: 'Change back', detail: 'R1', buttons: ['R1'] },
            { label: 'Straight into a wolf', detail: 'R2', buttons: ['R2'], short: 'Into a wolf', needs: ['relic_soul_of_wolf'], also: ['MP'] },
            { label: 'Straight into mist', detail: 'L1', buttons: ['L1'], short: 'Into mist', needs: ['relic_form_of_mist'], also: ['MP'] },
        ],
        notes: ['The Soul of Bat gives you this form. It uses MP all the while.', 'Water puts an end to it, and you can’t change into it there.'],
    },
    {
        id: 'wolf',
        title: 'The wolf’s moves',
        rows: [
            { label: 'Walk', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Tap the D-pad twice the same way and hold it', buttons: ['dpad'], when: ['tapped twice', 'held'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Jump high', detail: 'Hold D-pad up and press Cross', buttons: ['Cross'], with: ['dpad'], withDirection: 'up' },
            { label: 'Swim', detail: 'Hold Triangle in deep water and steer with the D-pad: you rise while you hold left, right or up, and sink when you don’t', buttons: ['Triangle'], when: ['held', 'in water'], needs: ['relic_skill_of_wolf', 'relic_soul_of_wolf', 'relic_holy_symbol'], also: ['deep water'] },
            { label: 'Leap out of the water', detail: 'Cross, while swimming', buttons: ['Cross'], when: ['in water'], needs: ['relic_skill_of_wolf', 'relic_soul_of_wolf', 'relic_holy_symbol'] },
            { label: 'Wolf Charge', detail: 'Roll the D-pad down, down-forward, forward, then Square. Circle won’t do it, and without the motion the wolf has no bite', buttons: ['Square'], sequence: ['down', 'down-forward', 'forward'], needs: ['relic_skill_of_wolf', 'relic_soul_of_wolf'], cast: 'spell_4', also: ['MP'] },
            { label: 'Change back', detail: 'R2', buttons: ['R2'] },
            { label: 'Straight into a bat', detail: 'R1. Not in water', buttons: ['R1'], short: 'Into a bat', needs: ['relic_soul_of_bat'], also: ['MP'] },
            { label: 'Straight into mist', detail: 'L1. Not in water', buttons: ['L1'], short: 'Into mist', needs: ['relic_form_of_mist'], also: ['MP'] },
        ],
        notes: ['The Soul of Wolf gives you this form. It uses MP slowly.', 'The longer you run, the faster you go. Running into a wall at speed throws you back.'],
    },
    {
        id: 'mist',
        title: 'The mist’s moves',
        rows: [
            { label: 'Drift', detail: 'D-pad, any way', buttons: ['dpad'] },
            { label: 'Change back', detail: 'L1', buttons: ['L1'] },
            { label: 'Straight into a bat', detail: 'R1', buttons: ['R1'], short: 'Into a bat', needs: ['relic_soul_of_bat'], also: ['MP'] },
            { label: 'Straight into a wolf', detail: 'R2', buttons: ['R2'], short: 'Into a wolf', needs: ['relic_soul_of_wolf'], also: ['MP'] },
        ],
        notes: [
            'The Form of Mist gives you this form. At first it’s over in a moment and costs a lot of MP; there’s no need to hold the button.',
            'Water puts an end to it, and you can’t change into it there.',
        ],
    },
    {
        id: 'richter',
        title: 'Richter’s moves',
        rows: [
            { label: 'Walk', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Tap the D-pad twice the same way and hold it', buttons: ['dpad'], when: ['tapped twice', 'held'] },
            { label: 'Duck', detail: 'Hold D-pad down', buttons: ['dpad'], withDirection: 'down', when: ['held'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Jump higher', detail: 'Hold Cross; let go early for a short hop. In the fight that opens the game every jump is the same', buttons: ['Cross'], when: ['held'] },
            { label: 'Backflip', detail: 'Jump with no direction held, and press Cross again at once', buttons: ['Cross'], when: ['pressed again', 'in the air'] },
            { label: 'Slide', detail: 'Hold D-pad down and press Cross', buttons: ['Cross'], with: ['dpad'], withDirection: 'down' },
            { label: 'Drop through a thin floor', detail: 'Hold D-pad down and press Cross: on a floor you can drop through, he does that instead of sliding', buttons: ['Cross'], with: ['dpad'], withDirection: 'down', short: 'Drop through a thin floor' },
            { label: 'Flying kick', detail: 'Press Cross again as the slide starts', buttons: ['Cross'], when: ['pressed again'], short: 'Flying kick, out of a slide' },
            { label: 'High Jump', detail: 'Let go of everything, tap the D-pad down, then up, then press Cross. It shoots Richter straight up and nothing can hurt him on the way. It works from the ground, and again in the air once he’s falling', buttons: ['Cross'], sequence: ['down', 'up'] },
            { label: 'Crack the whip', detail: 'Square', buttons: ['Square'] },
            { label: 'Swing the whip about', detail: 'Keep Square held after a crack and steer with the D-pad', buttons: ['Square'], when: ['held'] },
            { label: 'Throw his sub-weapon', detail: 'Hold D-pad up and press Square', buttons: ['Square'], with: ['dpad'], withDirection: 'up', also: ['a sub-weapon', 'hearts'] },
            { label: 'Blade Dash', detail: 'Roll the D-pad up, down, down-forward, forward, then Square, on the ground or in the air. A long rush forward; a hit still lands on him', buttons: ['Square'], sequence: ['up', 'down', 'down-forward', 'forward'] },
            { label: 'Item Crash', detail: 'Triangle, on the ground: your sub-weapon’s strongest attack, for a lot of hearts. Nothing can hurt him while it starts', buttons: ['Triangle'], also: ['many hearts'] },
            { label: 'Warp, or ride a lift', detail: 'D-pad up, standing at it; D-pad down sends a lift down', buttons: ['dpad'], withDirection: 'up', when: ['at the right spot'] },
        ],
    },
    {
        id: 'menus',
        title: 'On the pause screen',
        summary: 'Start brings it up while you play Alucard.',
        rows: [
            { label: 'Choose', detail: 'Cross', buttons: ['Cross'], when: ['in a menu'] },
            { label: 'Go back', detail: 'Triangle', buttons: ['Triangle'], when: ['in a menu'] },
            { label: 'Sort what you carry in your hands', detail: 'Square, on the Equip screen', buttons: ['Square'], when: ['in a menu'], short: 'Sort hand items' },
            { label: 'Next slot', detail: 'R2, on the Equip screen', buttons: ['R2'], when: ['in a menu'] },
            { label: 'Previous slot', detail: 'L2, on the Equip screen', buttons: ['L2'], when: ['in a menu'] },
            { label: 'Page up', detail: 'L1, in a list of equipment', buttons: ['L1'], when: ['in a menu'] },
            { label: 'Page down', detail: 'R1, in a list of equipment', buttons: ['R1'], when: ['in a menu'] },
        ],
    },
    {
        id: 'any',
        title: 'Any time',
        rows: [
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
            { label: 'Skip a scene', detail: 'Start, in the scenes that allow it', buttons: ['start'] },
            { label: 'The map', detail: 'Select, and again to close it', buttons: ['select'], short: 'Open the map' },
            { label: 'Quit to the title screen', detail: 'Hold Select, then press Start and hold both for about two seconds', buttons: ['start'], with: ['select'], short: 'Quit to the title screen' },
        ],
        notes: ['Quitting to the title doesn’t save: anything since your last save is lost.'],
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
        id: 'sub_weapons',
        title: 'What each sub-weapon does',
        summary: 'As Alucard throws them. Most cost Richter a different number of hearts.',
        /* the item cards' own words, so the two can't differ */
        rows: SOTN_SUBWEAPONS.map(s => ({ label: s.label, detail: s.summary })),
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
            'On the pause screen, NEXT is the experience you still need for the next level. ATT has a number for each hand.',
        ],
    },
    {
        id: 'ailments',
        title: 'Poison, curses and stone',
        rows: [
            { label: 'Poisoned', detail: 'Your weapons do half as much, and most hits cost you twice as much. Antivenom ends it.' },
            { label: 'Cursed', detail: 'Weapons, shields and food fail when you press their button. Medicine still works, and Uncurse ends it.' },
            { label: 'Turned to stone', detail: 'Each tap of the D-pad, any way, loosens it, so keep tapping until you’re out. If you carry a Hammer, the right companion may spend it on you.' },
        ],
        notes: ['Poison and curses wear off, sooner the higher your CON.', 'The pause screen says which one you have. With two at once it names only one.'],
    },
    {
        id: 'food',
        title: 'Food and medicine',
        summary: 'Put it in a hand on the Equip screen, then press that hand’s button.',
        notes: [
            'Medicine works the moment you press.',
            'Food lands on the floor first, and you eat it by touching it. Leave it and it’s gone in about two seconds.',
            'Peanuts are harder: Alucard has to catch one just over his head as it falls.',
        ],
    },
    {
        id: 'saving',
        title: 'Save rooms',
        summary: 'Press D-pad up under the floating shape. It fills your HP and MP, whether or not you go on to save.',
        notes: [
            'Hearts aren’t filled.',
            'To keep an old save and make a new one beside it, say no when the game offers to write over it.',
        ],
    },
    {
        id: 'map',
        title: 'The map',
        summary: 'Select pauses the game and shows the rooms you have explored.',
        notes: [
            'Rooms fill in as you walk through them.',
            'Save rooms and warp rooms are marked on it.',
            'With the castle map bought, many of the rooms you haven’t entered show in a second colour, but not all of them.',
        ],
    },
];
