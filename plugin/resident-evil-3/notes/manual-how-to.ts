import type { Re3Topic } from './manual-shape.js';

/* How the game is played, on the PlayStation's own buttons as they are set at the start. */
export const RE3_HOW_TO: readonly Re3Topic[] = [
    {
        id: 'buttons',
        title: 'Buttons',
        rows: [
            { label: 'Walk, back away and turn', detail: 'D-pad', buttons: ['dpad'] },
            { label: 'Run', detail: 'Hold Square', buttons: ['Square'], when: ['held'] },
            { label: 'Spin round to face behind you', detail: 'D-pad down and Square', buttons: ['dpad', 'Square'], withDirection: 'down' },
            { label: 'Open, search, pick up, climb on', detail: 'Cross', buttons: ['Cross'] },
            { label: 'Raise your weapon at who is near', detail: 'Hold R1', buttons: ['R1'], when: ['held'] },
            { label: 'Aim at a barrel or a valve', detail: 'Hold R2', buttons: ['R2'], when: ['held'] },
            { label: 'Attack', detail: 'Cross, with the weapon raised', buttons: ['Cross'] },
            { label: 'Turn to another target', detail: 'L1, with the weapon raised', buttons: ['L1'] },
            { label: 'Open the game’s map', detail: 'L2', buttons: ['L2'] },
            { label: 'Open the status screen', detail: 'Circle', buttons: ['Circle'] },
            { label: 'Pause', detail: 'Start', buttons: ['start'] },
            { label: 'Change options, or skip a scene', detail: 'Select', buttons: ['select'] },
        ],
    },
    {
        id: 'moving',
        title: 'Moving about',
        lines: [
            'Up on the D-pad is always forwards for the one you play, whichever way the view looks. Left and right turn them on the spot.',
            'Stairs need no button: walk into them. Crates and barriers want Cross.',
            'Walk against something to push it. If it doesn’t budge, it never will.',
        ],
    },
    {
        id: 'dodging',
        title: 'Dodging',
        lines: [
            'Tap R1 or R2 just as something strikes, and you slip out of the way. With the weapon already raised, tap Cross instead.',
            'You need a weapon in hand for it, and you are too weak for it in Danger.',
            'Learn it on the dogs, who draw back before they jump.',
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        lines: [
            'Up or down on the D-pad aims a raised weapon high or low.',
            'Barrels and the charges on walls go off at one shot, and take whoever stands beside them. Be well away yourself.',
            'If something has hold of you, press everything at once to shake it off.',
            'Join bullets to the weapon on the status screen, and you needn’t stop to load in the middle of a fight.',
        ],
    },
    {
        id: 'powder',
        title: 'Making bullets',
        lines: [
            'Join Gun Powder to the Reloading Tool. A gives bullets for the Hand Gun, B shells for the Shotgun.',
            'A and B joined are C, which gives Grenade Rounds. Three C together give Magnum Bullets.',
            'Powder joined to Grenade Rounds changes them: A to Flame Rounds, B to Acid Rounds, C to Freeze Rounds.',
            'The more often you make a kind, the more you get of it. After many times the game offers a stronger sort, for the plain Hand Gun and Shotgun only.',
        ],
    },
    {
        id: 'health',
        title: 'Condition',
        lines: [
            'The game gives no number, only a word on the status screen: Fine, Caution or Danger. The top of this app says the same word.',
            'It shows in the walk, too: she slows down and holds her side.',
            'Some creatures poison you. That goes on hurting until a Blue Herb, alone or in a mixture, stops it.',
        ],
    },
    {
        id: 'choices',
        title: 'When the picture turns negative',
        lines: [
            'Now and then the game stops and gives you two things to do. You have a few seconds.',
            'Do nothing, and it decides for you, as a rule for the worse.',
            'Either choice leads on to the end. Missions goes on with whichever way you took.',
        ],
    },
    {
        id: 'saving',
        title: 'Saving, and the item box',
        lines: [
            'A typewriter saves the game for one Ink Ribbon.',
            'All the item boxes are one box: what you leave in the first is in the last.',
            'Keep two squares empty when you set out. When a key has no more doors to open, the game asks whether to throw it away, and you can say yes.',
        ],
    },
    {
        id: 'map',
        title: 'The Map here',
        lines: [
            'These are the real rooms, from your own disc. The one you are in stands out, and one you haven’t been in isn’t drawn.',
            'Your own spot in the room isn’t on it yet.',
            'The game deals some things out anew each time. A pin for such a spot says that something may be there, not what.',
        ],
    },
];
