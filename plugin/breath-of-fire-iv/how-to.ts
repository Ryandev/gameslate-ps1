import type { ReferenceSection } from '@mabelguide/sdk';

/* How the game is played, on the PlayStation's own buttons, in our words. */
export const BOF4_HOW_TO: ReferenceSection = {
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
                { label: 'Run', detail: 'Hold Circle', buttons: ['Circle'], when: ['held'] },
                { label: 'Your leader’s own skill', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Camp, on the World Map', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Go back', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Open the menu', detail: 'Square', buttons: ['Square'] },
                { label: 'Learn about an enemy, in a fight', detail: 'Square', buttons: ['Square'] },
                { label: 'Turn the view', detail: 'L1 or R1', buttons: ['L1', 'R1'] },
                { label: 'Let another lead', detail: 'R2', buttons: ['R2'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'Three fight in front and the others wait behind them. Nobody hits those at the back, they get AP back there, and all that ails them goes away but poison.',
                'Your whole party gains from a fight, those at the back too.',
                'Somebody who has fallen gets up again with 1 HP after the fight, but their highest HP is lower until they sleep at an inn. Camp doesn’t mend that.',
            ],
        },
        {
            id: 'how_combos',
            title: 'Combos',
            notes: [
                'Spells and skills used one right after the other join into one attack. Go from fire to wind, wind to water, water to earth or earth to fire, and the second becomes a stronger spell of both.',
                'The other way round it doesn’t work: wind and then fire stay two spells.',
                'Each hit in a combo adds to the count, so quick attacks with many hits make the longest ones.',
            ],
        },
        {
            id: 'how_dragons',
            title: 'Changing into a dragon',
            notes: [
                'The leads can change into dragons in a fight. The change costs AP, and so does each turn as a dragon.',
                'A dragon has its own HP. When that is gone they are themselves again, with the HP they had before.',
                'Dragon crystals found on the way give more shapes.',
            ],
        },
        {
            id: 'how_leader',
            title: 'Who walks in front',
            notes: [
                'Everybody has a skill of their own for the way: one cuts, one looks round from above, one pushes heavy things. When something is in the way, let another lead.',
                'On the World Map a “?” or “!” over your head means there is something here: press Cross to look round.',
            ],
        },
        {
            id: 'how_camp',
            title: 'Camp',
            notes: ['On the World Map you can camp to rest. Talk to the others there: they say where to go next. You can also pass a skill from one to another, and change whose pupil somebody is.'],
        },
        {
            id: 'how_fishing',
            title: 'Fishing',
            notes: [
                'You need a rod and a lure. Fishing spots are on the World Map.',
                'Points come from a kind you never caught before, or one bigger than your last best.',
                'The fish-folk who trade take fish for goods, and stamp a card for it. Twenty stamps fill one.',
            ],
        },
    ],
};
