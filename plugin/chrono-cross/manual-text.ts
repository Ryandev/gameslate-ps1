/*
 * The Ref manual's text (manual.ts wires when each part shows), in our own words from the sources
 * the commit names; `gameslate-plugin overlap` finds no run of 6 or more words shared with them.
 * Names of people, places, items and techs only; no game text (the save's chapter titles are the
 * game's, so no part is titled by one).
 *
 * The story is the original PlayStation release's: nothing here comes from the 2022 Radical
 * Dreamers Edition.
 *
 * The controls are the US manual's Basic Controls page, read by eye from its image, each face
 * button kept only where a second source agrees: Cross confirms (our own boot recipe,
 * `verify/chrono-cross-new-game.steps`, and the BradyGames guide), Circle cancels (the guide) and
 * Triangle opens the menu (the boot recipe opens it so). Square is left out.
 */

/** A part of the story, in the order the save's chapters reach it. */
export type CcStoryStage =
    | 'dream'
    | 'arni'
    | 'crossing'
    | 'grave'
    | 'termina'
    | 'manor'
    | 'guldove'
    | 'ghost-ship'
    | 'dragonia'
    | 'stranger'
    | 'masamune'
    | 'dead-sea'
    | 'porre'
    | 'restored'
    | 'chronopolis'
    | 'terra-tower'
    | 'ending';

export interface CcManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** One of the main cast: manual.ts says when each is safe to show. */
export type CcPersonId =
    | 'serge'
    | 'kid'
    | 'lynx'
    | 'viper'
    | 'leena'
    | 'poshul'
    | 'karsh'
    | 'guile'
    | 'riddel'
    | 'glenn'
    | 'harle'
    | 'marcy'
    | 'korcha'
    | 'fargo'
    | 'zoah'
    | 'norris';

