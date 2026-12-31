import type { MgsChapter } from './shape.js';

/* The building behind the canyon, its laboratory, and the way on from its top room. */
export const STORAGE_CHAPTERS: readonly MgsChapter[] = [
    {
        id: 'chapter_storage',
        title: 'A building full of warheads',
        steps: [
            {
                id: 'step_nikita',
                title: 'Take the Nikita from B1',
                text: 'No weapon works on the ground floor, and being seen there brings gas. Creep past to the lift and ride down. The Nikita, a launcher whose missiles you steer, is in the level 3 room on the east side.',
                at: 'warhead_storage',
                spot: 'B1',
            },
            {
                id: 'step_power',
                title: 'Turn off the current in the floor',
                text: 'Down here the passage south of the lift is live, and its air is poison. Steer a Nikita round to the switchboard in the north-west room, and go back out to breathe between shots.',
                at: 'warhead_storage',
                spot: 'B2',
            },
            {
                id: 'step_corridor',
                title: 'Get through the gas',
                text: 'The last door on the passage’s east side has a Gas mask, which makes your air last longer. Then go east from the end of the passage, to the door in the far corner.',
                at: 'warhead_storage',
                spot: 'B2',
            },
            { id: 'step_lab', title: 'Follow the corridor to its end', text: 'Something has been here before you. The door at the end is open.', at: 'laboratory_corridor' },
            {
                id: 'step_ninja',
                title: 'Win the fight among the desks',
                text: 'Put your weapon away for this one.',
                at: 'laboratory',
                fight: {
                    name: 'The Cyborg Ninja',
                    tip: 'He cuts bullets out of the air, so use Circle: a punch or two, then away before his answer. When he fades from sight, Thermal goggles bring him back. Later he walks up slowly and vanishes: let him strike at nothing, then hit him. At the very end he throws off sparks. Hit him between the bursts, or shoot him then.',
                },
            },
        ],
    },
    {
        id: 'chapter_meryl',
        title: 'Face to face with Meryl',
        steps: [
            {
                id: 'step_meryl',
                title: 'Find Meryl among the guards',
                text: 'She wears a guard’s uniform and walks one of the rounds in the south part of B1. Watch how each of them walks. When she has seen you, follow her into the women’s toilet before anyone else comes.',
                at: 'warhead_storage',
                spot: 'B1',
            },
            {
                id: 'step_commander',
                title: 'Go with Meryl to the Commander’s Room',
                text: 'It is behind the level 5 door in the north-west. First look into the level 5 room in the south-west: it has Diazepam, which steadies a shaking aim. Bring a few Stun grenades too.',
                at: 'warhead_storage',
                spot: 'B1',
            },
            {
                id: 'step_mantis',
                title: 'Win the fight without hurting Meryl',
                text: 'A Stun grenade or a throw puts her to sleep. Hitting the other one is a riddle: if nothing lands, open this fight under Fights in Reference.',
                at: 'commanders_room',
                fight: {
                    name: 'Psycho Mantis',
                    tip: 'He knows each button you press. Move your controller from port 1 to port 2, and he no longer does. Move it back after the fight. If you can’t, keep asking the Colonel on the Codec, and in the next try break the two statues at the north end. Crawl under the things he throws, run sideways from the paintings, and find him with Thermal goggles.',
                },
            },
            {
                id: 'step_bookcase',
                title: 'Take the way behind the bookcase',
                text: 'It has slid aside in the north-east corner. Go down the steps behind it and out by the level 5 door.',
                at: 'commanders_room',
            },
            {
                id: 'step_caves',
                title: 'Find Meryl in the Caves',
                text: 'She has gone ahead. Some of the ways through are holes low in the rock, for crawling. Stun grenades keep the wolves off you. The door out is in the north-east.',
                at: 'caves',
            },
        ],
    },
    {
        id: 'chapter_passage',
        title: 'The Underground Passage',
        steps: [
            {
                id: 'step_mines',
                title: 'Follow Meryl through the mines',
                text: 'Step where she steps. If you lose the trail, crawl, and pick the mines up.',
                at: 'underground_passage',
            },
            {
                id: 'step_psg1',
                title: 'Fetch a sniper rifle from the Armory',
                text: 'The PSG1 is in the level 5 room in the north-west, and beams guard it. It’s a long way on foot, so put on a Cardboard box in the back of a truck and be driven.',
                at: 'armory',
                spot: 'B2',
            },
            {
                id: 'step_wolf',
                title: 'Win the duel across the passage',
                text: 'Have the PSG1 in hand and take Diazepam before you look round the corner.',
                at: 'underground_passage',
                fight: {
                    name: 'Sniper Wolf',
                    tip: 'Her red beam shows where she aims. Keep behind the wall at one side while it’s on you. When it swings away, lie down with the PSG1, find her among the pillars at the far end, and fire first. Diazepam stops the sway.',
                },
            },
            {
                id: 'step_tower_door',
                title: 'Walk up to the far door',
                text: 'You have no card for it yet. Go all the same. Before you do, save in a slot of its own.',
                at: 'underground_passage',
                missable: { what: 'the choice between the two ways the story can end', until: 'the scene after this one' },
            },
        ],
    },
];
