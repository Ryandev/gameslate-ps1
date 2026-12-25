import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of people, places, items and techs only; no game text (the save's chapter titles are the
 * game's, so no part is titled by one).
 *
 * The story is the original's, which the PlayStation release keeps: nothing here comes from the
 * Nintendo DS release's added dungeons or ending.
 *
 * The controls are the PlayStation's defaults on the US disc, read by eye from the Final Fantasy
 * Chronicles manual's Basic Controls page (its scan's OCR turns the face buttons into one sign),
 * each face button kept only where a second source agrees: Cross confirms (our own boot recipe,
 * `verify/chrono-trigger-new-game.steps`, picks New Game with it; the PlayStation guide examines
 * with it), Triangle opens the menu (the boot recipe opens it so) and Square changes the party (the
 * PlayStation guide). The rest are buttons the manual names in words. Circle, which the manual's
 * page gives to cancel and dash, has no second source, so it is left out (README, Limitations).
 */

/** A part of the story, in the order the save's chapters reach it. */
export type CtStoryStage =
    | 'fair'
    | 'queen'
    | 'homecoming'
    | 'future'
    | 'end-of-time'
    | 'medina'
    | 'masamune'
    | 'castle'
    | 'summoning'
    | 'red-star'
    | 'zeal'
    | 'ocean-palace'
    | 'time-egg'
    | 'final';

export interface CtManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** One of the seven heroes: manual.ts says when each is safe to show. */
export type CtPersonId = 'crono' | 'marle' | 'lucca' | 'frog' | 'robo' | 'ayla' | 'magus';

