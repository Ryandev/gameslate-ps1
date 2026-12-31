import type { ReferenceRow } from '@mabelguide/sdk';

/* How the game is played, on the buttons as they are set at the start (open-spyro has what each one does). */
export interface Spyro1Topic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    readonly rows?: readonly ReferenceRow[];
}

export const SPYRO1_HOW_TO: readonly Spyro1Topic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk and run', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Glide', detail: 'Cross again in the air', buttons: ['Cross'] },
            { label: 'Stop a glide', detail: 'Triangle', buttons: ['Triangle'] },
            { label: 'Flame', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Charge', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Roll aside', detail: 'L1 or R1', buttons: ['L1', 'R1'] },
            { label: 'Turn the view', detail: 'Hold L2 or R2', buttons: ['L2', 'R2'], when: ['held'] },
            { label: 'Look around', detail: 'Hold Triangle while you stand', buttons: ['Triangle'], when: ['held'] },
            { label: 'Counts by level', detail: 'Select', buttons: ['select'] },
            { label: 'Pause, or leave a level', detail: 'Start', buttons: ['start'] },
        ],
    },
    {
        id: 'moves',
        title: 'Getting further',
        lines: [
            'Jump first and glide from the top of the jump: that takes you furthest.',
            'Charge and jump together for a longer jump.',
            'Charge down one of the long ramps and you run faster and faster. That breaks metal, and a jump off its end goes a very long way.',
        ],
    },
    {
        id: 'sparx',
        title: 'Sparx is your health',
        rows: [
            { label: 'Gold', detail: 'He takes three hits for you' },
            { label: 'Blue', detail: 'Two hits' },
            { label: 'Green', detail: 'One hit' },
            { label: 'Gone', detail: 'The next hit costs a life' },
        ],
        lines: ['A small animal lets out a butterfly when you hit it. Sparx eats it and is a colour better.', 'He also picks up the gems you pass.'],
    },
    {
        id: 'gems',
        title: 'What a gem is worth',
        rows: [
            { label: 'Red', detail: '1' },
            { label: 'Green', detail: '2' },
            { label: 'Purple', detail: '5' },
            { label: 'Yellow', detail: '10' },
            { label: 'Pink', detail: '25' },
        ],
    },
    {
        id: 'hits',
        title: 'Flame or charge?',
        lines: [
            'Big ones shrug off a charge: flame them.',
            'Ones in metal shrug off a flame: charge them.',
            'Anyone else falls to either.',
            'Enemies come back when you enter a level again, but give no more treasure.',
        ],
    },
    {
        id: 'chests',
        title: 'Chests',
        rows: [
            { label: 'Wooden', detail: 'Flame or charge' },
            { label: 'Metal', detail: 'Charge it. A flame only shakes it' },
            { label: 'With a fan on top', detail: 'Flame it again and again until the top flies off' },
            { label: 'With a gem that pops up', detail: 'Flame it, then jump for the gem' },
            { label: 'Metal that no charge breaks', detail: 'A firework, a cannon, or a charge down a ramp' },
            { label: 'Locked', detail: 'The key that is somewhere in the same level' },
        ],
    },
    {
        id: 'keeping',
        title: 'Saving and starting again',
        lines: [
            'Each dragon leaves a ring behind. Stand in it to save your game, and to begin from there when you lose a life.',
            'What you have found in a level stays found when you leave it. Only a key is lost.',
        ],
    },
    {
        id: 'flights',
        title: 'Flights',
        lines: ['Each has four kinds of target, eight of each. What you hit gives you a little more time.', 'A kind you clear pays treasure, once. So go for one kind at a time at first.'],
    },
];
