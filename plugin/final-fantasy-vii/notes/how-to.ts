import type { HowToTopic } from './shape.js';

/* How the game is played, on the PlayStation's own buttons as they are set at the start. */
export const HOW_TO: readonly HowToTopic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Confirm', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Talk, open, pick up', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Cancel', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Run', detail: 'Hold Cross', buttons: ['Cross'], when: ['held'] },
            { label: 'Open the menu', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Pass the turn', detail: 'Triangle, to someone else who is ready', buttons: ['Triangle'], when: ['in battle'] },
            { label: 'Hide the commands', detail: 'Hold Square, to see how everyone is doing', buttons: ['Square'], when: ['held', 'in battle'] },
            { label: 'Point out exits', detail: 'Select. It shows you, the exits and the ladders', buttons: ['select'] },
            { label: 'Show a help line', detail: 'Select', buttons: ['select'], when: ['in battle'] },
            { label: 'Pause a battle', detail: 'Start', buttons: ['start'], when: ['in battle'] },
            { label: 'Change character', detail: 'L1 or R1', buttons: ['L1', 'R1'], when: ['in a menu'] },
            { label: 'Run from a battle', detail: 'Hold L1 and R1 together', buttons: ['L1'], with: ['R1'], when: ['held', 'in battle'] },
        ],
    },
    {
        id: 'battle',
        title: 'Battle',
        lines: [
            'Each person can act when their time bar is full. Time keeps moving for the enemies too.',
            'Order in the menu moves a person between the front and back row.',
            'People in the back row take less harm from plain attacks, and deal less with short weapons. Guns and other long-range weapons, magic and the Long Range materia work just as well from there.',
            'An attack from behind does double harm, to you or to the enemy.',
            'In Config, set the battle to Wait at first. Time then stands still while you look through your magic and items.',
            'You can’t run from fights that belong to the story.',
        ],
    },
    {
        id: 'limit-breaks',
        title: 'Limit breaks',
        lines: [
            'The limit bar fills as a person is hurt. When it is full, Attack changes to Limit. The bar is kept from one battle to the next.',
            'A person in Fury fills the bar faster but misses more. A person in Sadness fills it more slowly but takes less harm. A Hyper brings on Fury, and a Tranquilizer brings on Sadness. Each cures the other.',
            'There are four levels, with new ones learned by beating enemies and by using the limit breaks you have. The last needs a manual.',
            'Pick the level to use under Limit in the menu. Changing it empties the bar.',
        ],
    },
    {
        id: 'materia',
        title: 'Materia',
        lines: [
            'Put materia into the slots of a weapon or armour. Green is magic, red summons, yellow adds commands, purple works by itself, and blue changes the one it is joined to.',
            'Two slots with a bar between them are linked. Blue materia only does something in a linked slot, next to one that suits it.',
            'All with a spell such as Restore casts it on the whole party, a number of times in each battle.',
            'Elemental with a magic materia adds that element to a weapon’s blows. In armour, it guards against the element instead.',
            'Materia grows with the AP you win, but only while someone wears it. Some equipment doubles that growth, and some stops it.',
            'Many materia make you stronger in one way and weaker in another. Too much magic on one person costs health and strength.',
            'A mastered materia leaves a new one of the same kind behind.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving, resting and changing the party',
        lines: [
            'Out on the world map, the menu lets you save anywhere. Elsewhere you need a save point.',
            'A Tent heals the whole party wherever saving is allowed.',
            'Once you have the PHS, you can change your party in those same places.',
            'Keep a second save. Some places can’t be left once you are inside, and some things are lost for good.',
        ],
    },
];
