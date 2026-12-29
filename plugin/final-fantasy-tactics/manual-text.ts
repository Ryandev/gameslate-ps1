import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names, two agreeing for every fact; `gameslate-plugin overlap` finds no run of 6 or
 * more words shared with them. Names of people, places and stones only; no game text (the Brave
 * Story's entries, the opening's narration, the battles' win lines), and nothing titled by one of
 * the game's chapter titles.
 *
 * The buttons are the US disc's, read by eye from the US manual's control pages (its text layer
 * prints the face buttons as symbols), each kept only where Sybex's guide or our own boot recipe
 * (verify/final-fantasy-tactics-new-game.steps) uses the same button for the same act.
 */

/** A part of the story, in the order the story value reaches it. */
export type FftStoryStage = 'orbonne' | 'cadets' | 'zeakden' | 'escort' | 'lionel' | 'vaults' | 'riovanes' | 'bethla' | 'limberry' | 'igros' | 'murond' | 'airships';

export interface FftManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** Who the Characters section names: manual.ts says when each is safe to show. */
export type FftPersonId =
    | 'ramza'
    | 'delita'
    | 'ovelia'
    | 'agrias'
    | 'gafgarion'
    | 'larg'
    | 'goltana'
    | 'alma'
    | 'teta'
    | 'algus'
    | 'zalbag'
    | 'dycedarg'
    | 'wiegraf'
    | 'miluda'
    | 'elmdor'
    | 'mustadio'
    | 'draclau'
    | 'olan'
    | 'simon'
    | 'izlude'
    | 'rafa'
    | 'malak';

export interface FftPerson {
    readonly id: FftPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type FftHowToId = 'controls' | 'field' | 'turns' | 'jobs' | 'abilities' | 'brave-faith' | 'signs' | 'fallen' | 'world-map' | 'saving';

export interface FftHowTo {
    readonly id: FftHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const FFT_BACKSTORY: ReadonlyArray<{ readonly id: string } & FftManualText> = [
    {
        id: 'you',
        title: 'You',
        summary: 'You lead Ramza Beoulve. The story proper begins with him and his friend Delita still cadets, training at the military academy in Gariland.',
        notes: [],
    },
    {
        id: 'lion-war',
        title: 'The Lion War',
        summary: 'The king is dead, and the fight over who rules next sets two dukes against each other.',
        notes: [
            'Goltana wants Princess Ovelia crowned; Larg, the queen’s brother, wants the queen’s baby son, Prince Orinas.',
            'The war is named for their crests: a black lion for Goltana, a white one for Larg.',
            'It comes hard on the heels of a fifty-year war with Ordallia.',
        ],
    },
    {
        id: 'beoulve',
        title: 'House Beoulve',
        summary: 'The Beoulves are Larg’s knights. Dycedarg, the eldest, advises the duke; Zalbag commands the Hokuten.',
        notes: [
            'Balbanes, their father, is dead when the story opens; early on, Ramza dreams of his last days.',
            'Delita and his sister Teta, commoners whose family served the Beoulves, grew up alongside Ramza and his sister Alma.',
        ],
    },
];

export const FFT_STORY: Readonly<Record<FftStoryStage, FftManualText>> = {
    orbonne: {
        title: 'The princess at Orbonne',
        summary: 'The opening battle: at Orbonne Monastery, Ramza fights for Gafgarion’s hired band beside Agrias’s knights, there to guard Princess Ovelia.',
        notes: ['When the fighting was done, the princess was carried away. The chapters that follow start earlier, with Ramza at the academy.'],
    },
    cadets: {
        title: 'Cadets of Gariland',
        summary: 'Ramza and Delita, still cadets, have helped win Marquis Elmdor back from the Death Corps.',
        notes: [
            'It began when raiders hit Gariland. On Mandalia Plains the cadets saved Algus, the marquis’s squire, who asked their help.',
            'The trail ran through Sweegy Woods and the slums of Dorter to a cellar in the Zeklaus Desert, where the marquis was held.',
        ],
    },
    zeakden: {
        title: 'Ashes at Zeakden',
        summary: 'The cadets’ hunt ended at Fort Zeakden: Teta is dead, Delita was inside when the fort went up, and Ramza wants no more of his family.',
        notes: [
            'Her killer was Algus, while the Hokuten closed on the fort; he did not outlive that battle.',
            'Death Corps raiders had seized Teta from Igros, and Algus never hid that a commoner girl wasn’t worth the risk to him.',
            'Miluda, Wiegraf’s sister, fell at Lenalia Plateau. Wiegraf himself was faced at a windmill on Fovoham Plains.',
        ],
    },
    escort: {
        title: 'The princess’s trail',
        summary: 'After Zaland, Ramza rode on for Lionel Castle and its cardinal, with Mustadio and the princess.',
        notes: [
            'The ride after the stolen princess went through Dorter and Araguay Woods, where Boco the chocobo joined, to Zirekile Falls.',
            'At the falls, Delita, alive, had the princess with him, and Gafgarion turned his blade on his own company.',
            'At Zaland they pulled Mustadio, a machinist, from the Bart Company’s men, who want the holy stone he carries and hold his father Besrodio.',
        ],
    },
    lionel: {
        title: 'The cardinal’s true face',
        summary: 'Ramza has won the Scorpio stone inside Lionel Castle, from Cardinal Draclau, who took a monstrous form in the fight.',
        notes: [
            'In Goug the party fought the Bart Company and freed Mustadio and his father Besrodio.',
            'The cardinal had set a trap at the Golgorand Execution Site, and Gafgarion fell at Lionel’s gate.',
            'Elsewhere, Dycedarg was the one who arranged Ovelia’s abduction; she learned at Lionel that she is not the true princess, and Delita took her to Goltana.',
        ],
    },
    vaults: {
        title: 'Below the monastery',
        summary: 'The church has branded Ramza a heretic, and his sister Alma has been carried off by its knights.',
        notes: [
            'In Goland he met Olan, an astrologer. At Lesalia’s back gate the inquisitor Zalmo charged him with heresy.',
            'In the book vaults under Orbonne Monastery he fought Izlude, a young Shrine Knight, and found Wiegraf alive and in the church’s armour.',
            'Izlude left with Alma and the Virgo stone; Simon, the monastery’s abbot, put the Germonik Scriptures in Ramza’s hands.',
        ],
    },
    riovanes: {
        title: 'The roof of Riovanes',
        summary: 'Rafa and her brother Malak now fight in Ramza’s company, and Wiegraf is no more.',
        notes: [
            'Rafa, an assassin on the run from Grand Duke Barinten, was first defended at Yardow from Malak, come to take her back.',
            'Inside Riovanes Castle, Wiegraf met Ramza alone; beaten, he gave himself to the Aries stone and rose as the demon Velius.',
            'On the roof, Malak stepped in front of a shot aimed at his sister.',
        ],
    },
    bethla: {
        title: 'Flood at Bethla',
        summary: 'With the two dukes’ armies set to destroy each other at Bethla Garrison, Ramza opened its floodgates and there was no battle.',
        notes: [
            'Delita had told him the church’s plan at Zeltennia: be rid of both dukes, then step in as the peacemaker.',
            'Larg is dead, but by the hand of his old friend and adviser Dycedarg.',
            'Orlandu, the general Goltana had locked up, is out of his cell and in Ramza’s company.',
        ],
    },
    limberry: {
        title: 'The marquis’s crypt',
        summary: 'Elmdor is gone. Under Limberry Castle he showed what a stone had made of him: the demon Zalera.',
        notes: [
            'Alma wasn’t there. Vormav, who commands the Shrine Knights, means to raise an angel in her body.',
            'Meliadoul, Izlude’s sister, was an enemy at Bervenia; she has changed sides.',
            'Goltana is dead as well, and it was Delita who killed him.',
        ],
    },
    igros: {
        title: 'Brother against brother',
        summary: 'Both of Ramza’s brothers are dead, and House Beoulve is down to him and Alma.',
        notes: [
            'It was Dycedarg who poisoned their father, Balbanes. Once Zalbag was sure of it, he fought him at Ramza’s side.',
            'Beaten, Dycedarg became the demon Adramelk, and Zalbag was the first to die by it.',
        ],
    },
    murond: {
        title: 'The knights of St. Murond',
        summary: 'Vormav has the Germonik Scriptures now, and they open a way from Orbonne Monastery to Murond Death City.',
        notes: [
            'He had been using High Priest Funeral and the whole church for ends of his own.',
            'He left Zalbag to fight Ramza in the chapel, raised again as a thing that drinks blood; Ramza put him to rest.',
        ],
    },
    airships: {
        title: 'The raised angel',
        summary: 'Alma is free. Vormav, the demon Hashmalum, was beaten, and after him Altima, the angel he had wanted all along.',
        notes: ['The airship blew apart around them at the end. What came of it is the game’s to tell.'],
    },
};

export const FFT_PEOPLE: readonly FftPerson[] = [
    { id: 'ramza', title: 'Ramza Beoulve, the youngest son', summary: 'The hero you command, first seen as a hired sword at Orbonne Monastery.' },
    { id: 'delita', title: 'Delita Hyral, Ramza’s oldest friend', summary: 'Fights beside Ramza in the Gariland cadets’ battles; born a commoner.' },
    { id: 'ovelia', title: 'Ovelia, the princess', summary: 'At Orbonne, the princess Gafgarion’s band is hired to guard.' },
    { id: 'agrias', title: 'Agrias Oaks, the princess’s guard', summary: 'Leads the knights guarding Ovelia at Orbonne; a Holy Knight in battle.' },
    { id: 'gafgarion', title: 'Gafgarion, the sellsword captain', summary: 'Ramza’s employer at Orbonne, fighting as a Dark Knight.' },
    { id: 'larg', title: 'Larg, the White Lion', summary: 'The Beoulves’ lord, who claims the regency; his sister is the queen.' },
    { id: 'goltana', title: 'Goltana, the Black Lion', summary: 'Larg’s rival for the regency, and kin to the late king.' },
    { id: 'alma', title: 'Alma, Ramza’s sister', summary: 'First met at Igros Castle; Ramza’s only sister.' },
    { id: 'teta', title: 'Teta, Delita’s sister', summary: 'With Alma at Igros Castle when the cadets come home; Delita’s younger sister.' },
    { id: 'algus', title: 'Algus, the squire', summary: 'A marquis’s squire, saved from the Death Corps on Mandalia Plains.' },
    { id: 'zalbag', title: 'Zalbag, the second brother', summary: 'Commands the Hokuten in the hunt for the Death Corps; Ramza’s brother.' },
    { id: 'dycedarg', title: 'Dycedarg, the eldest brother', summary: 'At Larg’s ear in Igros Castle; Ramza’s eldest brother.' },
    { id: 'wiegraf', title: 'Wiegraf, the Death Corps leader', summary: 'He leads the commoner soldiers who now make war on the nobles.' },
    { id: 'miluda', title: 'Miluda, Wiegraf’s sister', summary: 'One of the Death Corps’ leaders, first met at Thieves’ Fort.' },
    { id: 'elmdor', title: 'Elmdor, the marquis', summary: 'Marquis of Limberry, once a captive of the Death Corps.' },
    { id: 'mustadio', title: 'Mustadio, the machinist', summary: 'Ramza pulls him from the Bart Company at Zaland; he fights with a gun.' },
    { id: 'draclau', title: 'Draclau, the cardinal', summary: 'The church’s cardinal, whose seat is Lionel Castle.' },
    { id: 'olan', title: 'Olan, the astrologer', summary: 'A young reader of the stars Ramza meets in Goland.' },
    { id: 'simon', title: 'Simon, the abbot', summary: 'Keeps Orbonne Monastery, and has had Ovelia in his care.' },
    { id: 'izlude', title: 'Izlude, the young knight', summary: 'A Shrine Knight, one of the church’s own soldiers.' },
    { id: 'rafa', title: 'Rafa, the runaway', summary: 'Raised as an assassin for Grand Duke Barinten, she has fled him.' },
    { id: 'malak', title: 'Malak, Rafa’s brother', summary: 'Comes after Rafa at Yardow to take her back.' },
];

export const FFT_HOW_TO_PLAY: readonly FftHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        rows: [
            { label: 'Choose, confirm', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Move the talk on', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Cancel, back out of a screen', detail: 'Cross', buttons: ['Cross'], short: 'Cancel' },
            { label: 'Skip the opening films', detail: 'Start', buttons: ['start'] },
        ],
    },
    {
        id: 'field',
        title: 'The battlefield',
        summary: 'Battles are fought on a grid of squares, and every square stands at its own height.',
        notes: [
            'A unit’s Move says how many squares it can cross, its Jump how high it can climb.',
            'Take the high ground: archers and spellcasters do best looking down on the enemy.',
            'Read the win condition before the fight: some ask only for the leader’s defeat, some for an ally kept alive.',
            'Guests fight beside you on their own judgement; you can’t give them orders.',
        ],
    },
    {
        id: 'turns',
        title: 'Turns and CT',
        summary: 'Each unit’s CT gauge fills at the pace of its Speed, and when it reaches 100 that unit takes its turn.',
        notes: [
            'A turn is one move and one action, in either order. Hold back on one and the next turn comes round sooner.',
            'Finish by picking which way the unit faces: blows to its side or back land harder.',
            'Many spells need time to charge before they go off. Aim one at a unit and it follows them; aim it at a square and anyone who steps away escapes it.',
        ],
    },
    {
        id: 'jobs',
        title: 'Jobs and JP',
        summary: 'Every unit has a job, and each act that works earns it EXP and JP in that job.',
        notes: [
            'JP buys the job’s abilities. Earn enough and the job’s level rises, and the jobs that need it open: a Squire leads to Knight and Archer, a Chemist to Priest and Wizard (the Jobs section lists them all).',
            'Anyone you hire begins as a Squire or a Chemist. Jobs are switched in Formation, on the World Map, and never mid-battle.',
        ],
    },
    {
        id: 'abilities',
        title: 'Ability slots',
        summary: 'Besides its job’s own command, a unit fills four slots from anything it has learned in any job.',
        rows: [
            { label: 'A second command', detail: 'another job’s set of actions' },
            { label: 'Reaction', detail: 'fires by itself when the unit is hit or targeted' },
            { label: 'Support', detail: 'a lasting boost, always on' },
            { label: 'Movement', detail: 'changes how or how far the unit moves' },
        ],
    },
    {
        id: 'brave-faith',
        title: 'Brave and Faith',
        summary: 'Brave is nerve: the higher it is, the harder and surer a unit’s blows.',
        notes: [
            'With almost no Brave left, a unit loses its nerve and flees the fight as a chicken.',
            'Faith is belief in magic, and it cuts both ways: spells a faithful unit casts, and spells cast on it, both hit harder, healing included.',
            'Push Faith to 95 or beyond and the unit may walk away from your company after a battle.',
        ],
    },
    {
        id: 'signs',
        title: 'Signs',
        summary: 'A unit’s birthday gives it a sign of the zodiac, and two units’ signs change the damage and healing between them.',
        notes: [
            'Signs four apart on the wheel get on well, signs three apart badly. Opposites are best of all for a man and a woman, worst of all for two of the same sex (the signs section shows the wheel).',
        ],
    },
    {
        id: 'fallen',
        title: 'A fallen unit',
        summary: 'A unit at 0 HP has a count of 3 over it, and the count runs down.',
        notes: [
            'Revive it with a Phoenix Down or a Raise before the count is up.',
            'Otherwise it is gone for good, leaving a crystal or a chest of treasure in its place. Should Ramza’s count run out, the battle is lost.',
            'Step onto a crystal to win back HP and MP, or to take on abilities the lost unit knew.',
        ],
    },
    {
        id: 'world-map',
        title: 'The World Map',
        summary: 'Between battles you travel from point to point across Ivalice, along set roads.',
        notes: [
            'Green points may spring a random battle on you: a good place to gain levels.',
            'Stop in a town to shop, to sign on soldiers at the soldier office, or to hear rumours and take on errands at the bar.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving',
        summary: 'Save from the World Map’s menu; there is no saving inside a battle.',
    },
];