export interface CtPerson {
    readonly id: CtPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type CtHowToId = 'controls' | 'battle' | 'techs' | 'combos' | 'magic' | 'time-travel' | 'party' | 'saving' | 'new-game-plus';

export interface CtHowTo {
    readonly id: CtHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const CT_BACKSTORY: ReadonlyArray<{ readonly id: string } & CtManualText> = [
    {
        id: 'fair',
        title: 'The fair',
        summary: 'Leene Square is packed: Guardia is a thousand years old, and the fair is on.',
        notes: ['Stalls, games and prizes everywhere.'],
    },
    {
        id: 'telepod',
        title: 'Lucca’s telepod',
        summary: 'Lucca is showing off a machine that moves people from one pod to another.',
        notes: [
            'Her father Taban helps her run the stand.',
            'Step into one pod and you should come out of the other.',
        ],
    },
    {
        id: 'crono',
        title: 'You',
        summary: 'You play Crono, a teenager from Truce who fights with a katana.',
        notes: ['He lives with his mother.', 'His name is yours to change at the start.'],
    },
];

export const CT_STORY: Readonly<Record<CtStoryStage, CtManualText>> = {
    fair: {
        title: 'Marle and the telepod',
        summary: 'Marle’s turn on Lucca’s telepod tears a hole in time, and she vanishes into it.',
        notes: [
            'Crono has only just met her, over a pendant she dropped at the fair.',
            'The pendant was what jammed the machine. Crono takes it and jumps in after her.',
        ],
    },
    queen: {
        title: 'Lost in 600 A.D.',
        summary: 'Four hundred years back, in 600 A.D., Crono finds Marle at Guardia Castle, taken for its missing queen.',
        notes: [
            'The missing queen is Leene.',
            'Getting there means Truce Canyon, then the forest.',
        ],
    },
    homecoming: {
        title: 'Rescuing the queen',
        summary: 'Marle fades away, and finding the real queen is the only way to bring her back.',
        notes: [
            'Leene is Marle’s ancestor. With Leene lost, Marle’s family line would never exist.',
            'Lucca follows through the gate, and Frog helps in the cathedral.',
            'With the queen safe, Marle returns and the three go home through a gate.',
        ],
    },
    future: {
        title: 'On trial, then a gate to 2300 A.D.',
        summary: 'The court says Crono took the princess, and he breaks out of the prison.',
        notes: [
            'The princess is Marle herself: her real name is Nadia, and she had sneaked off to the fair.',
            'Once Crono and Lucca are out and Marle has joined them, the three make for the forest, where a gate is waiting.',
            '2300 A.D. is a wrecked future; its survivors live in domes such as Arris Dome.',
        ],
    },
    'end-of-time': {
        title: 'Arris Dome and the old man',
        summary: 'A recording of the year 1999 shows what has to be stopped.',
        notes: [
            'Kept in Arris Dome, it shows Lavos breaking out of the ground in 1999 and ruining the world.',
            'The three decide to change that.',
            'Robo, a robot Lucca puts back together, comes with them through the factory.',
            'Its gate leads out of time altogether: to the End of Time, where an old man named Gaspar lives.',
        ],
    },
    medina: {
        title: 'Learning magic, then Medina',
        summary: 'Gaspar’s neighbour Spekkio unlocks the party’s magic.',
        notes: ['One gate from the End of Time comes out in 1000 A.D. among the Mystics, in their village of Medina.'],
    },
    masamune: {
        title: 'A broken sword and a Dreamstone',
        summary: 'Guardia is losing its war with Magus, and only one sword can hurt him.',
        notes: [
            'The war is in 600 A.D. The hero everyone talks about, Tata, is a fake.',
            'The sword is the Masamune, and it is broken.',
            'Melchior can mend it, but he needs a Dreamstone.',
            'Dreamstones are only found in prehistory, so the party travels to the dawn of man, 65,000,000 B.C.',
        ],
    },
    castle: {
        title: 'Ayla, and the way to Magus',
        summary: 'The Masamune is whole again, thanks to a Dreamstone from Ayla and Melchior’s forge.',
        notes: [
            'Ayla leads Ioka, a prehistoric tribe fighting the Reptites and Azala.',
            'Magus killed Cyrus, a knight and Frog’s old friend. Frog was human then, named Glenn.',
            'Magus’s castle is reached on foot, through a cave only Frog and the blade can unseal.',
        ],
    },
    summoning: {
        title: 'At Magus’s stronghold',
        summary: 'The party storms the castle while Magus calls up Lavos.',
        notes: ['A gate opens and flings the party into prehistory again, 65,000,000 B.C.'],
    },
    'red-star': {
        title: 'Ayla against the Reptites',
        summary: 'Tyrano Lair is the end for the Reptites: Azala is beaten, then Lavos comes down from the sky on top of it.',
        notes: ['The impact starts an ice age.', 'A gate opens in the crater, and on its far side is 12,000 B.C.'],
    },
    zeal: {
        title: 'Queen Zeal’s realm',
        summary: 'The Kingdom of Zeal, in 12,000 B.C., hangs above a frozen world.',
        notes: [
            'Its power is Lavos’s, tapped by the Mammon Machine on Queen Zeal’s orders.',
            'At court you meet Schala, the queen’s daughter, and a hooded Prophet.',
            'Before long the party is cast out, and the gate they came by no longer works.',
        ],
    },
    'ocean-palace': {
        title: 'The Epoch and the Ocean Palace',
        summary: 'Crono falls to Lavos in the Ocean Palace, and the party goes on without him.',
        notes: [
            'The way back to Zeal is the Epoch, a time machine stored in Keeper’s Dome in 2300 A.D.',
            'Before the Ocean Palace, Melchior needs rescuing on the Mountain of Woe.',
            'The Prophet was Magus in disguise, and the kingdom sinks.',
        ],
    },
    'time-egg': {
        title: 'Gaspar’s gift',
        summary: 'Gaspar has one last thing for you: the Time Egg he calls the Chrono Trigger.',
        notes: ['It is a chance to undo the loss.'],
    },
    final: {
        title: 'Lavos is within reach',
        summary: 'From here you can take on Lavos; the Black Omen is one way in.',
        notes: ['The game has several endings. When you beat Lavos, and how, changes which one you get.'],
    },
};

/** The seven heroes, in the order they join. A companion's title is "Name, the description". */
export const CT_PEOPLE: readonly CtPerson[] = [
    {
        id: 'crono',
        title: 'Crono',
        summary: 'A teenage swordsman from Truce with a katana.',
        notes: ['Lives with his mother.', 'His magic is lightning, once magic is learned.'],
    },
    {
        id: 'marle',
        title: 'Marle',
        summary: 'A lively girl Crono meets at the fair, wearing a pendant.',
        notes: ['Fights with a crossbow.', 'Her magic is water: ice and healing.'],
    },
    {
        id: 'lucca',
        title: 'Lucca',
        summary: 'Crono’s friend, an inventor who builds gadgets and guns.',
        notes: ['Built the telepod.', 'Lives with her parents.', 'Her magic is fire.'],
    },
    {
        id: 'frog',
        title: 'Frog, the knight',
        summary: 'A knight of Guardia in 600 A.D., with a strange green shape.',
        notes: ['Fights with a sword.', 'Heals, and casts water magic.'],
    },
    {
        id: 'robo',
        title: 'Robo, the robot',
        summary: 'A robot from 2300 A.D. that Lucca put back together.',
        notes: ['Fights with mechanical arms.'],
    },
    {
        id: 'ayla',
        title: 'Ayla, the chief',
        summary: 'Chief of Ioka in prehistory, strong enough to fight bare-handed.',
        notes: ['Uses no weapons, only her fists.', 'Learns no magic.'],
    },
    {
        id: 'magus',
        title: 'Magus, the sorcerer',
        summary: 'The sorcerer who ruled the Mystics in 600 A.D.',
        notes: [
            'Wields a scythe; his magic is shadow.',
            'His real name is Janus; Schala is his sister. Zeal’s fall threw him, as a boy, into 600 A.D.',
            'He posed as the Prophet in Zeal.',
            'Having him in the party is optional.',
        ],
    },
];

export const CT_HOW_TO_PLAY: readonly CtHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        summary: 'The default buttons for walking, talking, the menu and battle.',
        rows: [
            { label: 'Walk', detail: 'Directional buttons', buttons: ['dpad'] },
            { label: 'Move the cursor', detail: 'Directional buttons', buttons: ['dpad'], when: ['in a menu'] },
            { label: 'Confirm', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Talk', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Look at things', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Go in', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Open the menu', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Change who’s in the party', detail: 'Square', buttons: ['Square'], short: 'Change the party' },
            { label: 'Run from a battle', detail: 'Hold L1 and R1 together', buttons: ['L1'], with: ['R1'], when: ['held', 'in battle'] },
            { label: 'The whole world map', detail: 'Select, on the world map', buttons: ['select'], short: 'See the whole world map' },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
        ],
        notes: [
            'Not every battle can be run from.',
            'The menu’s Controller setting changes the buttons; on-screen hints assume the defaults.',
        ],
    },
    {
        id: 'battle',
        title: 'Fighting',
        summary: 'Each fighter has a gauge, and acts when it is full.',
        notes: [
            'Enemies are on the field, and most can be dodged.',
            'Active mode lets enemies act while you choose.',
            'Wait mode holds them still whenever you have a Tech or Item list up.',
            'Switch between them in the menu’s Configuration.',
        ],
    },
    {
        id: 'techs',
        title: 'Techs',
        summary: 'Single techs are special attacks and spells that cost MP.',
        notes: [
            'Battles earn Tech Points, and a fighter learns a new tech once enough have piled up.',
            'In the menu a gray name is not learned yet, and shows how many points it still needs.',
        ],
    },
    {
        id: 'combos',
        title: 'Combos',
        summary: 'Dual and Triple Techs join two or three fighters into one attack.',
        notes: [
            'Each fighter must know their part, and the group must have fought a battle together since.',
            'Everyone in it needs a full gauge and the MP for their part.',
            'When a combo is possible, the Tech command turns into Combo.',
        ],
    },
    {
        id: 'magic',
        title: 'Magic',
        summary: 'Spells come in four elements, and only some fighters can learn them.',
        notes: [
            'No one can learn magic before the End of Time.',
            'Crono uses lightning, Marle water and Lucca fire.',
        ],
    },
    {
        id: 'time-travel',
        title: 'Travelling in time',
        summary: 'Time Gates link the same spot in different ages.',
        notes: [
            'Every gate you’ve used becomes a pillar of light at the End of Time.',
            'The old man there gives hints, and they matter most once you own the time machine.',
            'The time machine goes to any age you choose, without a gate.',
        ],
    },
    {
        id: 'party',
        title: 'The party',
        summary: 'Three fight at once.',
        notes: [
            'The Character Exchange screen lets you swap members, once the End of Time has been visited.',
            'You can’t swap in the middle of a battle.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving',
        summary: 'Save at a save point, or anywhere on the world map.',
        notes: [
            'A Shelter refills the whole party’s HP and MP, but only at a save point or on the world map.',
            'An inn heals everyone too.',
        ],
    },
    {
        id: 'new-game-plus',
        title: 'New Game +',
        summary: 'Clear the game and save the System File to start again with your levels.',
        notes: [
            'Some endings can only be reached by starting again this way.',
        ],
    },
];