export interface CcPerson {
    readonly id: CcPersonId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type CcBossId =
    | 'cape-howl'
    | 'lynx-manor'
    | 'dead-head'
    | 'devas'
    | 'viper-fort'
    | 'lynx-fort'
    | 'radius'
    | 'sage'
    | 'garai'
    | 'miguel'
    | 'hells-cook'
    | 'grobyc'
    | 'dragons'
    | 'dark-serge'
    | 'fate'
    | 'dragon-god'
    | 'time-devourer';

export interface CcBoss {
    readonly id: CcBossId;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export type CcHowToId = 'controls' | 'elements' | 'stamina' | 'field-effect' | 'stars' | 'smiths' | 'travel' | 'new-game-plus';

export interface CcHowTo {
    readonly id: CcHowToId;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: ReadonlyArray<{ readonly label: string; readonly detail: string }>;
    readonly notes?: readonly string[];
}

export const CC_BACKSTORY: ReadonlyArray<{ readonly id: string } & CcManualText> = [
    {
        id: 'el-nido',
        title: 'El Nido',
        summary: 'A tropical island chain where natives, settlers and demi-humans live side by side.',
        notes: ['The settlers came from the mainland.', 'General Viper and his Acacia Dragoons rule it.'],
    },
    {
        id: 'serge',
        title: 'You',
        summary: 'You play Serge, a silent hero from the fishing village of Arni.',
        notes: ['He never speaks; he stands in for you.', 'You name him when a new game begins.'],
    },
    {
        id: 'two-worlds',
        title: 'Two worlds',
        summary: 'The story crosses between two parallel worlds, and Serge stumbles into the other one.',
        notes: [
            'Kid, a mysterious girl, asks him along on a journey.',
            'Her sworn enemy is Lynx, a demi-human who looks like a great cat.',
            'He hunts Serge, and rumour has it he seeks the Frozen Flame, a legendary treasure.',
        ],
    },
];

export const CC_STORY: Readonly<Record<CcStoryStage, CcManualText>> = {
    dream: {
        title: 'A dream of dragons',
        summary: 'Serge dreams he is storming a fortress with Kid and one more ally.',
        notes: ['Stone dragons line the fortress.'],
    },
    arni: {
        title: 'Komodo scales for a necklace',
        summary: 'Back in Arni, Leena asks Serge to find Komodo scales for a necklace.',
        notes: [
            'They agree to meet at Opassa Beach.',
            'Poshul, a dog in the village, tags along if you feed him a bone.',
        ],
    },
    crossing: {
        title: 'The other beach',
        summary: 'Leena vanishes at Opassa Beach, and Serge wakes up in another world.',
        notes: ['He is on the same beach, but it is not quite the same place.'],
    },
    grave: {
        title: 'A grave with his name',
        summary: 'In this other Arni nobody knows Serge, and a grave at Cape Howl bears his name.',
        notes: [
            'This world’s Leena says a boy called Serge drowned ten years ago.',
            'She sends him to Cape Howl, where he finds the grave.',
            'Karsh, an Acacia Dragoon, comes with two soldiers, Solt and Peppor, to seize him.',
            'Kid jumps in to help, then offers to team up.',
            'Turn her down three times and Leena and Poshul join instead.',
        ],
    },
    termina: {
        title: 'The road to the port',
        summary: 'Serge heads north to the port of Termina, with Viper Manor beyond it.',
        notes: [
            'Kid catches up and gives him a Tele-Porter, for changing the party.',
            'She wants the Frozen Flame, which is kept in the manor.',
            'Getting in takes a guide: Guile, Nikki or Pierre.',
            'You can only take one of them.',
        ],
    },
    manor: {
        title: 'Inside Viper Manor',
        summary: 'The Prophet of Time is in the library, and Lynx waits beside the Dragon Tear.',
        notes: [
            'Lynx shows up with Viper next to the Dragon Tear, and you fight him.',
            'Kid takes Riddel hostage, but Lynx strikes anyway.',
            'Kid shields Riddel and is cut by a poisoned blade.',
            'She falls into the sea.',
        ],
    },
    guldove: {
        title: 'Fever in Guldove',
        summary: 'Korcha rescues Kid and takes her to Guldove, but her fever needs a rare cure.',
        notes: [
            'Only Hydra Humour can cure the poison.',
            'Kid gives Serge her Astral Amulet.',
            'You choose: go after the Hydra Humour, or move on without her.',
            'At the Hermit’s Hideaway, Harle attacks, and the hermit, Radius, shelters the party.',
            'Viper and Lynx have gone to Fort Dragonia, past Mount Pyre.',
        ],
    },
    'ghost-ship': {
        title: 'Fargo’s crew',
        summary: 'Fargo’s pirates test the party, and Mount Pyre needs the power of the Water Dragon.',
        notes: [
            'The ship is the S.S. Invincible.',
            'Ghosts attack it, and beating their leader, Dead Head, wins the pirates’ trust.',
            'Mount Pyre is too hot to cross without the Water Dragon’s power, which lies in the home world on Water Dragon Isle.',
            'On the mountain, Karsh, Zoah and Marcy fight together, then pull back.',
        ],
    },
    dragonia: {
        title: 'The fort from the dream',
        summary: 'The fort is the one from Serge’s dream, and Lynx turns the tables on him.',
        notes: [
            'You fight Viper first, then Lynx.',
            'Lynx uses the Dragon Tear to swap bodies with Serge.',
            'In Lynx’s body, Serge is beaten by his own party, and Kid stabs him.',
            'Lynx sends him into the Temporal Vortex.',
            'Harle and an old woman, Sprigg, join him there and help him out.',
        ],
    },
    stranger: {
        title: 'A stranger in Arni',
        summary: 'Serge is stuck in Lynx’s body, and the way between worlds at Opassa is gone.',
        notes: [
            'Even if it were open, he could not cross in that body.',
            'Arni takes him for a monster, and old friends don’t trust him.',
            'Radius fights him, then believes him and joins.',
            'Porre’s army holds this world’s Termina, and Viper Manor is a ruin.',
            'Norris, who leads Porre’s Black Wind, joins the party.',
            'Three years back, Viper and his Dragoons vanished at the Dead Sea.',
        ],
    },
    masamune: {
        title: 'Marbule and a cursed sword',
        summary: 'The road to the Dead Sea is blocked by a cursed sword, the Masamune.',
        notes: [
            'Marbule, the demi-humans’ isle, stands empty; its people work on the S.S. Zelbess.',
            'Beating the Sage of Marbule opens the way to the Dead Sea.',
            'The Einlanzer, a sword made by dragons, can pass the Masamune.',
            'It marks Garai’s grave at the Isle of the Damned, where his ghost puts the party to the test.',
        ],
    },
    'dead-sea': {
        title: 'The frozen wasteland',
        summary: 'The Dead Sea is a wasteland frozen in time, full of ruins from the future.',
        notes: ['Three ghostly children lead the way.', 'Miguel, Leena’s dad, guards it, and you fight him.'],
    },
    porre: {
        title: 'Porre’s invasion',
        summary: 'Back in the other world, Porre has invaded El Nido and holds Termina.',
        notes: [
            'Serge picks Karsh or Zoah to help free Riddel from Porre’s hold on Viper Manor.',
            'There you fight Hell’s Cook, then Grobyc and Guillot.',
            'At the Hermit’s Hideaway, the wounded Viper and Marcy make peace.',
            'Kid and the fake Serge attack the island, with Kid at his side.',
            'Fargo arrives and saves the party, and everyone regroups on the S.S. Invincible.',
        ],
    },
    restored: {
        title: 'The six Dragons',
        summary: 'Harle says the Sea of Eden needs the blessing of the six Dragons and the Dragon Tear.',
        notes: [
            'She then leaves the party.',
            'You beat the six Dragons one by one.',
            'Steena of Guldove hands over the other Dragon Tear.',
            'At Fort Dragonia in the home world, Serge beats the fake Serge and gets his own body back.',
        ],
    },
    chronopolis: {
        title: 'A city from the future',
        summary: 'The Dragons’ relics open the Sea of Eden, and a city from the future lies inside.',
        notes: [
            'Chronopolis is a city of time research.',
            'You fight FATE there.',
            'With FATE gone, the six Dragons reunite and Terra Tower rises from the sea.',
            'Kid falls into a coma.',
        ],
    },
    'terra-tower': {
        title: 'Up to Terra Tower',
        summary: 'A device from Starky’s ship lets the boat fly up to Terra Tower.',
        notes: ['You can wake Kid at the Hermit’s Hideaway with the Masamune’s help.', 'It is optional.'],
    },
    ending: {
        title: 'The top of the tower',
        summary: 'Atop Terra Tower, the Dragon God waits, and the last fight follows.',
        notes: [
            'The prophet gives Serge the Time Egg.',
            'The last fight is the Time Devourer.',
            'The best ending needs the Chrono Cross played after the right Elements, in order.',
            'The game has many endings, and most are seen on New Game+.',
        ],
    },
};

/** The main cast. A companion's title is "Name, the description". */
export const CC_PEOPLE: readonly CcPerson[] = [
    {
        id: 'serge',
        title: 'Serge',
        summary: 'The silent hero from Arni, who stands in for you.',
        notes: ['You name him.'],
    },
    {
        id: 'kid',
        title: 'Kid',
        summary: 'A quick girl with a dagger, who asks Serge to come along.',
        notes: [
            'She speaks with an Australian accent, and lets nobody see her soft side.',
            'Lynx and she go back a long way.',
        ],
    },
    {
        id: 'lynx',
        title: 'Lynx',
        summary: 'Kid’s sworn enemy, a demi-human like a great cat, and a ruthless schemer.',
        notes: ['He hunts Serge, and the Frozen Flame is rumoured to be his goal.'],
    },
    {
        id: 'viper',
        title: 'General Viper',
        summary: 'Lord of El Nido and head of the Acacia Dragoons.',
    },
    {
        id: 'leena',
        title: 'Leena, the friend',
        summary: 'Serge’s childhood friend in Arni, aged 16.',
    },
    {
        id: 'poshul',
        title: 'Poshul, the dog',
        summary: 'Leena’s pink dog, who can talk.',
        notes: ['He joins you for a bone.'],
    },
    {
        id: 'karsh',
        title: 'Karsh, the axeman',
        summary: 'One of Viper’s four Dragoon Devas, who fights with an axe.',
    },
    {
        id: 'guile',
        title: 'Guile, the magician',
        summary: 'A masked magician in Termina’s bar.',
        notes: ['He bets he can get into the manor.', 'He joins as a guide, one of three.'],
    },
    {
        id: 'riddel',
        title: 'Riddel, the lady',
        summary: 'Viper’s daughter.',
    },
    {
        id: 'glenn',
        title: 'Glenn, the knight',
        summary: 'A young knight of the Dragoons.',
    },
    {
        id: 'harle',
        title: 'Harle, the jester',
        summary: 'A jester-like girl at Lynx’s side.',
        notes: ['She flirts with Serge.', 'She speaks with a French accent.'],
    },
    {
        id: 'marcy',
        title: 'Marcy, the Deva',
        summary: 'The youngest Deva, a cruel nine-year-old girl.',
    },
    {
        id: 'korcha',
        title: 'Korcha, the boatman',
        summary: 'A 16-year-old boatman of Guldove.',
        notes: ['He is sweet on Kid.'],
    },
    {
        id: 'fargo',
        title: 'Fargo, the captain',
        summary: 'Captain of the pirates aboard the S.S. Invincible.',
    },
    {
        id: 'zoah',
        title: 'Zoah, the Deva',
        summary: 'A Deva whose helmet hides his face.',
        notes: ['He speaks in capitals.'],
    },
    {
        id: 'norris',
        title: 'Norris, the commander',
        summary: 'The polite commander of Porre’s Black Wind.',
    },
];

/** The fights, in story order. A title is never a bare roster name. */
export const CC_BOSSES: readonly CcBoss[] = [
    {
        id: 'cape-howl',
        title: 'Karsh, Solt and Peppor',
        summary: 'Fought at Cape Howl, where Kid steps in to help.',
    },
    {
        id: 'lynx-manor',
        title: 'Lynx at the manor',
        summary: 'Fought beside the Dragon Tear in Viper Manor.',
    },
    {
        id: 'dead-head',
        title: 'Dead Head',
        summary: 'The ghosts’ leader on the pirate ship.',
    },
    {
        id: 'devas',
        title: 'Three Devas on Mount Pyre',
        summary: 'Karsh, Zoah and Marcy fight together.',
    },
    {
        id: 'viper-fort',
        title: 'Viper at the fort',
        summary: 'Fought at Fort Dragonia.',
    },
    {
        id: 'lynx-fort',
        title: 'Lynx at the fort',
        summary: 'Fought at Fort Dragonia, right after Viper.',
    },
    {
        id: 'radius',
        title: 'Radius, the old chief',
        summary: 'Fought at Serge’s mother’s house, before he joins.',
    },
    {
        id: 'sage',
        title: 'Sage of Marbule',
        summary: 'Beating him opens the way to the Dead Sea.',
    },
    {
        id: 'garai',
        title: 'Garai’s ghost',
        summary: 'His ghost tests the sword, at his island grave.',
    },
    {
        id: 'miguel',
        title: 'Miguel',
        summary: 'The guardian of the Dead Sea.',
    },
    {
        id: 'hells-cook',
        title: 'Hell’s Cook',
        summary: 'Fought in Viper Manor’s kitchen under Porre.',
        notes: ['He joins you afterwards.'],
    },
    {
        id: 'grobyc',
        title: 'Grobyc and Guillot',
        summary: 'Fought in Viper Manor under Porre.',
    },
    {
        id: 'dragons',
        title: 'The six Dragons',
        summary: 'Water, Earth, Green, Fire, Black and Sky, each on its own isle.',
    },
    {
        id: 'dark-serge',
        title: 'The fake Serge',
        summary: 'Fought at Fort Dragonia in the home world.',
    },
    {
        id: 'fate',
        /* not titled "FATE": How to Play's Record of Fate, shown from the start, would name it */
        title: 'The power behind Chronopolis',
        summary: 'FATE, fought in Chronopolis.',
    },
    {
        id: 'dragon-god',
        title: 'Dragon God',
        summary: 'Waits atop Terra Tower.',
    },
    {
        id: 'time-devourer',
        title: 'Time Devourer',
        summary: 'The last fight.',
    },
];

export const CC_HOW_TO_PLAY: readonly CcHowTo[] = [
    {
        id: 'controls',
        title: 'Buttons',
        summary: 'The default buttons for walking, talking and the menu.',
        rows: [
            { label: 'Walk, and move the cursor', detail: 'Directional buttons' },
            { label: 'Confirm, talk, look at things, go in', detail: 'Cross' },
            { label: 'Cancel', detail: 'Circle' },
            { label: 'Open the menu', detail: 'Triangle' },
            { label: 'Change the party’s order', detail: 'Select' },
            { label: 'Pause', detail: 'Start' },
        ],
        notes: [
            'On the World Map, Cross enters the place whose name shows.',
            'Customize in the menu changes the buttons.',
        ],
    },
    {
        id: 'elements',
        title: 'Elements',
        summary: 'Elements are your attacks, spells and items, set on each character’s grid before battle.',
        notes: [
            'Each character has an Element Grid, with levels 1 to 8.',
            'Each Element works once a battle; consumables are the exception, up to five per slot, refilled from stock after battle.',
            'The kinds are basic, consumable, tech skills, summons and traps.',
            'A trap catches an enemy’s Element of the same name.',
            'Tech skills combine into double and triple techs.',
            'A character’s power level must reach an Element’s grid level to use it, and hits raise it.',
        ],
    },
    {
        id: 'stamina',
        title: 'Stamina',
        summary: 'Every action in battle spends stamina.',
        notes: [
            'You start a battle with seven points.',
            'Weak, strong and fierce attacks cost 1, 2 and 3, and harder hits miss more.',
            'An Element costs 7, which can push stamina below zero.',
            'Under 1, a character can’t act; stamina comes back as others act.',
            'Defend takes less damage and wins some stamina back, until you are hit or given another command.',
            'Run Away works in every battle, but the story’s own fights must be won to go on.',
        ],
    },
    {
        id: 'field-effect',
        title: 'Colours and the Field Effect',
        summary: 'Six colours work in opposed pairs, and the Field Effect tips the odds.',
        notes: [
            'The pairs are red and blue, yellow and green, white and black.',
            'Each hero and each foe has an innate colour.',
            'The Field Effect holds the colours of the last three Elements used.',
            'A colour there grows stronger and its opposite grows weaker.',
            'A summon needs all three in its colour and a caster of that innate colour, and it spends one Star Level.',
            'Inns restore stars.',
        ],
    },
    {
        id: 'stars',
        title: 'Growing stronger',
        summary: 'There are no experience points.',
        notes: [
            'Stats rise a little after battles, up to a cap.',
            'Beating a boss gives a star that lifts the cap.',
        ],
    },
    {
        id: 'smiths',
        title: 'Smiths',
        summary: 'Weapons and armour are forged, not bought.',
        notes: [
            'A smith makes them from materials and a fee.',
            'Materials come from chests and battles.',
        ],
    },
    {
        id: 'travel',
        title: 'Saving and travel',
        summary: 'Save at a Record of Fate, or on the World Map.',
        notes: [
            'Later on, boats carry the party across the sea.',
            'Enemies are seen on the field before you meet them.',
        ],
    },
    {
        id: 'new-game-plus',
        title: 'New Game+',
        summary: 'After the ending, save, then start again with your strength kept.',
        notes: [
            'Star Level, stats, Elements and most items carry over.',
            'Money and some story items are dropped.',
            'The game has many endings, and most are seen on New Game+.',
        ],
    },
];
