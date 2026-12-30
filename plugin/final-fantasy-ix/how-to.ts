import type { ReferenceSection } from '@mabelguide/sdk';

/*
 * How the game is played, on the PlayStation's own buttons. Which button does what is as the game's own lessons
 * name them; the words are ours.
 */
export const FF9_HOW_TO: ReferenceSection = {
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
                { label: 'Confirm, talk, open, pick up', detail: 'Cross, when a mark shows over your head', buttons: ['Cross'] },
                { label: 'Cancel', detail: 'Circle', buttons: ['Circle'] },
                { label: 'Open the menu', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Ask somebody for a card game', detail: 'Square, beside them', buttons: ['Square'] },
                { label: 'See what is going on elsewhere', detail: 'Select, while the sign for it is on the screen', buttons: ['select'] },
                { label: 'Show where you stand', detail: 'Select, in a place', buttons: ['select'] },
                { label: 'Read about a thing', detail: 'Select, in a shop or a menu', buttons: ['select'] },
                { label: 'Run from a battle', detail: 'Hold L1 and R1 together', buttons: ['L1'], with: ['R1'], when: ['held', 'in battle'] },
            ],
        },
        {
            id: 'how_world_map',
            title: 'On the World Map',
            rows: [
                { label: 'Call the moogle to save or rest', detail: 'Square, on foot', buttons: ['Square'] },
                { label: 'See the big map', detail: 'Select', buttons: ['select'] },
                { label: 'Dig', detail: 'Square, on the chocobo', buttons: ['Square'] },
                { label: 'Get off the chocobo', detail: 'Circle', buttons: ['Circle'] },
                { label: 'Fly ahead', detail: 'Cross, in the air', buttons: ['Cross'] },
                { label: 'Fly backwards', detail: 'Square, in the air', buttons: ['Square'] },
                { label: 'Land', detail: 'Circle, in the air', buttons: ['Circle'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'Each person can act when their time bar is full, and time keeps moving for the enemies too. In Config, set the battle to Wait at first: time then stands still while you look through your magic and items.',
                'Zidane can steal, and most bosses carry something that no shop sells yet. Try again when it fails.',
                'People in the back row take less harm from plain blows and deal less with short weapons.',
                'Weapons with an extra, such as sleep or poison, need the ability Add Status to use it.',
            ],
        },
        {
            id: 'how_abilities',
            title: 'Abilities',
            notes: [
                'Weapons, armour and jewels each teach abilities. An ability works while you wear the thing that teaches it, and is yours for good once its bar is full.',
                'The bars fill with the AP won in battle, so keep a thing on until it has taught you what it can.',
                'Abilities that work by themselves are switched on with magic stones. A higher level gives more stones.',
                'Before you sell old gear, see whether somebody still learns from it. Shops that make new things from old ones need it too.',
            ],
        },
        {
            id: 'how_trance',
            title: 'Trance',
            notes: [
                'The bar under a person’s name fills as they are hurt. When it is full they change by themselves, and have a stronger command for some turns.',
                'You can’t choose when, and what is left is lost when the battle ends.',
            ],
        },
        {
            id: 'how_saving',
            title: 'Saving and resting',
            notes: [
                'Moogles save the game, and take a Tent to heal everybody. On the World Map one comes when you call.',
                'Some places can’t be left once you are inside, so keep a second save.',
            ],
        },
    ],
};
