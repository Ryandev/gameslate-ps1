import type { ReferenceSection } from '@mabelguide/sdk';

/* How the game is played, on the PlayStation's own buttons, in our words: only what the runs showed (README), and the hidden passages, which the disc's own ground has. */
export const FFIV_HOW_TO: ReferenceSection = {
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
                { label: 'Confirm, talk, open a chest', detail: 'Cross', buttons: ['Cross'] },
                { label: 'Cancel, go back', detail: 'Circle', buttons: ['Circle'] },
                { label: 'Open the menu', detail: 'Triangle', buttons: ['Triangle'] },
            ],
        },
        {
            id: 'how_battle',
            title: 'Battle',
            notes: [
                'Nobody waits: the enemies go on attacking while you choose what somebody does.',
                'A spell’s cost in MP is shown beside the list as you choose it.',
            ],
        },
        {
            id: 'how_hidden',
            title: 'Rooms with no way in',
            notes: ['A chest with walls all round it is come to by a hidden passage. The Outline on the Map shows the passage as ground.'],
        },
        {
            id: 'how_saving',
            title: 'Saving',
            notes: ['Save in the menu is grey where you can’t save. The save points are on the Map.'],
        },
    ],
};
