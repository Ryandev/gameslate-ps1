import type { ReferenceSection } from '@mabelguide/sdk';

/*
 * How the game is played, on the PlayStation's own buttons, as the game's own lessons have them; the words are
 * ours.
 */
export const FF8_HOW_TO: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: [
        {
            id: 'how_junction',
            title: 'Junctioning, in short',
            notes: [
                'Armour doesn’t exist here. Guardian Forces and magic make you strong instead, and you set both in the menu under Junction.',
                'First junction a Guardian Force to somebody. It brings commands, such as Draw and Magic, and opens some of their numbers: HP, strength and so on.',
                'Then put magic on those numbers. A hundred of a spell is worth much more than ten, and a strong spell more than a weak one. Auto does it for you.',
                'Casting a spell that is junctioned uses it up and makes you weaker, so keep the magic you cast apart from the magic you wear.',
                'Each Guardian Force learns one ability at a time. Choose which under GF: the ones that open HP and strength are a good start.',
                'The next Guardian Force goes to whoever has the fewest. Before the party changes, use Switch to hand everything over at once.',
            ],
        },
        {
            id: 'how_buttons',
            title: 'Buttons',
            rows: [
                { label: 'Move', detail: 'D-pad', buttons: ['dpad'] },
                { label: 'Confirm, talk, look, pick up', detail: 'Cross', buttons: ['Cross'] },
                { label: 'Cancel', detail: 'Triangle', buttons: ['Triangle'] },
                { label: 'Open the menu', detail: 'Circle', buttons: ['Circle'] },
                { label: 'Ask somebody for a card game', detail: 'Square, beside them', buttons: ['Square'] },
            ],
        },
        {
            id: 'how_battle_buttons',
            title: 'Buttons in battle',
            rows: [
                { label: 'Choose the command beside Attack', detail: 'Right on the D-pad: a Limit Break, when there is an arrow', buttons: ['dpad'] },
                { label: 'Choose whom to hit from a list', detail: 'L1', buttons: ['L1'] },
                { label: 'Read about a command', detail: 'Start', buttons: ['start'] },
                { label: 'Hit harder with the gunblade', detail: 'R1, just as the blow lands', buttons: ['R1'] },
                { label: 'Boost a Guardian Force', detail: 'Hold Select, and tap Square while the hand shows no cross', buttons: ['select'], with: ['Square'] },
                { label: 'Run away', detail: 'Hold L2 and R2 together', buttons: ['L2'], with: ['R2'], when: ['held', 'in battle'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'Enemies grow with you, so there is little to win by fighting a lot. Strong magic and new abilities help more than levels do.',
                'Draw takes magic from an enemy: Stock keeps it, Cast uses it at once. Draw from each new enemy, and from every boss: some carry a Guardian Force.',
                'Limit Breaks come up when somebody has little HP left. Cancel to have the chance rolled again.',
                'While a Guardian Force is on its way it takes the blows for whoever called it.',
            ],
        },
        {
            id: 'how_draw_points',
            title: 'Draw points',
            notes: [
                'A coloured fountain on the ground gives a few of one spell, and most fill up again after a time.',
                'Some can’t be seen until a Guardian Force has learned Move-Find.',
            ],
        },
        {
            id: 'how_money',
            title: 'Gil',
            notes: [
                'Enemies leave none. Once you are a SeeD you are paid as you walk about, by your SeeD level.',
                'Pass the tests in the menu under Tutorial to raise it: one level for each, as far as your own level lets you.',
            ],
        },
        {
            id: 'how_weapons',
            title: 'Weapons',
            notes: [
                'A junk shop makes better weapons out of things that enemies leave. A Weapons Monthly shows what is needed, but the shop will do it without one.',
            ],
        },
        {
            id: 'how_cards',
            title: 'Cards',
            notes: [
                'Put a card beside another’s with the higher number touching, and theirs is yours. Who has the most at the end takes a card.',
                'When somebody asks to mix the rules of two regions, say no, and Random stays out of the places you like to play in.',
            ],
        },
    ],
};
