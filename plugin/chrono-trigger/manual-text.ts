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
    readonly rows?: ReadonlyArray<{ readonly label: string; readonly detail: string }>;
    readonly notes?: readonly string[];
}

export const CT_BACKSTORY: ReadonlyArray<{ readonly id: string } & CtManualText> = [
    {
        id: 'fair',
        title: 'The fair',
        summary: 'Guardia is holding a fair in Leene Square, in the year 1000.',
        notes: ['It marks a thousand years, so stalls, games and prizes fill the square.'],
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
        notes: ['He lives with his mother.', 'You name him when a new game begins.'],
    },
];

export const CT_STORY: Readonly<Record<CtStoryStage, CtManualText>> = {
    fair: {
        title: 'Marle and the telepod',
        summary: 'Crono meets a girl called Marle at the fair, and her try on the telepod goes wrong.',
        notes: [
            'He gives back the pendant she dropped, and they look round the stalls together.',
            'Her pendant upsets the telepod, and a gate to another time opens around her.',
            'Crono picks up the pendant and follows her through.',
        ],
    },
    queen: {
        title: 'Lost in 600 A.D.',
        summary: 'The gate drops Crono in the year 600, near Guardia Castle.',
        notes: [
            'He crosses Truce Canyon and the forest to reach the castle.',
            'The people there take Marle for Queen Leene, who is missing.',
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
            'Lucca helps him break out, and Marle joins them.',
            'They flee into the forest of Guardia, and a fresh gate has opened there.',
            'It leads to 2300 A.D., a ruined world where people live in domes.',
        ],
    },
    'end-of-time': {
        title: 'Arris Dome and the old man',
        summary: 'A recording of the year 1999 shows what has to be stopped.',
        notes: [
            'In Arris Dome the recording shows Lavos rising from the ground and wrecking the world.',
            'The three decide to change that.',
            'Lucca repairs Robo, and they cross the factory to a gate.',
            'The gate ends in the End of Time, home of an old man called Gaspar.',
        ],
    },
    medina: {
        title: 'Learning magic, then Medina',
        summary: 'At the End of Time, Spekkio teaches the party magic.',
        notes: [
            'He lives there too, beside Gaspar.',
            'Back in 1000 A.D., a gate brings the party out in Medina, a village of Mystics.',
        ],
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
        summary: 'In prehistory the party meets Ayla, who gives them what the sword needs.',
        notes: [
            'Ayla is chief of Ioka. Her people are at war with the Reptites, led by Azala.',
            'Melchior mends the Masamune with her Dreamstone.',
            'Frog was a human knight named Glenn once, and he was turned into a frog.',
            'A friend of his, the knight Cyrus, fell to Magus.',
            'With the sword mended, Frog opens the way to Magus’s castle.',
        ],
    },
    summoning: {
        title: 'At Magus’s stronghold',
        summary: 'The party storms the castle while Magus calls up Lavos.',
        notes: ['A gate opens and flings the party into prehistory again, 65,000,000 B.C.'],
    },
    'red-star': {
        title: 'Ayla against the Reptites',
        summary: 'Ayla’s tribe and the party take on Azala in Tyrano Lair.',
        notes: [
            'Lavos falls from the sky onto the lair.',
            'The Reptites are lost, and an ice age begins.',
            'Where Lavos landed, a gate opens onto the year 12,000 B.C.',
        ],
    },
    zeal: {
        title: 'Queen Zeal’s realm',
        summary: 'The Kingdom of Zeal, in 12,000 B.C., hangs above a frozen world.',
        notes: [
            'Queen Zeal draws power from Lavos through the Mammon Machine.',
            'Her daughter Schala lives there, and so does the mysterious Prophet.',
            'The queen has the party thrown out, and the gate back is sealed.',
        ],
    },
    'ocean-palace': {
        title: 'The Epoch and the Ocean Palace',
        summary: 'A time machine takes the party back to Zeal, and Lavos wakes.',
        notes: [
            'The Epoch waits in Keeper’s Dome in 2300 A.D.',
            'Melchior needs help on the Mountain of Woe.',
            'At the Ocean Palace Lavos wakes, and Crono falls before it.',
            'Zeal sinks. The Prophet was Magus all along.',
        ],
    },
    'time-egg': {
        title: 'Gaspar’s gift',
        summary: 'Gaspar gives the party the Chrono Trigger, a Time Egg.',
        notes: ['It is a chance to undo the loss.'],
    },
    final: {
        title: 'Lavos is within reach',
        summary: 'Lavos can now be faced, at the Black Omen.',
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
        summary: 'A princess of Guardia who slips out of the castle dressed as a commoner.',
        notes: ['Nadia is her real name.', 'Fights with a crossbow.', 'Her magic is water: ice and healing.'],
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
        notes: ['Fights with a sword.', 'His magic is water, including healing.'],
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
            'Fights with a scythe and shadow magic.',
            'He is Janus, a prince of Zeal and Schala’s brother, flung into 600 A.D. as a boy.',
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
            { label: 'Walk, and move the cursor', detail: 'Directional buttons' },
            { label: 'Confirm, talk, look at things, go in', detail: 'Cross' },
            { label: 'Open the menu', detail: 'Triangle' },
            { label: 'Change who’s in the party', detail: 'Square' },
            { label: 'Run from a battle', detail: 'Hold L1 and R1 together' },
            { label: 'The whole world map', detail: 'Select, on the world map' },
            { label: 'Pause', detail: 'Start' },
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
            'The elements are lightning, water, fire and shadow.',
            'Crono uses lightning, Lucca fire, and Marle and Frog water.',
            'Ayla learns no magic.',
        ],
    },
    {
        id: 'time-travel',
        title: 'Travelling in time',
        summary: 'Time Gates link the same spot in different ages.',
        notes: [
            'At the End of Time, pillars of light lead to the gates you have used. More appear as you find more.',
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
