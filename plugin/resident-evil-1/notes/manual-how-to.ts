import type { Re1Topic } from './manual-shape.js';

/* How the game is played. The buttons are the ones that were pressed in our own runs of the game, as they are set at the start: no source that we may read has them for this release. */
export const RE1_HOW_TO: readonly Re1Topic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk and turn', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Open, search, pick up', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Raise your weapon', detail: 'Hold R1', buttons: ['R1'], when: ['held'] },
            { label: 'Attack', detail: 'Cross, with the weapon raised', buttons: ['Cross'] },
            { label: 'Open the status screen and map', detail: 'Start', buttons: ['start'] },
        ],
    },
    {
        id: 'carrying',
        title: 'What you can carry',
        lines: [
            'Jill has eight squares, and Chris six. Keep one free, or you will have to leave something behind.',
            'What goes into one item box can be taken out of any other.',
            'Look closer at a new thing with Check on the status screen. Books are opened there, and some things turn out to be more than they seemed.',
            'When a key has opened its last door the game asks whether to throw it away. You can: it won’t be needed again.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving',
        lines: [
            'A typewriter saves the game, for one Ink Ribbon each time. There are only so many, and fewer for Chris.',
            'Save before a new part of the map and before a fight, not after every find.',
        ],
    },
    {
        id: 'fighting',
        title: 'Fight, or go round',
        lines: [
            'There aren’t bullets for everything. In a wide room, lead a slow one to one side and pass it on the other.',
            'Load on the status screen before a fight: the game stands still while you do.',
            'A raised weapon can be aimed high or low. Low is for what is on the floor.',
        ],
    },
    {
        id: 'healing',
        title: 'Healing',
        lines: [
            'The green herb heals and the blue one ends poison. The red one does nothing until it is joined to another.',
            'Green and red together heal as much as a First Aid Spray. All the mixes are under Herbs and supplies.',
            'Join them early: three herbs in one square are two squares free.',
        ],
    },
    {
        id: 'games',
        title: 'Jill, Chris and Arrange',
        lines: [
            'Jill opens simple locks and carries more. Chris has to find small keys for the desks, and a flamethrower is his alone.',
            'Arrange has the same rooms, with most keys and weapons in other places. Mabel follows whichever you play.',
        ],
    },
];
