import type { Re2Topic } from './manual-shape.js';

/* How the game is played, on the PlayStation's own buttons as they are set at the start. */
export const RE2_HOW_TO: readonly Re2Topic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk, back away and turn', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Open, search, pick up, push', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Raise your weapon', detail: 'Hold R1', buttons: ['R1'], when: ['held'] },
            { label: 'Attack', detail: 'Cross, with the weapon raised', buttons: ['Cross'] },
            { label: 'Turn to another target', detail: 'L1, with the weapon raised', buttons: ['L1'] },
            { label: 'Open the status screen', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
            { label: 'Change the buttons and the sound', detail: 'Select', buttons: ['select'] },
        ],
    },
    {
        id: 'moving',
        title: 'Moving about',
        lines: [
            'Up on the D-pad is always forwards for the one you play, whichever way the view looks. Left and right turn them on the spot.',
            'The view changes as you cross a room. Keep the button held and you go on the same way.',
            'Stairs, and crates low enough to climb, want Cross as well.',
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        lines: [
            'You stand still while a weapon is raised, so raise it with room to spare. Up or down on the D-pad aims it high or low.',
            'There aren’t bullets for everything. In a wide room walk round what is there; clear the corridors you will come back through.',
            'What lies on the floor may still take hold of your leg. A pool of blood under it means it is finished.',
            'If something has you, press everything at once to shake it off.',
            'Join bullets to the weapon on the status screen, and you needn’t stop to load in the middle of a fight.',
        ],
    },
    {
        id: 'health',
        title: 'Condition',
        lines: [
            'The game gives no number, only a word on the status screen: Fine, Caution, Danger, or Poison. The top of this app says the same word.',
            'It shows in the walk, too: a hand held to the side, and then a limp that slows you down.',
            'Poison takes a little all the time until a Blue Herb, alone or in a mixture, stops it.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving',
        lines: [
            'Typewriters save the game, and each time costs one Ink Ribbon.',
            'Ribbons are few. Save after you have done something you wouldn’t want to do again, not at every machine.',
        ],
    },
    {
        id: 'item-box',
        title: 'The item box',
        lines: [
            'All the boxes are one box: what you leave in the first is in the last.',
            'Go out with your weapon, its bullets, one thing to heal with and two empty squares or more. Everything else can wait in the box.',
            'When a key has no more doors to open, the game asks whether to throw it away. You can say yes.',
        ],
    },
    {
        id: 'map',
        title: 'The Map',
        lines: [
            'These are the game’s own pages, with you on them. The room you are in is red, and those you have been in are blue.',
            'Find the floor’s map in the game, and the rooms you haven’t been in are drawn in outline.',
            'A locked door’s pin says which key it wants, once you have been in its room.',
        ],
    },
    {
        id: 'stories',
        title: 'Two people, four stories',
        lines: [
            'Leon and Claire have a disc each. Whoever goes first plays story A. Its end lets you save, and that save starts story B for the other one.',
            'B goes on at the same time as A, by another way in, with puzzles and rooms of its own.',
            'A few things done in A are found done in B. The weapon store in the basement is one: what the first takes, the second goes without.',
        ],
    },
];
