import type { ReferenceRow } from '@mabelguide/sdk';

/* How the game is played, on the buttons its own people name as they teach each move. */
export interface Spyro2Topic {
    readonly id: string;
    readonly title: string;
    /** The move it is about, for one that is told only once it is learned. */
    readonly learned?: string;
    readonly lines?: readonly string[];
    readonly rows?: readonly ReferenceRow[];
}

export const SPYRO2_HOW_TO: readonly Spyro2Topic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk and run', detail: 'D-pad or analog stick', buttons: ['dpad'] },
            { label: 'Jump', detail: 'Cross. Hold it to jump higher', buttons: ['Cross'], when: ['held'] },
            { label: 'Glide', detail: 'Cross again at the top of the jump', buttons: ['Cross'] },
            { label: 'Hover', detail: 'Triangle near the end of a glide: a little further, and a little higher', buttons: ['Triangle'] },
            { label: 'Flame', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Charge', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Look around, and aim', detail: 'Hold Triangle', buttons: ['Triangle'], when: ['held'] },
            { label: 'Spit out what he carries', detail: 'Circle. He picks a rock up by walking into it', buttons: ['Circle'] },
            { label: 'Turn the view', detail: 'L2 or R2', buttons: ['L2', 'R2'] },
            { label: 'Pause and guidebook', detail: 'Start. A level is left from there too', buttons: ['start'] },
        ],
    },
    {
        id: 'moves',
        title: 'Moves to learn',
        lines: ['Moneybags teaches three moves, one in each world, for gems. Some of what lies in earlier levels waits for them.', 'Items says which are learned.'],
    },
    {
        id: 'swim',
        title: 'Buttons: swimming',
        learned: 'move_swim',
        rows: [
            { label: 'Dive', detail: 'Square, in the water', buttons: ['Square'] },
            { label: 'Paddle', detail: 'Hold Cross under water', buttons: ['Cross'], when: ['held'] },
            { label: 'Charge under water', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
        ],
    },
    {
        id: 'climb',
        title: 'Buttons: ladders',
        learned: 'move_climb',
        rows: [
            { label: 'Catch a ladder', detail: 'Jump at a ladder with Cross', buttons: ['Cross'] },
            { label: 'Up and down', detail: 'D-pad or analog stick', buttons: ['dpad'] },
            { label: 'Get off, or jump across', detail: 'Cross', buttons: ['Cross'] },
        ],
    },
    {
        id: 'headbash',
        title: 'Buttons: breaking rocks',
        learned: 'move_headbash',
        rows: [{ label: 'Headbash', detail: 'Triangle after a jump. It breaks rocks that a flame can’t', buttons: ['Triangle'] }],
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
        id: 'powerups',
        title: 'Powerups',
        lines: ['Each enemy you beat lets out a spirit. Once enough are out, the level’s powerup starts to work.', 'What it gives you lasts a short while. Go back through it as often as you like.'],
    },
    {
        id: 'found',
        title: 'What you find',
        rows: [
            { label: 'Gems', detail: '400 in every level with any. Moneybags takes them for what he sells' },
            { label: 'Talismans', detail: 'One in each level of the first two worlds. All of a world’s open the way to its boss' },
            { label: 'Orbs', detail: 'For helping people, or lying about. Some doors open only once you have enough' },
        ],
    },
    {
        id: 'keeping',
        title: 'Going back',
        lines: ['What you have found stays found, and you can go back to any level.', 'Side Quests counts what is left in each.'],
    },
    {
        id: 'speedways',
        title: 'Speedways',
        lines: ['Each has four kinds of target, eight of each. What you hit gives you a little more time.', 'A kind you clear pays gems, once. So go for one kind at a time at first.', 'Somebody in each has an orb for you. Look off the course.'],
    },
];
