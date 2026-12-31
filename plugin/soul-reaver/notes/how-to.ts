import type { ReferenceRow } from '@mabelguide/sdk';

/* How the game is played, on the buttons as they are set at the start (the game's own table of them, which soul-re names). */
export interface SrTopic {
    readonly id: string;
    readonly title: string;
    readonly lines?: readonly string[];
    readonly rows?: readonly ReferenceRow[];
}

export const SR_HOW_TO: readonly SrTopic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Move', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Jump', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Glide', detail: 'Hold Cross in the air', buttons: ['Cross'], when: ['held'] },
            { label: 'Strike, pull, push or use', detail: 'Square', buttons: ['Square'] },
            { label: 'Draw in a soul', detail: 'Hold Circle', buttons: ['Circle'], when: ['held'] },
            { label: 'Pick up, or throw, an enemy', detail: 'Triangle, once it is stunned', buttons: ['Triangle'] },
            { label: 'Crouch', detail: 'Hold L1', buttons: ['L1'], when: ['held'] },
            { label: 'Turn the view', detail: 'L2 or R2', buttons: ['L2', 'R2'] },
            { label: 'Glyphs, and changing sides', detail: 'Select', buttons: ['select'] },
        ],
    },
    {
        id: 'realms',
        title: 'Two sides of the world',
        lines: [
            'On the spectral side walls and ledges bend into other shapes, so a way that is shut may be open there. Water doesn’t hold you, but nothing can be moved.',
            'You can cross to it anywhere, with the glyph you start with. Back to the material side you need full health and a portal.',
            'Losing all your health on the material side only drops you to the spectral one. Losing it there takes you back to the Underworld.',
        ],
    },
    {
        id: 'vampires',
        title: 'Finishing off a vampire',
        lines: ['Blows only stun one. Then use a spear, or throw it into fire, water, sunlight or onto spikes.', 'Draw in its soul at once: left alone, it goes back and the vampire rises again.'],
    },
    {
        id: 'health',
        title: 'Health',
        lines: ['The spiral empties by itself on the material side, and souls fill it.', 'Every five health upgrades make the spiral a coil longer.'],
    },
    {
        id: 'gates',
        title: 'Warp gates and saving',
        lines: ['Step on the mark before a warp gate to light it. From then on you can go to it from any other.', 'A saved game always starts in the Underworld, beside its gate. What you have done is kept.'],
    },
    {
        id: 'blocks',
        title: 'Blocks',
        lines: ['You can pull and push a block, and turn it over from a crouch, even onto another block.', 'Where the pattern on a block goes on in the wall, it belongs in that gap.'],
    },
];
