import type { QuestList } from './shape.js';

/* Who teaches what. An enemy is listed only where at least two guides name it for the skill. */
export const ENEMY_SKILLS: readonly QuestList[] = [
    {
        id: 'enemy-skill-materia',
        title: 'The four Enemy Skill materia',
        intro: 'Each one keeps its own list of skills. To learn a skill, the wearer has to be hit by it and the party has to win the battle.',
        entries: [
            { id: 'es-materia-1', name: 'Enemy Skill materia, the first', where: 'Shinra building, floor 68', when: 'Only on disc 1, before you step into the lift on floor 66.', how: 'Pick it up where the small lift came up, after the fight.', missable: true },
            { id: 'es-materia-2', name: 'Enemy Skill materia, the second', where: 'Junon, the training hall’s basement', when: 'From your first walk through Junon.', how: 'Speak to the soldier in the way, and go down.' },
            { id: 'es-materia-3', name: 'Enemy Skill materia, the third', where: 'Forgotten Capital, the house with beds', when: 'From late on disc 1.', how: 'Look behind the bed.' },
            { id: 'es-materia-4', name: 'Enemy Skill materia, the fourth', where: 'The Chocobo Sage’s house', when: 'Once you have the Highwind.', how: 'Speak to the green chocobo in the stable.' },
        ],
    },
    {
        id: 'enemy-skills',
        title: 'The 24 enemy skills',
        intro: 'Some enemies only help their own side with a skill. Use the Manipulate materia to make them cast it on you. Two skills can be lost for good: Trine and Pandora’s Box.',
        entries: [
            { id: 'es-frog-song', name: 'Frog Song', where: 'Gongaga’s jungle', when: 'From the time you have the buggy.', how: 'Touch Me uses it.', later: [{ label: 'In the Northern Crater', how: 'Christopher in the swamp has it too, if you control it.', from: 1604 }] },
            { id: 'es-l4-suicide', name: 'L4 Suicide', where: 'The grass round the Chocobo Farm', when: 'From disc 1.', how: 'Mu uses it on people whose level divides by four.' },
            { id: 'es-magic-hammer', name: 'Magic Hammer', where: 'The grass round Wutai', when: 'Once you can reach Wutai.', how: 'Razor Weed uses it.' },
            { id: 'es-white-wind', name: 'White Wind', where: 'The country round Junon', when: 'From disc 1, with Manipulate.', how: 'Control a Zemzelett and have it cast this on you.' },
            { id: 'es-big-guard', name: 'Big Guard', where: 'Beaches near Costa del Sol and the Gold Saucer', when: 'From the time you have the buggy, with Manipulate.', how: 'Control a Beachplug and have it cast this on you. It is the most useful of them all.' },
            { id: 'es-angel-whisper', name: 'Angel Whisper', where: 'Northern Crater, the bone path', when: 'On disc 3, with Manipulate.', how: 'Control a Pollensalta and have it cast this on you.' },
            { id: 'es-dragon-force', name: 'Dragon Force', where: 'Northern Crater, near the top', when: 'On disc 3, with Manipulate.', how: 'Control a Dark Dragon and have it cast this on you.' },
            { id: 'es-death-force', name: 'Death Force', where: 'Beaches round Wutai', when: 'Once you can reach Wutai, with Manipulate.', how: 'Control an Adamantaimai and have it cast this on you.' },
            { id: 'es-flame-thrower', name: 'Flame Thrower', where: 'Mythril Mine', when: 'From disc 1.', how: 'Ark Dragon uses it.', later: [{ label: 'On Mt. Nibel', how: 'Dragon uses it.', from: 523 }] },
            { id: 'es-laser', name: 'Laser', where: 'Corel Prison', when: 'While you are held there.', how: 'Death Claw uses it.', later: [{ label: 'Corel Prison, by buggy', how: 'Drive the buggy into the sand round the Gold Saucer and walk on to the prison. Death Claw is still there.', from: 469 }, { label: 'In the Northern Crater', how: 'Dark Dragon uses it.', from: 1604 }] },
            { id: 'es-matra-magic', name: 'Matra Magic', where: 'The plain round Midgar', when: 'From disc 1.', how: 'Custom Sweeper uses it.' },
            { id: 'es-bad-breath', name: 'Bad Breath', where: 'Gaea’s Cliff', when: 'On disc 2.', how: 'Malboro uses it. Wear a Ribbon.', later: [{ label: 'In the Northern Crater', how: 'Malboro uses it here too.', from: 1604 }] },
            { id: 'es-beta', name: 'Beta', where: 'The marsh near the Chocobo Farm', when: 'From disc 1, if you can live through it.', how: 'Midgar Zolom uses it once it is hurt. Block fire, or put up Big Guard.' },
            { id: 'es-aqualung', name: 'Aqualung', where: 'The desert round the Gold Saucer', when: 'From the time you have the buggy.', how: 'Harpy uses it.', later: [{ label: 'In the sunken plane', how: 'Serpent uses it.', from: 1299 }] },
            { id: 'es-trine', name: 'Trine', where: 'Mt. Nibel', when: 'Three enemies in the whole game have it, and this is the first.', how: 'Materia Keeper uses it.', missable: true, later: [
                { label: 'In Wutai’s pagoda', how: 'Godo, the last master, uses it.', from: 566 },
                { label: 'On Gaea’s Cliff', how: 'Stilva has it, if you control it.', from: 677 },
            ] },
            { id: 'es-magic-breath', name: 'Magic Breath', where: 'Gaea’s Cliff', when: 'On disc 2.', how: 'Stilva uses it.', later: [{ label: 'In the Northern Crater', how: 'Control a Parasite.', from: 1604 }] },
            { id: 'es-question-marks', name: '????', where: 'Nibelheim, the Shinra mansion', when: 'From your first visit.', how: 'Jersey uses it, as long as you haven’t hurt it.' },
            { id: 'es-goblin-punch', name: 'Goblin Punch', where: 'The woods of Goblin Island', when: 'Once you have the Highwind.', how: 'Goblin uses it.' },
            { id: 'es-chocobuckle', name: 'Chocobuckle', where: 'Tracks near the Chocobo Farm', when: 'Once you know L4 Suicide.', how: 'Find one whose level divides by four and give it Mimett Greens. When L4 Suicide hits it, it kicks back with this.' },
            { id: 'es-l5-death', name: 'L5 Death', where: 'Northern Crater, near the top', when: 'On disc 3, with Manipulate.', how: 'Control a Parasite. It hits only people whose level divides by five, so protect the wearer from death.' },
            { id: 'es-death-sentence', name: 'Death Sentence', where: 'Cave of the Gi', when: 'On your way through on disc 1.', how: 'Gi Spector and Sneaky Step use it.', later: [{ label: 'In the valley near the Forgotten Capital', how: 'Boundfat has it, if you control it.', from: 652 }] },
            { id: 'es-roulette', name: 'Roulette', where: 'Northern Crater, the bone path', when: 'On disc 3.', how: 'Death Dealer uses it. It strikes anyone at random, so be patient.' },
            { id: 'es-shadow-flare', name: 'Shadow Flare', where: 'Near Cosmo Canyon', when: 'Late on disc 2.', how: 'Ultimate Weapon uses it as it dies.', later: [{ label: 'In the Northern Crater', how: 'Dragon Zombie uses it.', from: 1604 }] },
            { id: 'es-pandoras-box', name: 'Pandora’s Box', where: 'Northern Crater, the bone path', when: 'On disc 3, one single time in the whole game.', how: 'The first Dragon Zombie to fall uses it as it dies, and none does again. Save outside, and let one person wear all your Enemy Skill materia.', missable: true },
        ],
    },
];
