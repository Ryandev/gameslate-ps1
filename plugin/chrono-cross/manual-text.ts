import type { ReferenceRow } from '@gameslate/sdk';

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
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const CC_BACKSTORY: ReadonlyArray<{ readonly id: string } & CcManualText> = [
    {
        id: 'el-nido',
        title: 'El Nido',
        summary: 'Arni, Serge’s fishing village, sits in El Nido, a chain of tropical islands under General Viper and his Acacia Dragoons.',
        notes: ['Demi-humans live there beside the natives and settlers from the mainland.'],
    },
    {
        id: 'serge',
        title: 'You',
        summary: 'Serge never says a word: he is you, and you choose his name at the start.',
        notes: [],
    },
    {
        id: 'two-worlds',
        title: 'Two worlds',
        summary: 'Serge slips into a world parallel to his own, and two strangers want him there: one as a friend, one as a prisoner.',
        notes: [
            'The friend is Kid, a girl with a dagger, who asks him to travel with her.',
            'The other is Lynx, her enemy, a demi-human shaped like a great cat; the Frozen Flame, a legendary treasure, is thought to be his goal.',
        ],
    },
];

export const CC_STORY: Readonly<Record<CcStoryStage, CcManualText>> = {
    dream: {
        title: 'A dream of dragons',
        summary: 'The game opens inside a dream: Serge, Kid and a third companion break into a fortress lined with stone dragons.',
        notes: [],
    },
    arni: {
        title: 'Komodo scales for a necklace',
        summary: 'Serge’s day in Arni starts with a promise to Leena: Komodo scales for her necklace, brought to Opassa Beach.',
        notes: ['Poshul, a dog in the village, follows you once you feed him a bone.'],
    },
    crossing: {
        title: 'The other beach',
        summary: 'On the beach Serge blacks out, and wakes alone: Leena is gone, and so is the world he knew.',
        notes: ['The shore looks the same, but this is another world.'],
    },
    grave: {
        title: 'A grave with his name',
        summary: 'Nobody here knows Serge, because in this world he died as a child: he drowned ten years ago, and his grave stands at Cape Howl.',
        notes: [
            'It is this world’s Leena who tells him, and points him to the cape.',
            'Dragoons come for him there: Karsh, with Solt and Peppor.',
            'Kid steps into the fight, then asks to come along; say no three times and Leena and Poshul take her place.',
        ],
    },
    termina: {
        title: 'The road to the port',
        summary: 'Kid is after the Frozen Flame, which she believes is in Viper Manor, north beyond the port of Termina.',
        notes: [
            'She catches up with a Tele-Porter, so you can change who travels with you.',
            'Getting inside takes a guide, and you can take only one: Guile, Nikki or Pierre.',
        ],
    },
    manor: {
        title: 'Break-in at the manor',
        summary: 'The break-in ends with Kid poisoned and lost to the sea.',
        notes: [
            'The Prophet of Time waits in the library.',
            'Lynx and Viper stand by the Dragon Tear, and you fight Lynx.',
            'With Riddel as her hostage, Kid can’t stop Lynx: she takes his poisoned blade in Riddel’s place.',
        ],
    },
    guldove: {
        title: 'Fever in Guldove',
        summary: 'Kid lives, carried to Guldove by Korcha, but nothing except Hydra Humour will cure her.',
        notes: [
            'Before you go, she gives Serge her Astral Amulet.',
            'Fetching the cure is your choice; you can move on without her.',
            'Harle attacks at the Hermit’s Hideaway, where Radius, the hermit, takes the party in.',
            'Lynx and Viper are bound for Fort Dragonia, past Mount Pyre.',
        ],
    },
    'ghost-ship': {
        title: 'Fargo’s crew',
        summary: 'Fargo’s pirates put the party to the test, and Mount Pyre is too hot to cross without the Water Dragon’s power.',
        notes: [
            'Fargo’s trust comes only once you beat Dead Head, leader of the ghosts haunting his S.S. Invincible.',
            'Its power sits on the home world’s Water Dragon Isle.',
            'On the mountain Karsh, Zoah and Marcy fight you all at once, then fall back.',
        ],
    },
    dragonia: {
        title: 'The fort from the dream',
        summary: 'Here Lynx steals Serge’s body with the Dragon Tear.',
        notes: [
            'The fortress is the one from the dream.',
            'Viper is fought first, then Lynx.',
            'In Lynx’s form, Serge is turned on by his friends; Kid stabs him, and Lynx throws him into the Temporal Vortex.',
            'Harle and Sprigg, an old woman, help him out.',
        ],
    },
    stranger: {
        title: 'A stranger in Arni',
        summary: 'Wearing Lynx’s body, Serge is a monster to Arni, and the way between worlds at Opassa is closed.',
        notes: [
            'He could not cross in this body anyway.',
            'Radius fights him before believing him and joining.',
            'In this world Porre holds Termina, and the manor lies in ruins.',
            'Norris, commander of Porre’s Black Wind, joins the party.',
            'Three years ago Viper and the Dragoons vanished, at the Dead Sea.',
        ],
    },
    masamune: {
        title: 'Marbule and a cursed sword',
        summary: 'A cursed sword, the Masamune, bars the Dead Sea, and a blade made by dragons gets past it.',
        notes: [
            'Marbule is deserted; its demi-humans now work aboard the S.S. Zelbess.',
            'Beat the Sage of Marbule to open the way.',
            'The blade is the Einlanzer, marking Garai’s grave, and his ghost tests the party for it: look for the Isle of the Damned.',
        ],
    },
    'dead-sea': {
        title: 'The sea where time stopped',
        summary: 'Three ghostly children lead the party through the Dead Sea, where nothing moves.',
        notes: ['What stands there was built in a future age.', 'Miguel, Leena’s dad, stands guard, and you fight him.'],
    },
    porre: {
        title: 'Porre’s invasion',
        summary: 'Back in the other world, Porre has invaded El Nido and holds Termina and Viper Manor.',
        notes: [
            'Karsh or Zoah, your pick, helps you get Riddel out of the manor.',
            'The fights there: Hell’s Cook, then Grobyc and Guillot.',
            'Viper, wounded, and Marcy make peace with Serge at the Hermit’s Hideaway.',
            'Then the fake Serge raids the island, Kid at his side, until Fargo turns up to save you; all regroup on the S.S. Invincible.',
        ],
    },
    restored: {
        title: 'The six Dragons',
        summary: 'With the second Dragon Tear, Serge wins back his own body at Fort Dragonia.',
        notes: [
            'Harle names the price of the Sea of Eden: the six Dragons’ blessing and the Dragon Tear; then she leaves the party.',
            'You face the six Dragons one by one.',
            'Steena of Guldove hands over the second Tear.',
            'The fake Serge falls at the home world’s Fort Dragonia.',
        ],
    },
    chronopolis: {
        title: 'A city from the future',
        summary: 'Inside the Sea of Eden stands Chronopolis, a city built for research into time.',
        notes: [
            'You face FATE there.',
            'Terra Tower rises out of the sea after the battle, and the six Dragons become one.',
            'Kid is left in a coma.',
        ],
    },
    'terra-tower': {
        title: 'Up to Terra Tower',
        summary: 'Terra Tower is out of reach until a device from Starky’s ship lets the boat fly.',
        notes: ['If you choose, Kid can be woken at the Hermit’s Hideaway with the Masamune’s help.'],
    },
    ending: {
        title: 'The top of the tower',
        summary: 'The Dragon God waits atop Terra Tower, and beyond it the last battle.',
        notes: [
            'Serge is given the Time Egg by the Prophet of Time.',
            'The final foe is the Time Devourer; the best ending needs the Chrono Cross played after the right Elements, in order.',
            'Most of the game’s many endings are seen on New Game+.',
        ],
    },
};

