import type { LateEntry } from './shape.js';

/* How the story can end, and a second game: only the player's own Reveal opens a line here. */
export const AFTER: readonly LateEntry[] = [
    {
        id: 'endings',
        title: 'How it can end',
        notes: [
            'Two things decide it: whether you save Cybil, and whether you see Kaufmann’s errand through.',
            'Good+: both. Good: Kaufmann’s errand only. Bad+: Cybil only. Bad: neither.',
        ],
    },
    {
        id: 'save-cybil',
        title: 'The liquid from the hospital',
        notes: ['Collect the Unknown Liquid in the Plastic Bottle before you first press the elevator’s fourth button. At the merry-go-round, let Cybil come close and use it.'],
    },
    {
        id: 'kaufmann',
        title: 'The errand at the resort',
        notes: ['Go into Annie’s Bar, then Indian Runner, then the motel, and open the motorcycle’s tank in its garage. All of it has to be done before you cross the bridge on Sandford Street.'],
    },
    {
        id: 'fifth-ending',
        title: 'One more, in a second game',
        notes: [
            'It needs a second game, started from a save that ended with Good+. The Channeling Stone is then in the shop at the north end of Bachman Road.',
            'Use the stone in five places: the roof of the changed school, outside the changed hospital before the fight on the roof, the motel’s yard, the boat’s bridge, and the top of the lighthouse.',
            'The game after that one starts with the Hyper Blaster.',
        ],
    },
    {
        id: 'second-game',
        title: 'New things in a second game',
        notes: [
            'Save after the results and start from that save. The enemies can be set one step harder.',
            'The Chainsaw is in the window of its shop, and the Rock Drill is in the bridge’s control room, by its lower door. Both need the Gasoline Tank from the gas station, and the first time it is enough for only one of them.',
            'The Katana lies in a side room of the house on Levin Street, once you have seen both a good and a bad ending.',
        ],
    },
];
