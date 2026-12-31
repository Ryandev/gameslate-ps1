import type { ReferenceSection } from '@mabelguide/sdk';

/* How the game is played, on the PlayStation's own buttons, in our words. */
export const SUIKODEN_HOW_TO: ReferenceSection = {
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
                { label: 'Cancel, go back', detail: 'Circle', buttons: ['Circle'] },
                { label: 'Run', detail: 'Hold Circle, with a Holy Rune in the party', buttons: ['Circle'], when: ['held'] },
                { label: 'Open the menu', detail: 'Square', buttons: ['Square'] },
                { label: 'Pause', detail: 'Start', buttons: ['start'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'You choose for all six first, then everybody acts. Free Will lets them all attack without asking.',
                'The Strength page says how far somebody’s weapon reaches: S only from the front row, M from either, but only to the enemy’s front, L from anywhere to anywhere.',
                'Some people who belong together have an attack they make as one. It is in the list when all of them can act.',
                'A rune’s spells have four levels, and each level has so many uses. A night at an inn brings them back.',
                'Bribe pays the enemies to let you go. Run can fail.',
            ],
        },
        {
            id: 'how_weapons',
            title: 'Weapons and runes',
            notes: [
                'Nobody changes weapon: a smith sharpens the one they have, for potch. A better smith can sharpen it further.',
                'Rune pieces are set into a weapon by a smith, and crystals are put on a person at a rune shop.',
                'Somebody who has fallen behind catches up fast: weak people gain several levels from one hard fight.',
            ],
        },
        {
            id: 'how_duels',
            title: 'Duels',
            notes: [
                'Attack beats Defend, Defend beats the Desperate Attack, and the Desperate Attack beats Attack.',
                'What the other says before each round gives away what they will do.',
            ],
        },
        {
            id: 'how_war',
            title: 'War battles',
            notes: [
                'Charge beats Bow, Bow beats Magic, and Magic beats Charge.',
                'Thieves, ninjas and others under Other can find out what the enemy will do next. Ask them before you choose.',
                'The more people have joined you, the bigger your army is.',
            ],
        },
        {
            id: 'how_headquarters',
            title: 'Your headquarters',
            notes: [
                'It grows with the people who join, and some only join once it is big enough. Missions says who that is.',
                'Those who keep a shop, a smithy or a storeroom open it there once they have joined.',
            ],
        },
    ],
};
