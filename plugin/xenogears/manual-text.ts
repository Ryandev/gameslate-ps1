import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names, two agreeing for every fact; `gameslate-plugin overlap` finds no run of 6 or
 * more words shared with them. Names of people, places, Gears and moves only; no game text, and
 * no part titled by one of the disc's chapter titles.
 *
 * The buttons are the US disc's, read by eye from the US manual's control pages (its text layer
 * prints the face buttons as one font's symbols), each kept only where BradyGames' guide or our
 * own boot recipe (verify/xenogears-new-game.steps) uses the same button for the same act.
 */

/** A part of Disc 1's story, in the order the chapters reach it. */
export type XgStoryStage =
    | 'lahan'
    | 'forest'
    | 'desert'
    | 'aveh'
    | 'nisan'
    | 'kislev'
    | 'goliath'
    | 'thames'
    | 'ethos'
    | 'shevat'
    | 'solaris'
    | 'id'
    | 'wels'
    | 'relics'
    | 'mahanon'
    | 'merkava'
    | 'xenogears';

export interface XgManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** Who the Characters section names: manual.ts says when each is safe to show. */
export type XgPersonId =
    | 'fei'
    | 'citan'
    | 'elly'
    | 'grahf'
    | 'bart'
    | 'shakhan'
    | 'ramsus'
    | 'miang'
    | 'margie'
    | 'rico'
    | 'wiseman'
    | 'billy'
    | 'maria';

export interface XgPerson {
    readonly id: XgPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type XgHowToId = 'controls' | 'fighting' | 'gears' | 'ether' | 'getting-around' | 'saving';

export interface XgHowTo {
    readonly id: XgHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const XG_BACKSTORY: ReadonlyArray<{ readonly id: string } & XgManualText> = [
    {
        id: 'you',
        title: 'You',
        summary: 'You play Fei Fong Wong, a young painter in the mountain village of Lahan.',
        notes: [
            'Chief Lee, the headman, has looked after Fei for three years, since a stranger left him in Lahan.',
            'Where he came from, Fei can’t say: his memory of it is gone.',
        ],
    },
    {
        id: 'ignas',
        title: 'The war on Ignas',
        summary: 'Gears settle the war on Ignas: towering machines, fought from inside, that the Ethos church recovers from ancient ruins.',
        notes: [
            'The war is between Aveh and Kislev, the continent’s two nations, and it is older than anyone living.',
            'Gebler fights on Aveh’s side.',
        ],
    },
    {
        id: 'lahan',
        title: 'Lahan',
        summary: 'Fei’s home, a village in the hills near the Kislev border.',
        notes: ['Two of his friends there are about to marry.', 'Up the mountain path lives Citan, the village doctor.'],
    },
];

export const XG_STORY: Readonly<Record<XgStoryStage, XgManualText>> = {
    lahan: {
        title: 'The road west',
        summary: 'Fei has left Lahan in ruins behind him.',
        notes: ['Gears fought over the village one night, Fei among them in a Gear called Weltall, and when it was over Lahan lay wrecked.'],
    },
    forest: {
        title: 'Through the forest',
        summary: 'Past the Blackmoon Forest, Fei and Citan are heading for Dazil, a town of Aveh.',
        notes: ['In the forest Fei met Elly, a Gebler pilot who had crashed near Lahan.'],
    },
    desert: {
        title: 'Guests of the pirates',
        summary: 'Fei and Citan now sail the sands with pirates, aboard their cruiser, the Yggdrasil.',
        notes: [
            'Their way there went through the hold of an Aveh sand cruiser: Aveh’s troops caught them, and the pirates’ raid set them free.',
            'Before that, a man in black called Grahf had them fight a monster of his, and he seemed to know who Fei used to be.',
        ],
    },
    aveh: {
        title: 'A prince without a throne',
        summary: 'Fei and Citan have thrown in with Bart, the pirates’ captain, against Shakhan, who sits on the throne of Aveh.',
        notes: [
            'The throne is Bart’s by birth, and Shakhan took it.',
            'While Bart went after his cousin Margie, Shakhan’s prisoner, Fei and Citan fought in Bledavik’s tournament.',
        ],
    },
    nisan: {
        title: 'Fei alone',
        summary: 'Fei is locked up in D Block, the prison of Nortune, Kislev’s capital, and none of his friends are with him.',
        notes: [
            'He was taken there from the desert, in the fight to win Aveh back.',
            'Earlier, in the holy city of Nisan, Fei learned that Citan was born in Solaris.',
        ],
    },
    kislev: {
        title: 'Champion of D Block',
        summary: 'Fei is Nortune’s Battling champion now, and he knows who brought him to Lahan: the masked fighter Wiseman, who told him so.',
        notes: ['Rico, the champion Fei took the title from, fights on Fei’s side now. With Citan, back with Fei in Nortune, they went into the sewers to stop a killer.'],
    },
    goliath: {
        title: 'Far from the others',
        summary: 'Fei and Elly are out on the open water, and nobody else from the party is in sight.',
        notes: ['The party had broken out of Kislev together, Elly among them, aboard a flying ship called the Goliath, until Fei and Elly were brought down over the water.'],
    },
    thames: {
        title: 'Wounded on the Thames',
        summary: 'Fei is badly wounded, and his friends are looking for someone who can treat him.',
        notes: [
            'His wounds come from Ramsus, Gebler’s commander, who tracked him down on the Thames, where the party is together again.',
        ],
    },
    ethos: {
        title: 'Behind the church',
        summary: 'With Fei healed, the party is setting out for Babel Tower.',
        notes: [
            'Billy, an Ethos priest, got Fei treated by the church.',
            'The church, they have learned, answers to Solaris, and a pilot called Id has fought them.',
        ],
    },
    shevat: {
        title: 'Allies in the sky',
        summary: 'The party fights alongside Shevat now, and three gates of Solaris’s have been brought down.',
        notes: [
            'Shevat’s queen welcomed them to her city in the sky, and Maria, a Shevat girl with a giant Gear of her own, Seibzehn, joined them.',
            'Before the gates, they had to save both Shevat and Nisan from attack.',
        ],
    },
    solaris: {
        title: 'The empire above',
        summary: 'The party has made it out of Solaris, Elly’s and Citan’s homeland, the empire behind Gebler and the Ethos.',
        notes: [],
    },
    id: {
        title: 'Another Fei',
        summary: 'Solaris is gone, and it was Id who brought it down. Id is Fei: another self, who takes him over and leaves him no memory of it.',
        notes: ['Citan had been keeping watch on Fei for Solaris’s Emperor, though he was on Fei’s side all along.'],
    },
    wels: {
        title: 'A world falling sick',
        summary: 'Everywhere, people are turning into Wels. The party has had to put down a mass of them grown into one.',
        notes: ['Fei and Elly were hurt; Taura, an old man with a workshop, healed them both and gave Fei a stronger Gear, Weltall-2.', 'In Weltall-2, Fei beat Ramsus again.'],
    },
    relics: {
        title: 'What the ruins held',
        summary: 'The party brought two Anima Relics out of the ancient ruins. One remade Billy’s Gear, the other Rico’s.',
        notes: ['Emperor Cain is dead: Krelian worked on Ramsus until he killed him.', 'Fei and Elly have owned up to loving each other.'],
    },
    mahanon: {
        title: 'A wreck from the stars',
        summary: 'Krelian has Elly. Grahf had crushed the whole party in Mahanon, and they couldn’t keep her from him.',
        notes: ['Mahanon is what remains of a starship that fell ten thousand years ago.', 'It was carrying Deus, a weapon built to conquer whole worlds.'],
    },
    merkava: {
        title: 'What people were made for',
        summary: 'Elly is no longer Elly: Ramsus struck Miang dead, and Miang came back in Elly’s body.',
        notes: [
            'She and Krelian are one with Deus now.',
            'Humankind was made to mend Deus, and it is taking its parts back.',
            'Krelian needed the Gazel Ministry no more, and wiped it out.',
        ],
    },
    xenogears: {
        title: 'One Fei',
        summary: 'Id and the rest of him are a single Fei again, and his Gear has turned into the Xenogears.',
        notes: [
            'Shevat, afraid of Id, had put him on ice; he broke loose.',
            'Wiseman was his father, Khan, and Grahf had been living in his body. Grahf gave himself up in the end.',
            'Fei and Elly have lived and died before: once as Lacan and Sophia. Lacan’s rage is what became Grahf.',
            'Deus has to be destroyed, to bring Elly back.',
        ],
    },
};

/** The cast: those met at the start, then each person in the order the story reaches them. */
export const XG_PEOPLE: readonly XgPerson[] = [
    { id: 'fei', title: 'Fei Fong Wong', summary: 'The young man you play: a painter, and quick with his fists.' },
    { id: 'citan', title: 'Citan Uzuki', summary: 'The village doctor and Fei’s friend, whose house stands up the mountain.' },
    {
        id: 'elly',
        title: 'Elly, the Gebler officer',
        summary: 'A Gebler pilot, flying the Gear Vierge.',
        notes: ['Elly is short for Elhaym.'],
    },
    { id: 'grahf', title: 'Grahf, the man in black', summary: 'Fei first crosses him out in the desert.' },
    { id: 'bart', title: 'Bart, the desert pirate', summary: 'Captain of the Yggdrasil’s pirates, and the prince Aveh lost.', notes: ['He fights with a whip.'] },
    { id: 'shakhan', title: 'Shakhan, who holds Aveh', summary: 'He sits on Aveh’s throne, with Gebler behind him.' },
    { id: 'ramsus', title: 'Ramsus, the Gebler commander', summary: 'Gebler takes its orders from him.', notes: ['His full name is Kahran Ramsus.'] },
    { id: 'miang', title: 'Miang, Ramsus’s aide', summary: 'She heals her commander in battle.' },
    { id: 'margie', title: 'Margie, Bart’s cousin', summary: 'Shakhan keeps her prisoner in Fatima Castle.' },
    { id: 'rico', title: 'Rico, the Battling champion', summary: 'D Block’s Gear Battling champion when Fei is brought there.' },
    { id: 'wiseman', title: 'Wiseman, the masked fighter', summary: 'Fei owes his years in Lahan to him: he is the one who left Fei there.' },
    {
        id: 'billy',
        title: 'Billy, the Etone',
        summary: 'An Ethos priest who hunts Wels.',
        notes: ['He looks after his little sister, Primera.'],
    },
    { id: 'maria', title: 'Maria, Seibzehn’s pilot', summary: 'A girl of Shevat; the giant Gear Seibzehn answers to her.' },
];

export const XG_HOW_TO_PLAY: readonly XgHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        rows: [
            { label: 'Walk', detail: 'Directional buttons', buttons: ['dpad'] },
            { label: 'Talk', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Look at things', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Confirm', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Run', detail: 'Hold Circle', buttons: ['Circle'], when: ['held'] },
            { label: 'Jump', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'A running jump goes further', detail: 'Triangle', buttons: ['Triangle'], when: ['running'], short: 'Jump further' },
            { label: 'The menu', detail: 'Square', buttons: ['Square'], short: 'Open the menu' },
            { label: 'Turn the camera an eighth of a turn', detail: 'L1 and R1', buttons: ['L1', 'R1'], short: 'Turn the camera' },
            { label: 'Show or hide the small World Map', detail: 'Select', buttons: ['select'] },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
            { label: 'The whole party in or out of their Gears', detail: 'L2 and R2 together', buttons: ['L2'], with: ['R2'], short: 'Everyone in or out of Gears' },
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting on foot',
        summary: 'A fighter’s turn gives them Action Points (AP), seven at most, and each blow uses some: one for a weak blow, three for a fierce one.',
        rows: [
            { label: 'Weak blow, 1 AP', detail: 'Triangle', buttons: ['Triangle'], when: ['in battle'], short: 'Weak blow' },
            { label: 'Fierce blow, 3 AP', detail: 'Cross', buttons: ['Cross'], when: ['in battle'], short: 'Fierce blow' },
        ],
        notes: [
            'End a turn with AP to spare and the rest is saved in a gauge. Spent through Combo, it lets one fighter throw several Deathblows in a single turn.',
            'Deathblows are set strings of blows. Each fighter learns them from their level onwards by attacking in the same patterns again and again; the Skills screen shows how near the next one is.',
        ],
    },
    {
        id: 'gears',
        title: 'Fighting in Gears',
        summary: 'Watch the fuel gauge: every blow a Gear throws burns fuel, 10, 20 or 30 by strength, and an empty Gear can’t attack.',
        notes: [
            'Big enemies call for your Gear: boarding it uses up a turn.',
            'Before a boss, weigh up the Booster: faster turns, more fuel gone.',
            'Short of fuel mid-fight? Charge spends a turn putting a little back. Full refills come only at certain stops.',
            'Keep attacking to climb the Attack Level, which opens the Gear’s Deathblows.',
        ],
    },
    {
        id: 'ether',
        title: 'Ether, Chi and Arcane',
        summary: 'Fei’s Chi, Citan’s Arcane and the others’ Ether all draw on EP.',
        notes: ['Piloting a Gear makes them far bigger.'],
    },
    {
        id: 'getting-around',
        title: 'Getting around',
        summary: 'Jump at anything that looks reachable, and try it at a run: ledges, gaps and chests often need it.',
        notes: ['Rotate the view with L1 and R1 now and then; the camera can hide a way on.'],
    },
    {
        id: 'saving',
        title: 'Saving',
        summary: 'Memory Cubes are the save points; out on the World Map the menu can save wherever you stand.',
    },
];
