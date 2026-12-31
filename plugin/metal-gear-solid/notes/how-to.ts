import type { MgsTopic } from './shape.js';

/* How the game is played, on the buttons as they are set at the start. */
export const MGS_HOW_TO: readonly MgsTopic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Run', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Crouch, and crawl', detail: 'Cross, then a direction', buttons: ['Cross'] },
            { label: 'Shoot, throw or set your weapon', detail: 'Square', buttons: ['Square'] },
            { label: 'Grab from behind', detail: 'Square, close up with no weapon', buttons: ['Square'] },
            { label: 'Punch, or knock on a wall', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Look through Snake’s eyes', detail: 'Hold Triangle', buttons: ['Triangle'], when: ['held'] },
            { label: 'Choose a weapon', detail: 'Hold R2, then a direction', buttons: ['R2'], when: ['held'] },
            { label: 'Choose an item', detail: 'Hold L2, then a direction', buttons: ['L2'], when: ['held'] },
            { label: 'Put away, or take out again', detail: 'R1 for the weapon, L1 for the item', buttons: ['R1', 'L1'] },
            { label: 'Codec', detail: 'Select', buttons: ['select'] },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
        ],
    },
    {
        id: 'hiding',
        title: 'Staying unseen',
        lines: [
            'The radar in the corner shows each guard and the cone he sees in. Stay out of the cones. Most guards see only a short way.',
            'Walk into a wall and keep pushing to flatten against it. The view then shows what is round the corner.',
            'A knock on the wall brings a guard over to look. So do steps on metal or in a puddle, and prints in the snow.',
            'Lie down to get under tables and trucks and into air ducts.',
        ],
    },
    {
        id: 'seen',
        title: 'When you’re seen',
        lines: [
            'More guards come and the radar goes blank. Get out of sight: a counter falls to nothing while they search, and then the radar is back.',
            'A camera calls them as well. A Chaff grenade blinds every camera in the room for a while, and your own radar too.',
            'The other side of a door often ends it at once.',
        ],
    },
    {
        id: 'cards',
        title: 'ID cards and doors',
        lines: [
            'The number on a door is the card it needs. Hold the card as your item and walk up to it. A higher card opens every lower door.',
            'You never choose a card: the one you have grows better as the story goes on. Rooms you had to pass by are worth a second visit.',
        ],
    },
    {
        id: 'life',
        title: 'Life and Rations',
        lines: [
            'Press Circle on a Ration in the item window to eat it. Leave it as the item in your hand, and Snake eats it by himself when his Life runs out.',
            'Win a big fight and your Life grows longer. You can carry more afterwards too.',
            'Boxes come back some time after you leave a place, except on Extreme.',
        ],
    },
    {
        id: 'codec',
        title: 'Codec and saving',
        lines: [
            'Left and right change the frequency, and up calls it. Down lists the people you know, so you need not dial them again.',
            'One of them saves your game for you, once she has called to say so. The others have advice on the place you are in, and on whom you are fighting.',
        ],
    },
];
