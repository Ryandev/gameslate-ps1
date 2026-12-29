import type { HowToTopic } from './shape.js';

/* How the game is played, on the PlayStation's own buttons as they are set at the start. */
export const HOW_TO: readonly HowToTopic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk and turn', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Look at, open, pick up', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Ready your weapon', detail: 'Hold R2', buttons: ['R2'], when: ['held'] },
            { label: 'Attack', detail: 'Cross, with the weapon ready', buttons: ['Cross'] },
            { label: 'Light on or off', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Open the map', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Open the inventory', detail: 'Select', buttons: ['select'] },
            { label: 'Pause, or skip a scene', detail: 'Start', buttons: ['start'] },
            { label: 'Look ahead', detail: 'Hold L2', buttons: ['L2'], when: ['held'] },
            { label: 'Step aside', detail: 'L1 or R1', buttons: ['L1', 'R1'] },
            { label: 'Turn right round', detail: 'L1 and R1 together', buttons: ['L1'], with: ['R1'] },
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        lines: [
            'Most of the time, running is the better choice, above all outdoors. Bullets are few.',
            'Guns turn to the nearest creature in front by themselves. Harry is no marksman, so wait until it is close.',
            'When something falls, walk up and kick it. While the radio still hisses, it isn’t dead.',
            'With a hand weapon, a tap swings it and a longer press brings it down harder.',
            'Raising a gun loads it. Let R2 go and hold it again when nothing is near, and Harry won’t stop to reload in the middle of a fight.',
            'If something has hold of you, hammer the direction and shoulder buttons.',
        ],
    },
    {
        id: 'light-and-sound',
        title: 'Light and sound',
        lines: [
            'The radio hisses when a creature is near. They can’t hear it, so leave it on.',
            'They do see your light. Switched off, it lets you slip past many of them.',
            'In the dark you can’t search or read the map, and you aim much worse.',
        ],
    },
    {
        id: 'health',
        title: 'Health',
        lines: [
            'Health here is a number out of 100. The game only shows a color for it, in the inventory: green while he is well, red when he is close to death.',
            'A Health Drink heals a little, a First Aid Kit much more, and an Ampoule heals him fully.',
            'You can heal in the inventory at any time, even in the middle of a fight.',
        ],
    },
    {
        id: 'maps',
        title: 'Maps',
        lines: [
            'The Map here is the paper map Harry carries for the place he is in, with him on it. It stays empty until he picks one up, and a few places have none.',
            'On his own copy, in the game, he writes in red what each door did when he tried it:',
            'An arrow: it opened, and that is the way through.',
            'A straight line: locked for now. Something you find, or the far side, opens it.',
            'A wavy line: stuck for good.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving',
        lines: [
            'Notepads and other papers left lying about save the game, as often as you like.',
            'Use more than one slot. Some places close behind you for good.',
        ],
    },
    {
        id: 'options',
        title: 'More options',
        lines: ['On the options screen, press any of the four shoulder buttons for a second page. There you can make running the normal pace and change how the view and the weapons behave.'],
    },
];