/** The main cast. A companion's title is "Name, the description". */
export const CC_PEOPLE: readonly CcPerson[] = [
    {
        id: 'serge',
        title: 'Serge',
        summary: 'From Arni; the hero you play, who never speaks.',
        notes: ['You name him.'],
    },
    {
        id: 'kid',
        title: 'Kid',
        summary: 'Handy with a dagger, she is the first to want Serge at her side.',
        notes: ['Her accent is Australian.'],
    },
    {
        id: 'lynx',
        title: 'Lynx',
        summary: 'Kid’s enemy, a cat-like demi-human, who hunts Serge for reasons of his own.',
    },
    {
        id: 'viper',
        title: 'General Viper',
        summary: 'He rules El Nido at the head of the Acacia Dragoons.',
    },
    {
        id: 'leena',
        title: 'Leena, the friend',
        summary: 'Sixteen, from Arni, and Serge’s friend since they were small.',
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
        summary: 'An axe-wielding Dragoon, one of the four Devas who serve Viper.',
    },
    {
        id: 'guile',
        title: 'Guile, the magician',
        summary: 'A masked magician in Termina, who bets he can get into the manor.',
        notes: ['He joins as a guide, one of three.'],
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
        summary: 'Lynx’s companion in a jester’s clothes, French-accented and flirting with Serge.',
    },
    {
        id: 'marcy',
        title: 'Marcy, the Deva',
        summary: 'A girl of nine, cruel, and the Devas’ youngest.',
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
        summary: 'A Deva who hides behind a helmet and talks in capitals.',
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
        summary: 'Water, Earth, Green, Fire, Black and Sky, fought one by one.',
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
            { label: 'Walk', detail: 'Directional buttons', buttons: ['dpad'] },
            { label: 'Move the cursor', detail: 'Directional buttons', buttons: ['dpad'], when: ['in a menu'] },
            { label: 'Confirm', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Talk', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Look at things', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Go in', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Cancel', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Open the menu', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Change the party’s order', detail: 'Select', buttons: ['select'] },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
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
            'Set a trap, and an enemy who casts the Element it’s named for loses it to you.',
            'Some tech skills join two or three party members in one attack: a double or triple tech.',
            'A character’s power level must reach an Element’s grid level to use it, and hits raise it.',
        ],
    },
    {
        id: 'stamina',
        title: 'Stamina',
        summary: 'How much a character can do before resting is set by stamina: seven points at the start of each battle.',
        notes: [
            'Attacks come weak, strong or fierce, for 1, 2 or 3 points; the heavier the blow, the likelier a miss.',
            'Casting an Element takes 7, even if that sends a character into the negative.',
            'Below 1, a character sits out until the others’ turns refill the points.',
            'Defending softens blows and brings back a little stamina, until the next hit or command.',
            'Run Away is always on the menu, though the story’s battles still have to be won.',
        ],
    },
    {
        id: 'field-effect',
        title: 'Colours and the Field Effect',
        summary: 'A summon needs the Field Effect filled with its colour and a caster born to that colour; it uses up one Star Level, which an inn gives back.',
        notes: [
            'The Field Effect is the colours of the three most recent Elements in the battle.',
            'Colours come in opposed pairs: red and blue, yellow and green, white and black.',
            'While a colour holds the field, its Elements hit harder and its opposite’s land softer.',
            'Everyone in battle, friend or foe, belongs to a colour of their own.',
        ],
    },
    {
        id: 'stars',
        title: 'Growing stronger',
        summary: 'Each boss beaten adds a star, and stars are what let your stats keep climbing.',
        notes: ['Between bosses, stats creep up after battles until they reach their cap; there are no experience points.'],
    },
    {
        id: 'smiths',
        title: 'Smiths',
        summary: 'No shop sells weapons or armour: you have them forged.',
        notes: ['Bring a smith what you’ve gathered from chests and fights, pay up, and the smith does the rest.'],
    },
    {
        id: 'travel',
        title: 'Saving and travel',
        summary: 'You can save on the World Map, and wherever a Record of Fate stands.',
        notes: [
            'Later on, boats carry the party across the sea.',
            'Enemies are seen on the field before you meet them.',
        ],
    },
    {
        id: 'new-game-plus',
        title: 'New Game+',
        summary: 'Finish the game and save, and a new game can begin with the party as strong as you left it.',
        notes: ['Money stays behind, and so do a few key items; nearly everything else you built up comes along.'],
    },
];
