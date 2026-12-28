import type { QuestList } from './shape.js';

/* Who teaches what. An enemy is listed only where at least two guides name it for the skill. */
export const ENEMY_SKILLS: readonly QuestList[] = [
    {
        id: 'enemy-skill-materia',
        title: 'The four Enemy Skill materia',
        intro: 'Each one keeps its own list of skills. To learn a skill, the wearer has to be hit by it and the party has to win the battle.',
        entries: [
            { id: 'es-materia-1', name: 'The first', where: 'Shinra building, floor 68', when: 'Only on disc 1, before you step into the lift on floor 66.', how: 'Pick it up where the small lift came up, after the fight.', missable: true },
            { id: 'es-materia-2', name: 'The second', where: 'Junon, the training hall’s basement', when: 'From your first walk through Junon.', how: 'Speak to the soldier in the way, and go down.' },
            { id: 'es-materia-3', name: 'The third', where: 'Forgotten Capital, the house with beds', when: 'From late on disc 1.', how: 'Look behind the bed.' },
            { id: 'es-materia-4', name: 'The fourth', where: 'The Chocobo Sage’s house', when: 'Once you have the Highwind.', how: 'Speak to the green chocobo in the stable.' },
        ],
    },
    {
        id: 'enemy-skills',
        title: 'The 24 enemy skills',
        intro: 'Some enemies only help their own side with a skill. Use the Manipulate materia to make them cast it on you. Two skills can be lost for good: Trine and Pandora’s Box.',
        entries: [
            { id: 'es-frog-song', name: 'Frog Song', where: 'Gongaga’s jungle', when: 'From the time you have the buggy.', how: 'Touch Me uses it. So does Christopher in the Northern Crater’s swamp, if you control it.' },
            { id: 'es-l4-suicide', name: 'L4 Suicide', where: 'The grass round the Chocobo Farm', when: 'From disc 1.', how: 'Mu uses it on people whose level divides by four.' },
            { id: 'es-magic-hammer', name: 'Magic Hammer', where: 'The grass round Wutai', when: 'Once you can reach Wutai.', how: 'Razor Weed uses it.' },
            { id: 'es-white-wind', name: 'White Wind', where: 'The country round Junon', when: 'From disc 1, with Manipulate.', how: 'Control a Zemzelett and have it cast this on you.' },
            { id: 'es-big-guard', name: 'Big Guard', where: 'Beaches near Costa del Sol and the Gold Saucer', when: 'From the time you have the buggy, with Manipulate.', how: 'Control a Beachplug and have it cast this on you. It is the most useful of them all.' },
            { id: 'es-angel-whisper', name: 'Angel Whisper', where: 'Northern Crater, the bone path', when: 'On disc 3, with Manipulate.', how: 'Control a Pollensalta and have it cast this on you.' },
            { id: 'es-dragon-force', name: 'Dragon Force', where: 'Northern Crater, near the top', when: 'On disc 3, with Manipulate.', how: 'Control a Dark Dragon and have it cast this on you.' },
            { id: 'es-death-force', name: 'Death Force', where: 'Beaches round Wutai', when: 'Once you can reach Wutai, with Manipulate.', how: 'Control an Adamantaimai and have it cast this on you.' },
            { id: 'es-flame-thrower', name: 'Flame Thrower', where: 'Mythril Mine, and Mt. Nibel', when: 'From disc 1.', how: 'Ark Dragon uses it in the mine, and Dragon on the mountain.' },
            { id: 'es-laser', name: 'Laser', where: 'Corel Prison, then the Northern Crater', when: 'On disc 1, then on disc 3.', how: 'Death Claw uses it in the desert prison, and Dark Dragon in the crater.' },
            { id: 'es-matra-magic', name: 'Matra Magic', where: 'The plain round Midgar', when: 'From disc 1.', how: 'Custom Sweeper uses it.' },
            { id: 'es-bad-breath', name: 'Bad Breath', where: 'Gaea’s Cliff, then the Northern Crater', when: 'On disc 2, then on disc 3.', how: 'Malboro uses it in both. Wear a Ribbon.' },
            { id: 'es-beta', name: 'Beta', where: 'The marsh near the Chocobo Farm', when: 'From disc 1, if you can live through it.', how: 'Midgar Zolom uses it once it is hurt. Block fire, or put up Big Guard.' },
            { id: 'es-aqualung', name: 'Aqualung', where: 'The desert round the Gold Saucer, then the sunken plane', when: 'From the time you have the buggy.', how: 'Harpy uses it in the desert, and Serpent in the plane.' },
            { id: 'es-trine', name: 'Trine', where: 'Mt. Nibel, Gaea’s Cliff, and Wutai’s pagoda', when: 'Until the last of the three is behind you.', how: 'Materia Keeper uses it, Stilva does if you control it, and so does Godo, the last master.', missable: true },
            { id: 'es-magic-breath', name: 'Magic Breath', where: 'Gaea’s Cliff, then the Northern Crater', when: 'On disc 2, then on disc 3.', how: 'Stilva uses it on the cliff. Later, control a Parasite.' },
            { id: 'es-question-marks', name: '????', where: 'Nibelheim, the Shinra mansion', when: 'From your first visit.', how: 'Jersey uses it, as long as you haven’t hurt it.' },
            { id: 'es-goblin-punch', name: 'Goblin Punch', where: 'The woods of Goblin Island', when: 'Once you have the Highwind.', how: 'Goblin uses it.' },
            { id: 'es-chocobuckle', name: 'Chocobuckle', where: 'Tracks near the Chocobo Farm', when: 'Once you know L4 Suicide.', how: 'Find one whose level divides by four and give it Mimett Greens. When L4 Suicide hits it, it kicks back with this.' },
            { id: 'es-l5-death', name: 'L5 Death', where: 'Northern Crater, near the top', when: 'On disc 3, with Manipulate.', how: 'Control a Parasite. It hits only people whose level divides by five, so protect the wearer from death.' },
            { id: 'es-death-sentence', name: 'Death Sentence', where: 'Cave of the Gi, then the valley near the Forgotten Capital', when: 'On disc 1, and later by control.', how: 'Gi Spector and Sneaky Step use it in the cave. Boundfat has it too, if you control it.' },
            { id: 'es-roulette', name: 'Roulette', where: 'Northern Crater, the bone path', when: 'On disc 3.', how: 'Death Dealer uses it. It strikes anyone at random, so be patient.' },
            { id: 'es-shadow-flare', name: 'Shadow Flare', where: 'Near Cosmo Canyon, then the Northern Crater', when: 'Late on disc 2, then on disc 3.', how: 'Ultimate Weapon uses it as it dies. Dragon Zombie uses it in the crater.' },
            { id: 'es-pandoras-box', name: 'Pandora’s Box', where: 'Northern Crater, the bone path', when: 'On disc 3, one single time in the whole game.', how: 'The first Dragon Zombie to fall uses it as it dies, and none does again. Save outside, and let one person wear all your Enemy Skill materia.', missable: true },
        ],
    },
];
