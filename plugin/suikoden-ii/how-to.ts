import type { ReferenceSection } from '@mabelguide/sdk';

/* How the game is played, on the PlayStation's own buttons, in our words. */
export const SUIKODEN2_HOW_TO: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: [
        {
            id: 'how_buttons',
            title: 'Buttons',
            rows: [
                { label: 'Move', detail: 'D-pad', buttons: ['dpad'] },
                { label: 'Confirm, talk, look at things', detail: 'Cross', buttons: ['Cross'] },
                { label: 'Cancel, go back', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Run', detail: 'Hold Circle', buttons: ['Circle'], when: ['held'] },
                { label: 'Open the menu', detail: 'Square', buttons: ['Square'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'You choose for all six first, then everybody acts. Free Will lets them all attack without asking.',
                'Some people who belong together have an attack they make as one, under Unite.',
                'A rune’s spells have four levels, and each level has so many uses.',
                'When the enemies are weaker than you, Let Go ends the fight and never fails.',
                'Somebody who has fallen behind catches up fast: weak people gain several levels from one hard fight.',
            ],
        },
        {
            id: 'how_weapons',
            title: 'Weapons and runes',
            notes: [
                'Nobody changes weapon: a smith sharpens the one they have, for potch.',
                'A hammer given to a good smith lets him sharpen weapons further.',
                'One person can carry up to three runes. Crystals are put on them at a rune shop.',
            ],
        },
        {
            id: 'how_trade',
            title: 'Trading',
            notes: [
                'A trading post buys and sells goods, and each pays its own price: buy where something is cheap, and carry it to where it is dear.',
                'People in the streets say what sells well where. What you find and can’t use may be worth a look by an appraiser.',
            ],
        },
        {
            id: 'how_duels',
            title: 'Duels',
            notes: ['Attack beats Defend, Defend beats Wild Attack, and Wild Attack beats Attack.', 'What the other says before each round gives away what they will do.'],
        },
        {
            id: 'how_war',
            title: 'War battles',
            notes: [
                'Your people lead units or stand by a leader, and each makes the unit stronger. Some bring an ability of their own.',
                'A unit takes two losses at most, then it leaves the field.',
                'Somebody in a beaten unit can be lost for good. Save before a war battle.',
            ],
        },
        {
            id: 'how_headquarters',
            title: 'Your headquarters',
            notes: ['It grows with the people who join, and some only join once it is big enough. Missions says who that is.', 'Those who keep a shop open it there once they have joined.'],
        },
    ],
};
